"""Draft creation, optional provider research, and PR-only Git update flow."""

from __future__ import annotations

import datetime as _dt
import json
import os
import re
import subprocess
import urllib.error
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from .store import VocabStore

PROMPTS_DIR = Path(__file__).resolve().parent.parent / "prompts"


def slugify(text: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", text.lower().strip()).strip("-")
    return slug or "term"


def domain_prefix(domain: str) -> str:
    custom = {
        "art-styles": "art",
        "lighting-color": "light",
        "motion-camera": "mot",
        "ui-layouts": "ui",
        "ui-components": "cmp",
        "ui-craft": "craft",
    }
    return custom.get(domain, slugify(domain).split("-")[0][:6] or "gen")


def load_prompt(name: str) -> str:
    path = PROMPTS_DIR / f"{name}.md"
    if not path.is_file():
        return ""
    return path.read_text(encoding="utf-8")


def build_draft_entry(
    term: str,
    domain: str,
    definition: str,
    sources: list[str],
    examples: list[str],
    prompt_phrase: str = "",
    use_when: str = "Use when this visual or UI pattern matches the primary user goal.",
    avoid_when: str = "Avoid when it adds visual clutter or slows down the main task.",
    real_examples: list[str] | None = None,
    swatch: str = "generic",
    aliases: list[str] | None = None,
    related_terms: list[str] | None = None,
    term_id: str | None = None,
    today: str | None = None,
) -> dict[str, Any]:
    """Build a schema-shaped draft entry ready for store validation."""
    slug_domain = slugify(domain)
    tid = term_id or f"{domain_prefix(slug_domain)}.{slugify(term)}"
    return {
        "id": tid,
        "term": term.strip(),
        "domain": slug_domain,
        "definition": definition.strip(),
        "aliases": [a.strip() for a in (aliases or []) if a.strip()],
        "prompt_phrase": (prompt_phrase or definition).strip(),
        "use_when": use_when.strip(),
        "avoid_when": avoid_when.strip(),
        "real_examples": [r.strip() for r in (real_examples or ["TBD verified real-world example"]) if r.strip()],
        "swatch": slugify(swatch),
        "related_terms": [r.strip() for r in (related_terms or []) if r.strip()],
        "examples": [e.strip() for e in examples if e.strip()],
        "sources": [s.strip() for s in sources if s.strip()],
        "status": "draft",
        "last_updated": today or _dt.date.today().isoformat(),
    }


@dataclass
class ResearchResult:
    status: str  # "drafted" | "needs_config" | "rejected" | "error"
    message: str
    draft: dict[str, Any] | None = None
    validation_errors: list[str] | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "status": self.status,
            "message": self.message,
            "draft": self.draft,
            "validation_errors": self.validation_errors or [],
        }


def research_missing_term(
    concept: str,
    domain: str,
    store: VocabStore,
    allow_network: bool = False,
) -> ResearchResult:
    """Draft a missing term using the single configured search + LLM provider."""
    llm_url = os.environ.get("VOCAB_LLM_API_URL", "").strip()
    llm_key = os.environ.get("VOCAB_LLM_API_KEY", "").strip()
    llm_model = os.environ.get("VOCAB_LLM_MODEL", "").strip()
    search_url = os.environ.get("VOCAB_SEARCH_API_URL", "").strip()
    search_key = os.environ.get("VOCAB_SEARCH_API_KEY", "").strip()

    missing_env = [
        name
        for name, val in (
            ("VOCAB_LLM_API_URL", llm_url),
            ("VOCAB_LLM_API_KEY", llm_key),
            ("VOCAB_LLM_MODEL", llm_model),
            ("VOCAB_SEARCH_API_URL", search_url),
            ("VOCAB_SEARCH_API_KEY", search_key),
        )
        if not val
    ]
    if missing_env or not allow_network:
        reason = (
            "Offline dry-run: no network call made. "
            if not allow_network
            else "Missing provider config. "
        )
        return ResearchResult(
            status="needs_config",
            message=(
                f"{reason}Set {', '.join(missing_env or ['--research'])} "
                f"to draft '{concept}' automatically with verified HTTPS sources."
            ),
        )

    try:
        search_results = _fetch_json(
            f"{search_url}?q={urllib.request.quote(concept)}",
            headers={"Authorization": f"Bearer {search_key}"},
        )
        context_urls = [
            item.get("url", "")
            for item in (search_results.get("results") or [])[:4]
            if str(item.get("url", "")).startswith("https://")
        ]
        if not context_urls:
            return ResearchResult(
                status="rejected",
                message=f"No verifiable HTTPS sources returned for '{concept}'.",
            )

        existing_ids = sorted(str(t.get("id", "")) for t in store.all_terms())
        system_prompt = load_prompt("research")
        payload = {
            "model": llm_model,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": system_prompt},
                {
                    "role": "user",
                    "content": json.dumps(
                        {
                            "concept": concept,
                            "domain": domain,
                            "existing_ids": existing_ids,
                            "sources": context_urls,
                            "snippets": search_results.get("results", [])[:4],
                        }
                    ),
                },
            ],
        }
        llm_resp = _post_json(llm_url, payload, headers={"Authorization": f"Bearer {llm_key}"})
        raw_content = llm_resp["choices"][0]["message"]["content"]
        draft = json.loads(raw_content)
        draft["status"] = "draft"
        draft["last_updated"] = _dt.date.today().isoformat()
    except (urllib.error.URLError, KeyError, IndexError, json.JSONDecodeError, ValueError) as exc:
        return ResearchResult(status="error", message=f"Research call failed: {exc}")

    report = store.validate(extra_term=draft)
    if not report.ok:
        return ResearchResult(
            status="rejected",
            message="Draft rejected by schema or duplicate checks.",
            draft=draft,
            validation_errors=report.errors,
        )
    return ResearchResult(status="drafted", message=f"Validated draft ready: {draft['id']}", draft=draft)


def propose_pr(
    store: VocabStore,
    draft_entry: dict[str, Any],
    repo_root: str | Path,
    dry_run: bool = True,
    open_pr: bool = False,
) -> dict[str, Any]:
    """Validate and either preview a PR plan (dry-run) or open a review branch + PR."""
    root = Path(repo_root)
    result = store.add_draft(draft_entry, dry_run=True)
    branch = f"vocab/add-{slugify(draft_entry['id'].replace('.', '-'))}"
    commit_msg = f"vocab: add draft {draft_entry['id']} ({draft_entry['term']})"

    plan = {
        "mode": "open-pr" if (open_pr and not dry_run) else "dry-run",
        "branch": branch,
        "commit_message": commit_msg,
        "target_file": result["target_file"],
        "term_id": draft_entry["id"],
        "status": draft_entry["status"],
        "pr_url": None,
        "entry": draft_entry,
    }

    if dry_run or not open_pr:
        return plan

    # Safe Git PR flow only — never commit directly to main or master.
    current = _run_git(["rev-parse", "--abbrev-ref", "HEAD"], cwd=root)
    status_out = _run_git(["status", "--porcelain"], cwd=root)
    if status_out.strip():
        raise RuntimeError("Working tree is dirty. Commit or stash changes before --open-pr.")
    if branch == current:
        raise RuntimeError(f"Already on target branch '{branch}'.")

    _run_git(["checkout", "-b", branch], cwd=root)
    store.add_draft(draft_entry, dry_run=False)
    rel_target = Path(result["target_file"]).resolve().relative_to(root.resolve())
    rel_index = (store.vocab_dir / "index.json").resolve().relative_to(root.resolve())
    _run_git(["add", str(rel_target), str(rel_index)], cwd=root)
    _run_git(["commit", "-m", commit_msg], cwd=root)
    _run_git(["push", "-u", "origin", branch], cwd=root)

    body = (
        f"Adds draft term `{draft_entry['id']}` (`{draft_entry['term']}`) for human review.\n\n"
        f"- Definition: {draft_entry['definition']}\n"
        f"- Sources: {', '.join(draft_entry['sources'])}\n"
    )
    pr_proc = subprocess.run(
        ["gh", "pr", "create", "--title", commit_msg, "--body", body],
        cwd=root,
        check=True,
        capture_output=True,
        text=True,
    )
    plan["pr_url"] = pr_proc.stdout.strip()
    return plan


def _fetch_json(url: str, headers: dict[str, str]) -> dict[str, Any]:
    req = urllib.request.Request(url, headers=headers, method="GET")
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _post_json(url: str, body: dict[str, Any], headers: dict[str, str]) -> dict[str, Any]:
    data = json.dumps(body).encode("utf-8")
    merged = {"Content-Type": "application/json", **headers}
    req = urllib.request.Request(url, data=data, headers=merged, method="POST")
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _run_git(args: list[str], cwd: Path) -> str:
    proc = subprocess.run(
        ["git", *args],
        cwd=cwd,
        check=True,
        capture_output=True,
        text=True,
    )
    return proc.stdout
