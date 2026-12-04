"""'previous course' in language sequences (catalog.ucsd.edu/courses/CHIN.html and JAPN.html)."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
from build_data import parse_course  # noqa: E402

TEXT = "previous course or department approval through placement interview."
COURSES = {f"CHIN {n}": {"prerequisiteText": TEXT} for n in ["10AN", "10AM", "10BN", "10CN", "20AN", "20AM", "100AN", "160"]}


class PreviousCourseTest(unittest.TestCase):
    def before(self, cid):
        expr = parse_course(cid, COURSES)[0]
        return [c["courseId"] for c in expr.get("children", []) if c["type"] == "course"]

    def test_stays_in_the_same_stream(self):
        self.assertEqual(self.before("CHIN 10BN"), ["CHIN 10AN"])
        self.assertEqual(self.before("CHIN 20AN"), ["CHIN 10CN"])
        self.assertEqual(self.before("CHIN 20AM"), ["CHIN 10AM"])

    def test_first_course_has_no_previous_course(self):
        self.assertEqual(self.before("CHIN 10AN"), [])


if __name__ == "__main__":
    unittest.main()
