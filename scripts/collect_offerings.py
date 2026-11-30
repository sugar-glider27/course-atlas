"""Extract published course offerings from cached MATH, CSE and DSC department pages.

Output: data/offerings/generated/offerings.json, a list of
{courseId, termId, status, instructors?, topic?, sourceId}.

Status vocabulary (see IMPLEMENTATION_PLAN.md §4.1):
- "tentative": listed in a department's planned or tentative schedule for that term.
- "historical": listed in a department's plan for a term that has already ended. This means
  planned, not confirmed as taught.
Only positive listings are recorded. A course with no record for a term has an *unknown*
offering status, never "not offered". None of these sources says a course will not be offered.
"""
import csv
import html as htmllib
import io
import json
import re
import sys
from datetime import date
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data/raw"
OUT = ROOT / "data/offerings/generated/offerings.json"
SEASONS = {"FALL": "FA", "WINTER": "WI", "SPRING": "SP"}
# The first day of each term is approximated by the start of the month in which classes start.
# This is only used to decide whether a term has ended, so the approximation is harmless.
TERM_END = {"FA": (12, 20), "WI": (3, 25), "SP": (6, 15)}


class Tables(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.tables, self.row, self.cell = [], None, None

    def handle_starttag(self, tag, attrs):
        if tag == "table":
            self.tables.append([])
        elif tag == "tr" and self.tables:
            self.row = []
        elif tag in ("td", "th") and self.row is not None:
            self.cell = []
        elif tag == "br" and self.cell is not None:
            self.cell.append("\n")

    def handle_data(self, data):
        if self.cell is not None:
            self.cell.append(data)

    def handle_endtag(self, tag):
        if tag in ("td", "th") and self.cell is not None:
            self.row.append(" ".join("".join(self.cell).replace("\xa0", " ").split()))
            self.cell = None
        elif tag == "tr" and self.row is not None:
            self.tables[-1].append(self.row)
            self.row = None


def canonical(code: str) -> str | None:
    """'CSE-008A' / 'MATH 20C' / 'DSC-095' → 'CSE 8A' / 'MATH 20C' / 'DSC 95'."""
    m = re.fullmatch(r"([A-Z]{2,5})[\s-]*0*(\d{1,3}[A-Z]{0,3})", code.strip())
    return f"{m[1]} {m[2]}" if m else None


def term_id(season: str, academic_year: int) -> str:
    """academic_year is the starting calendar year: fall 2026 and winter or spring 2027 belong to 2026."""
    return f"{academic_year if season == 'FA' else academic_year + 1}-{season}"


def status_for(term: str, today: date) -> str:
    year, season = int(term[:4]), term[5:]
    month, day = TERM_END[season]
    return "historical" if date(year, month, day) < today else "tentative"


def people(cell: str) -> list[str]:
    names = [n.strip() for n in re.split(r"\n|;", cell) if n.strip()]
    return [n for n in names if not re.fullmatch(r"Staff(?:, Staff)?|TBA|TBD", n, re.I)]


def math_offerings(key: str, academic_year: int, today: date) -> list[dict]:
    parser = Tables()
    parser.feed((RAW / f"{key}.html").read_text())
    found: dict[tuple[str, str], dict] = {}
    for table in parser.tables:
        header = [c.upper() for c in table[0]] if table else []
        if header[:3] != ["COURSE", "COURSE NAME", "LECT"]:
            continue
        seasons = [SEASONS[h] for h in header[3:]]
        course = None
        for row in table[1:]:
            if len(row) == 3 + len(seasons):
                course = canonical(row[0])
                cells = row[3:]
            elif len(row) == 1 + len(seasons) and course:
                cells = row[1:]  # another lecture section of the course above
            else:
                continue
            if not course:
                continue
            for season, cell in zip(seasons, cells):
                if not cell.strip():
                    continue
                term = term_id(season, academic_year)
                record = found.setdefault((course, term), {"courseId": course, "termId": term, "status": status_for(term, today),
                                                          "instructors": [], "sourceId": key})
                record["instructors"] += [n for n in people(cell) if n not in record["instructors"]]
    return list(found.values())


def cse_offerings(today: date) -> list[dict]:
    rows = list(csv.reader(io.StringIO((RAW / "offerings-cse-sheet.csv").read_text())))
    header = rows[0]
    terms = []
    for h in header[2:]:
        m = re.fullmatch(r"(Fall|Winter|Spring) (\d{4})", h.strip())
        if not m:
            raise ValueError(f"Unexpected CSE sheet column {h!r}")
        season = SEASONS[m[1].upper()]
        terms.append(f"{m[2]}-{season}")
    out = []
    for row in rows[1:]:
        course = canonical(row[0]) if row else None
        if not course:
            continue
        for term, cell in zip(terms, row[2:]):
            if cell.strip():
                out.append({"courseId": course, "termId": term, "status": status_for(term, today),
                            "instructors": people(cell.replace(",", ";") if ";" not in cell and cell.count(",") > 1 else cell),
                            "sourceId": "offerings-cse-sheet"})
    return out


def dsc_offerings(today: date) -> list[dict]:
    parser = Tables()
    parser.feed((RAW / "offerings-dsc.html").read_text())
    out = []
    for table in parser.tables:
        if not table or [c.lower() for c in table[0][:3]] != ["course #", "title", "quarter"]:
            continue
        for code, title, quarter, *_ in table[1:]:
            m = re.fullmatch(r"(Fall|Winter|Spring) (\d{4})", quarter.strip())
            course = canonical(re.sub(r"\s*\(.*?\)", "", code))
            if not m or not course:
                continue
            term = f"{m[2]}-{SEASONS[m[1].upper()]}"
            record = {"courseId": course, "termId": term, "status": status_for(term, today), "sourceId": "offerings-dsc"}
            if re.fullmatch(r"DSC (?:19[0-9]|29[0-9])", course):  # topics courses: keep the listed topic
                record["topic"] = title.rstrip("*").strip()
            out.append(record)
    return out


def main():
    today = date.today()
    manifest = json.loads((RAW / "manifest.json").read_text())
    records = []
    for key in sorted(k for k in manifest if k.startswith("offerings-math-")):
        start = int(key.removeprefix("offerings-math-")[:4])
        records += math_offerings(key, start, today)
    records += cse_offerings(today)
    records += dsc_offerings(today)
    counts = {}
    for r in records:
        counts[r["sourceId"]] = counts.get(r["sourceId"], 0) + 1
    if any(counts.get(k, 0) < 20 for k in ["offerings-math-2026-27", "offerings-cse-sheet", "offerings-dsc"]):
        sys.exit(f"Refusing to write: a source produced too few offerings {counts}")
    sources = {k: {"url": manifest[k]["url"], "retrievedAt": manifest[k]["retrievedAt"], "sourceType": "department-offerings"}
               for k in counts}
    if "offerings-cse-sheet" in sources:
        sources["offerings-cse-sheet"]["notes"] = "Published Google Sheet embedded in " + manifest["offerings-cse-page"]["url"]
    records.sort(key=lambda r: (r["courseId"], r["termId"], r.get("topic", "")))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    dump = lambda x: json.dumps(x, ensure_ascii=False, separators=(",", ":"))
    body = ",\n".join(dump(r) for r in records)
    tmp = OUT.with_suffix(".tmp")
    tmp.write_text(f'{{"schemaVersion":1,"generatedAt":"{today.isoformat()}","sources":{dump(sources)},"offerings":[\n{body}\n]}}\n')
    tmp.replace(OUT)
    print(f"{len(records)} offering records: {counts}")


if __name__ == "__main__":
    main()
