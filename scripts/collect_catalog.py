"""Extract every course entry from the cached 2026-27 catalog course pages.

Input: data/raw/catalog-2026-27-*.html (see fetch_sources.py).
Output: data/catalog/generated/catalog-2026-27.json, a deterministic list of course facts:
identity, title, units, level, cross-listings, the factual prerequisite sentence and the
credit-exclusion and restriction sentences, plus the source anchor and a SHA-256 fingerprint of
the entry text. The fingerprint uses the same definition as earlier reviews, so a reviewed
override becomes stale when the catalog entry changes.

Full course descriptions are deliberately not stored. The app links to the catalog instead.
"""
import argparse
import hashlib
import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data/raw"
OUT = ROOT / "data/catalog/generated/catalog-2026-27.json"
YEAR = "2026-27"
BASE = f"https://catalog.ucsd.edu/archive/{YEAR}/courses"

SEGMENT = r"(?:[A-Z]{2,7}(?: ?\d{1,3}[A-Z]{0,3}(?: ?-[A-Z]{1,2})*)?|\d{1,3}[A-Z]{0,3}|R)"
CODES = rf"{SEGMENT}(?:/{SEGMENT})*"
UNITS = r"[\d.]+(?:\s*(?:-|to|,|or|, or)\s*[\d.]+)*"
HEADING = re.compile(rf"^(?P<codes>{CODES})\. (?P<title>.+?)(?: \((?P<units>{UNITS})\))?(?: Tags?:.*)?$")
DEPT_NUM = re.compile(r"^([A-Z]{2,7}) ?(\d{1,3})([A-Z]{0,3})((?: ?-[A-Z]{1,2})*)$")
# "Linguistics/French (LIFR) 1D. French Conversation (2.5)" → "LIFR 1D. French Conversation (2.5)"
LANGUAGE_PREFIX = re.compile(r"^[A-Z][A-Za-z ]+/[A-Z][A-Za-z ]+ \(([A-Z]{2,7})\) ")


class Page(HTMLParser):
    """Collect course headings and the paragraphs that follow each heading."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.entries: list[dict] = []
        self.current: dict | None = None
        self.tag = None
        self.classes: list[str] = []
        self.parts: list[str] = []
        self.anchor = None

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "a" and "anchor" in (attrs.get("class") or "").split():
            self.anchor = attrs.get("id") or attrs.get("name")
        if tag in ("p", "h2", "h3", "h4"):
            self.tag, self.classes, self.parts = tag, (attrs.get("class") or "").split(), []

    def handle_data(self, text):
        if self.tag:
            self.parts.append(text)

    def handle_endtag(self, tag):
        if tag != self.tag:
            return
        text = " ".join("".join(self.parts).split())
        self.tag = None
        if tag.startswith("h"):
            self.current = None
        elif "course-name" in self.classes:
            self.current = {"heading": text, "anchor": self.anchor, "body": []}
            self.entries.append(self.current)
            self.anchor = None
        elif self.current is not None and text and "anchor-parent" not in self.classes:
            self.current["body"].append(text)


def number(x: str):
    value = float(x)
    return int(value) if value.is_integer() else value


def parse_units(text: str | None, count: int):
    """Return one unit value per listed course: a number, {min, max[, options]}, or None if unstated."""
    if text is None:
        return [None] * count
    t = text.strip()
    if re.fullmatch(r"[\d.]+(?:-[\d.]+){1,5}", t) and count > 1 and len(t.split("-")) == count:
        return [number(x) for x in t.split("-")]  # sequence "4-4-4" for A-B-C
    if re.fullmatch(r"[\d.]+", t):
        value = number(t)
    elif m := re.fullmatch(r"([\d.]+)\s*(?:-|to)\s*([\d.]+)", t):
        value = {"min": number(m[1]), "max": number(m[2])}
    elif re.fullmatch(r"[\d.]+(?:\s*(?:,|or|, or|-)\s*[\d.]+)+", t):
        options = sorted({number(x) for x in re.findall(r"[\d.]+", t)})
        value = {"min": options[0], "max": options[-1], "options": options}
    else:
        return None
    return [value] * count


def expand_codes(codes: str) -> list[list[str]] | None:
    """Expand a heading code list into groups of canonical IDs, one group per listed segment.

    Handles "DSC 80/R", "AAS/ANSC 185", "BENG 202/CSE 282", "BENG 191/291" and "BGGN 249A-B-C".
    Different groups are cross-listings (or remote twins). IDs inside one group are members of
    a sequence (249A, 249B, 249C), which are distinct courses.
    """
    parsed = []  # (dept or None, number or None, suffix, sequence letters)
    for seg in (x.strip() for x in codes.split("/")):
        if seg == "R":
            parsed.append(("R", None, "", ""))
        elif m := DEPT_NUM.fullmatch(seg):
            parsed.append((m[1], m[2], m[3], m[4].replace(" ", "")))
        elif re.fullmatch(r"[A-Z]{2,7}", seg):
            parsed.append((seg, None, "", ""))
        elif m := re.fullmatch(r"(\d{1,3})([A-Z]{0,3})", seg):
            parsed.append((None, m[1], m[2], ""))
        else:
            return None
    groups: list[list[str]] = []
    last_dept = None
    for i, (dept, num, suffix, seq) in enumerate(parsed):
        if dept == "R":
            if not groups:
                return None
            groups.append([x + "R" for x in groups[-1]])
            continue
        if num is None:  # a bare department shares the number of the next segment that has one
            nxt = next((p for p in parsed[i + 1:] if p[1] is not None), None)
            if nxt is None:
                return None
            num, suffix, seq = nxt[1], nxt[2], nxt[3]
        dept = dept or last_dept
        if dept is None:
            return None
        last_dept = dept
        letters = [suffix] + seq.strip("-").split("-") if seq else [suffix]
        groups.append([f"{dept} {num}{letter}" for letter in letters])
    return groups


def normalize_heading(text: str) -> str:
    t = LANGUAGE_PREFIX.sub(r"\1 ", text.replace("–", "-").replace("—", "-"))
    # Code lists separated by commas or "or" ("POLI 5 or 5R", "ANTH 268, COGR 225A") → slash form.
    head, sep, rest = t.partition(". ")
    if not sep and (m := re.match(r"^([A-Z]{2,7} ?\d[^.:]*?)(?:[.:] ?| (?=[A-Z][a-z]))(.*)$", t)):
        head, rest = m[1], m[2]  # missing or unusual separator: "PSYC 221.Sensation", "GPCO 468: Title"
    if "," in head and len(set(re.findall(r"[A-Z]{2,7}", head))) == 1:
        # A one-department comma list ("LISP 5A, 5B, 5C") is a set of distinct courses, not a
        # cross-listing. Mark it so collect() keeps every ID in one sequence group.
        head = "~" + re.sub(r"\s*,\s*", "/", head)
    head = re.sub(r"\s*(?:,|\bor\b)\s*", "/", head)
    head = re.sub(r"(\d) ([A-Z](?:-[A-Z])+)$", r"\1\2", head)  # "EDS 129 A-B-C" → "EDS 129A-B-C"
    return f"{head}. {rest}"


def level(number: str) -> str:
    n = int(re.match(r"\d+", number)[0])
    return "lower" if n < 100 else "upper" if n < 200 else "graduate" if n < 300 else "other"


def sentences(text: str, pattern: str) -> list[str]:
    return [s.strip() for s in re.split(r"(?<=[.;])\s+(?=[A-Z])", text) if re.search(pattern, s, re.I)]


def collect(raw: Path, manifest: dict) -> tuple[list[dict], list[dict]]:
    courses: dict[str, dict] = {}
    problems: list[dict] = []
    for path in sorted(raw.glob(f"catalog-{YEAR}-*.html")):
        page_dept = path.stem.removeprefix(f"catalog-{YEAR}-")
        html = path.read_text()
        if not re.search(r"2026(?:–|&#8211;|-)27", html):
            raise ValueError(f"{path.name} does not mention the expected catalog year")
        page = Page()
        page.feed(html)
        retrieved = manifest[path.stem]["retrievedAt"]
        for entry in page.entries:
            normalized = normalize_heading(entry["heading"])
            match = HEADING.fullmatch(normalized.lstrip("~"))
            groups = expand_codes(match["codes"]) if match else None
            if groups and normalized.startswith("~"):
                groups = [[x for g in groups for x in g]]
            ids = [x for g in groups for x in g] if groups else None
            units = parse_units(match["units"], len(ids)) if ids else None
            if match and match["units"] is None:
                problems.append({"page": page_dept, "heading": entry["heading"], "problem": "units not stated"})
            if not match or not ids or units is None:
                problems.append({"page": page_dept, "heading": entry["heading"], "problem": "unparsed heading"})
                continue
            if not entry["body"]:
                problems.append({"page": page_dept, "heading": entry["heading"], "problem": "no entry text"})
            body = " ".join(entry["body"])
            prereq = re.search(r"Prerequisites?:\s*(.*)$", body)
            prereq_text = prereq[1].strip() if prereq else None
            url = f"{BASE}/{page_dept}.html" + (f"#{entry['anchor']}" if entry["anchor"] else "")
            for course_id, unit in zip(ids, units):
                dept, number = course_id.split(" ")
                group = next(g for g in groups if course_id in g)
                record = {
                    "id": course_id, "department": dept, "number": number,
                    "title": match["title"], "units": unit, "level": level(number),
                    # IDs from other segments of this heading, excluding remote twins (DSC 80 / DSC 80R),
                    # which are separate courses with mutual credit exclusion rather than cross-listings.
                    "crossListedIds": [x for g in groups if g is not group for x in g
                                       if x + "R" != course_id and course_id + "R" != x and g.index(x) == group.index(course_id)],
                    "sequenceIds": [x for x in group if x != course_id],
                    "remoteVariantOf": course_id[:-1] if course_id.endswith("R") and course_id[:-1] in ids else None,
                    "prerequisiteText": prereq_text,
                    "creditExclusionText": sentences(body, r"\bnot receive credit\b|\bcredit (?:will )?not be (?:given|granted)\b"),
                    "restrictionText": sentences(body, r"\brestricted to\b|\bspace permits\b|\bmajors? only\b|\bstanding\b"),
                    "repeatableText": sentences(body, r"\bmay be (?:repeated|taken)\b.*\b(?:times|units|credit)\b"),
                    "source": {"url": url, "sourceType": "catalog", "catalogYear": YEAR, "retrievedAt": retrieved},
                    "fingerprint": hashlib.sha256(body.encode()).hexdigest(),
                }
                previous = courses.get(course_id)
                if previous is not None:  # cross-listings found on any page are merged
                    merged = sorted(set(previous["crossListedIds"]) | set(record["crossListedIds"]))
                    previous["crossListedIds"] = record["crossListedIds"] = merged
                if previous is None:
                    courses[course_id] = record
                elif previous["fingerprint"] != record["fingerprint"] or previous["title"] != record["title"]:
                    # The same ID appears in several places with different text: keep the entry on the
                    # course's own department page, and log the conflict for review.
                    own = record["source"]["url"].split("/")[-1].startswith(dept + ".")
                    if own and not previous["source"]["url"].split("/")[-1].startswith(dept + "."):
                        courses[course_id] = record
                    problems.append({"page": page_dept, "heading": entry["heading"],
                                     "problem": f"{course_id} is listed on several pages with different text; kept its own department's entry"})
    return sorted(courses.values(), key=lambda c: (c["department"], int(re.match(r"\d+", c["number"])[0]), c["number"])), problems


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=OUT)
    parser.add_argument("--max-problems", type=int, default=200, help="Fail if more headings than this cannot be parsed")
    args = parser.parse_args()
    manifest = json.loads((RAW / "manifest.json").read_text())
    courses, problems = collect(RAW, manifest)
    unparsed = [p for p in problems if p["problem"] == "unparsed heading"]
    if len(courses) < 5000 or len(unparsed) > args.max_problems:
        sys.exit(f"Refusing to write: {len(courses)} courses, {len(unparsed)} unparsed headings")
    # One course per line keeps the file compact and its Git diffs readable.
    dump = lambda x: json.dumps(x, ensure_ascii=False, separators=(",", ":"))
    lines = ",\n".join(dump(c) for c in courses)
    notes = ",\n".join(dump(p) for p in problems)
    tmp = args.out.with_suffix(".tmp")
    tmp.write_text(f'{{"schemaVersion":1,"catalogYear":"{YEAR}","courses":[\n{lines}\n],"problems":[\n{notes}\n]}}\n')
    tmp.replace(args.out)
    print(f"{len(courses)} courses; {len(unparsed)} unparsed headings; {len(problems) - len(unparsed)} other notes")


if __name__ == "__main__":
    main()
