"""Download the public UC San Diego pages the pipeline needs into data/raw/ (gitignored).

Politeness: sequential requests, at least one second apart, robots.txt honored, generic user
agent, no authenticated endpoints. A page already cached today is reused unless --refresh is given.
data/raw/manifest.json records each page's URL, retrieval date, HTTP status and SHA-256.
"""
import argparse
import hashlib
import json
import re
import sys
import time
import urllib.error
import urllib.request
import urllib.robotparser
from datetime import date
from pathlib import Path
from urllib.parse import urljoin, urlparse

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data/raw"
SOURCES = ROOT / "data/sources.json"
AGENT = "CourseAtlas-data-collector/0.1 (offline academic planning dataset)"
DELAY = 1.0
_robots: dict[str, urllib.robotparser.RobotFileParser] = {}
_last = 0.0


def allowed(url: str) -> bool:
    origin = "{0.scheme}://{0.netloc}".format(urlparse(url))
    if origin not in _robots:
        parser = urllib.robotparser.RobotFileParser()
        try:
            with urllib.request.urlopen(urllib.request.Request(origin + "/robots.txt", headers={"User-Agent": AGENT}), timeout=30) as r:
                body = r.read().decode("utf-8", "replace")
            # Some UCSD hosts answer robots.txt with an HTML "Page Not Found" page: treat as no rules.
            parser.parse([] if "<html" in body.lower() else body.splitlines())
        except urllib.error.HTTPError:
            parser.parse([])
        _robots[origin] = parser
    return _robots[origin].can_fetch(AGENT, url)


def get(url: str) -> tuple[int, bytes]:
    global _last
    if not allowed(url):
        raise PermissionError(f"robots.txt disallows {url}")
    wait = DELAY - (time.monotonic() - _last)
    if wait > 0:
        time.sleep(wait)
    _last = time.monotonic()
    request = urllib.request.Request(url, headers={"User-Agent": AGENT})
    try:
        with urllib.request.urlopen(request, timeout=60) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as error:
        return error.code, b""


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--refresh", action="store_true", help="Re-download pages already cached today")
    parser.add_argument("--only", help="Regular expression limiting which source keys are fetched")
    args = parser.parse_args()
    today = date.today().isoformat()
    RAW.mkdir(parents=True, exist_ok=True)
    manifest_path = RAW / "manifest.json"
    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
    sources = dict(json.loads(SOURCES.read_text())["sources"])
    failures = []

    def fetch(key: str, url: str, suffix: str = ".html") -> Path | None:
        path = RAW / f"{key}{suffix}"
        entry = manifest.get(key)
        if not args.refresh and entry and entry["retrievedAt"] == today and entry["status"] == 200 and path.exists():
            return path
        status, body = get(url)
        if status != 200 or not body:
            failures.append(f"{key}: HTTP {status}")
            return None
        if b"<title>Page Not Found</title>" in body:  # UCSD sites can serve a not-found page with HTTP 200
            failures.append(f"{key}: not-found page served with HTTP 200")
            return None
        path.write_bytes(body)
        manifest[key] = {"url": url, "retrievedAt": today, "status": status,
                         "sha256": hashlib.sha256(body).hexdigest(), "bytes": len(body)}
        print(f"fetched {key} ({len(body)} bytes)")
        return path

    only = re.compile(args.only) if args.only else None
    for key, source in sources.items():
        if only and not only.search(key) and key != "catalog-index":
            continue
        fetch(key, source["url"])

    index = RAW / "catalog-index.html"
    if index.exists():
        base = sources["catalog-index"]["url"]
        pages = sorted(set(re.findall(r'href="([./]*courses/([A-Z]+)\.html)"', index.read_text())), key=lambda m: m[1])
        for href, dept in pages:
            key = f"catalog-2026-27-{dept}"
            if not only or only.search(key):
                fetch(key, urljoin(base, href))

    cse = RAW / "offerings-cse-page.html"
    if cse.exists() and (not only or only.search("offerings-cse")):
        match = re.search(r'https://docs\.google\.com/spreadsheets/d/e/([\w-]+)/pubhtml\?gid=(\d+)', cse.read_text())
        if match:
            fetch("offerings-cse-sheet", f"https://docs.google.com/spreadsheets/d/e/{match[1]}/pub?gid={match[2]}&single=true&output=csv", ".csv")
        else:
            failures.append("offerings-cse-sheet: embedded sheet not found on the CSE page")

    tmp = manifest_path.with_suffix(".tmp")
    tmp.write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n")
    tmp.replace(manifest_path)
    if failures:
        sys.exit("Some sources failed:\n  " + "\n  ".join(failures))
    print(f"{len(manifest)} sources cached in {RAW.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
