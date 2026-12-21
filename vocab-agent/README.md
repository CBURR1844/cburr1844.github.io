# vocab-agent (Visual Design Vocabulary CLI)

Optional zero-dependency Python CLI for validating and proposing new visual-design descriptor entries stored in `../vocab/`.

## Why this exists
Paste a vague visual description (for example: `"90s rustic matted color, semi-high-definition gradient lines like a cartoon"`). Get back the exact visual term (`Akira-Era Hand-Inked Anime`) and a copy-ready `prompt_phrase` instead of rambling to an AI model.

## Layout
```text
vocab/
  schema.json           Strict JSON Schema (v1.1.0, includes prompt_phrase + swatch)
  index.json            Generated manifest for browser search
  art-styles.json       7 verified illustration, print, and anime terms
  lighting-color.json   7 verified lighting, atmosphere, and palette terms
  motion-camera.json    7 verified timing, focus, and camera movement terms
  ui-layouts.json       7 verified surface, grid, and hierarchy terms

vocab-agent/
  .env.example          Optional provider keys (never commit .env)
  prompts/              Reusable system prompts
  vocab_agent/          store.py, matcher.py, researcher.py, cli.py
  scripts/vocab-agent   Executable wrapper (Python 3.10+ stdlib only)
  workflows/            Copy-ready GitHub Actions validation template
  tests/                Unittest suite (messy phrase matching, drafts, guardrails)
```

## Quickstart
```bash
# Run from the repository root
./vocab-agent/scripts/vocab-agent validate
./vocab-agent/scripts/vocab-agent query "90s rustic matted color cartoon" --dry-run
./vocab-agent/scripts/vocab-agent query "make lighting look real" --dry-run
./vocab-agent/scripts/vocab-agent query "glitch VHS tracking" --dry-run
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s vocab-agent/tests -v
```

## Guardrails
1. Verified entries cannot be overwritten or deleted automatically.
2. Duplicate `id`, `term`, and `aliases` are rejected across all domains.
3. Every `related_terms` ID must exist in `vocab/`.
4. Every entry requires at least one verified `https://` source URL.
5. Changes use branch + PR (`--open-pr`), never direct commits to `main`.
