"""Extract factual identifiers and source fingerprints from locally saved catalog pages."""
import argparse
import hashlib
import json
import re
from datetime import date
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "data/catalog"
YEAR = "2026-27"
CATALOG = f"https://catalog.ucsd.edu/archive/{YEAR}/courses"
SOURCE_PAGES = {"BILD": "BIOL"}
HEADING = re.compile(
    r"^([A-Z]+) (\d+[A-Z]*)(/R)?\. (.+?) \((\d+)(?:[–-](\d+))?\)(?: Tag:.*)?$"
)


class CatalogPage(HTMLParser):
    """Course paragraphs can contain styled text and span multiple paragraphs."""

    def __init__(self):
        super().__init__()
        self.courses = {}
        self.course = None
        self.tag = None
        self.attrs = {}
        self.parts = []
        self.anchor = None

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "a" and "anchor" in attrs.get("class", "").split():
            self.anchor = attrs.get("id") or attrs.get("name")
        if tag in ("p", "h2", "h3", "h4"):
            self.tag, self.attrs, self.parts = tag, attrs, []

    def handle_data(self, text):
        if self.tag:
            self.parts.append(text)

    def handle_endtag(self, tag):
        if tag != self.tag:
            return
        text = " ".join("".join(self.parts).split())
        classes = self.attrs.get("class", "").split()
        self.tag = None
        if tag.startswith("h"):
            self.course = None
        elif "course-name" in classes:
            self.course = None
            if match := HEADING.fullmatch(text):
                dept, number, remote, title, low, high = match.groups()
                units = {"min": int(low), "max": int(high)} if high else int(low)
                entry = {"title": title, "units": units, "anchor": self.anchor, "body": []}
                self.course = entry
                for suffix in (["", "R"] if remote else [""]):
                    key = f"{dept} {number}{suffix}"
                    if key in self.courses:
                        raise ValueError(f"Duplicate source heading {key}")
                    self.courses[key] = entry
            self.anchor = None
        elif self.course and text and "anchor-parent" not in classes:
            self.course["body"].append(text)


def collect(directory, fetched):
    date.fromisoformat(fetched)
    result = []
    selection = json.loads((ROOT / "selection.json").read_text())
    for dept, numbers in selection.items():
        source = SOURCE_PAGES.get(dept, dept)
        html = (directory / f"{source}.html").read_text()
        if not re.search(r"2026(?:–|&#8211;|-)27", html):
            raise ValueError(f"Missing expected catalog year in {source}")
        page = CatalogPage()
        page.feed(html)
        for number in numbers.split():
            course_id = f"{dept} {number}"
            entry = page.courses.get(course_id)
            if not entry or not entry["body"]:
                raise ValueError(f"Missing course or description for {course_id}")
            fingerprint = hashlib.sha256(" ".join(entry["body"]).encode()).hexdigest()
            url = f"{CATALOG}/{source}.html"
            if entry["anchor"]:
                url += "#" + entry["anchor"]
            result.append({
                "id": course_id, "title": entry["title"], "units": entry["units"],
                "fingerprint": fingerprint, "url": url, "retrievedAt": fetched,
            })
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source_directory", type=Path)
    parser.add_argument("--retrieved-at", required=True, help="Local retrieval date in YYYY-MM-DD")
    parser.add_argument("--out", required=True, type=Path, help="Candidate snapshot path")
    args = parser.parse_args()
    records = collect(args.source_directory, args.retrieved_at)
    candidate = json.dumps(records, ensure_ascii=False, indent=2) + "\n"
    tmp = args.out.with_suffix(".tmp")
    tmp.write_text(candidate)
    tmp.replace(args.out)
    print(f"Extracted {len(records)} selected entries.")
