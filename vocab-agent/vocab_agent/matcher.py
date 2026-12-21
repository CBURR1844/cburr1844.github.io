"""Hybrid exact, alias, token-overlap, and fuzzy matcher with coverage gating."""

from __future__ import annotations

import difflib
import re
from dataclasses import dataclass
from typing import Any

from .store import normalize_key

STOPWORDS = {
    "a", "an", "and", "are", "as", "at", "be", "build", "by", "can", "do",
    "does", "explain", "for", "from", "how", "i", "in", "is", "it", "kind",
    "like", "me", "mean", "meaning", "my", "of", "on", "or", "tell", "that",
    "the", "this", "to", "video", "want", "what", "when", "where", "which",
    "who", "why", "with", "works", "work", "about", "used", "use", "using",
    "into", "their", "them", "they", "your", "yeah", "semi", "style", "look",
}

DOMAIN_KEYWORDS = {
    "art-styles": {
        "anime", "akira", "cartoon", "cel", "comic", "drawing", "illustration",
        "ink", "halftone", "dots", "print", "poster", "riso", "risograph",
        "woodblock", "japanese", "brutalist", "gradient", "lines", "90s", "retro",
    },
    "lighting-color": {
        "light", "lighting", "shadow", "shadows", "glow", "halo", "halation",
        "bloom", "color", "colors", "palette", "matte", "matted", "rustic",
        "dusty", "desaturated", "grade", "grading", "bounce", "rim", "noir",
    },
    "motion-camera": {
        "motion", "move", "moving", "slide", "easing", "spring", "speed",
        "parallax", "scroll", "camera", "zoom", "pan", "panning", "focus",
        "blur", "smear", "frame", "frames", "kinetic", "text", "animation",
    },
    "ui-components": {
        "modal", "dialog", "popup", "drawer", "sheet", "bottom", "popover",
        "dropdown", "command", "palette", "toast", "snackbar", "skeleton",
        "loader", "loading", "empty", "state", "alert", "cmd+k", "menu",
    },
    "ui-craft": {
        "scrim", "affordance", "clickable", "optimistic", "progressive",
        "disclosure", "accordion", "tabular", "jitter", "numbers", "focus",
        "ring", "keyboard", "outline", "fold", "sticky", "header", "contrast",
    },
    "ui-layouts": {
        "ui", "layout", "grid", "card", "cards", "panel", "glass", "frosted",
        "blur", "bento", "swiss", "border", "borders", "hairline", "space",
        "whitespace", "hierarchy", "button", "buttons", "switch", "dashboard",
    },
}


@dataclass
class MatchItem:
    term_id: str
    term: str
    domain: str
    status: str
    score: float
    match_kind: str
    matched_label: str
    rationale: str
    entry: dict[str, Any]

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.term_id,
            "term": self.term,
            "domain": self.domain,
            "status": self.status,
            "score": round(self.score, 3),
            "match_kind": self.match_kind,
            "matched_label": self.matched_label,
            "rationale": self.rationale,
            "definition": self.entry.get("definition", ""),
            "prompt_phrase": self.entry.get("prompt_phrase", ""),
            "examples": self.entry.get("examples", []),
            "sources": self.entry.get("sources", []),
        }


@dataclass
class MatchReport:
    query: str
    domain_hint: str
    concepts: list[str]
    matches: list[MatchItem]
    threshold: float
    covered: bool
    missing_concepts: list[str]

    def to_dict(self) -> dict[str, Any]:
        return {
            "query": self.query,
            "domain_hint": self.domain_hint,
            "concepts": self.concepts,
            "threshold": self.threshold,
            "covered": self.covered,
            "missing_concepts": self.missing_concepts,
            "matches": [m.to_dict() for m in self.matches],
        }


def _tokens(text: str) -> list[str]:
    norm = normalize_key(text)
    return [tok for tok in norm.split() if tok and tok not in STOPWORDS]


def extract_concepts(query: str) -> list[str]:
    """Return normalized key concepts (cleaned phrase plus non-stopword tokens)."""
    norm = normalize_key(query)
    if not norm:
        return []
    toks = _tokens(query)
    concepts: list[str] = []
    cleaned_phrase = " ".join(toks)
    if cleaned_phrase:
        concepts.append(cleaned_phrase)
    for tok in toks:
        if len(tok) >= 2 and tok not in concepts:
            concepts.append(tok)
    return concepts[:6]


def infer_domain(query: str, explicit_domain: str | None = None) -> str:
    if explicit_domain:
        return explicit_domain
    tok_set = set(_tokens(query))
    best_domain = "unknown"
    best_hits = 0
    for domain, keywords in DOMAIN_KEYWORDS.items():
        hits = len(tok_set & keywords)
        if hits > best_hits:
            best_hits = hits
            best_domain = domain
    return best_domain


def _contains_phrase(haystack_norm: str, needle_norm: str) -> bool:
    if not needle_norm or not haystack_norm:
        return False
    pattern = r"(?:^|\s)" + re.escape(needle_norm) + r"(?:$|\s)"
    return re.search(pattern, haystack_norm) is not None


def _score_entry(query_norm: str, query_tokens: set[str], entry: dict[str, Any]) -> MatchItem | None:
    term_raw = str(entry.get("term", ""))
    term_id = str(entry.get("id", ""))
    term_norm = normalize_key(term_raw)
    id_norm = normalize_key(term_id)
    id_slug = normalize_key(term_id.split(".", 1)[-1]) if "." in term_id else id_norm
    aliases = [str(a) for a in entry.get("aliases", []) if isinstance(a, str)]

    best_score = 0.0
    best_kind = ""
    best_label = term_raw
    rationale = ""

    # 1. Exact ID / canonical term / alias checks
    if query_norm == id_norm or query_norm == term_norm or query_norm == id_slug:
        best_score = 1.0
        best_kind = "exact"
        best_label = term_raw
        rationale = f"Exact canonical match on '{term_raw}'."
    else:
        for alias in aliases:
            alias_norm = normalize_key(alias)
            if query_norm == alias_norm:
                best_score = 0.95
                best_kind = "alias"
                best_label = alias
                rationale = f"Exact alias match on '{alias}'."
                break

    # 2. Whole-word phrase containment inside longer free-text queries
    if best_score < 0.90 and _contains_phrase(query_norm, term_norm):
        best_score = 0.90
        best_kind = "exact-phrase"
        best_label = term_raw
        rationale = f"Query names canonical term '{term_raw}'."

    if best_score < 0.88:
        for alias in aliases:
            alias_norm = normalize_key(alias)
            if len(alias_norm) >= 2 and _contains_phrase(query_norm, alias_norm):
                best_score = 0.88
                best_kind = "alias"
                best_label = alias
                rationale = f"Query matches alias '{alias}' for '{term_raw}'."
                break

    # 3. Token overlap + fuzzy similarity (for typos and partial phrasing)
    if best_score < 0.84:
        labels = [(term_raw, term_norm, "term")] + [
            (a, normalize_key(a), "alias") for a in aliases
        ]
        query_compact = " ".join(sorted(query_tokens)) or query_norm
        for raw, norm, source_kind in labels:
            if not norm:
                continue
            label_tokens = set(_tokens(raw))
            overlap_count = len(label_tokens & query_tokens)
            overlap = 0.0
            if label_tokens and query_tokens:
                overlap = overlap_count / max(len(label_tokens), 1)
            ratio = difflib.SequenceMatcher(None, query_norm, norm).ratio()
            compact_ratio = difflib.SequenceMatcher(None, query_compact, norm).ratio()
            best_token_fuzzy = 0.0
            if len(query_tokens) <= 2:
                for qt in query_tokens:
                    if len(qt) < 4:
                        continue
                    for lt in label_tokens:
                        if len(lt) < 4:
                            continue
                        tr = difflib.SequenceMatcher(None, qt, lt).ratio()
                        if tr > best_token_fuzzy:
                            best_token_fuzzy = tr

            fuzzy = max(ratio, compact_ratio, best_token_fuzzy * 0.92)
            score = 0.0
            if overlap >= 1.0 and label_tokens:
                score = 0.88 if source_kind == "alias" else 0.90
            elif overlap_count >= 2 and overlap >= 0.6:
                score = 0.74 + 0.14 * overlap
            elif overlap_count >= 1 and len(query_tokens) <= 2 and overlap >= 0.5:
                score = 0.56 + 0.22 * overlap
            elif overlap_count >= 1 and overlap >= 0.5:
                score = 0.52 + 0.16 * overlap
            elif fuzzy >= 0.78:
                score = min(0.84, fuzzy * 0.88)
            elif fuzzy >= 0.58:
                score = fuzzy * 0.65

            if score > best_score:
                best_score = score
                best_kind = "phrase" if overlap_count >= 2 else ("tokens" if overlap >= 1.0 else "fuzzy")
                best_label = raw
                if overlap > 0:
                    rationale = f"Matches {source_kind} '{raw}' ({overlap_count}/{len(label_tokens)} key words)."
                else:
                    rationale = f"Fuzzy spelling match on {source_kind} '{raw}' ({int(fuzzy * 100)}% similar)."

    min_score = 0.48 if best_kind == "fuzzy" else 0.35
    if best_score < min_score:
        return None

    return MatchItem(
        term_id=term_id,
        term=term_raw,
        domain=str(entry.get("domain", "")),
        status=str(entry.get("status", "draft")),
        score=best_score,
        match_kind=best_kind,
        matched_label=best_label,
        rationale=rationale,
        entry=entry,
    )


def match_query(
    query: str,
    terms: list[dict[str, Any]],
    threshold: float = 0.72,
    top_k: int = 5,
    domain: str | None = None,
) -> MatchReport:
    """Rank vocabulary entries against a free-text query and evaluate coverage."""
    query_norm = normalize_key(query)
    query_tokens = set(_tokens(query))
    concepts = extract_concepts(query)
    domain_hint = infer_domain(query, domain)

    candidates = [t for t in terms if not domain or t.get("domain") == domain]
    scored: list[MatchItem] = []
    for entry in candidates:
        item = _score_entry(query_norm, query_tokens, entry)
        if item is not None:
            scored.append(item)

    scored.sort(key=lambda m: (-m.score, m.term.lower()))
    top_matches = scored[:top_k]
    covered = bool(top_matches and top_matches[0].score >= threshold)
    missing = [] if covered else (concepts[:1] or [query.strip()])

    return MatchReport(
        query=query,
        domain_hint=domain_hint,
        concepts=concepts,
        matches=top_matches,
        threshold=threshold,
        covered=covered,
        missing_concepts=missing,
    )
