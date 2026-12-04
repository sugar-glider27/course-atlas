# AGENTS.md — Persistent instructions for CourseAtlas

These instructions apply to every human or AI contributor working in this repository.
`PROJECT_SPEC.md` is the product specification. `IMPLEMENTATION_PLAN.md` holds the current
architecture, milestones and open decisions. Read both before making substantial changes.

## Ground rules

- Work only inside this repository directory. Do not modify files elsewhere without the owner's permission.
- **Never push** or create remotes until the owner explicitly authorizes it. Never force-push, rewrite,
  rebase or backdate published history. Do not use destructive Git commands (`reset --hard`, `clean -f`,
  `checkout -- .`, branch deletion) without explicit permission.
- Inspect `git status` before editing. Preserve changes you did not make. If untracked or modified
  files appear that you did not create, ask before committing or removing them.
- Make small, meaningful commits as real work lands, and keep the app runnable at every commit. Commit
  messages describe what changed and why, in the imperative mood.
- Never commit real personal academic records (the owner's or anyone else's), credentials, `.env` files
  or exported profile backups. Demo and test profiles must be synthetic.
- Ask the owner before decisions that materially affect interface design, program coverage, allocation
  behavior, handling of uncertain or unsupported rules, the personal data representation,
  recommendation behavior, project scope, or existing files and Git history.

## Product focus: personal first, generic engine

- The first release is optimized for the owner's real situation: Applied Mathematics + Data Science double
  major, Seventh College GE, MATH/DSC/CSE depth, remaining-quarter planning, minor exploration, personal
  exceptions and equivalencies. Choose depth and correctness for this case over breadth.
- Never hardcode the owner's history or personal details anywhere in code, data, tests or docs. Their profile
  is configured or imported locally in the browser. Public demos use the synthetic demo profile only.
- Engines (`src/engine`) must stay generic. No program, department or college literals in engine code.
  Support for a new program comes from validated data plus regression tests.

## Accuracy before features

Academic correctness is the top priority. A smaller correct feature beats a larger misleading one.

- **Never invent** prerequisites, degree requirements, offerings, workloads, ratings or grade data.
  Every fact in `public/data` must trace back to an official UCSD source (with URL and retrieval date) or
  to a reviewed override that records its reason and source.
- Keep a verification status on every derived fact (`verified`, `auto-parsed`, `needs-review`, `unknown`).
  Prose that is ambiguous (for example "A or B and C or D" without parentheses) is `needs-review`
  even after a reviewer picks a reading.
- Unknown is not satisfied. An `unknown` prerequisite, a `permission` condition or a `manual` requirement
  can never evaluate to satisfied without an explicit user-recorded exception.
- Unknown is not unavailable. A course missing from a tentative schedule has offering status `unknown`,
  not `not-offered`. Only an explicit source statement produces `not-offered`.
- Hypothetical programs and hypothetical exceptions are always labeled. They never count as official
  progress.
- Do not present partial coverage as complete. Coverage metadata is published with the data, and the
  UI must show it.
- Do not display a percentage without stating its numerator and denominator.

## Data pipeline (Python, offline)

- Python scripts in `scripts/` are run with `uv run`. Python dependencies are declared in `pyproject.toml`.
  Prefer the standard library.
- Pipeline: official sources → `data/**/generated/` (machine output, never hand-edited) →
  `data/**/overrides/` (reviewed corrections, each with `reason`, `source` and the source fingerprint it was
  reviewed against) → validation → `public/data/` (published, versioned JSON read by the app).
- A source fingerprint change invalidates the review for that entry. The build must surface stale reviews
  instead of silently keeping them.
- Collection writes to a candidate file and swaps it in atomically, and only after validation passes.
  A failed run must never overwrite the last valid snapshot.
- Be polite to university servers: fetch sequentially, at most one request per second, identify the
  client generically, cache raw pages locally (gitignored), and never touch authenticated endpoints
  (WebReg, degree audit, SSO).
- Do not republish full catalog descriptions wholesale. Store titles, units, structured prerequisites,
  short factual prerequisite text and links to the source. Write short summaries by hand when needed.
- Course IDs are canonical `DEPT NUMBER[SUFFIX]` with a single space (`MATH 173A`). Normalize inputs like
  `MATH-173A` and `math173a`. Never merge different suffixes (`DSC 80` ≠ `DSC 80R`). Express equivalence
  explicitly through data.

## Application architecture (TypeScript)

- React + TypeScript (strict) + Vite. Static hosting on GitHub Pages: `base: './'`, a multi-page build
  (docs at `/index.html`, the app at `/app/index.html`), hash routing, and data fetched from `../data/v1/`
  resolved against the page URL (`src/data/load.ts`). No backend, accounts, paid APIs, AI APIs or analytics.
- `src/engine/**` contains pure, framework-free functions (prerequisites, requirements, allocation,
  recommendations, planning). Engine code must not import React, browser storage or `fetch`. Engine
  results always include an explanation, not just a Boolean.
- Derived state (eligibility, requirement progress, allocations, warnings) is computed from the public
  data and the profile. It is never persisted as an editable copy.
- Personal data lives in `localStorage` under `courseatlas:v1:*` keys (the prefix names the storage layout; the
  profile document carries its own `schemaVersion`, now 6). It is a Zod-validated, versioned document with explicit
  migrations in `migrate()` (`src/models/profile.ts`); stored backups are migrated too. Malformed or newer data is never silently discarded:
  keep the raw copy and tell the user.
- Treat imported files as untrusted. Validate them with Zod, preview them before applying, back up
  before replacing, never render imported strings as HTML, and guard CSV export against formula
  injection (`=`, `+`, `-`, `@`, tab, CR).
- Terms are ordered by `(academic year, season index)`, never by string comparison. This applies in
  Python too (`term_key` in `scripts/build_data.py`): sorting "2027-SP" and "2027-WI" as strings is a real bug
  this project already hit once.
- Keep academic attempt status, planning status, enrollment status and preference as separate fields.

## Testing

- `npm test` (Vitest) must pass before every commit that touches the engine, the storage layer or the data.
  `npm run build` must pass before every commit.
- Write engine tests with the code. Use synthetic fixtures for logic tests. Use separate,
  hand-checked tests that pin real UCSD examples (with source URLs in comments).
- `npm run data:build` (which runs `scripts/build_data.py` validation and `scripts/program_validate.py`) and
  `npm run test:py` must pass before committing data changes. `build_data.py` refuses to publish when
  validation fails.
- Do not claim a feature works until it is implemented and tested. Report failures honestly.

## Application experience

- CourseAtlas is a desktop-style productivity app: a collapsible sidebar, a main workspace and a contextual
  course detail panel opened from anywhere. No marketing layouts or page footers inside `/app/`. The docs
  page at `/` is the only "website".
- One codebase serves both the public GitHub Pages URL and the Safari "Add to Dock" install. Keep
  `public/app/manifest.webmanifest` and every asset path **relative**. Don't add Electron, Tauri, a backend,
  accounts or analytics.
- All colors come from theme tokens (CSS custom properties) defined for light and dark. Never hardcode
  a color in a component. Check both themes before committing UI work.
- Saving is automatic. The save state is always visible, and failures are loud.
- Icons are generated from the master SVG by `scripts/render_icons.mjs`. Don't hand-edit the PNGs.
- Docs screenshots come from `scripts/capture_screenshots.mjs` (demo profile only, dev server running).
  Re-run it after visible UI changes so the project page never shows an outdated app.

## Style

- Prefer small modules and plain functions over frameworks and abstractions. Add a dependency only when
  it clearly saves more than it costs.
- UI is calm, academic and consistent. Reuse components (course card, eligibility badge, offering badge,
  requirement group, source link). Never communicate status by color alone. Keep controls accessible by
  keyboard with visible focus.

## Repository map

```text
PROJECT_SPEC.md            product specification (owner's words; do not edit without asking)
IMPLEMENTATION_PLAN.md     architecture, decisions, milestone status, and where to resume
index.html                 documentation page (src/docs/ has its CSS and entry; screenshots in public/screenshots)
app/index.html             the application page (theme resolved before first paint)
src/
  app/                     shell, sidebar, hash router
  pages/                   Home, Discover, Planner (My Plan), Requirements, Minors, Explorer, MyCourses,
                           Quarters, Wishlist, Settings, DataCoverage (About the data)
  components/              common UI primitives, course cards and panels, planner, requirements
  engine/                  pure logic, no React:
    prerequisites/         context, evaluate (eligibility), unlocks
    requirements/          courseSet, evaluate (allocation, horizons), hits, divide (courses between majors), overlap,
                           minorFit (minor comparison)
    recommendations/       discover (core courses, electives and ranking, with reasons)
    planning/              plan operations, validation, CSV export
    units.ts               unit totals
  models/                  Zod schemas: catalog, programs (v2), profile, terms, course IDs
  state/                   zustand store (autosave, undo), derived results, demo profile
  storage/                 localStorage persistence, backups, history CSV
  data/                    data loading and indexes
scripts/                   Python pipeline (fetch, collect, parse prerequisites, build) and icon rendering
data/                      sources.json, generated data, reviewed overrides, programs, policies, reports
public/data/v1/            published dataset read by the app (built, committed)
tests/                     Vitest (engine, storage, state, data contract) and Python unittest
```

## Commands

```text
npm run dev            dev server (use 127.0.0.1:5173; open /app/)
npm test               Vitest
npm run test:py        Python tests (prerequisite parser)
npm run test:e2e       Playwright: acceptance workflow, keyboard dragging, phone width (builds first)
npm run build          strict typecheck + production build
npm run data:fetch     download official pages into data/raw (polite, cached, gitignored)
npm run data:collect   catalog, offerings and GE lists → data/**/generated
npm run data:build     merge, validate and publish public/data/v1 (+ data/reports/review-queue.json)
node scripts/render_icons.mjs   regenerate app icons from assets/icon/atlas.svg
node scripts/capture_screenshots.mjs   recapture docs screenshots (needs npm run dev)
```

## Adding or correcting academic rules

- Programs live in `data/programs/<catalog-year>/<program-id>.json` (schema version 2, see
  `src/models/programs.ts`). Every requirement keeps the source wording in `text`, cites `sourceIds`, and
  is marked `"verification": "needs-review"` when the source is ambiguous. Explain the reading in `notes`.
- Rule types: `choose` (N courses from a set), `units` (units from a set), `sequences` (choose k options,
  optional `distinctAreas`, `shared` options that do not consume courses), `aggregate` (running totals that
  count courses used elsewhere), `manual` (checked by the student). Course sets support explicit IDs,
  department number ranges, exclusions, level filters, Seventh GE sections and `limits` (at most N courses
  from a sub-list may count, e.g. one special-studies course).
- Cross-program rules live in `data/programs/policies.json` with sources. Never invent a limit.
- Add a regression test for any rule whose reading is subtle. Rebuild with `npm run data:build`.
- Prerequisite corrections go in `data/catalog/overrides/reviews.json`, keyed to the catalog entry's
  fingerprint, so a catalog change makes the review visibly stale.

## Verifying in the browser

- Use the preview configuration in `.claude/launch.json` (127.0.0.1, not localhost).
- The demo profile lives in its own storage slot. To see changes to `src/state/demoProfile.ts`, remove
  `courseatlas:v1:profile:demo` from localStorage (or use Settings → Reset the demo).
- Check light and dark themes, and read result text carefully: several real bugs in this project were
  found only by reading what the app said, not by tests.
