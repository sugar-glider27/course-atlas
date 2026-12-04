"""Merge generated data with reviewed overrides, validate it, and publish public/data/v1/.

Inputs (all committed):
  data/catalog/generated/catalog-2026-27.json   every catalog course (collect_catalog.py)
  data/catalog/overrides/reviews.json          reviewed prerequisite trees, summaries and tags
  data/catalog/overrides/department-courses.json  reviewed department entries for courses not in the catalog
  data/offerings/generated/offerings.json      department offerings (collect_offerings.py)
  data/ge/generated/seventh-first-year.json    Seventh College GE lists (collect_ge.py)
  data/programs/programs.json                  hand-encoded program rules

Outputs, written to a temporary directory and swapped into place only after validation passes:
  public/data/v1/catalog.json    published courses with structured prerequisites
  public/data/v1/offerings.json
  public/data/v1/ge.json
  public/data/v1/programs.json
  public/data/v1/metadata.json   coverage, counts by verification status, sources
  data/reports/review-queue.json courses needing review and parser/review disagreements (committed,
                                 not published)

Selection: MATH, DSC and CSE courses in full, plus every course referenced by a GE list, a program
rule or an offering, plus the direct prerequisites of those courses. A course that is offered or
required but missing from the catalog is published as a provisional entry with unknown
prerequisites. It is never dropped.
"""
import json
import re
import shutil
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from prereq_parse import parse  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public/data/v1"
REPORTS = ROOT / "data/reports"
CORE = {"MATH", "DSC", "CSE"}
COURSE_ID = re.compile(r"^[A-Z]{2,7} \d{1,3}[A-Z]{0,3}$")
TERM_ID = re.compile(r"^\d{4}-(FA|WI|SP|S1|S2|S3)$")
VERIFICATION = {"verified", "auto-parsed", "needs-review", "unknown"}
NODE_TYPES = {"none", "course", "all", "any", "standing", "permission", "exam", "program", "unknown"}


def load(path: str):
    return json.loads((ROOT / path).read_text())


def normalize_review_node(node: dict) -> dict:
    """Earlier reviews used "text" for unknown and permission nodes; publish the parser's field names."""
    t = node["type"]
    if t in ("all", "any"):
        return {"type": t, "children": [normalize_review_node(c) for c in node["children"]]}
    if t == "unknown":
        return {"type": "unknown", "rawText": node.get("rawText") or node.get("text", "")}
    if t == "permission":
        return {"type": "permission", "description": node.get("description") or node.get("text", "")}
    return dict(node)


def canon(node: dict) -> str:
    t = node["type"]
    if t == "course":
        return node["courseId"]
    if t in ("all", "any"):
        kids = []
        for c in node["children"]:
            k = canon(c)
            kids += k[len(t) + 1:-1].split("|") if k.startswith(t + "(") else [k]
        return f"{t}({'|'.join(sorted(kids))})"
    return f"<{t}>"


def course_refs(node: dict) -> set[str]:
    if node["type"] == "course":
        return {node["courseId"]}
    return set().union(*(course_refs(c) for c in node.get("children", []))) if node.get("children") else set()


def validate_node(node: dict, where: str, errors: list) -> None:
    t = node.get("type")
    if t not in NODE_TYPES:
        errors.append(f"{where}: unknown expression type {t!r}")
        return
    if t in ("all", "any"):
        if not node.get("children"):
            errors.append(f"{where}: empty {t}")
        for c in node.get("children", []):
            validate_node(c, where, errors)
    if t == "course" and not COURSE_ID.match(node.get("courseId", "")):
        errors.append(f"{where}: malformed course reference {node.get('courseId')!r}")


def topic_tagger():
    """Return a function course → topics, from the transparent rules in data/catalog/topic-rules.json."""
    rules = load("data/catalog/topic-rules.json")["topics"]
    compiled = {
        topic: (set(r.get("departments", [])), [re.compile(x, re.I) for x in r.get("title", [])], [re.compile(x, re.I) for x in r.get("exclude", [])])
        for topic, r in rules.items()
    }

    def tag(department: str, title: str | None) -> list[str]:
        title = title or ""
        out = []
        for topic, (depts, include, exclude) in compiled.items():
            if department in depts or (any(p.search(title) for p in include) and not any(p.search(title) for p in exclude)):
                out.append(topic)
        return out
    return tag


RULE_TYPES = {"choose", "units", "sequences", "aggregate", "manual"}


def legacy_to_v2(dataset: dict) -> list[dict]:
    """Convert the earlier flat 2026-27 program rules (schema 1) into schema 2, marked for review."""
    out = []
    for p in dataset["programs"]:
        reqs = []
        for r in p["requirements"]:
            if "manual" in r:
                rule = {"type": "manual", "instructions": r["manual"]}
            elif "alternatives" in r:
                rule = {"type": "sequences", "choose": 1, "options": [{"label": " + ".join(row), "parts": [{"all": row}]} for row in r["alternatives"]]}
            elif "aggregate" in r:
                rule = {"type": "aggregate", "units": r["units"], "from": {"any": True, **({"level": "upper"} if r["aggregate"] == "upper" else {})}}
            elif "units" in r:
                rule = {"type": "units", "units": r["units"], "from": {"courses": r["courseIds"]}}
            else:
                rule = {"type": "choose", "count": r["count"], "from": {"courses": r["courseIds"]}}
            req = {"id": r["id"].removeprefix(p["id"] + "-"), "group": r["group"], "label": r["label"], "text": r["label"], "rule": rule,
                   "sourceIds": r["sourceIds"], "verification": "needs-review"}
            for k in ("admission", "minimumGrade"):
                if k in r:
                    req[k] = r[k]
            if r.get("letterGradeOnly"):
                req["letterGrade"] = True
            reqs.append(req)
        out.append({
            "schemaVersion": 2, "id": p["id"], "name": p.get("name", p["id"]), "type": p["type"], "catalogYear": p["catalogYear"],
            "coverage": p["coverage"], "summary": p["summary"],
            "sources": {k: v for k, v in dataset["sources"].items() if k in {s for r in p["requirements"] for s in r["sourceIds"]} | set(p["sourceIds"])},
            "defaults": {"sourceIds": p["sourceIds"]}, "requirements": reqs,
            "notes": ["Encoded from the 2026-27 catalog by an earlier session; every rule is marked for review."],
            **({"overlap": {"withOtherPrograms": "allowed", "text": "Seventh College GE and university requirements may overlap with majors and minors.", "sourceIds": p["sourceIds"]}}
               if p["type"] in ("college", "university") else {}),
        })
    return out


def load_programs(ge: dict, everything: dict) -> tuple[list[dict], set[str], list[str]]:
    """Load every program (schema 2), resolve GE-list sets, and return programs, referenced IDs and errors."""
    errors: list[str] = []
    programs = legacy_to_v2(load("data/programs/programs.json"))
    for path in sorted((ROOT / "data/programs").glob("[0-9]*/*.json")):
        programs.append(json.loads(path.read_text()))
    sections = {s["heading"]: s for s in ge["sections"]}
    referenced: set[str] = set()
    seen = set()
    for p in programs:
        key = (p["id"], p["catalogYear"])
        if key in seen:
            errors.append(f"duplicate program {key}")
        seen.add(key)
        if p.get("schemaVersion") != 2 or p["type"] not in {"major", "minor", "college", "university"}:
            errors.append(f"{key}: bad schema or type")
        req_ids = [r["id"] for r in p["requirements"]]
        if len(req_ids) != len(set(req_ids)):
            errors.append(f"{key}: duplicate requirement IDs")
        source_ids = set(p["sources"])
        for r in p["requirements"]:
            where = f"{p['id']} {p['catalogYear']} {r['id']}"
            rule = r["rule"]
            if rule["type"] not in RULE_TYPES:
                errors.append(f"{where}: unknown rule type {rule['type']}")
            for sid in r.get("sourceIds", p.get("defaults", {}).get("sourceIds", [])):
                if sid not in source_ids:
                    errors.append(f"{where}: unknown source {sid}")
            sets = []
            if "from" in rule:
                sets.append(rule["from"])
            for o in rule.get("options", []):
                for part in o["parts"]:
                    ids = part.get("all") or part.get("from") or []
                    referenced.update(ids)
                    if "count" in part and part["count"] > len(part["from"]):
                        errors.append(f"{where}: option {o['label']} asks for more courses than it lists")
            for cs in sets:
                if "geSection" in cs:
                    section = sections.get(cs["geSection"])
                    if section is None:
                        errors.append(f"{where}: GE section {cs['geSection']!r} not found")
                        continue
                    ids = [c["id"] for c in section["courses"] if not c.get("bundleWith")]
                    if cs.get("includeRemote"):
                        ids += [i + "R" for i in ids if i + "R" in everything]
                    cs["courses"] = sorted(set(cs.get("courses", []) + ids))
                    cs["bundlesNeedReview"] = [c["listedAs"] for c in section["courses"] if c.get("bundleWith")]
                referenced.update(cs.get("courses", []))
                for lim in cs.get("limits", []):
                    if not (isinstance(lim.get("max"), int) and lim["max"] >= 0 and isinstance(lim.get("courses"), list) and lim["courses"]):
                        errors.append(f"{where}: bad limit {lim}")
                        continue
                    if lim["max"] >= len(lim["courses"]):
                        errors.append(f"{where}: limit allows all {len(lim['courses'])} listed courses, so it limits nothing")
                    # Limits only narrow a set, so their courses are not published on their own account.
                for rg in cs.get("ranges", []):
                    if not (isinstance(rg.get("min"), int) and isinstance(rg.get("max"), int) and rg["min"] <= rg["max"]):
                        errors.append(f"{where}: bad range {rg}")
                        continue
                    # Publish the courses a department range matches, so the app can find and evaluate them.
                    # A wildcard range ("*", e.g. any 195-199 course) would publish hundreds of courses, so it doesn't.
                    if rg.get("dept") != "*":
                        referenced.update(cid for cid, c in everything.items() if c["department"] == rg["dept"]
                                          and (m := re.match(r"\d+", cid.split()[1])) and rg["min"] <= int(m[0]) <= rg["max"])
            if rule["type"] == "choose" and rule.get("from", {}).get("courses") and rule["count"] > len(rule["from"]["courses"]) and not rule["from"].get("ranges"):
                errors.append(f"{where}: asks for more courses than it lists")
    return programs, referenced, errors


def seminar_repeats(course: dict) -> list[str]:
    """First-year seminars (number 87) are one campus-wide program: students may complete up to four, none repeated.
    Only some catalog entries say so (PHYS 87, ASTR 87, SIO 87), so the rule is applied to every first-year seminar."""
    if course["repeatableText"] or course["number"] != "87" or not re.search(r"first-year.*seminar", course["title"], re.I):
        return course["repeatableText"]
    return ["Students may complete up to four first-year seminars, each on a different topic (stated in the PHYS 87, ASTR 87 and SIO 87 catalog entries)."]


def remote_of(cid: str, everything: dict) -> str | None:
    """The original of a remote course. An R suffix alone isn't enough: MUS 132R and MUS 132 are different courses."""
    original = cid[:-1]
    if not cid.endswith("R") or original not in everything:
        return None

    def title(i: str) -> str:
        return re.sub(r"[^a-z0-9]+", " ", (everything[i]["title"] or "").lower()).strip()
    return original if title(cid) and title(cid) == title(original) else None


PREVIOUS = re.compile(r"^previous course or (?P<other>department approval through placement interview|consent of instructor)\.")


def previous_course(cid: str, everything: dict) -> str | None:
    """The course before this one in its lettered sequence: CHIN 100CN -> CHIN 100BN, CHIN 100AN -> CHIN 20CN."""
    dept, number = cid.split()
    m = re.fullmatch(r"(\d+)([A-Z])([A-Z]?)", number)
    if not m:
        return None
    key, stream = (int(m[1]), m[2]), m[3]
    earlier = [((int(x[1]), x[2]), other) for other in everything
               if other.split()[0] == dept and (x := re.fullmatch(r"(\d+)([A-Z])([A-Z]?)", other.split()[1])) and x[3] == stream and (int(x[1]), x[2]) < key]
    return max(earlier)[1] if earlier else None


def parse_course(cid: str, everything: dict) -> tuple[dict, str, list[str]]:
    """Parse a course's prerequisites, resolving "previous course" in language sequences."""
    text = everything[cid]["prerequisiteText"]
    m = PREVIOUS.match(text or "")
    before = previous_course(cid, everything) if m else None
    if not before:
        return parse(text)
    expr = {"type": "any", "children": [{"type": "course", "courseId": before}, {"type": "permission", "description": m["other"]}]}
    return expr, "needs-review", [f'"previous course" is read as {before}']


def build() -> tuple[dict, dict, list[str]]:
    catalog = load("data/catalog/generated/catalog-2026-27.json")
    reviews = load("data/catalog/overrides/reviews.json")
    department_courses = load("data/catalog/overrides/department-courses.json")
    offerings = load("data/offerings/generated/offerings.json")
    ge = load("data/ge/generated/seventh-first-year.json")
    everything = {c["id"]: {**c, "repeatableText": seminar_repeats(c)} for c in catalog["courses"]}
    errors: list[str] = []
    tag = topic_tagger()
    programs, program_refs, program_errors = load_programs(ge, everything)
    errors += program_errors

    # 1. Choose the published course set.
    wanted = {cid for cid, c in everything.items() if c["department"] in CORE}
    ge_ids = {x for s in ge["sections"] for c in s["courses"] for x in [c["id"], *c.get("bundleWith", [])]}
    program_ids = program_refs
    offered_ids = {o["courseId"] for o in offerings["offerings"]}
    wanted |= ge_ids | program_ids | offered_ids
    for entry in department_courses.values():
        wanted |= {x for x in course_refs(entry["prerequisites"]) if x in everything}
    parsed = {}
    for cid in list(wanted):
        if cid in everything:
            parsed[cid] = parse_course(cid, everything)
            wanted |= {x for x in course_refs(parsed[cid][0]) if x in everything}
    for cid in wanted:
        if cid in everything and cid not in parsed:
            parsed[cid] = parse_course(cid, everything)
    for cid in list(wanted):  # keep cross-listed twins together so credit rules can see them
        if cid in everything:
            wanted |= {x for x in everything[cid]["crossListedIds"] if x in everything}
    for cid in wanted:
        if cid in everything and cid not in parsed:
            parsed[cid] = parse_course(cid, everything)

    # 2. Merge reviews and assemble published records.
    queue, disagreements, stale = [], [], []
    published = []
    for cid in sorted(wanted, key=lambda x: (x.split()[0], int(re.match(r"\d+", x.split()[1])[0]), x)):
        c = everything.get(cid)
        if c is None:
            published.append({
                "id": cid, "department": cid.split()[0], "number": cid.split()[1], "title": None, "units": None,
                "level": level(cid.split()[1]), "catalogStatus": "not-in-catalog",
                "prerequisites": {"type": "unknown", "rawText": "This course has no entry in the 2026-27 catalog of record."},
                "prerequisiteVerification": "unknown", "prerequisiteNotes": [], "prerequisiteText": None,
                "crossListedIds": [], "sequenceIds": [], "restrictionText": [], "creditExclusionText": [],
                "repeatableText": [], "tags": [], "topics": [], "tier": "referenced",
                "referencedBy": sorted(k for k, ids in (("ge", ge_ids), ("program", program_ids), ("offering", offered_ids)) if cid in ids),
                "sources": [],
            })
            # Reviewed details from a department page, for courses the catalog doesn't list yet.
            if extra := department_courses.get(cid):
                published[-1].update(
                    title=extra["title"], units=extra["units"], prerequisites=extra["prerequisites"], prerequisiteText=extra["prerequisiteText"],
                    prerequisiteVerification="verified", prerequisiteNotes=extra["notes"], topics=tag(cid.split()[0], extra["title"]),
                    tier="core" if cid.split()[0] in CORE else "referenced", sources=[extra["source"]])
            continue
        expr, status, notes = parsed[cid]
        record = {
            "id": cid, "department": c["department"], "number": c["number"], "title": c["title"], "units": c["units"],
            "level": c["level"], "catalogStatus": "listed", "prerequisites": expr, "prerequisiteVerification": status,
            "prerequisiteNotes": notes, "prerequisiteText": c["prerequisiteText"],
            "crossListedIds": c["crossListedIds"], "sequenceIds": c.get("sequenceIds", []),
            "remoteVariantOf": remote_of(cid, everything),
            "restrictionText": c["restrictionText"], "creditExclusionText": c["creditExclusionText"],
            "repeatableText": c["repeatableText"], "tags": [], "topics": tag(c["department"], c["title"]),
            "tier": "core" if c["department"] in CORE else "referenced",
            "sources": [c["source"]],
        }
        review = reviews.get(cid)
        if review:
            if review["fingerprint"] == c["fingerprint"]:
                reviewed = normalize_review_node(review["prerequisites"])
                if canon(reviewed) != canon(expr):
                    disagreements.append({"id": cid, "parsed": canon(expr), "reviewed": canon(reviewed)})
                record.update(prerequisites=reviewed, prerequisiteVerification=review.get("verification", "needs-review"),
                              summary=review.get("description"), tags=review.get("tags", []),
                              prerequisiteNotes=[n for n in [review.get("ambiguity")] if n] + ["prerequisite tree from a manual review"])
                if review.get("creditExclusions"):
                    record["reviewedCreditExclusions"] = review["creditExclusions"]
            else:
                stale.append(cid)
                record["prerequisiteNotes"] = notes + ["an earlier review no longer matches the catalog text"]
                record["prerequisiteVerification"] = "needs-review"
        if record["prerequisiteVerification"] == "needs-review" and (record["tier"] == "core" or review):
            queue.append({"id": cid, "text": c["prerequisiteText"], "notes": record["prerequisiteNotes"]})
        published.append(record)

    # 3. Validate.
    for cid in department_courses:
        if cid in everything:
            errors.append(f"{cid} is now in the catalog; remove it from department-courses.json")
    ids = [c["id"] for c in published]
    if len(ids) != len(set(ids)):
        errors.append("duplicate published course IDs")
    known = set(ids)
    unresolved: dict[str, list[str]] = {}
    for c in published:
        if not COURSE_ID.match(c["id"]):
            errors.append(f"malformed course ID {c['id']!r}")
        if c["prerequisiteVerification"] not in VERIFICATION:
            errors.append(f"{c['id']}: bad verification {c['prerequisiteVerification']!r}")
        validate_node(c["prerequisites"], c["id"], errors)
        for ref in course_refs(c["prerequisites"]) - known:
            unresolved.setdefault(ref, []).append(c["id"])
    for o in offerings["offerings"]:
        if not TERM_ID.match(o["termId"]):
            errors.append(f"bad term {o['termId']!r} for {o['courseId']}")
        if o["status"] not in {"tentative", "historical", "scheduled", "not-offered", "typical-pattern"}:
            errors.append(f"bad offering status {o['status']!r}")
        if o["courseId"] not in known:
            errors.append(f"offering for unpublished course {o['courseId']}")
    for s in ge["sections"]:
        for g in s["courses"]:
            if g["id"] not in known:
                errors.append(f"GE course {g['id']} missing from the published catalog")

    # 4. Metadata.
    def count(pred):
        return sum(1 for c in published if pred(c))
    terms = sorted({o["termId"] for o in offerings["offerings"]}, key=term_key)
    metadata = {
        "schemaVersion": 1, "builtAt": date.today().isoformat(), "catalogYear": catalog["catalogYear"],
        "coverage": {
            "coreDepartments": sorted(CORE),
            "coreDescription": "Every MATH, DSC and CSE course in the 2026-27 catalog of record.",
            "referencedDescription": "Courses from other departments are included when a GE list, a program rule, an offering or a prerequisite refers to them. Other departments are not fully covered.",
            "courses": len(published),
            "coreCourses": count(lambda c: c["tier"] == "core"),
            "referencedCourses": count(lambda c: c["tier"] == "referenced"),
            "notInCatalog": sorted(c["id"] for c in published if c["catalogStatus"] == "not-in-catalog"),
            "prerequisiteVerification": {v: count(lambda c, v=v: c["prerequisiteVerification"] == v) for v in sorted(VERIFICATION)},
            "unresolvedPrerequisiteReferences": len(unresolved),
            "offeringTerms": terms,
            "offeringSources": offerings["sources"],
            "offeringNotes": "Department plans are tentative. A course without a listing for a term has an unknown offering status. The Mathematics 2027-28 page has no published entries yet.",
            "programs": [{"id": p["id"], "name": p.get("name", p["id"]), "type": p["type"], "catalogYear": p["catalogYear"],
                          "coverage": p["coverage"], "summary": p["summary"]} for p in programs],
            "topicNotes": "Topics come from transparent department and title rules (data/catalog/topic-rules.json). They are hints for matching your interests, not official classifications.",
            "programNotes": "Program rules are encoded by hand from the catalog of record, with the original wording and a source for every requirement. 2024-25 rules were reviewed against the catalog text; 2026-27 rules come from an earlier pass and are marked for review.",
            "ge": {"college": "seventh", "pathway": "first-year", "source": ge["source"]},
        },
    }
    report = {"reviewQueue": queue, "parserReviewDisagreements": disagreements, "staleReviews": stale,
              "unresolvedPrerequisiteReferences": dict(sorted(unresolved.items()))}
    files = {
        "catalog.json": {"schemaVersion": 1, "catalogYear": catalog["catalogYear"], "courses": published},
        "offerings.json": {"schemaVersion": 1, "sources": offerings["sources"], "offerings": offerings["offerings"]},
        "ge.json": ge,
        # Every other undergraduate course: enough to record and plan it. These stay out of the Explorer.
        "names.json": {"schemaVersion": 1, "catalogYear": catalog["catalogYear"], "courses": [
            [cid, c["title"], c["units"], c["level"], bool(c["repeatableText"]), *parse_course(cid, everything)[:2], c["prerequisiteText"], remote_of(cid, everything)]
            for cid, c in sorted(everything.items()) if cid not in known and c["level"] in ("lower", "upper") and COURSE_ID.match(cid)]},
        "programs.json": {"schemaVersion": 2, "programs": programs, "policies": load("data/programs/policies.json")},
        "metadata.json": metadata,
    }
    return files, report, errors


SEASON_ORDER = {"FA": 0, "WI": 1, "SP": 2, "S1": 3, "S2": 4, "S3": 5}


def term_key(term_id: str) -> tuple[int, int]:
    """Chronological order for term IDs: never sort "2027-SP" and "2027-WI" as strings."""
    year, season = term_id.split("-")
    academic_year = int(year) if season == "FA" else int(year) - 1
    return academic_year, SEASON_ORDER[season]


def level(number: str) -> str:
    n = int(re.match(r"\d+", number)[0])
    return "lower" if n < 100 else "upper" if n < 200 else "graduate" if n < 300 else "other"


def keep_build_date(files: dict, published: dict) -> None:
    """Keep the published build date when nothing else changed, so a rebuild on a later day is identical."""
    old = published.get("metadata.json")
    if not old or "builtAt" not in old:
        return
    candidate = {**files, "metadata.json": {**files["metadata.json"], "builtAt": old["builtAt"]}}
    if candidate == published:
        files["metadata.json"]["builtAt"] = old["builtAt"]


def main():
    files, report, errors = build()
    if errors:
        print(f"Validation failed with {len(errors)} errors; public/data/v1 was not changed.")
        print("\n".join(errors[:50]))
        sys.exit(1)
    # Compare as JSON, because that is what gets written (tuples become lists, for example).
    files = json.loads(json.dumps(files))
    keep_build_date(files, {p.name: json.loads(p.read_text()) for p in OUT.glob("*.json")})
    tmp = OUT.with_name(OUT.name + ".tmp")
    shutil.rmtree(tmp, ignore_errors=True)
    tmp.mkdir(parents=True)
    for name, data in files.items():
        (tmp / name).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")
    old = OUT.with_name(OUT.name + ".old")
    shutil.rmtree(old, ignore_errors=True)
    if OUT.exists():
        OUT.rename(old)
    tmp.rename(OUT)
    shutil.rmtree(old, ignore_errors=True)
    REPORTS.mkdir(parents=True, exist_ok=True)
    (REPORTS / "review-queue.json").write_text(json.dumps(report, ensure_ascii=False, indent=1) + "\n")
    cov = files["metadata.json"]["coverage"]
    print(f"Published {cov['courses']} courses ({cov['coreCourses']} core, {cov['referencedCourses']} referenced, "
          f"{len(cov['notInCatalog'])} not in catalog); verification {cov['prerequisiteVerification']}; "
          f"{cov['unresolvedPrerequisiteReferences']} unresolved references; "
          f"{len(report['reviewQueue'])} queued for review; {len(report['parserReviewDisagreements'])} parser/review disagreements.")


if __name__ == "__main__":
    main()
