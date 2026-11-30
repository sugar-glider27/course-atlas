"""Check the reviewed UCSD program snapshot without making network requests."""

import argparse
import json
import re
from datetime import date
from pathlib import Path
from urllib.parse import urlparse


ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data/programs/programs.json"
COURSE_FACTS = ROOT / "data/catalog/generated/catalog-2026-27.json"
COURSE = re.compile(r"[A-Z]{2,8} [1-9]\d{0,2}[A-Z]{0,3}")
RULE_TYPES = {"count", "units", "alternatives", "manual"}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def unique_strings(values, path):
    require(isinstance(values, list), f"{path} must be an array")
    require(all(isinstance(s, str) and s.strip() for s in values), f"{path} contains a blank or non-string item")
    require(len(values) == len(set(values)), f"{path} contains duplicate entries")
    return set(values)


def sources_for(item, source_ids, path):
    own = unique_strings(item["sourceIds"], path + ".sourceIds")
    require(own and own <= source_ids, f"{path} must cite recognized sources")


def validate_rule(rule, source_ids):
    key = rule["id"]
    for field in ["id", "label", "group"]:
        require(isinstance(rule[field], str) and rule[field].strip(), f"{key} needs a {field}")
    candidates = unique_strings(rule["courseIds"], key + ".courseIds")
    require(all(COURSE.fullmatch(c) for c in candidates), f"{key} has a noncanonical course identifier")
    types = rule.keys() & RULE_TYPES
    require(len(types) == 1, f"{key} must have one rule type, found {sorted(types)}")
    (kind,) = types
    if kind in {"count", "units"}:
        value = rule[kind]
        require(type(value) is int and value > 0, f"{key} needs a positive {kind}")
        if "aggregate" in rule:
            require(kind == "units" and not candidates and rule["aggregate"] in {"all", "upper"},
                    f"{key} has an invalid aggregate unit rule")
        else:
            require(candidates, f"{key} needs candidates")
        if kind == "count":
            require(value <= len(candidates), f"{key} asks for more courses than it lists")
    elif kind == "alternatives":
        rows = rule["alternatives"]
        require(isinstance(rows, list) and len(rows) >= 2, f"{key} needs at least two sequences")
        unique_rows = [frozenset(unique_strings(row, key + ".alternatives")) for row in rows]
        require(all(unique_rows) and len(set(unique_rows)) == len(rows), f"{key} repeats a sequence or includes an empty sequence")
        require(set.union(set(), *unique_rows) == candidates, f"{key} candidates and sequence members disagree")
    else:
        require(isinstance(rule["manual"], str) and rule["manual"].strip(), f"{key} needs review instructions")
    if "admission" in rule:
        require(rule["admission"] in {"transfer", "first-year"}, f"{key} has unknown admission scope")
    if "letterGradeOnly" in rule:
        require(type(rule["letterGradeOnly"]) is bool, f"{key} needs a boolean grading restriction")
    if "minimumGrade" in rule:
        require(rule["minimumGrade"] in {"A", "A-", "B+", "B", "B-", "C+", "C", "C-", "D"}, f"{key} has an invalid grade floor")
    sources_for(rule, source_ids, key)
    return candidates


def validate(dataset):
    require(dataset["schemaVersion"] == 1, "Unsupported program dataset schema")
    require(re.fullmatch(r"20\d\d-\d\d", dataset["catalogYear"]), "Invalid catalog year")
    source_ids = set(dataset["sources"])
    for key, source in dataset["sources"].items():
        host = urlparse(source["url"])
        require(host.scheme == "https" and (host.hostname == "ucsd.edu" or (host.hostname or "").endswith(".ucsd.edu")),
                f"{key} must link directly to an official UCSD source")
        date.fromisoformat(source["retrievedAt"])
        require(source["title"] and source["sourceType"], f"Incomplete source metadata for {key}")
    programs = dataset["programs"]
    program_ids = unique_strings([p["id"] for p in programs], "program IDs")
    rules = {r["id"]: r for p in programs for r in p["requirements"]}
    require(len(rules) == sum(len(p["requirements"]) for p in programs), "Duplicate requirement ID")
    candidates = set()
    for p in programs:
        path = p["id"]
        require(p["type"] in {"major", "minor", "college", "university"}, f"Unknown program type for {path}")
        require(p["catalogYear"] == dataset["catalogYear"], f"Catalog-year mismatch in {path}")
        require(p["coverage"] in {"partial", "full"} and p["summary"], f"Missing coverage information for {path}")
        sources_for(p, source_ids, path)
        require(p["requirements"], f"{path} has no requirements")
        for r in p["requirements"]:
            candidates.update(validate_rule(r, source_ids))
    policy = dataset["policies"]
    sources_for(policy, source_ids, "policies")
    seen_pairs = set()
    for pair in policy["incompatiblePairs"]:
        entries = frozenset(unique_strings(pair, "incompatiblePairs"))
        require(len(entries) == 2 and entries <= program_ids and entries not in seen_pairs, "Invalid incompatible program pair")
        seen_pairs.add(entries)

    # Regression checks against the reviewed 2026–27 sources. Re-review with any edition change.
    if dataset["catalogYear"] == "2026-27":
        require({"data-science", "computer-science-minor"} in seen_pairs, "Missing DSC/CS minor restriction")
        require(policy["doubleMajorUniqueUpperUnits"] == 40 and policy["majorMinorMaxSharedUpperUnits"] == 8
                and policy["majorMinorMaxSharedUpperCourses"] == 2, "Review upper-division overlap thresholds")
        require(policy["majorMinorLimitScope"] == "per-minor-across-all-majors" and policy["tripleUse"] == "requires-review",
                "Review Registrar guidance for double majors with a minor")
        require(rules["data-science-inference"]["courseIds"] == ["MATH 189"], "Fall interim curriculum mixed into the frozen DSC rules")
        require(rules["seventh-transfer"]["admission"] == "transfer" and "manual" in rules["seventh-transfer"],
                "Transfer agreement needs individual review")
        require(all(rules["seventh-" + area].get("admission") == "first-year"
                    and rules["seventh-" + area].get("count") == 2
                    for area in ["arts", "humanities", "natural", "quantitative", "social"]),
                "Review Seventh first-year Alternatives groups")
    return candidates


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset", type=Path, default=DATA)
    parser.add_argument("--catalog", type=Path, default=COURSE_FACTS,
                        help="Catalog facts array, or a published JSON object containing a courses array")
    parser.add_argument("--show-unresolved", action="store_true",
                        help="List every referenced course outside the selected catalog")
    args = parser.parse_args()
    try:
        dataset = json.loads(args.dataset.read_text())
        candidates = validate(dataset)
        catalog = json.loads(args.catalog.read_text())
        rows = catalog["courses"] if isinstance(catalog, dict) else catalog
        captured = {c["id"] for c in rows}
        missing = sorted(candidates - captured)
    except (ValueError, OSError, KeyError, TypeError) as error:
        parser.exit(1, f"Program validation failed: {error}\n")
    print(f"Validated {len(dataset['programs'])} programs and {sum(len(p['requirements']) for p in dataset['programs'])} requirement groups.")
    print(f"{len(candidates & captured)} referenced courses appear in the selected catalog. {len(missing)} remain outside its coverage.")
    if args.show_unresolved:
        print("\n".join(missing))


if __name__ == "__main__":
    main()
