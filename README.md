# CourseAtlas

**Personal academic discovery and planning for UC San Diego.** CourseAtlas understands your course
history, your majors and minors, and your college's general education, then helps you find, compare and
plan the courses you could take, with an explanation for every result.

> *Don't just tell students what they need to take to graduate. Help them discover everything they could
> learn before they graduate.*

## Why I built it

I built CourseAtlas for myself. I'm studying Applied Mathematics and Data Science, and I used to plan both majors,
a possible minor and general education in one spreadsheet that grew to fourteen tabs of checklists, overlap
tables, star ratings and copied catalog text. Every change meant updating several tabs by hand and hoping I
hadn't missed a rule. CourseAtlas does that bookkeeping, so I can focus on deciding what I actually want to learn. With not much time left in my undergrad, I want to be sure I take every course that's important and interesting to me.
More tabs are on the
[project page](https://sugar-glider27.github.io/course-atlas/#before).

<p>
  <img src="public/story/wishlist-ratings.png" alt="Two wishlist tables with star ratings, and a ranked list of thirty courses." width="49%">
  <img src="public/story/minor-checklists.png" alt="Checklists for six minors I considered." width="49%">
</p>
<p>
  <img src="public/story/requirement-checklists.png" alt="Hand-made tables dividing courses between majors, next to requirement checklists." width="66%">
  <img src="public/story/priority-list.png" alt="A final priority list of about twenty courses, shaded by priority." width="23%">
</p>

CourseAtlas is an **unofficial** planning aid. Your official degree audit and your advisors are the
authority. Verify important decisions with them.

**Live app:** <https://sugar-glider27.github.io/course-atlas/app/> · **Project page:** <https://sugar-glider27.github.io/course-atlas/>
(both deployed from `main` by GitHub Actions).
See [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) for milestone status and next steps.

---

## What it does today

| Area | What works |
|---|---|
| **Course Explorer** | Search all 1,695 published courses (every MATH, DSC and CSE course, plus courses that GE lists, programs, offerings and prerequisites refer to, including every upper-division course a program's department range allows). URL-based filters cover department, level, units, quarter listing, availability, your history, wishlist, interest, eligibility, prerequisite data quality and a specific requirement. Courses can be hidden as **Maybe later** or **Not interested**, and shown again at any time. |
| **Course details** | A side panel opens from anywhere. It shows eligibility for a chosen quarter (completed, in progress, planned, missing and uncertain parts, plus the full condition tree), the remaining prerequisite path, what completing the course would actually unlock, restrictions and credit rules, tentative offerings with instructors, related courses, notes, source links and plan controls. |
| **Discover** | For any quarter, three tabs: **Core courses** your programs still need, **Electives** you can pick from (hide the ones you don't want), and **Ranking** (your saved courses in the order you want them, with suggestions from your interests). Each course lists the reasons it appears. A program filter focuses on Seventh College GE. |
| **My Plan** | **What if** exploration of majors and minors per plan (labeled hypothetical). A drag-and-drop board of quarters, summer sessions, one academic year per row, and a **Might take** list for courses you're only considering, with a "Move to" menu as an alternative to dragging. **Placeholders** ("Seventh Alternatives: Arts", "upper-division MATH elective") and **either/or choices** ("MATH 189 or CSE 21") hold a spot before you pick a course: they count toward units, each option is checked on its own and shows the requirements it could satisfy, and none counts toward a requirement until you choose. Problems are split into definite errors, items to check and notes. It also shows unit totals against your preferred load, undo/redo, several plans (switch, rename, duplicate) with a side-by-side **comparison**, CSV export with formula-injection protection, and print styles. |
| **Requirements** | Applied Mathematics, Data Science, the Finance and Biological Sciences minors, Seventh College and campus requirements, each evaluated three ways: completed only, plus this quarter, plus your plan. Courses are allocated exactly so each counts once within a program. Each requirement shows its allocated courses, what remains, the catalog wording and sources, and a **Find courses** link. Overlap checks cover double-major unique units, minor sharing, three-way use and incompatible combinations. |
| **Minors** | Every encoded minor compared beside your majors and ranked by courses still needed (from your history and after your plan): requirements met, courses that already count, courses shared with your majors against the two-course limit, and incompatible combinations. Unit rules are estimated at 4 units per course and labeled as estimates. One click explores a minor in the current plan. |
| **My Courses** | History by quarter: quick add, pasted lists, CSV import with a per-row preview, custom, transfer and exam credit, honest unit totals, and approved or hoped-for **exceptions** (waivers, substitutions, equivalencies, petitions). |
| **Quarters** | A spreadsheet-style table of every course by quarter, one academic year per row, with unit totals. Courses without a quarter can be assigned several at a time. |
| **Wishlist & interests** | Saved courses in one ordered list, most wanted first, and interest levels for topics and departments. These shape ranking; they never hide required courses. |
| **Profile & Settings** | College, admission, quarters, programs with their **catalog year**, workload preference, light, dark or system theme, versioned JSON **backup export and previewed import**, automatic backups and a guarded reset. |
| **Demo profile** | A fictional Applied Math + Data Science student in Seventh College, kept separate from your own profile. It includes in-progress courses, a plan with a prerequisite-order warning, a hypothetical Finance minor that overlaps with both majors, a P grade where a letter grade is required, and a hoped-for petition. |

Every result explains itself. Unknown prerequisites are never treated as satisfied, unknown offerings are
never treated as unavailable, and rules the app cannot check are shown as manual checks, not as complete.

## Running it locally

Requirements: Node 20+ (developed on Node 26) and npm. Python 3.12+ and [uv](https://docs.astral.sh/uv/)
are needed only to rebuild the data.

```bash
npm install
npm run dev
```

Open <http://127.0.0.1:5173/app/>. The documentation page is at `/`. On a first visit, a welcome dialog
offers the demo student, uploading a backup, or starting with your own courses in **My Courses**.

```bash
npm test            # 219 Vitest tests: engines, storage, data contract
npm run test:py     # Python tests for the data pipeline
npm run test:e2e    # browser tests of the main workflow (builds first; needs Playwright's Chromium)
npm run build       # strict typecheck and production build in dist/
```

## Your data stays in your browser

- No account, no server, no analytics. Your profile is stored in this browser's `localStorage` under
  `courseatlas:v1:*` keys and saved automatically.
- Storage is per browser and per device. Clearing website data removes it. Use **Profile & Settings →
  Export backup** to keep a copy, and **Import backup** to restore or move it. Imports are validated and
  previewed, and the current profile is backed up before it's replaced.
- If you install the app with Safari's *Add to Dock*, the installed app has its own storage, separate
  from Safari tabs. Move data between them with a backup.
- Never commit your real profile or backups to this repository.

## Where the data comes from

All public data comes from official UC San Diego pages, collected offline by the scripts in `scripts/`,
validated, and published as static JSON in `public/data/v1/`. The app never contacts university sites.

| Data | Source | Notes |
|---|---|---|
| Courses, units, prerequisite text | 2026-27 catalog of record (84 department pages) | Prerequisites are parsed into logic automatically; ambiguous wording is marked *needs review*. Descriptions are linked, not copied. |
| Offerings | Mathematics planned offerings, CSE tentative schedule, DSC course offerings | Tentative listings for Fall 2025 – Spring 2027. Other departments have no offering data, so their status is *unknown*. |
| GE lists | Seventh College first-year degree requirements | Approved lists from the college's current website. |
| Program rules | 2024-25 catalog of record (Applied Math, Data Science, the Finance, Biological Sciences, Economics and Business Economics minors, Seventh, campus) and 2026-27 (earlier pass, all marked for review) | Encoded by hand with the catalog wording, sources and review flags. |
| Overlap rules | Registrar, catalog degree requirements, Seventh College catalog | See `data/programs/policies.json`. |

**About the data** in the app shows current coverage, verification counts and sources.

To refresh the data:

```bash
npm run data:fetch     # polite, cached download of the official pages (gitignored)
npm run data:collect   # extract catalog, offerings and GE lists
npm run data:build     # merge reviews, validate, publish; refuses to publish invalid data
```

## Supported programs

| Program | Catalog years | Coverage |
|---|---|---|
| Applied Mathematics BS (MA27) | 2024-25 (reviewed), 2026-27 (needs review) | All course requirements; GPA, residency and outside-course petitions are manual checks |
| Data Science BS (DS25) | 2024-25 (reviewed; ambiguous phrases resolved with the owner), 2026-27 (needs review) | All course requirements; elective petitions are manual |
| Finance minor (Rady) | 2024-25 | Core and electives; the lower-division unit limit is manual |
| Economics minor, Business Economics minor | 2024-25 | All course requirements; "otherwise not restricted" upper-division courses are read as any ECON (or MGT) 100–199 course (needs review) |
| Biological Sciences minor | 2024-25 | BILD 3 with BILD 1 or 10, and 20 upper-division units from the School of Biological Sciences (needs review), counting at most one BISP 193/195/196/197/199 course. GPA and transfer limits are manual |
| Cognitive Science minor | 2026-27 (needs review) | Partial |
| Seventh College GE (first-year) | 2024-25 | Synthesis, five Alternatives areas, High-Impact; some prose rules are manual |
| Campus requirements | 2024-25 | Unit totals and climate change education; writing, AHI, DEI, residency and GPA are manual |

To add or correct a program, see "Adding or correcting academic rules" in [AGENTS.md](AGENTS.md).

## Known limitations

- Courses that could count for both majors are divided automatically, and the student can change each one. The
  degree audit may divide them differently.
- About 610 courses have prerequisite logic that needs review. These results carry an asterisk and a note.
- An interactive prerequisite graph and automatic schedule generation are not built.
- Offering data exists only for MATH, DSC and CSE.

## Project documents

- [PROJECT_SPEC.md](PROJECT_SPEC.md): the full product specification
- [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md): architecture, decisions, milestone status, what's next
- [AGENTS.md](AGENTS.md): rules and conventions for contributors and AI agents

## Acknowledgements

CourseAtlas was built with the help of an AI coding agent, [Claude Code](https://claude.com/claude-code), under my guidance. I
wrote the specification, made the design and scope decisions, checked the requirement readings against UC San
Diego's sources, and tested the app on my own plans. The agent wrote most of the code, data scripts and tests
under the rules in [AGENTS.md](AGENTS.md).
