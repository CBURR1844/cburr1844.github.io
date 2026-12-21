"""Unit tests for the visual design vocabulary library, messy-phrase matcher, and guardrails."""

from __future__ import annotations

import shutil
import sys
import tempfile
import unittest
from pathlib import Path

sys.dont_write_bytecode = True

AGENT_ROOT = Path(__file__).resolve().parent.parent
SITE_VOCAB = AGENT_ROOT.parent / "vocab"
sys.path.insert(0, str(AGENT_ROOT))

from vocab_agent.matcher import match_query  # noqa: E402
from vocab_agent.researcher import build_draft_entry, propose_pr, research_missing_term  # noqa: E402
from vocab_agent.store import VocabStore  # noqa: E402


class VisualVocabAgentTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = Path(tempfile.mkdtemp(prefix="vocab-test-"))
        self.vocab_dir = self.tmp / "vocab"
        shutil.copytree(SITE_VOCAB, self.vocab_dir)
        self.store = VocabStore(self.vocab_dir)

    def tearDown(self) -> None:
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_starter_visual_vocabulary_passes_validation(self) -> None:
        report = self.store.validate()
        self.assertTrue(report.ok, msg=f"Unexpected errors: {report.errors}")
        self.assertEqual(report.files_checked, 6)
        self.assertEqual(report.terms_checked, 43)

    def test_matches_messy_descriptions_via_aliases(self) -> None:
        anime = match_query(
            "90s rustic matted color, semi-high-definition gradient lines like a cartoon",
            self.store.all_terms(),
            threshold=0.72,
        )
        self.assertTrue(anime.covered)
        self.assertEqual(anime.matches[0].term_id, "art.akira-era-anime")

        gi = match_query("make lighting look real", self.store.all_terms(), threshold=0.72)
        self.assertTrue(gi.covered)
        self.assertEqual(gi.matches[0].term_id, "light.global-illumination")

        glass = match_query("shiny see-through box", self.store.all_terms(), threshold=0.72)
        self.assertTrue(glass.covered)
        self.assertEqual(glass.matches[0].term_id, "ui.glassmorphism")

        toast = match_query("little saved popup", self.store.all_terms(), threshold=0.72)
        self.assertTrue(toast.covered)
        self.assertEqual(toast.matches[0].term_id, "cmp.toast")

        scrim = match_query("dark shade behind text", self.store.all_terms(), threshold=0.72)
        self.assertTrue(scrim.covered)
        self.assertEqual(scrim.matches[0].term_id, "craft.scrim")

    def test_missing_visual_term_triggers_gap_and_valid_draft_dry_run(self) -> None:
        query_report = match_query("glitch VHS tracking lines", self.store.all_terms(), threshold=0.72)
        self.assertFalse(query_report.covered)

        offline = research_missing_term("glitch VHS tracking lines", "art-styles", self.store, allow_network=False)
        self.assertEqual(offline.status, "needs_config")

        before = (self.vocab_dir / "art-styles.json").read_text(encoding="utf-8")
        draft = build_draft_entry(
            term="Chromatic Aberration",
            domain="lighting-color",
            definition="Color fringing along high-contrast edges caused by red, green, and blue channels separating slightly.",
            prompt_phrase="Subtle lens chromatic aberration fringing bright high-contrast edges with faint red and cyan separation.",
            swatch="halation",
            aliases=["RGB split edges", "color fringe glitch"],
            related_terms=["light.halation"],
            examples=["Use subtle chromatic aberration for analog lens imperfections."],
            sources=["https://en.wikipedia.org/wiki/Chromatic_aberration"],
            today="2026-12-20",
        )
        plan = propose_pr(self.store, draft, repo_root=self.tmp, dry_run=True, open_pr=False)
        self.assertEqual(plan["mode"], "dry-run")
        self.assertEqual(plan["status"], "draft")
        self.assertEqual(before, (self.vocab_dir / "art-styles.json").read_text(encoding="utf-8"))

    def test_rejects_duplicate_alias_and_invalid_source(self) -> None:
        dup = build_draft_entry(
            term="90s matte cartoon",
            domain="art-styles",
            definition="Duplicate colliding with an existing alias on art.akira-era-anime.",
            prompt_phrase="Duplicate prompt phrase for validation testing.",
            swatch="akira-anime",
            sources=["https://en.wikipedia.org/wiki/Cel_shading"],
            examples=["Duplicate alias entries must be rejected."],
            today="2026-12-20",
        )
        dup_report = self.store.validate(extra_term=dup)
        self.assertFalse(dup_report.ok)
        self.assertTrue(any("90s matte cartoon" in e for e in dup_report.errors))

        bad_src = build_draft_entry(
            term="Chromatic Split",
            domain="lighting-color",
            definition="Slight RGB lens channel shift around bright outlines.",
            prompt_phrase="Subtle chromatic lens split around bright edges.",
            swatch="halation",
            sources=["http://insecure.example.com/not-https"],
            examples=["Only https sources are allowed."],
            today="2026-12-20",
        )
        src_report = self.store.validate(extra_term=bad_src)
        self.assertFalse(src_report.ok)
        self.assertTrue(any("https://" in e for e in src_report.errors))

    def test_refuses_to_overwrite_verified_term_or_broken_related_term(self) -> None:
        overwrite = build_draft_entry(
            term="Cel Shading",
            domain="art-styles",
            term_id="art.cel-shading",
            definition="Attempted overwrite of a verified entry.",
            prompt_phrase="Attempted overwrite prompt phrase.",
            swatch="cel-shading",
            sources=["https://en.wikipedia.org/wiki/Cel_shading"],
            examples=["Verified entries stay locked without review."],
            today="2026-12-20",
        )
        with self.assertRaises(ValueError):
            self.store.add_draft(overwrite, dry_run=True)

        bad_ref = build_draft_entry(
            term="Film Grain",
            domain="lighting-color",
            definition="Subtle organic analog silver-halide texture across film frames.",
            prompt_phrase="Fine 35mm film grain texture softening digital highlights.",
            swatch="muted-matte",
            related_terms=["art.does-not-exist"],
            sources=["https://en.wikipedia.org/wiki/Film_grain"],
            examples=["Film grain gives digital renders analog warmth."],
            today="2026-12-20",
        )
        ref_report = self.store.validate(extra_term=bad_ref)
        self.assertFalse(ref_report.ok)
        self.assertTrue(any("art.does-not-exist" in e for e in ref_report.errors))


if __name__ == "__main__":
    unittest.main()
