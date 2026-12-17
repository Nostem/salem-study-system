import unittest
from pathlib import Path

from scripts.exam_question_import import collect_question_records, build_supabase_staging_bundle
from scripts.supabase_import_exam import generate_import_sql, generate_sync_snapshot_sql

ROOT = Path(__file__).resolve().parents[1]


class SalemReleaseTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.bundle = build_supabase_staging_bundle(collect_question_records(ROOT, exam_year=2012))
        cls.rows = {row["question_number"]: row for row in cls.bundle["questions"]}

    def test_ro_8_matches_december_2012_exam_page_10(self):
        row = self.rows[8]
        self.assertEqual(row["accepted_answer_labels"], ["B"])
        self.assertEqual(row["yaml_answer_label"], "B")
        self.assertEqual(row["official_answer_label"], "B")
        self.assertIn("✓ B.", row["explanation_text"])
        self.assertIn("✗ D.", row["explanation_text"])
        self.assertEqual([c["label"] for c in self.bundle["choices"]
                          if c["question_slug"] == row["slug"] and c["is_correct"]], ["B"])

    def test_ro_56_retains_historical_key_outside_default_practice(self):
        row = self.rows[56]
        self.assertEqual(row["status"], "outdated")
        self.assertFalse(row["quiz_eligible"])
        self.assertEqual(row["accepted_answer_labels"], ["A"])
        self.assertIn("Historical", row["stem_text"])
        self.assertIn("Rev 28", row["stem_text"])

    def test_legacy_import_does_not_overwrite_explanations_with_null(self):
        legacy = dict(self.bundle, questions=[{k: v for k, v in row.items() if k != "explanation_text"}
                                              for row in self.bundle["questions"]])
        self.assertNotIn("explanation_text = excluded.explanation_text", generate_import_sql(legacy))

    def test_import_and_sync_include_explanation_for_attempt_snapshots(self):
        self.assertIn("✓ A.", self.rows[56].get("explanation_text") or "")
        self.assertIn("q.explanation_text", generate_import_sql(self.bundle))
        self.assertIn("q.explanation_text", generate_sync_snapshot_sql(self.bundle))
