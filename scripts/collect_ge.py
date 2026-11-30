"""Extract Seventh College first-year GE course lists from the cached college page.

Input: data/raw/ge-seventh-first-year.html. Output: data/ge/generated/seventh-first-year.json, with
one entry per page section ("drawer"): its heading, the subject groups and every listed course
code, plus annotations such as "(also DEI)" and any prose line that is not a course. Prose lines
often carry rules ("any upper-division language course"). They are kept verbatim for manual
encoding, never silently interpreted.
"""
import html as htmllib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data/raw/ge-seventh-first-year.html"
OUT = ROOT / "data/ge/generated/seventh-first-year.json"
LINE = re.compile(r"^\*?([A-Z]{2,5})\s*-\s*0*(\d{1,3}[A-Z]{0,3})\s*(?:-|–|—)\s*(.+)$")
# "POLI-011 or -011D - Title": either listing counts.
ALTERNATE = re.compile(r"^\*?([A-Z]{2,5})-0*(\d{1,3}[A-Z]{0,3}) or -0*(\d{1,3}[A-Z]{0,3})\s*-\s*(.+)$")
# "LIAB-001C+001CX - Title": both courses together count as one approved choice.
BUNDLE = re.compile(r"^\*?([A-Z]{2,5})-0*(\d{1,3}[A-Z]{0,3})\+0*(\d{1,3}[A-Z]{0,3})\s*-\s*(.+)$")


def text_lines(fragment: str) -> list[str]:
    fragment = re.sub(r"<br\s*/?>|</p>|</li>|</h\d>", "\n", fragment, flags=re.I)
    fragment = re.sub(r"<strong>(.*?)</strong>", lambda m: "\n## " + m[1] + "\n", fragment, flags=re.S | re.I)
    text = htmllib.unescape(re.sub(r"<[^>]+>", "", fragment)).replace("\xa0", " ")
    return [" ".join(x.split()) for x in text.split("\n") if x.strip()]


def collect(page: str, retrieved: str, url: str) -> dict:
    parts = re.split(r'<h2>\s*<a href="#">(.*?)</a>\s*</h2>', page, flags=re.S)
    sections = []
    for heading, body in zip(parts[1::2], parts[2::2]):
        body = body.split('<div class="drawer', 1)[0]  # stop at the next drawer
        heading = " ".join(htmllib.unescape(re.sub(r"<[^>]+>", "", heading)).split())
        group = None
        courses, notes = [], []
        for line in text_lines(body):
            if line.startswith("## "):
                group = line[3:].strip(" :") or group
                continue
            if m := BUNDLE.match(line):
                courses.append({"id": f"{m[1]} {m[2]}", "bundleWith": [f"{m[1]} {m[3]}"], "listedAs": line.split(" - ")[0],
                                "title": m[4].strip(), "group": group, "annotations": []})
            elif m := ALTERNATE.match(line):
                for number in (m[2], m[3]):
                    courses.append({"id": f"{m[1]} {number}", "listedAs": line.split(" - ")[0], "title": m[4].strip(),
                                    "group": group, "annotations": re.findall(r"\((also [^)]+)\)", m[4])})
            elif m := LINE.match(line):
                title = m[3].strip()
                tags = re.findall(r"\((also [^)]+)\)", title)
                courses.append({"id": f"{m[1]} {m[2]}", "listedAs": line.split(" - ")[0].strip(),
                                "title": re.sub(r"\s*\(also [^)]+\)", "", title).strip(),
                                "group": group, "annotations": tags})
            else:
                notes.append({"group": group, "text": line})
        if courses or notes:
            sections.append({"heading": heading, "courses": courses, "notes": notes})
    return {"schemaVersion": 1, "college": "seventh", "pathway": "first-year",
            "source": {"url": url, "sourceType": "college", "retrievedAt": retrieved}, "sections": sections}


def main():
    manifest = json.loads((ROOT / "data/raw/manifest.json").read_text())["ge-seventh-first-year"]
    data = collect(RAW.read_text(), manifest["retrievedAt"], manifest["url"])
    count = sum(len(s["courses"]) for s in data["sections"])
    if count < 400:
        sys.exit(f"Refusing to write: only {count} course lines found")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    tmp = OUT.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n")
    tmp.replace(OUT)
    for s in data["sections"]:
        print(f"{len(s['courses']):4d} courses, {len(s['notes']):2d} notes  {s['heading']}")


if __name__ == "__main__":
    main()
