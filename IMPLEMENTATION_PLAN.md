# CourseAtlas — Implementation Plan

Status: **milestones 1–6 implemented** · Written 2026-11-29, last updated 2026-11-29 · Deadline 2026-12-09 (late: 12-10)

This plan covers architecture, data collection, milestones and risks. It supersedes `docs/roadmap.md` and
builds on the work already in the repository (see §1). Open decisions are collected in §8.

---

## Where to resume (updated 2026-11-29, end of the first working session)

**State.** Milestones 1–6 are implemented. The branch is `main`, and the owner authorized the first push on
2026-11-30 to `origin` (https://github.com/sugar-glider27/course-atlas). Ask before each later push.
135 Vitest tests and the Python tests pass, and `npm run build` succeeds. Each
milestone's details are under §6 "M… status".

**Next steps, in priority order:**
1. **Owner validation.** Import the owner's real history locally (never commit it). Compare the
   Requirements page with the official degree audit for AM, DS and Seventh. Answer the open questions
   below, then mark confirmed rules `verified`.
2. ~~Hypothetical-program UI (M7)~~ **Done:** "What if" on My Plan adds or removes hypothetical programs for that
   plan (with undo). Requirements and the overlap checks pick them up. Verified: exploring the CS minor flags
   the Data Science incompatibility.
3. ~~Plan comparison (M7)~~ **Done:** My Plan → Compare plans shows every plan side by side: requirement coverage
   per program (including hypothetical ones), units by quarter against the preferred load, problems, offering
   uncertainty, wishlist courses, and a graduation quarter only when a plan covers every requirement and has no
   definite problems. Verified on a duplicated demo plan. *The printable requirement summary (Requirements →
   Print summary) exists, but its paper output has not been checked yet.*
4. **More minors in your interest list.** Owner's priority (2026-11-30): Finance (done), **Business
   Analytics**, Biology, Cognitive Science. The owner asked for Biology first: **done 2026-11-30**
   (`data/programs/2024-25/biology-minor.json`, tests in `tests/data/rules-2024-25.test.ts`). Its
   upper-division rule is `needs-review`: SBS subject codes are read as BIBC/BICD/BIEB/BIMM/BIPN/BISP,
   cross-listings count. The owner approved a generic course-set `limits` feature (2026-11-30): at most
   N courses from a sub-list count (choose, units and aggregate rules), and the result explains any course
   left out. The minor uses it for "one of BISP 193/195/196/197/199". Department ranges now publish their
   courses (build_data.py). Each is encoded from the 2024-25 catalog text exactly as the
   Finance minor was. First confirm that a Business Analytics minor exists in the 2024-25 catalog (the
   earlier survey found the Rady Business minor, RSM-MN-002); if it doesn't, ask the owner which one to use.
4b. **Minor comparison (owner request, 2026-11-30, from the owner's planning spreadsheet).** **Done:** the
   Minors page (`src/pages/Minors.tsx`, engine `src/engine/requirements/minorFit.ts`) ranks every encoded
   minor beside the declared majors by courses still needed (from history, and after the plan), with
   courses already counting, major sharing against the limit and incompatible pairs. Requirement results now
   carry a `coursesNeeded` estimate (units at 4 per course, labeled approximate). The Economics and Business
   Economics minors (2024-25) were encoded for it. **Placeholders and either/or choices (done 2026-11-30):**
   plan `slots` (profile schema 2, migrated from 1). Owner decisions: placeholders are shown on their
   requirement but never counted; each option of a choice is checked and shows the requirements it could
   satisfy, without counting. Not built yet from the spreadsheet: a course-by-program allocation table,
   and wishlist priorities with notes. Accounting and Physics minors are also in the spreadsheet.
5. **Deployment (M8).** The repository exists and `main` is pushed. `.github/workflows/test.yml` (build, Vitest,
   Python tests, published data up to date) and `deploy.yml` (tests, build, GitHub Pages) are written and were
   rehearsed in a clean clone, with the build served under `/course-atlas/`. **Live since 2026-11-30**
   at https://sugar-glider27.github.io/course-atlas/app/ (Test and Deploy both passed; the live app loads
   its data with no errors). Still to check on the owner's Mac: Safari *Add to Dock*. Originally planned: add `.github/workflows/test.yml` and `deploy.yml` (GitHub Pages), verify the deployed `/app/`, the
   manifest, and Safari *Add to Dock* on the owner's Mac.
6. **Documentation page and submission (M8).** The project page is built (2026-11-30): `index.html` with
   `src/docs/`, an original contour-map illustration (inline SVG on theme tokens; the Geisel image is not
   used), and six demo-profile screenshots from `scripts/capture_screenshots.mjs`. Checked in light, dark and
   at 390 px. Next: write `submission.txt` with the real URLs.
7. **Quality pass (M8): done 2026-12-03.** `tests/e2e/acceptance.spec.ts` drives the PROJECT_SPEC §38 workflow in
   the production build, plus keyboard dragging and phone width. Text contrast meets 4.5:1 in both themes
   (`tests/contrast.test.ts`), and the print layout was checked as a PDF. Not checked: a screen reader, and Safari.
   **Fixed (owner approved): false double-major conflict.** The overlap checks now divide shared courses between
   programs (`assignShared` in `overlap.ts`) when that leaves every program just as complete. Requirement rows are
   unchanged. "Conflict" is reported only when provable; otherwise the check says "Needs review".

**Owner requests (2026-12-10), done:** Discover split into Core courses, Electives (with hiding) and Ranking; a
first-visit welcome dialog (demo, upload a backup, or start empty; shown once, never for existing profiles); DSC 152 accepted
for MATH 189 per the HDSI requirements page; first-year seminars repeatable; a "Why I built it" section with redacted
spreadsheet screenshots.

**Owner requests (2026-12-03), done:** no setup dialog (new profiles start with Applied Math + Data Science 2024-25 and
Seventh College, `src/state/newProfile.ts`; no history is preset); the Quarters table; My Plan with one academic year per
row and a Might take list; choosing sequences hides the others from suggestions (`chosenOptions`, profile schema 3, credit is
never withheld); custom credit can be counted as a UCSD course; every undergraduate course can be recorded (`names.json`);
no "Prerequisites are met now" reason and no college entry in Program overlap.

**Owner answers (2026-11-30), now encoded and pinned by tests in `tests/data/rules-2024-25.test.ts`:**
- The audit uses the **2024-25** catalog for both majors (the app's default).
- MATH 31BH = MATH 20C and MATH 31CH = MATH 20E (also stated in the Mathematics catalog). AM's lower division
  accepts mixed regular and honors paths. The owner has transfer (pre-college) credit for MATH 20A-B, which is
  recorded in My Courses as transfer credit for those courses.
- DS Social Sciences domain = (POLI 5, POLI 5D or ECON 5) **and** POLI 30 (POLI 30D also accepted, as the catalog lists it).
- AM: any core course may also count toward a depth sequence (for example MATH 180A, MATH 170A). Confirmed for all core courses.
- A minor may overlap with the majors by at most **two courses in total across both majors** (also the
  Registrar's reading). The policy has `scope: "all-majors"`.
- `public/images/campus-atlas.webp` was not the owner's image. It was never committed and was deleted on
  2026-11-30; the docs page uses an original inline SVG illustration instead.

**No open rule questions remain** from this round.
---

## 0. Guiding strategy: personal first, generic engine

The owner's direction (2026-11-29): optimize the first release for **one real student's situation**, not for
breadth across the university. The engines stay generic, and the data and profile stay separate.

- **Depth over breadth.** Applied Mathematics + Data Science double major, Seventh College GE (first-year
  pathway), university requirements, and minors explored as what-if programs. Course depth: MATH, DSC and CSE
  in full. Other departments only where a requirement or GE list references them.
- **The owner's catalog year matters more than "current".** The rules must match the catalog year the
  owner is actually held to (see D3).
- **Personal features are first-class, not stretch goals:** prerequisite waivers, approved
  equivalencies and substitutions, approved petitions, preferences, the remaining-quarters planner and
  minor exploration.
- **Separation is non-negotiable.** No personal history in code, data or Git. The owner's profile enters
  only through onboarding or a local import (JSON or CSV). A separate **synthetic demo profile** serves the
  instructor and other visitors.
- **Extensibility through data.** Nothing in `src/engine` names a specific program, department or college.
  Adding a program means adding validated JSON plus regression tests, not new engine code. A lint-style
  test enforces this by grepping `src/engine` for program and department literals.
- **Use the owner as the acceptance test.** Before release, the owner's real profile (imported locally,
  never committed) should produce results that match their official degree audit, apart from documented gaps.

---

## 0b. Application experience and distribution (owner direction, 2026-11-29)

CourseAtlas should feel like a **dedicated desktop productivity app**, not a website. It takes
inspiration from Notion, Linear and modern macOS apps without copying them. There is **one codebase**
with two ways to open it:

| Access | Who | How |
|---|---|---|
| Public URL | Instructor and visitors | GitHub Pages `…/course-atlas/app/`. Works in any modern browser with no install. A "Try the demo profile" action is on first launch. |
| Installed Mac app | Owner | Safari → File → **Add to Dock** (macOS Sonoma or later) on the same URL. It opens in its own window with no browser chrome and has its own Dock icon. |

**App shell**
- A persistent, **collapsible sidebar** (Home, Discover, Plan, Requirements, Explorer, My Courses, Wishlist, then Settings at the bottom). The collapsed state is remembered. Keyboard shortcuts: `⌘K` command/search palette, `⌘\` toggles the sidebar, `[` / `]` close and open panels.
- A **spacious main workspace** plus a **contextual right-hand detail panel**. Opening a course from any page (planner, Discover, requirement, Explorer) slides in the same `CourseDetail` panel without leaving the page. Its URL is reflected in the hash (`#/plan?course=MATH%20173A`), so it survives reload and can be linked.
- **Compact course cards** in one component with dense and regular variants, used everywhere.
- **Planning board:** horizontally scrolling quarter columns (dnd-kit), an unscheduled tray, per-column unit totals and warning chips. Mobile and narrow widths fall back to a stacked list with "Move to…" menus.
- **Light and dark modes**, following `prefers-color-scheme` with a manual override. Themes are built only from CSS custom properties, and both pass contrast checks.
- **Automatic local saving** with a quiet "Saved" or "Not saved" indicator in the sidebar footer. If saving fails, a persistent banner appears, never a silent failure.
- A **window-like feel** when installed: `display: standalone`, a title-bar-safe header (`env(titlebar-area-*)` where supported), no long hero layouts inside the app, and no web-page footer.

**Installability (web app manifest, no Electron or Tauri)**
- `app/manifest.webmanifest`: `name`, `short_name`, `start_url: "./"`, `scope: "./"`, `display: "standalone"`, and `theme_color`/`background_color` for each theme. All paths are relative, so the manifest works under `/course-atlas/app/` and on localhost.
- Icons: one master SVG (`assets/icon/atlas.svg`). A script (`scripts/render_icons.mjs`) renders the PNGs with Playwright's bundled Chromium, which is already a dev dependency: 180 px `apple-touch-icon` (Safari and the Dock use this), 192 and 512 px manifest icons, a 512 px maskable icon and a favicon. For the Dock the icon is opaque and full-bleed, and macOS applies its own shape. This needs checking on a real Mac.
- `<meta name="apple-mobile-web-app-title">`, `theme-color` with media queries for light and dark, and `color-scheme`.
- **Offline support is optional (stretch goal).** A small hand-written service worker could cache the app shell and `data/v1/*.json` with versioned cache names. It's deferred, because a stale service worker is a classic source of "my update didn't show up" bugs. It would come only after deployment is stable.

**Docs site and app in one Pages deployment**
- `/course-atlas/` is the **documentation page**: description, motivation, features, a walkthrough with real screenshots, data sources and limitations, a repository link, and a prominent **Launch CourseAtlas** button.
- `/course-atlas/app/` is the application. Vite builds both as a multi-page build from `index.html` (docs) and `app/index.html` (app). Keeping the app under `/app/` gives it a clean manifest scope, so the installed Dock app never wanders into the docs page.

**Storage implications of the two access modes (Safari)**
- A web app added to the Dock gets **its own website data, separate from Safari's**. A profile created in a Safari tab doesn't appear in the Dock app, and the other way round. The owner should use the Dock app as the primary copy and move data between the two with **Export/Import backup**. The app explains this in Settings and on first launch when running standalone (detected with `display-mode: standalone`).
- Safari can evict script-writable storage for sites that haven't been visited for a while (WebKit's 7-day cap), and installed web apps are treated more favorably. Mitigations: call `navigator.storage.persist()` where available, give a gentle reminder to export a backup, and show the date of the last backup in Settings. Browser storage is never described as permanent.

---

## 1. Repository state at project start (historical snapshot, 2026-11-29)

*This describes what an earlier session had left before this plan was written. For the current state, see "Where to resume" above.*

The repository was **not empty**. An earlier agent session (a `refs/codex/turn-diffs` ref is present)
made three commits on `master` between 16:26 and 16:32 today, authored as the configured Git user. It also
left four untracked paths.

| Item | State | Assessment |
|---|---|---|
| `docs/roadmap.md` | committed | Sound summary of source feasibility and a staged delivery plan. Folded into this document. |
| `scripts/catalog_extract.py` | committed | Parses saved catalog HTML into `id, title, units, anchor URL, SHA-256 fingerprint of the entry text`. **Reproduced exactly:** I re-downloaded the 11 archived 2026-27 pages, and all 116 fingerprints match. It does not store description or prerequisite text, which avoids republishing catalog prose. |
| `data/catalog/selection.json` | committed | A hand-picked list of 116 courses across 11 departments. This is not a full department catalog. |
| `data/catalog/generated/facts.json` | committed | The 116 extracted entries. |
| `data/catalog/overrides/reviews.json` | **untracked** | 116 hand-written entries (one per course), each with a summary, tags, a prerequisite tree, restrictions and credit exclusions, keyed to the source fingerprint. **Spot-checked 11 against the raw text:** the trees are faithful, and AND/OR nesting is correct (for example DSC 148 and DSC 140A). Problems: (a) there is no verification status, so ambiguous prose such as CSE 100 ("A or B or C and D and E or F") and MATH 173A was resolved silently; (b) "upper-division standing" and major restrictions are free text, not structured; (c) the provenance is "manual reading", produced in minutes by an agent. Treat these as `needs-review` until the owner or a second pass confirms them. |
| `data/programs/programs.json` | **untracked** | 6 programs and 62 requirement groups (Applied Math BS, Data Science BS, Cognitive Science minor, CS minor, Seventh College, university), plus overlap policy numbers. All are marked `partial`. Several groups are `manual` (AM depth sequences, the 13-course upper-division total, residency). 199 referenced courses fall outside the catalog snapshot. |
| `scripts/program_validate.py` | **untracked** | Structural validator plus regression checks for the 2026-27 rules. It passes. |
| `public/images/campus-atlas.webp` | **untracked** | A 2172×724 image of **unknown provenance**. Never committed; deleted 2026-11-30 at the owner's request. |
| React scaffold | committed | React 19, Vite 8, TS strict, Zod 4, Vitest, Playwright, Lucide, DM Sans and Plex Mono. `base: './'`. A placeholder page. `npm run build` passes. There are no tests, no routing and no dnd-kit yet. |

Toolchain: Node 26.13, npm 11.20, Python 3.13, uv 0.13.6. **`gh` is not installed.** There is no Git remote,
and the branch is `master`.

---

## 2. UCSD source assessment

All fetches were sequential, unauthenticated and low-volume. Raw pages are kept only in a scratch directory.

| Source | Access | Structure | Reliability | Plan |
|---|---|---|---|---|
| Catalog course pages, current and `archive/2026-27/courses/*.html` | 200, static HTML | One `p.course-name` heading (`DEPT NUM. Title (units)`) per course, then body paragraphs. `/R` suffix shorthand. Unit ranges. | Catalog of record. High for identity, title and units. Prerequisites are prose with inconsistent grammar. | Extend the extractor to **whole departments** (MATH, DSC, CSE, plus departments referenced by programs and GE lists). Store the factual prerequisite sentence, then auto-parse it (§4.2). |
| Catalog curriculum pages (`curric/MATH-ug`, `DSC-ug`, `CSE-ug`, `COGS-ug`) | 200, HTML | Narrative prose and lists. Not machine-structured. | Authoritative but complex (depth sequences, petitions, footnotes). | Encode **by hand** into the program data, with source citations per group. No automated parse. |
| Math planned offerings (`?year=2025-2026`, `2026-2027`, `2027-2028`) | 200, HTML | 3 tables (lower, upper, graduate). Columns `COURSE, NAME, LECT, FALL, WINTER, SPRING`, with instructor names per section. | Department-published and tentative. Three academic years are available, which provides history too. | Automated collector producing per-term `tentative` offerings. Past years become `historical`. |
| CSE tentative offerings | Page embeds a **published Google Sheet**. The CSV export works (`pub?output=csv`, 106 rows) | `Course #, Title, Fall 2026, Winter 2027, Spring 2027`, with instructor or blank in each term column. IDs look like `CSE-008A`. | Department-published and tentative. A blank cell means unknown, not "not offered". | Automated collector from the CSV, normalizing `CSE-008A` → `CSE 8A`. |
| DSC course offerings | 200, HTML | **Correction (M1):** a term-by-term table (`Course #, Title, Quarter`, including DSC 190 topic titles for 2026-FA to 2027-SP), plus "typically Winter" notes. | Tentative. | Collected automatically from the table as `tentative`, with topics kept. The "typically" notes may become `typical-pattern` later. |
| Seventh College first-year GE lists | 200, HTML | Area headings ("Arts – 2 courses"), then subject groups, then `DEPT-NUM - Title` lines. **571 distinct course codes.** Some have tags such as "(also DEI)". | Official college list. | Automated collector. This replaces the hand-picked subset in `programs.json` (22 to 39 courses per area) with the full list. |
| Senate Regulations 600 and 635, Registrar overlap page | 200 | Prose. The Registrar page renders its case breakdown ("Double Major, Single Minor"…) in a way that plain HTML text extraction doesn't show. | Authoritative, but needs careful reading. | Hand-encoded policy constants with citations. The prior session already found a **Registrar vs HDSI discrepancy** on minor overlap with two majors. That case stays `requires-review`. |
| Schedule of Classes / WebReg | Public Schedule of Classes is a form app. WebReg needs SSO. | — | — | **Out of scope** for the first release. No `confirmed` offerings unless a public, static source appears. |

Conclusions:
1. Course identity, units and offerings can be collected **automatically and reproducibly**.
2. Prerequisites can be **auto-parsed with a review queue**. Simple patterns parse cleanly. Mixed and/or prose without parentheses, standing, majors, exams and consent need structured nodes or `needs-review`.
3. Degree requirements must be **hand-encoded and reviewed**. That is the slowest, highest-risk work, and it bounds what "supported" can mean by Dec 9.
4. **The Data Science major prohibits the Computer Science minor** (DSC curriculum page; already encoded as an incompatible pair). So the spec's preferred minor cannot be used for the owner's AM + DS combination (see Decision D2).

---

## 3. Architecture

```text
UCSD pages ──(uv run scripts/collect_*.py, ≤1 req/s, raw cache gitignored)──▶ data/raw/ (local only)
   ▼ extract/normalize (deterministic, fingerprinted)
data/<domain>/generated/*.json        (machine output, never hand-edited, committed)
   ▼ merge with
data/<domain>/overrides/*.json        (reviewed corrections: reason, source, fingerprint, reviewer, date)
   ▼ scripts/build_data.py → validate (Python) → atomic swap
public/data/v1/{catalog,offerings,programs,ge,metadata}.json   (published, versioned)
   ▼ fetch(BASE_URL + 'data/v1/…'), Zod-validated at load
Browser: src/models (Zod schemas & types) → src/engine (pure functions) → src/state → React pages
                                   ▲
                       localStorage `courseatlas:v1:profile` (personal, versioned, migrated)
```

- **Frontend only.** React 19 + TS strict + Vite. **Hash routing** through a ~60-line router of our own (or `react-router` `HashRouter` if nested routes grow). **dnd-kit** for the planner. **Zustand** for profile state, with persistence and undo through a small action log. CSS modules or plain well-organized CSS with custom properties, rather than Tailwind (fewer dependencies, easier theming and dark mode). Lucide icons.
- **Engine isolation.** `src/engine/{terms,courses,prerequisites,requirements,allocation,recommendations,planning}`. These are pure functions on immutable snapshots and are unit-tested with synthetic fixtures. Derived results are memoized by snapshot identity. The allocation solver runs in a Web Worker only if profiling shows it is needed.
- **Deployment.** GitHub Actions: `test.yml` (typecheck, Vitest, Python validators) and `deploy.yml` (build, then Pages artifact). It's a Vite multi-page build: the docs page at `/` and the installable app at `/app/` (§0b). I'll set this up as soon as pushing is authorized, to verify the Pages paths early.
- **Adjustments to the existing scaffold (small, explained):** (1) move the app entry from `/index.html` to `/app/index.html` and make `/index.html` the docs page, with `vite.config.ts` gaining `build.rollupOptions.input`; (2) the existing `base: './'` and `public/atlas.svg` stay, and the SVG becomes the master icon; (3) the fonts (DM Sans, IBM Plex Mono) and dependencies stay; (4) `zustand`, `@dnd-kit/core` and `@dnd-kit/sortable` are added when their milestones start. Nothing working is rewritten. The scaffold is a placeholder page, so the move costs minutes.

### Proposed source layout

```text
src/app/ (shell, router, layout)   src/pages/   src/components/{courses,planner,requirements,discovery,common}
src/models/   src/engine/…   src/state/   src/storage/   tests/{engine,storage,data}/   tests/e2e/
scripts/{collect_catalog,collect_offerings,collect_ge,build_data,validate_data,program_validate}.py
data/{catalog,offerings,ge,programs}/{generated,overrides}/   public/data/v1/   examples/ (CSV + demo backup)
docs/ (Pages landing + screenshots)
```

---

## 4. Data models (summary; Zod schemas in `src/models` will be canonical)

### 4.1 Public data
- **Course**: `id` (canonical `DEPT NUM[SUFFIX]`), `department`, `number`, `title`, `units` (`number | {min,max}`), `level` (`lower <100`, `upper 100–199`, `graduate 200+`, `other` for 300/400/500-level professional courses), `prerequisites: Prereq`, `rawPrerequisiteText`, `prerequisiteVerification: verified | auto-parsed | needs-review | unknown`, `restrictions: Restriction[]` (structured kinds: `standing`, `major`, `level`, `priority`, `text`), `creditExclusions`, `equivalentIds`, `crossListedIds`, `repeatable` (`{maxUnits?|maxTimes?}`), `summary?` (hand-written), `tags`, `subjectAreas`, `sources`.
- **Prereq expression**: the spec's union plus `{type:'course', courseId, minimumGrade?, concurrentAllowed?}`, `{type:'standing', minimum}`, `{type:'program', programIds}`, `{type:'exam', examId, description}`, `{type:'permission', description}`, `{type:'unknown', rawText}`. A reference to a course outside the dataset stays a `course` node, and the UI marks it as an *unresolved reference*.
- **Offering**: `{courseId, termId, status: scheduled | tentative | typical-pattern | not-offered | historical, instructors?, sections?, sourceId}`. If there is no record, the status is `unknown`.
- **Term**: `{year, season: FA|WI|SP|S1|S2|S3}`. Ordered by `(academicYear, seasonIndex)`. ID `2027-WI`.
- **Program**: `{id, name, type, catalogYear, coverage: full|partial, requirements: ReqNode[], sources}`. **ReqNode** is a tree: `all`, `course`, `chooseN {n, from: CourseSet}`, `units {units, from}`, `sequence {options: courseId[][]}`, `aggregate {units|courses, level?}`, `manual {instructions}`, `conditional {when: {admission|catalogYear|program}, then, else?}`. **CourseSet** is an explicit list, `{dept, range:[lo,hi], exclude}`, or a union. This generalizes the prior session's flat groups, and `programs.json` migrates mechanically.
- **Policies**: per-combination constraints: `uniqueUpperUnits(majorA, majorB) ≥ 40`, `sharedUpper(minor, majors) ≤ 2 courses / 8 units`, `incompatible(pairs)`, `requiresReview(cases)`. Each has a citation.
- **Coverage metadata**: departments included (full or partial), programs with coverage level, terms with offering data, and counts of courses by verification status.

### 4.2 Prerequisite parsing
A tokenizer and recursive-descent parser over the factual prerequisite sentence:
- Course lists with department carry-over (`MATH 18 or 31AH`), `/R` alternates and parentheses.
- Recognized clauses: "consent of instructor/department" → `permission` OR-alternative; "upper-division standing" → `standing`; "restricted to … major" → restriction; "concurrent enrollment" → `concurrentAllowed`; placement exam / AP → `exam`.
- **Ambiguity rule:** if `and` and `or` mix at the same level without parentheses, the parse is stored with `needs-review`. Any leftover unrecognized text makes the course `needs-review` too, and the leftover text is kept.
- Reviewed overrides (the existing 116 included) replace the auto-parse only while the fingerprint matches.

### 4.3 Personal profile (localStorage, `schemaVersion: 1`)
`{college, admission: first-year|transfer, catalogYear, currentTerm, graduationTerm, declaredPrograms[], attempts[] {id, courseId|custom, termId, status: completed|in-progress|failed|withdrawn, grade?, units?, credit: ucsd|transfer|exam}, exceptions[] {kind, status: approved|hoped, …}, preferences {courses, departments, topics → strong|interested|neutral|low|avoid}, wishlist[], notes, workload {preferredUnits}, plans[] {id, name, terms[], placements[] {courseId, termId, enrollment?}, hypotheticalPrograms[], pinnedAllocations[]}, activePlanId, settings}`.
Attempts are history. Placements are plan-specific. Completing a planned course moves it from placement to attempt in one action.

---

## 5. Engines

- **Prerequisites.** `evaluate(expr, ctx, targetTerm)` returns a three-valued result (`satisfied | unsatisfied | uncertain`), with a *basis* (`completed | in-progress | planned-earlier | same-term | exception`) for each leaf and an explanation tree. The eligibility state is the weakest basis needed: now, then expected, then per plan. Any uncertain leaf on every satisfying path gives `needs-verification`. Grades: a failed attempt doesn't count, and a missing grade against a minimum grade is `uncertain`. Cycle-safe (expressions are trees; graph walks use visited sets). Reverse index: `courseId → dependents`. **Unlocks** come from a before/after eligibility diff, never from edge counting.
- **Requirements.** Each node is evaluated at three horizons (completed; plus in-progress; plus planned), given an allocation. States: completed, in-progress, planned, partial, unsatisfied, needs-verification, exception, unsupported. `manual` nodes are never auto-completed.
- **Allocation.** Each requirement leaf is a slot with capacity (courses or units). Within one program, a course fills at most one slot (unless a rule says otherwise). **Exact branch-and-bound** over the student's candidate courses. A realistic student has about 30–60 courses, but each course has only a few candidate slots, so the search space is small. The search is lexicographic: hard constraints, then mandatory slots, then total satisfied, then preserving completed allocations, then respecting pins, then minimal overlap. Cross-program policies (unique-40, minor-overlap budgets) are checked as constraints in the same search. The result is labeled `verified-feasible`, `verified-infeasible` (search finished), `best-found` (node budget hit) or `needs-review` (an unencoded policy applies, for example a three-way use). Greedy-trap cases are included in the tests.
- **Recommendations.** Hard filters (completed and non-repeatable, explicitly avoided unless revealed, level and graduate gating), then an additive, *itemized* ranking. Each factor contributes a labeled reason (interest, requirement relevance, wishlist, eligibility, offering in the selected term, wishlist courses unlocked, last published offering). The UI shows the reasons, not a raw score. Required courses are never removed for low interest.
- **Planning validation.** Units per term, duplicate non-repeatable placements, prerequisite order, offering status, credit exclusions, workload above preference (labeled personal, not policy) and policy conflicts. Errors are separated from uncertain warnings. Courses are never moved automatically.

---

## 6. Milestones (each ends with tests passing, a working build and commits)

| Dates | Milestone | Deliverables |
|---|---|---|
| **Nov 29–30** | M1 Data and foundation | Reconcile the prior work. `pyproject.toml`. Full-department catalog collector for MATH, DSC and CSE, plus the departments referenced by programs. Prereq parser and review queue (the existing 116 reviews merged, ambiguous ones flagged). Math, CSE and DSC offering collectors. Seventh GE list collector. `build_data.py` → `public/data/v1`. TS models and Zod loaders. Term ordering. Vitest setup. CI workflows written. |
| **Dec 1** | M2 Profile and catalog | App shell (collapsible sidebar, workspace, detail panel, light and dark themes, save indicator), hash routes, manifest and rendered icons, multi-page docs/app build. Zustand store with persistence and migrations. Onboarding (skippable). My Courses (search, bulk paste, CSV import, statuses). Course Explorer with fast indexed search and filters. Course detail panel. Wishlist and preferences. JSON export/import with preview. |
| **Dec 2–3** | M3 Prereqs and discovery | Prerequisite engine with explanations and tests. Eligibility filters. Discover page (Required / Want / Can take) with reasons. Unlocks after current quarter. Offering filters. |
| **Dec 4** | M4 Planner | dnd-kit multi-term planner, move-to menu, unscheduled tray, unit totals, warnings, undo/redo, summer terms. |
| **Dec 5–6** | M5–6 Requirements, multi-program, GE | ReqNode engine. AM and DS requirements migrated and re-reviewed. Allocation solver and overlap policies. Minor. Seventh GE tracking. GE discovery. Overlap view. Requirement → Explorer deep links. Exceptions. |
| **Dec 7** | M7 (subset) | Alternative plans and comparison, what-if program, strategic prerequisites, limited-offering notes, plan CSV export, print stylesheet. |
| **Dec 8** | M8 Polish and ship | Synthetic demo profile, kept in its own storage slot so it never overwrites the user's profile. The demo exercises every essential feature. Accessibility pass in both themes. Add to Dock checked on the owner's Mac. Playwright end-to-end run of the acceptance scenario. README. Pages landing page with real screenshots. Deployment verified. |
| **Dec 9** | Submission | `submission.txt` with real URLs. Buffer for fixes. |

**Cut order if time runs short:** offline service worker, then graph visualization, then plan comparison, then what-if,
then print view. Dark mode is no longer on the cut list, because the owner asked for it. Its cost stays low because
colors come only from theme tokens. Don't cut: correctness labels, the persistence and backup path, the requirement engine for AM and DS.

---

### M1 status (2026-11-29)

Done: the `/app/` multi-page split; a polite cached fetcher (100 sources); a full 2026-27 catalog collector (7,712 courses, 7 headings logged as unparsed); the prerequisite parser (agrees with 97 of 116 manual reviews, and the rest differ only where it is more cautious); offerings for MATH, CSE and DSC (704 records); the Seventh first-year GE lists; `build_data.py` publishing `public/data/v1` (1,403 courses), with `data/reports/review-queue.json`; TS Zod models, term ordering and contract tests.

Carried into M2 and later: the **2024-25 program encoding** (AM, DS, Seventh) and the minors; topic tags; hand rules for the GE list prose ("any upper-division language course", LIHL suffix families, 195–199 high-impact); `render_icons.mjs` and the manifest; owner review of the queue (244 courses, prioritized by the owner's likely courses).

Pipeline commands: `npm run data:fetch`, `npm run data:collect`, `npm run data:build`, `npm run test:py`, `npm test`.

### M2 status (2026-11-29)

Done:
- **App shell:** collapsible sidebar, hash router, light and dark themes resolved before first paint, `⌘\` and `⌘K` shortcuts, and the contextual detail panel.
- **Profile and storage:** a versioned profile with separate demo and personal slots, guarded storage and autosave.
- **Explorer:** search with URL-backed filters.
- **My Courses:** quick add, pasted lists, CSV with preview, and custom or exam credit.
- **Other pages:** Wishlist & interests, Settings (backup export and previewed import, automatic backups, guarded reset), About the data, onboarding, and honest placeholders.
- **Install files:** icons and the manifest.
- **Tests:** 45 Vitest tests.

Checked in the browser: the demo Home, the detail panel, Explorer search and dark mode.

Not yet checked in a browser: the bulk-paste, CSV and backup-import dialogs, personal onboarding end to end, mobile layout, and Add to Dock on a real Mac. They're covered by unit tests at the logic level only.

### M3 status (2026-11-29)

Done:
- **Prerequisite engine:** quarter-relative, three-valued, with an explanation for every condition and the five eligibility states.
- **Unlocks:** a before/after comparison, a cycle-safe missing-prerequisite path, and strategic prerequisites for the wishlist.
- **Topic tags:** from `data/catalog/topic-rules.json`.
- **Discover:** Core courses, Electives and Ranking with itemized reasons.
- **Eligibility in the app:** in the detail panel, as an Explorer filter, and in Home's "available after this quarter".
- **Tests:** 80 Vitest tests, including the spec's prerequisite, unlock and recommendation cases.

Interim decision: Discover's Required list uses a **preliminary** relevance check against the partial 2026-27 rules. Each requirement group is checked separately, with no allocation or overlap rules, and the page labels this. M5 replaces it with the real requirement and allocation engine and the 2024-25 rules.

Checked in the browser: the demo Home, Discover (all three lists), the detail panel's eligibility and unlocks, and Explorer's eligibility filter.

### M4 status (2026-11-29)

Done:
- **Planner board:** dnd-kit with pointer and keyboard dragging, a "Move to" menu, an in-progress column, summer sessions, and quarter clear/remove that sends courses to the tray.
- **Validation:** problems, items to check and notes kept separate; workload is described as a personal preference.
- **Plan tools:** undo/redo, plan switch/rename/duplicate/new/delete, CSV export with formula-injection guard, print styles, and add-to-plan from the course panel.
- **Tests:** 100 Vitest tests.

Fixed along the way: offering terms were sorted as strings in `build_data.py`.

Checked in the browser: drag between quarters, undo, issue messages, and the panel's plan controls.

Not checked in a browser yet: keyboard dragging, the mobile layout and print output.

### M5 status (2026-11-29)

Done:
- **2024-25 rules:** Applied Mathematics, Data Science, Seventh College (first-year) and campus requirements, encoded from the catalog of record with the original wording, sources and verification flags.
- **Schema and data build:** program schema v2, with the earlier 2026-27 rules converted and marked for review.
- **Requirement engine:** three horizons, grade rules, exceptions, and exact within-program allocation with pins and a search budget.
- **Interface:** the Requirements page, "Find courses" links into Explorer, and catalog year chosen per program.
- **Replaced the preliminary check:** Discover, the planner and plan export now use real outstanding requirements.
- **Tests:** 113 Vitest tests.

Open:
- **Cross-program overlap limits:** the double major's 40 unique upper-division units, and major/minor sharing of at most two courses (8 units). These arrive in M6, with the overlap view and minors.
- **Needs confirmation:** the two ambiguous Data Science phrases, and whether a course used for an AM core requirement may also count toward a depth sequence.
- **Owner check:** compare the 2024-25 encoding against your real degree audit.

### M6 status (2026-11-29)

Done:
- **Finance minor (2024-25):** encoded with sources.
- **Overlap policies:** `data/programs/policies.json` covers double-major unique units, the major–minor sharing limit, three-way use flagged for review, and incompatible pairs applied only for the catalog years that state them.
- **Overlap analysis:** runs after allocation. A shortfall is "not yet met" until both majors are fully covered, and a "conflict" after. The Requirements page shows it with sources.
- **Discover:** a program filter, including a Seventh GE focus that shows every offering status, with a note about missing offering data.
- **Exceptions UI:** waivers, substitutions, equivalencies, petitions and requirement waivers. Approved ones count; hoped-for ones never do.
- **Demo:** explores a hypothetical Finance minor.

Checked in the browser: the overlap view on the demo, the GE focus, and recording an approved COGS 1 → COGS 9 substitution, which completes the Data Science requirement.

Not done from the original M6 list:
- the minors beyond Finance;
- a UI for adding hypothetical programs;
- joint cross-program allocation (overlap is checked and explained, not optimized).

## 7. Technical risks

1. **Degree-rule encoding.** This is the biggest risk. AM depth sequences, the "13 upper-division courses" total, outside-course petitions and DSC grading and remote-version rules are complex. Mitigation: encode only what can be cited, mark the rest `manual` or `partial`, and pin regression tests to source text.
2. **Catalog year mismatch.** Students follow the catalog year they entered under. Only 2026-27 is encoded so far. If the owner's year differs, their own audit will be wrong unless that year is encoded too (D3).
3. **Prerequisite prose ambiguity.** Mitigated by the ambiguity rule and the review queue. The coverage page shows counts by verification status.
4. **Overlap policy ambiguity** (Registrar vs HDSI on minor overlap with two majors; three-way use). These cases are labeled `needs-review` and are never silently resolved.
5. **Offering data is tentative.** No source gives confirmed schedules. The UI vocabulary must keep "tentative", "usually" and "unknown" distinct.
6. **Allocation search blow-up** for unusual profiles. A node budget with a `best-found` label, plus the Worker fallback.
7. **Schedule.** Ten days for a large scope. Daily vertical slices and the cut order above.
8. **Deployment verification** needs a public repository. Pushing must be authorized early (about Dec 1) to catch base-path problems. `gh` is not installed, so you'll create the repository or install `gh`.
9. **Copyright.** No full descriptions are republished. Short hand-written summaries for reviewed courses, and links to the catalog for everything else.
10. **The image asset** is not the owner's and won't be used; an original illustration replaces it.
11. **Separate Safari and Dock storage, and Safari's eviction of unused storage** (§0b). A profile can seem to "disappear" when the user switches between the tab and the Dock app. Mitigated by explaining it in the app, prompting backups and requesting persistent storage.
12. **Dock icon rendering** can only be checked on macOS Safari, not in CI. This is a manual check on the owner's Mac.
13. **App-like polish versus schedule.** The shell, panel and board are where the UI time goes. The rule is one reusable component per concept, built once in M2, so later pages only compose it.

---

## 8. Decisions for the owner

- **D1 Prior work.** Keep the three commits and adopt the untracked files: commit the reviews, the program data and the validator, with the reviews marked `needs-review`. *Recommended.* The alternative is to start over.
- **D2 Minors to explore (answered 2026-11-29: finance, business, biology, cognitive science).** All four exist, and none is barred for AM + DS in the current catalog text:
  - *Finance* (Rady, `MGT-ug`): 28 units. One core course (MGT 180/R or 181) plus six electives. The electives include MATH 193A/B and MATH 194, so a course could count toward both AM and the minor: a real major/minor overlap case. Letter grade only. No more than 8 lower-division units.
  - *Business* (Rady, RSM-MN-002): the DSC page bars it only for *Business* Data Science majors, not Data Science.
  - *Biology* (School of Biological Sciences): 28 units, at least 20 upper-division, C– or better in letter-graded courses. Prerequisite chains are long (BILD and CHEM), which is a good test for the planner.
  - *Cognitive Science*: already partly encoded.
  - Related options worth showing in the what-if list: Accounting (Rady), and Economics or Business Economics (ECON).
  - **Encoding order (owner, 2026-11-30):** Finance, Business Analytics, Biology, Cognitive Science. *Earlier proposal, superseded:* Finance, then Cognitive Science, then Business, then Biology. Finance and Cognitive Science overlap most with the majors, and Biology has the most prerequisites. The validator gets one regression test per minor. Double-minor overlap (Finance + Business) stays `requires-review` until its rule is verified.
- **D3 Catalog year (owner: entered Fall 2024 as a first-year student, Seventh College).** Findings:
  - UCSD has no single catalog-year rule. The catalog's "Changes in Requirements" policy says only that changes must not "substantially hinder" continuing students. Departments and colleges decide the details, so the binding year is whatever the student's degree audit shows for each program.
  - The requirements did change across years. Applied Math's programming and science options differ between 2025-26 and 2026-27 (for example, CSE 5A, the PHYS 2 options and MATH 174 left the list, and DSC 20 and MATH 170B were added). The Data Science unit totals are the same across 2024-25, 2025-26 and 2026-27, but some course lists need a line-by-line comparison.
  - **Design decision:** the catalog year is set **per program** in the profile, not once globally. Program datasets are keyed by `(programId, catalogYear)`. **Course** prerequisites and offerings always come from the catalog for the target term, because a future enrollment follows the prerequisites that apply then.
  - **Plan:** encode **2024-25** for AM, DS and Seventh (first-year) as the primary target. Keep the existing 2026-27 encoding as a second year, which enables a "compare with the newer catalog" what-if. Still open: the owner confirms the catalog year their audit shows for AM and DS (it may be the year they declared rather than 2024-25).
- **D3b Admission pathway: resolved.** First-year. The Seventh first-year tree and the climate change requirement (CCER, for first-year students starting Fall 2024 or later) apply. Transfer rules stay encoded but secondary.
- **D4 Allocation behavior.** Automatic exact allocation with user pins, with cross-program cases the rules don't settle shown as `needs-review`. Is that acceptable?
- **D5 Recommendations.** Rule-based, itemized reasons with fixed default weights, and user-adjustable weights as a stretch goal?
- **D6 Push timing.** Authorize creating the public GitHub repository and the first push around Dec 1 for an early Pages check?
- **D7 Visual direction: resolved 2026-11-29.** A desktop productivity app (Notion, Linear and macOS as inspiration, no copying). Collapsible sidebar, detail panels, compact cards, a planning board, light and dark modes, an app icon and autosave (§0b). Calm palette: neutral surfaces, one accent, and department colors that are user-adjustable. DM Sans and Plex Mono for course codes and units.
- **D8 Distribution: resolved 2026-11-29.** GitHub Pages only. The same build serves the public URL and Safari's Add to Dock through a web app manifest. No Electron, Tauri, backend or authentication. Offline support is optional.
