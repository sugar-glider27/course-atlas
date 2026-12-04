"""First-year seminars can be taken up to four times (catalog.ucsd.edu/courses/SIO.html#sio87)."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
from build_data import seminar_repeats  # noqa: E402


class SeminarRepeatsTest(unittest.TestCase):
    def test_first_year_seminars_are_repeatable(self):
        for title in ("First-year Seminar", "First-year Student Seminar"):
            self.assertTrue(seminar_repeats({"number": "87", "title": title, "repeatableText": []}))

    def test_other_courses_are_unchanged(self):
        self.assertEqual(seminar_repeats({"number": "20", "title": "First-Year Honors Seminar", "repeatableText": []}), [])
        own = ["May be taken for credit four times."]
        self.assertEqual(seminar_repeats({"number": "87", "title": "First-year Student Seminar", "repeatableText": own}), own)


if __name__ == "__main__":
    unittest.main()
