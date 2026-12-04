"""A rebuild on a later day must be identical unless the data changed (CI compares the files exactly)."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
from build_data import keep_build_date  # noqa: E402


def dataset(built, courses):
    return {"metadata.json": {"builtAt": built, "count": len(courses)}, "catalog.json": {"courses": courses}}


class BuildDateTest(unittest.TestCase):
    def test_keeps_the_date_when_nothing_changed(self):
        files = dataset("2026-12-03", ["A 1"])
        keep_build_date(files, dataset("2026-11-30", ["A 1"]))
        self.assertEqual(files, dataset("2026-11-30", ["A 1"]))

    def test_uses_the_new_date_when_any_file_changed(self):
        files = dataset("2026-12-03", ["A 2"])
        keep_build_date(files, dataset("2026-11-30", ["A 1"]))
        self.assertEqual(files["metadata.json"]["builtAt"], "2026-12-03")

    def test_first_build_has_nothing_to_keep(self):
        files = dataset("2026-12-03", ["A 1"])
        keep_build_date(files, {})
        self.assertEqual(files["metadata.json"]["builtAt"], "2026-12-03")


if __name__ == "__main__":
    unittest.main()
