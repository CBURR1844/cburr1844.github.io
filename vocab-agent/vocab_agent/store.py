"""Vocabulary storage, schema validation, deduplication, and verified-term protection."""

from __future__ import annotations

import datetime as _dt
import json
import os
import re
import tempfile
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

SLUG_RE = re.compile(r"^[a-z0-9-]+$")
ID_RE = re.compile(r"^[a-z0-9-]+\.[a-z0-9-]+$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
HTTPS_RE = re.compile(r"^https://\S+$")

SCHEMA_VERSION = "1.2.0"
TOP_LEVEL_REQUIRED = ("schema_version", "domain", "title", "description", "terms")
TERM_REQUIRED = (
    "id",
    "term",
    "domain",
    "definition",
    "aliases",
    "prompt_phrase",
    "use_when",
    "avoid_when",
    "real_examples",
    "swatch",
    "related_terms",
    "examples",
    "sources",
    "status",
    "last_updated",
)
TERM_OPTIONAL = ("preview_img", "preview_caption", "demo_widget")
VALID_STATUSES = {"draft", "verified", "deprecated"}
RESERVED_FILES = {"schema.json", "index.json"}


def normalize_key(text: str) -> str:
    """Normalize a term or alias for case- and punctuation-insensitive comparison."""
    lowered = text.lower().strip()
    cleaned = re.sub(r"[^a-z0-9\s]+", " ", lowered)
    return re.sub(r"\s+", " ", cleaned).strip()


def _is_valid_iso_date(value: Any) -> bool:
    if not isinstance(value, str) or not DATE_RE.match(value):
        return False
    try:
        _dt.date.fromisoformat(value)
        return True
    except ValueError:
        return False


def _is_valid_https_url(value: Any) -> bool:
    if not isinstance(value, str) or not HTTPS_RE.match(value):
        return False
    parsed = urlparse(value)
    return parsed.scheme == "https" and bool(parsed.netloc) and "." in parsed.netloc


@dataclass
class ValidationReport:
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    files_checked: int = 0
    terms_checked: int = 0

    @property
    def ok(self) -> bool:
        return not self.errors

    def to_dict(self) -> dict[str, Any]:
        return {
            "ok": self.ok,
            "files_checked": self.files_checked,
            "terms_checked": self.terms_checked,
            "errors": self.errors,
            "warnings": self.warnings,
        }


class VocabStore:
    """Single deep interface hiding file layout, schema checks, dedup, and locks."""

    def __init__(self, vocab_dir: str | Path) -> None:
        self.vocab_dir = Path(vocab_dir)
        self._domains: dict[str, dict[str, Any]] = {}
        self._file_errors: list[str] = []

    def load(self) -> None:
        self._domains = {}
        self._file_errors = []
        if not self.vocab_dir.is_dir():
            self._file_errors.append(f"Vocabulary directory not found: {self.vocab_dir}")
            return
        for path in sorted(self.vocab_dir.glob("*.json")):
            if path.name in RESERVED_FILES:
                continue
            try:
                data = json.loads(path.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError) as exc:
                self._file_errors.append(f"{path.name}: failed to parse JSON ({exc})")
                continue
            if not isinstance(data, dict):
                self._file_errors.append(f"{path.name}: root JSON value must be an object")
                continue
            domain_slug = data.get("domain")
            if domain_slug != path.stem:
                self._file_errors.append(
                    f"{path.name}: domain '{domain_slug}' must match filename stem '{path.stem}'"
                )
            self._domains[path.stem] = data

    def all_domains(self) -> dict[str, dict[str, Any]]:
        if not self._domains and not self._file_errors:
            self.load()
        return self._domains

    def all_terms(self) -> list[dict[str, Any]]:
        terms: list[dict[str, Any]] = []
        for data in self.all_domains().values():
            raw_terms = data.get("terms")
            if isinstance(raw_terms, list):
                terms.extend(t for t in raw_terms if isinstance(t, dict))
        return terms

    def find_by_id(self, term_id: str) -> dict[str, Any] | None:
        for entry in self.all_terms():
            if entry.get("id") == term_id:
                return entry
        return None

    def validate_term_shape(self, entry: Any, expected_domain: str | None, label: str) -> list[str]:
        errs: list[str] = []
        if not isinstance(entry, dict):
            return [f"{label}: term entry must be an object"]

        missing = [k for k in TERM_REQUIRED if k not in entry]
        allowed = set(TERM_REQUIRED) | set(TERM_OPTIONAL)
        extra = [k for k in entry if k not in allowed]
        if missing:
            errs.append(f"{label}: missing required field(s): {', '.join(missing)}")
        if extra:
            errs.append(f"{label}: unexpected field(s): {', '.join(extra)}")

        tid = entry.get("id")
        if not isinstance(tid, str) or not ID_RE.match(tid):
            errs.append(f"{label}: id '{tid}' must match <prefix>.<slug>")

        term_name = entry.get("term")
        if not isinstance(term_name, str) or not (2 <= len(term_name.strip()) <= 100):
            errs.append(f"{label}: term must be 2-100 characters")

        dom = entry.get("domain")
        if not isinstance(dom, str) or not SLUG_RE.match(dom):
            errs.append(f"{label}: domain '{dom}' must be a lowercase slug")
        elif expected_domain and dom != expected_domain:
            errs.append(f"{label}: term domain '{dom}' must match file domain '{expected_domain}'")

        defn = entry.get("definition")
        if not isinstance(defn, str) or not (12 <= len(defn.strip()) <= 280):
            errs.append(f"{label}: definition must be 12-280 characters")

        prompt_phrase = entry.get("prompt_phrase")
        if not isinstance(prompt_phrase, str) or not (12 <= len(prompt_phrase.strip()) <= 260):
            errs.append(f"{label}: prompt_phrase must be 12-260 characters")

        for wk in ("use_when", "avoid_when"):
            wval = entry.get(wk)
            if not isinstance(wval, str) or not (8 <= len(wval.strip()) <= 200):
                errs.append(f"{label}: {wk} must be 8-200 characters")

        reals = entry.get("real_examples")
        if not isinstance(reals, list) or len(reals) < 1:
            errs.append(f"{label}: real_examples must be a non-empty array")
        else:
            for item in reals:
                if not isinstance(item, str) or not (4 <= len(item.strip()) <= 120):
                    errs.append(f"{label}: each real_example must be 4-120 characters")

        swatch = entry.get("swatch")
        if not isinstance(swatch, str) or not SLUG_RE.match(swatch):
            errs.append(f"{label}: swatch '{swatch}' must be a lowercase slug")

        aliases = entry.get("aliases")
        if not isinstance(aliases, list):
            errs.append(f"{label}: aliases must be an array")
        else:
            seen_a: set[str] = set()
            for a in aliases:
                if not isinstance(a, str) or not (2 <= len(a.strip()) <= 100):
                    errs.append(f"{label}: alias '{a}' must be 2-100 characters")
                    continue
                nk = normalize_key(a)
                if nk in seen_a:
                    errs.append(f"{label}: duplicate alias '{a}' inside entry")
                seen_a.add(nk)

        related = entry.get("related_terms")
        if not isinstance(related, list):
            errs.append(f"{label}: related_terms must be an array")
        else:
            seen_r: set[str] = set()
            for rid in related:
                if not isinstance(rid, str) or not ID_RE.match(rid):
                    errs.append(f"{label}: related_terms item '{rid}' is not a valid term ID")
                elif rid in seen_r:
                    errs.append(f"{label}: duplicate related_terms ID '{rid}'")
                elif rid == tid:
                    errs.append(f"{label}: related_terms must not reference itself ('{rid}')")
                seen_r.add(rid)

        examples = entry.get("examples")
        if not isinstance(examples, list) or len(examples) < 1:
            errs.append(f"{label}: examples must be a non-empty array")
        else:
            seen_e: set[str] = set()
            for ex in examples:
                if not isinstance(ex, str) or not (8 <= len(ex.strip()) <= 280):
                    errs.append(f"{label}: each example must be 8-280 characters")
                elif ex.strip() in seen_e:
                    errs.append(f"{label}: duplicate example sentence")
                else:
                    seen_e.add(ex.strip())

        sources = entry.get("sources")
        if not isinstance(sources, list) or len(sources) < 1:
            errs.append(f"{label}: sources must contain at least one HTTPS URL")
        else:
            seen_s: set[str] = set()
            for src in sources:
                if not _is_valid_https_url(src):
                    errs.append(f"{label}: source '{src}' must be a valid https:// URL")
                elif src in seen_s:
                    errs.append(f"{label}: duplicate source URL '{src}'")
                seen_s.add(src)

        status = entry.get("status")
        if status not in VALID_STATUSES:
            errs.append(f"{label}: status '{status}' must be one of {sorted(VALID_STATUSES)}")

        if not _is_valid_iso_date(entry.get("last_updated")):
            errs.append(f"{label}: last_updated must be an ISO-8601 date (YYYY-MM-DD)")

        return errs

    def check_duplicate(self, candidate: dict[str, Any], ignore_id: str | None = None) -> list[str]:
        """Reject collisions across id, canonical term name, and aliases."""
        conflicts: list[str] = []
        cand_id = str(candidate.get("id", "")).strip()
        cand_names = [normalize_key(str(candidate.get("term", "")))]
        cand_names.extend(normalize_key(str(a)) for a in candidate.get("aliases", []) if isinstance(a, str))
        cand_name_set = {n for n in cand_names if n}

        for existing in self.all_terms():
            ex_id = str(existing.get("id", "")).strip()
            if ignore_id and ex_id == ignore_id:
                continue
            if cand_id and ex_id == cand_id:
                conflicts.append(f"duplicate id '{cand_id}' already exists")
                continue
            ex_canon = normalize_key(str(existing.get("term", "")))
            if ex_canon and ex_canon in cand_name_set:
                conflicts.append(
                    f"collision with existing canonical term '{existing.get('term')}' ({ex_id})"
                )
            for ex_alias in existing.get("aliases", []):
                if isinstance(ex_alias, str) and normalize_key(ex_alias) in cand_name_set:
                    conflicts.append(
                        f"collision with existing alias '{ex_alias}' on {ex_id}"
                    )
        return conflicts

    def validate(self, extra_term: dict[str, Any] | None = None) -> ValidationReport:
        self.load()
        report = ValidationReport(errors=list(self._file_errors))
        seen_ids: dict[str, str] = {}
        seen_names: dict[str, str] = {}
        pending_refs: list[tuple[str, str]] = []

        for stem, data in self._domains.items():
            report.files_checked += 1
            missing_top = [k for k in TOP_LEVEL_REQUIRED if k not in data]
            extra_top = [k for k in data if k not in TOP_LEVEL_REQUIRED]
            if missing_top:
                report.errors.append(f"{stem}.json: missing field(s): {', '.join(missing_top)}")
            if extra_top:
                report.errors.append(f"{stem}.json: unexpected field(s): {', '.join(extra_top)}")
            if data.get("schema_version") != SCHEMA_VERSION:
                report.errors.append(f"{stem}.json: schema_version must be '{SCHEMA_VERSION}'")
            if not isinstance(data.get("terms"), list) or not data["terms"]:
                report.errors.append(f"{stem}.json: terms must be a non-empty array")
                continue

            for idx, entry in enumerate(data["terms"]):
                tid = entry.get("id") if isinstance(entry, dict) else None
                label = f"{stem}.json[{tid or idx}]"
                report.terms_checked += 1
                report.errors.extend(self.validate_term_shape(entry, stem, label))
                if not isinstance(entry, dict):
                    continue
                self._index_entry(entry, label, seen_ids, seen_names, pending_refs, report.errors)

        if extra_term is not None:
            label = f"draft[{extra_term.get('id', 'new')}]"
            report.terms_checked += 1
            target_domain = extra_term.get("domain")
            report.errors.extend(self.validate_term_shape(extra_term, target_domain, label))
            self._index_entry(extra_term, label, seen_ids, seen_names, pending_refs, report.errors)

        for owner_label, ref_id in pending_refs:
            if ref_id not in seen_ids:
                report.errors.append(f"{owner_label}: related_terms reference '{ref_id}' does not exist")

        return report

    def _index_entry(
        self,
        entry: dict[str, Any],
        label: str,
        seen_ids: dict[str, str],
        seen_names: dict[str, str],
        pending_refs: list[tuple[str, str]],
        errors: list[str],
    ) -> None:
        tid = entry.get("id")
        if isinstance(tid, str):
            if tid in seen_ids:
                errors.append(f"{label}: duplicate id '{tid}' (already defined in {seen_ids[tid]})")
            else:
                seen_ids[tid] = label

        names: list[tuple[str, str]] = []
        if isinstance(entry.get("term"), str):
            names.append((entry["term"], "term"))
        if isinstance(entry.get("aliases"), list):
            for alias in entry["aliases"]:
                if isinstance(alias, str):
                    names.append((alias, "alias"))
        for raw, kind in names:
            nk = normalize_key(raw)
            if not nk:
                continue
            owner = seen_names.get(nk)
            if owner and owner != label:
                errors.append(f"{label}: duplicate {kind} '{raw}' conflicts with {owner}")
            else:
                seen_names[nk] = label

        if isinstance(entry.get("related_terms"), list):
            for rid in entry["related_terms"]:
                if isinstance(rid, str):
                    pending_refs.append((label, rid))

    def build_index(self) -> dict[str, Any]:
        self.load()
        domains_out = []
        total = 0
        for stem in sorted(self._domains):
            data = self._domains[stem]
            terms = [t for t in data.get("terms", []) if isinstance(t, dict)]
            verified = sum(1 for t in terms if t.get("status") == "verified")
            draft = sum(1 for t in terms if t.get("status") == "draft")
            total += len(terms)
            domains_out.append(
                {
                    "domain": stem,
                    "title": data.get("title", stem),
                    "description": data.get("description", ""),
                    "file": f"{stem}.json",
                    "count": len(terms),
                    "verified_count": verified,
                    "draft_count": draft,
                }
            )
        return {
            "schema_version": SCHEMA_VERSION,
            "schema": "schema.json",
            "generated_by": "vocab-agent index",
            "total_terms": total,
            "domains": domains_out,
        }

    def write_index(self, dry_run: bool = True) -> dict[str, Any]:
        manifest = self.build_index()
        if not dry_run:
            self._atomic_write_json(self.vocab_dir / "index.json", manifest)
        return manifest

    def add_draft(
        self,
        entry: dict[str, Any],
        allow_overwrite_draft: bool = False,
        dry_run: bool = True,
    ) -> dict[str, Any]:
        """Validate and append a new draft entry while locking all verified terms."""
        self.load()
        if entry.get("status") != "draft":
            raise ValueError("Agent may only add entries with status='draft'.")

        existing = self.find_by_id(str(entry.get("id", "")))
        if existing is not None:
            if existing.get("status") == "verified":
                raise ValueError(
                    f"Refused to overwrite verified term '{existing['id']}'. Human review required."
                )
            if not allow_overwrite_draft:
                raise ValueError(f"Term '{existing['id']}' already exists.")

        # Validate against full vocabulary (shape, dupes across terms/aliases, related_terms).
        report = self.validate(extra_term=None if existing else entry)
        if existing:
            # Check shape and name collisions excluding itself.
            shape_errs = self.validate_term_shape(entry, entry.get("domain"), f"draft[{entry.get('id')}]")
            dup_errs = self.check_duplicate(entry, ignore_id=existing["id"])
            report.errors.extend(shape_errs + dup_errs)
        if not report.ok:
            raise ValueError("Validation failed:\n- " + "\n- ".join(report.errors))

        domain = entry["domain"]
        target_path = self.vocab_dir / f"{domain}.json"
        if domain in self._domains:
            payload = json.loads(json.dumps(self._domains[domain]))
            if existing:
                payload["terms"] = [
                    entry if t.get("id") == entry["id"] else t for t in payload["terms"]
                ]
            else:
                payload["terms"].append(entry)
        else:
            payload = {
                "schema_version": SCHEMA_VERSION,
                "domain": domain,
                "title": domain.replace("-", " ").title(),
                "description": f"Draft vocabulary entries for the {domain} domain.",
                "terms": [entry],
            }

        if not dry_run:
            self._atomic_write_json(target_path, payload)
            self.write_index(dry_run=False)

        return {
            "target_file": str(target_path),
            "domain": domain,
            "term_id": entry["id"],
            "dry_run": dry_run,
            "entry": entry,
        }

    @staticmethod
    def _atomic_write_json(path: Path, data: dict[str, Any]) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        content = json.dumps(data, indent=2, ensure_ascii=False) + "\n"
        fd, tmp_name = tempfile.mkstemp(dir=path.parent, prefix=".vocab-", suffix=".tmp")
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as handle:
                handle.write(content)
            os.replace(tmp_name, path)
        except Exception:
            if os.path.exists(tmp_name):
                os.unlink(tmp_name)
            raise
