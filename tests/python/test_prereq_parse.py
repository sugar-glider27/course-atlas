"""Prerequisite parser tests on real 2026-27 catalog sentences (catalog.ucsd.edu/archive/2026-27/courses/)."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
from prereq_parse import parse  # noqa: E402


def show(e):
    t = e["type"]
    if t == "course":
        return e["courseId"] + (f"[{e['minimumGrade']}]" if "minimumGrade" in e else "") + ("~" if e.get("concurrentAllowed") else "")
    if t in ("all", "any"):
        return "(" + (" & " if t == "all" else " | ").join(show(c) for c in e["children"]) + ")"
    return f"<{t}>"


class PrereqParse(unittest.TestCase):
    def check(self, text, expected, verification):
        expr, status, notes = parse(text)
        self.assertEqual(show(expr), expected, notes)
        self.assertEqual(status, verification, notes)

    def test_none(self):
        self.check("none.", "<none>", "auto-parsed")
        self.check(None, "<none>", "auto-parsed")

    def test_or_list_with_instructor_override(self):  # MATH 142A
        self.check("MATH 31CH or MATH 109. Students who have not completed listed prerequisites may enroll with consent of instructor.",
                   "(MATH 31CH | MATH 109 | <permission>)", "auto-parsed")

    def test_explicit_parentheses_and_remote(self):  # DSC 140A
        self.check("DSC 80/R and (ECE 109 or ECON 120A or MAE 108 or MATH 180A or MATH 183 or MATH 186). Restricted to students with upper-division standing. "
                   "Restricted to students within the DS25 major. All other students will be allowed as space permits.",
                   "(DSC 80 | DSC 80R) & (ECE 109 | ECON 120A | MAE 108 | MATH 180A | MATH 183 | MATH 186))".replace("(DSC", "((DSC", 1), "auto-parsed")

    def test_department_carry_over_and_comma_join(self):  # MATH 109
        self.check("MATH 18 or MATH 20F or MATH 31AH, and MATH 20C. Students who have not completed listed prerequisites may enroll with consent of instructor.",
                   "(((MATH 18 | MATH 20F | MATH 31AH) & MATH 20C) | <permission>)", "auto-parsed")
        self.check("MATH 18 or 31AH.", "(MATH 18 | MATH 31AH)", "auto-parsed")

    def test_unparenthesized_mix_is_flagged(self):  # MATH 173A: (A or B) and (C or D) is never "all four"
        self.check("MATH 20C or MATH 31BH and MATH 18 or 31AH. Students who have not completed listed prerequisites may enroll with consent of instructor.",
                   "(((MATH 20C | MATH 31BH) & (MATH 18 | MATH 31AH)) | <permission>)", "needs-review")

    def test_restriction_after_semicolon(self):  # CSE 100
        self.check("CSE 21 or MATH 154 or MATH 158 or MATH 184 or MATH 188 and CSE 12 and CSE 15L or CSE 29 or ECE 15; restricted to undergraduates. "
                   "Graduate students will be allowed as space permits.",
                   "((CSE 21 | MATH 154 | MATH 158 | MATH 184 | MATH 188) & CSE 12 & (CSE 15L | CSE 29 | ECE 15))", "needs-review")

    def test_three_groups(self):  # DSC 148
        self.check("(DSC 40B or CSE 12) and (DSC 80 or CSE 15L or CSE 29) and (MATH 180A or CSE 103).",
                   "((DSC 40B | CSE 12) & (DSC 80 | CSE 15L | CSE 29) & (MATH 180A | CSE 103))", "auto-parsed")

    def test_standing_and_permission(self):
        self.check("graduate standing or consent of instructor.", "(<standing> | <permission>)", "auto-parsed")

    def test_sequence_hyphen(self):
        self.check("MATH 140A-B or consent of instructor.", "((MATH 140A & MATH 140B) | <permission>)", "auto-parsed")

    def test_minimum_grade_is_flagged(self):
        self.check("MATH 20A with a grade of C– or better.", "MATH 20A[C-]", "needs-review")

    def test_unknown_text_is_kept(self):
        expr, status, notes = parse("AP Calculus BC score of 5.")
        self.assertEqual(expr["type"], "exam")
        expr, status, notes = parse("MATH 20C and knowledge of programming.")
        self.assertEqual(status, "needs-review")
        self.assertIn("<unknown>", show(expr))

    def test_restrictive_phrases_and_slash_shorthand(self):  # SYN 100
        self.check("restricted to Seventh College students only, upper-division standing, completion of SYN 1/1R and SYN 2/2R, "
                   "must be taken for a letter grade to count toward Seventh College general-education requirements.",
                   "(<standing> & (SYN 1 | SYN 1R) & (SYN 2 | SYN 2R))", "needs-review")

    def test_blanket_grade_and_skipped_sentences(self):  # CSE 20, CSE 158
        expr, status, _ = parse("Seventh College students only, completion of UC Entry Level Writing requirement, must be taken for a letter grade "
                                "to count toward Seventh College general-education requirements. Duplicate credit with SYN 1R.")  # SYN 1
        self.assertEqual((show(expr), status), ("<unknown>", "needs-review"))  # writing requirement is a real, unverifiable condition
        expr, status, _ = parse("Restricted to students within the DS25 major.")
        self.assertEqual((show(expr), status), ("<none>", "needs-review"))  # never assert "no prerequisites" from restriction-only text
        self.check("CSE 11 or CSE 8A. Prerequisite courses must have been completed with a grade of C– or better; restricted to undergraduates.",
                   "(CSE 11[C-] | CSE 8A[C-])", "needs-review")
        expr, _, _ = parse("CSE 12. May be coscheduled with CSE 258. Students may not receive credit for CSE 158 and CSE 158R or DSC 148.")
        self.assertEqual(show(expr), "CSE 12")

    def test_placement_exam_route(self):  # MATH 18
        expr, status, _ = parse("Math Placement Exam qualifying score, or AP Calculus AB score of 3 (or equivalent AB subscore on BC exam), or MATH 4C, "
                                "or MATH 10A, or MATH 20A. Students who have not completed listed prerequisites may enroll with consent of instructor.")
        self.assertEqual(status, "needs-review")
        self.assertIn("MATH 20A", show(expr))


if __name__ == "__main__":
    unittest.main()
