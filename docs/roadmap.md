# CourseAtlas implementation roadmap

## Source feasibility, November 29, 2026

UC San Diego publishes an annual catalog of record and interim revisions. The initial dataset targets the 2026–27 catalog of record. Course identity, units, level and titles are available in departmental HTML. Suffixes, variable units, combined listings, partial credit and prerequisites expressed in prose need review. Keep each course's source, collection date and verification state. Treat unparsed alternatives, standing, exams and permission as unresolved conditions. [Catalog archive](https://catalog.ucsd.edu/archive/index.html) · [Course catalog](https://catalog.ucsd.edu/archive/2026-27/courses/DSC.html)

Departmental offerings have separate update cycles. Mathematics publishes year-specific tables, DSC publishes a department schedule, and CSE uses an embedded schedule. Collect only verified positive entries with provenance. A blank term has unknown availability. No live WebReg integration. [Mathematics offerings](https://math.ucsd.edu/students/planned-course-offerings?year=2026-2027) · [DSC offerings](https://datascience.ucsd.edu/current-students/course-offerings/) · [CSE offerings](https://cse.ucsd.edu/undergraduate/tentative-course-offerings)

Academic rules depend on catalog year, entry pathway, course grade, unit restrictions, unique coursework and approved petitions. Data Science expressly excludes a Computer Science minor. Seventh College distinguishes first-year and transfer requirements. Approval and transfer articulation must remain visible review items. [DSC curriculum](https://catalog.ucsd.edu/curric/DSC-ug.html) · [Seventh College](https://seventh.ucsd.edu/academics/degree-requirements/index.html) · [Senate Regulation 635](https://senate.ucsd.edu/Operating-Procedures/Senate-Manual/Regulations/635)

## Data and application structure

- Versioned public JSON carries course identities, source-backed prerequisite trees, offerings keyed by course and term, program requirement groups and combination policies. Offline Python scripts rebuild and validate the published data. A failed update must preserve the last valid snapshot.
- A separate versioned browser profile stores attempts, earned units, grades, equivalence or waiver decisions, preferences, wishlist and multiple named plans. Each plan contains ordered terms, course placements and hypothetical programs. A plan can never grant actual academic credit.
- Independent TypeScript evaluation functions work on explicit snapshots. Compare academic terms chronologically. Return explanations alongside results. Separate eligibility, offering status, enrollment restrictions and degree applicability.
- Evaluate requirement groups at actual, current and projected horizons. Allocate a course at most once among incompatible slots in one program. Review cross-program overlap separately and describe any unresolved allocation as provisional.
- React, TypeScript and Vite render the interface. Relative asset paths and hash navigation work under a repository prefix. No mandatory server, credentials, API keys or analytics.

## Delivery sequence toward December 9

1. November 29–30 — verify sources, save a reproducible representative snapshot, scaffold the static app, establish schema and test fixtures.
2. December 1–2 — deliver a local profile, synthetic demo, course history, search, wishlist and backup preview.
3. December 3–4 — test prerequisite trees, conditional/projected eligibility, restrictions and explainable next-quarter discovery.
4. December 5–6 — connect the quarter planner to prerequisite ordering, unit totals, requirement options and reviewed degree rules.
5. December 7 — validate multi-program restrictions and Seventh GE lists against official examples. Scope ambiguous rules to manual review.
6. December 8–9 — exercise the end-to-end workflow, verify production paths and accessibility, capture screenshots, document coverage and verify authorized deployment. Prepare submission URLs only after a public repository and deployment exist.

Each stage should end with a tested vertical slice and a real commit. Keep unsupported rule branches visible. Backlog items include full transfer articulation, exhaustive catalog coverage, optimization across all allocations, historical frequency prediction and automatic schedule generation.

## Product decisions

The first interface will support browsing a synthetic academic dashboard and starting an empty personal profile. A declared program and a hypothetical program have separate storage. A student's real records belong only in the browser or in an explicitly exported backup. Significant changes to these choices, catalog coverage, recommendation priorities or allocation policy should be discussed with the project owner.

