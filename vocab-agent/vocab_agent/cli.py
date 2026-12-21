"""CLI entrypoint for vocab-agent (query, validate, index, add-draft)."""

from __future__ import annotations

import argparse
import json
import logging
import os
import sys
from pathlib import Path

from .matcher import match_query
from .researcher import propose_pr, research_missing_term
from .store import VocabStore

logger = logging.getLogger("vocab_agent")


def _default_vocab_dir() -> Path:
    cwd_vocab = Path.cwd() / "vocab"
    if cwd_vocab.is_dir():
        return cwd_vocab
    return Path(__file__).resolve().parent.parent.parent / "vocab"


def _configure_logging(verbose: bool) -> None:
    level = logging.DEBUG if verbose else logging.INFO
    logging.basicConfig(level=level, format="%(levelname)s %(name)s: %(message)s", stream=sys.stderr)


def _cmd_validate(args: argparse.Namespace) -> int:
    store = VocabStore(args.vocab_dir)
    report = store.validate()
    if args.json:
        print(json.dumps(report.to_dict(), indent=2))
    else:
        state = "OK" if report.ok else "FAIL"
        print(f"validate: {state} ({report.files_checked} files, {report.terms_checked} terms)")
        for err in report.errors:
            print(f"  ERROR: {err}")
    return 0 if report.ok else 1


def _cmd_index(args: argparse.Namespace) -> int:
    store = VocabStore(args.vocab_dir)
    manifest = store.write_index(dry_run=args.dry_run)
    if args.json or args.dry_run:
        print(json.dumps(manifest, indent=2))
    else:
        print(f"index: wrote {store.vocab_dir / 'index.json'} ({manifest['total_terms']} terms)")
    return 0


def _cmd_query(args: argparse.Namespace) -> int:
    store = VocabStore(args.vocab_dir)
    report = match_query(
        query=args.text,
        terms=store.all_terms(),
        threshold=args.threshold,
        top_k=args.top_k,
        domain=args.domain,
    )
    output: dict = {"match": report.to_dict(), "research": None, "pr_plan": None}

    if not report.covered:
        res = research_missing_term(
            concept=report.missing_concepts[0],
            domain=args.domain or (report.domain_hint if report.domain_hint != "unknown" else "general"),
            store=store,
            allow_network=args.research and not args.dry_run,
        )
        output["research"] = res.to_dict()
        if res.status == "drafted" and res.draft is not None:
            output["pr_plan"] = propose_pr(
                store=store,
                draft_entry=res.draft,
                repo_root=Path(args.vocab_dir).resolve().parent,
                dry_run=args.dry_run or not args.open_pr,
                open_pr=args.open_pr,
            )

    if args.json:
        print(json.dumps(output, indent=2))
        return 0

    status_label = "COVERED" if report.covered else "GAP -> RESEARCH"
    print(f"query: {report.query!r}")
    print(f"status: {status_label} (domain_hint={report.domain_hint}, threshold={report.threshold})")
    if report.matches:
        print("matches:")
        for idx, item in enumerate(report.matches, 1):
            print(f"  {idx}. {item.term} [{item.term_id}] score={item.score:.2f} ({item.match_kind})")
            print(f"     {item.rationale}")
            print(f"     {item.entry.get('definition', '')}")
    else:
        print("matches: none")

    if output["research"]:
        r = output["research"]
        print(f"research: {r['status']} — {r['message']}")
    if output["pr_plan"]:
        p = output["pr_plan"]
        print(f"git_plan: mode={p['mode']} branch={p['branch']} target={p['target_file']}")
    return 0


def _cmd_add_draft(args: argparse.Namespace) -> int:
    store = VocabStore(args.vocab_dir)
    entry = json.loads(Path(args.draft_file).read_text(encoding="utf-8"))
    dry_run = args.dry_run or not args.open_pr
    try:
        plan = propose_pr(
            store=store,
            draft_entry=entry,
            repo_root=Path(args.vocab_dir).resolve().parent,
            dry_run=dry_run,
            open_pr=args.open_pr,
        )
    except ValueError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1

    if args.json:
        print(json.dumps(plan, indent=2))
    else:
        print(f"add-draft: mode={plan['mode']} id={plan['term_id']} branch={plan['branch']}")
        print(f"target: {plan['target_file']}")
        if plan["pr_url"]:
            print(f"pr_url: {plan['pr_url']}")
    return 0


def build_parser() -> argparse.ArgumentParser:
    default_threshold = float(os.environ.get("VOCAB_MATCH_THRESHOLD", "0.72"))
    parser = argparse.ArgumentParser(
        prog="vocab-agent",
        description="Match, validate, and safely draft domain vocabulary terms.",
    )
    parser.add_argument(
        "--vocab-dir",
        default=str(_default_vocab_dir()),
        help="Path to the vocab/ directory containing schema.json and <domain>.json files.",
    )
    parser.add_argument("--json", action="store_true", help="Emit structured JSON output.")
    parser.add_argument("--verbose", action="store_true", help="Enable debug logging to stderr.")
    sub = parser.add_subparsers(dest="command", required=True)

    p_val = sub.add_parser("validate", help="Validate schema, duplicates, and related_terms.")
    p_val.set_defaults(func=_cmd_validate)

    p_idx = sub.add_parser("index", help="Regenerate vocab/index.json manifest.")
    p_idx.add_argument("--dry-run", action="store_true", help="Print manifest without writing disk.")
    p_idx.set_defaults(func=_cmd_index)

    p_q = sub.add_parser("query", help="Search existing terms and evaluate coverage.")
    p_q.add_argument("text", help="Free-text term or question.")
    p_q.add_argument("--domain", help="Restrict match to one domain slug.")
    p_q.add_argument("--threshold", type=float, default=default_threshold)
    p_q.add_argument("--top-k", type=int, default=5)
    p_q.add_argument("--research", action="store_true", help="Allow configured provider call on gap.")
    p_q.add_argument("--dry-run", action="store_true", default=False, help="Force dry-run mode.")
    p_q.add_argument("--open-pr", action="store_true", help="Create branch, commit, push, and open PR.")
    p_q.set_defaults(func=_cmd_query)

    p_add = sub.add_parser("add-draft", help="Validate and propose a draft JSON entry via PR.")
    p_add.add_argument("draft_file", help="Path to a single draft term JSON file.")
    p_add.add_argument("--dry-run", action="store_true", default=False, help="Preview only (default).")
    p_add.add_argument("--open-pr", action="store_true", help="Create branch, commit, push, and open PR.")
    p_add.set_defaults(func=_cmd_add_draft)

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    _configure_logging(args.verbose)
    logger.debug("Running command=%s vocab_dir=%s", args.command, args.vocab_dir)
    return int(args.func(args))


if __name__ == "__main__":
    raise SystemExit(main())
