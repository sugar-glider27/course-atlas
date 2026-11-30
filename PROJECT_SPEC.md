# CourseAtlas — Personalized Academic Discovery and Planning

## 1. Project overview

I want to build a personalized academic discovery and planning web application called **CourseAtlas**.

This is my final project for a university data science tools course, but I want to build something that I will genuinely continue using throughout the remainder of my university education.

The application should initially focus on UC San Diego.

Its purpose is to help students:

- Understand their academic progress.
- Track completed and in-progress courses.
- Understand which degree requirements they have satisfied.
- Plan future academic quarters.
- Explore potential majors and minors.
- Discover courses they are eligible to take.
- Discover courses that satisfy remaining academic requirements.
- Find interesting courses that match their personal interests.
- Understand prerequisites and future academic opportunities.
- Experiment with alternative graduation plans.
- Make informed enrollment decisions.

The application should not simply reproduce an existing degree audit or four-year planner.

Its main philosophy is:

**Don't just tell students what they need to take to graduate. Help them discover everything they could learn before they graduate.**

The experience should feel like exploring a personalized academic landscape, rather than completing administrative paperwork.

---

## 2. Personal motivation

I am a UC San Diego student studying Applied Mathematics and Data Science.

When planning future quarters, I frequently need to:

- Search through multiple department websites.
- Check which courses are offered in upcoming quarters.
- Read individual course descriptions.
- Investigate prerequisite chains.
- Determine whether I satisfy prerequisites.
- Check whether courses count toward my majors.
- Understand double-major restrictions.
- Compare different combinations of electives.
- Determine whether I could pursue an additional minor.
- Find courses that match my academic interests.
- Explore advanced undergraduate and graduate courses.
- Identify courses that may not be offered again before graduation.
- Modify my graduation plan when course offerings change.

This information is distributed across many different websites and documents.

I want one application that understands my academic history and automatically combines all this information into personalized recommendations and planning tools.

I want to spend less time searching for information and more time deciding what I genuinely want to study.

---

## 3. University final project requirements

The project is due Wednesday, December 9, 2026.

The late deadline is Thursday, December 10, 2026.

The application must satisfy the web application option of my course project.

Requirements:

- Solve a non-trivial problem.
- Have its source code in a public GitHub repository.
- Maintain an organic Git commit history.
- Be deployed publicly and accessible to my instructor.
- Remain accessible until final grades are submitted.
- Have a GitHub Pages project page explaining:
  - What the application does.
  - What problem it solves.
  - How to use it.
  - Examples and screenshots.
  - A link to the GitHub repository.
  - A link to the working application.

The application itself may also be hosted on GitHub Pages.

The submission file must eventually follow this format:

```text
option: web
repo: https://github.com/<username>/<repository>
page: <GitHub Pages documentation URL>
app: <working application URL>
```

Use actual URLs when preparing the final submission.

The instructor should be able to explore the application without creating an account or providing personal information.

Include a synthetic demonstration profile.

---

## 4. Fundamental product principles

### Personalization

The application should adapt to the individual student.

Recommendations should depend on:

- Completed courses.
- Courses currently in progress.
- Selected majors and minors.
- College requirements.
- Catalog year.
- Academic interests.
- Course wishlist.
- Courses the student dislikes.
- Personal exceptions and approved petitions.
- Future course plans.
- Preferred academic workload.
- Expected graduation date.

Two students viewing the same course catalog should receive different recommendations.

### Explainability

Recommendations and requirement calculations should be understandable.

For every recommendation, explain why the course is relevant.

For example:

- Satisfies a remaining major elective.
- Complements your interest in mathematical statistics.
- Becomes available after completing your current courses.
- Helps unlock an advanced course on your wishlist.
- Is listed for the next quarter.
- Has no later published offering.

Avoid unexplained recommendation scores.

### Exploration

The application should encourage experimentation.

Users should be able to:

- Move courses between quarters.
- Explore hypothetical majors or minors.
- Create alternative plans.
- Investigate courses for which they do not yet satisfy prerequisites.
- Override planning warnings when appropriate.

Do not prevent users from making hypothetical or temporarily invalid plans.

Instead, clearly explain problems and uncertainties.

### Accuracy and uncertainty

Academic requirements and prerequisites can be complicated.

Do not invent information.

Distinguish between:

- Confirmed information.
- Tentative information.
- Unknown information.
- Information requiring manual verification.
- User-entered assumptions.
- Approved personal exceptions.

An unknown prerequisite must not automatically be considered satisfied.

An unknown future offering must not automatically be considered unavailable.

An unsupported degree requirement must not be presented as completed.

### Local-first privacy

Personal academic information should remain in the user's browser.

Do not require an account, authentication, or external database for the initial version.

Do not include my real academic profile in the public GitHub repository.

### Non-destructive experimentation

Users should be able to freely modify hypothetical plans without changing their actual academic history.

The application should never modify official university records or attempt to enroll students in courses.

### Extensibility

The architecture should support additional departments, academic programs, colleges, universities, and catalog years in the future.

Do not hardcode application logic around my specific combination of majors.

---

## 5. Technical architecture

The application must be compatible with GitHub Pages.

Use a frontend-only architecture.

Suggested technology stack:

- React.
- TypeScript with strict type checking.
- Vite.
- Tailwind CSS or well-organized CSS.
- dnd-kit for drag-and-drop functionality.
- Lucide icons.
- Zod or another structured data validation library.
- React Context or Zustand for shared application state.
- Vitest for unit tests.
- Playwright for end-to-end tests, if useful.
- Python for offline university data collection and processing.
- uv for managing Python data-processing dependencies.
- GitHub Actions for testing and deployment.

These are suggested technologies, not absolute requirements.

Choose simpler alternatives when appropriate and explain significant architectural decisions.

### Architecture constraints

- All application logic must be capable of running in the browser.
- Do not introduce a mandatory backend.
- Do not require Firebase, Supabase, or another external database.
- Do not require paid APIs.
- Do not require AI APIs.
- Do not require university authentication.
- Do not scrape university websites directly from the browser.
- Do not expose secrets in frontend code.

Public university data should be collected, processed, validated, and stored as static JSON datasets.

Personal information should be stored in browser storage.

Use localStorage initially if it is sufficient. Use IndexedDB only if the amount or structure of personal data justifies it.

Keep personal data separate from public university datasets.

### GitHub Pages compatibility

Configure the application correctly for deployment under a repository-specific URL, such as:

```text
https://username.github.io/course-atlas/
```

Account for Vite's base path.

Use hash-based routing or another GitHub Pages-compatible routing solution so refreshing a page does not produce a 404 error.

Make sure assets and JSON datasets load correctly from the deployed application, not only from the local development server.

---

## 6. Initial university coverage

The long-term architecture should support the entire university.

However, the initial implementation should prioritize a reliable subset rather than trying to collect every possible UCSD course and degree program before the deadline.

### Initial programs

Support:

- Applied Mathematics major.
- Data Science major.
- At least one compatible minor, preferably Computer Science.
- Seventh College general education requirements.
- Relevant university-wide graduation requirements.

The application should support different combinations:

- Single major.
- Single major with a minor.
- Double major.
- Double major with a minor.

Additional programs should be introduced through structured data files rather than requiring changes to the core requirements engine.

### Initial course coverage

Prioritize:

- MATH.
- DSC.
- CSE.
- Relevant courses from other departments that satisfy degree requirements.
- Relevant Seventh College GE courses.

Where feasible, include other departments relevant to academic discovery.

Include undergraduate and graduate courses as separate levels.

Do not assume that an undergraduate student can enroll in a graduate course merely because they satisfy the listed academic prerequisites.

### Coverage transparency

Clearly communicate:

- Which departments are included.
- Which majors and minors are fully supported.
- Which programs are partially supported.
- Which catalog years are available.
- Which quarters have published offering data.
- Which courses have incomplete prerequisite information.
- Which GE categories have incomplete course coverage.

Do not present a limited dataset as a comprehensive university catalog.

---

## 7. University data collection

Before implementing complicated interfaces, investigate the structure and quality of the available UCSD data.

Use official university sources whenever possible.

Potential starting sources:

### Course descriptions and prerequisites

- https://catalog.ucsd.edu/
- https://catalog.ucsd.edu/courses/MATH.html
- https://catalog.ucsd.edu/courses/DSC.html
- https://catalog.ucsd.edu/courses/CSE.html

### Degree requirements

- https://catalog.ucsd.edu/curric/MATH-ug.html
- https://catalog.ucsd.edu/curric/DSC-ug.html
- https://catalog.ucsd.edu/curric/CSE-ug.html

### Catalog archives

- https://catalog.ucsd.edu/archive/index.html

### Planned course offerings

- https://math.ucsd.edu/students/planned-course-offerings?year=2026-2027
- https://datascience.ucsd.edu/current-students/course-offerings/
- https://cse.ucsd.edu/undergraduate/tentative-course-offerings

### University and college requirements

- https://catalog.ucsd.edu/undergraduate/degree-requirements/index.html
- https://catalog.ucsd.edu/undergraduate/graduation-requirements/index.html
- https://catalog.ucsd.edu/undergraduate/colleges/seventh-college/index.html
- https://seventh.ucsd.edu/
- https://senate.ucsd.edu/Operating-Procedures/Senate-Manual/Regulations/635

Investigate additional official sources for approved GE course lists, current scheduling information, transfer credit rules, and program-specific restrictions.

### Data collection principles

- Verify that a source is appropriate and accessible before implementing automated collection.
- Respect applicable website terms, access restrictions, robots policies, and rate limits.
- Do not bypass university authentication.
- Do not depend on private WebReg or degree audit endpoints.
- Collect only information needed for the application.
- Respect applicable copyright and data reuse restrictions.
- Prefer structured factual information and concise summaries over unnecessary wholesale reproduction of website content.
- Maintain source references and retrieval dates.
- Separate automated extraction from manually verified data.

Create reproducible Python scripts where automated extraction is practical.

Suggested pipeline:

```text
Official university sources
          ↓
Data collection
          ↓
Normalization
          ↓
Prerequisite and requirement processing
          ↓
Manual corrections and verification
          ↓
Validation
          ↓
Versioned JSON datasets
          ↓
React application
```

### Manual corrections

University websites may contain complicated or inconsistent formatting.

Create a transparent manual override mechanism rather than repeatedly modifying generated data by hand.

For example:

```text
data/
  generated/
  overrides/
  published/
```

The final dataset should be reproducible from the generated data and reviewed overrides.

Record the reason and source for each correction.

### Data updates

The application should not need to contact university websites whenever a student visits it.

Collect and validate the data separately.

Initially, updating datasets manually by running a Python command is acceptable.

Scheduled GitHub Actions updates may be implemented later.

Do not let an unsuccessful data collection run overwrite previously valid datasets.

---

## 8. University data models

Design well-structured, validated data models.

The examples below are illustrative. Do not assume that example prerequisite rules or degree requirements are official university requirements.

### Course

A course record should support:

```typescript
interface Course {
  id: string;
  code: string;
  department: string;
  number: string;
  title: string;
  description?: string;

  units: number | UnitRange;
  level: "lower" | "upper" | "graduate" | "other";

  prerequisites: PrerequisiteExpression;
  rawPrerequisiteText?: string;
  prerequisiteVerification: VerificationStatus;

  corequisites?: PrerequisiteExpression;
  enrollmentRestrictions?: EnrollmentRestriction[];

  equivalentCourseIds?: string[];
  crossListedCourseIds?: string[];
  creditExclusions?: string[];

  repeatability?: RepeatabilityRule;

  tags: string[];
  subjectAreas: string[];

  sources: SourceReference[];
}
```

Support:

- Variable-unit courses.
- Cross-listed courses.
- Special topics courses.
- Repeatable courses.
- Courses with different suffixes.
- Credit exclusions.
- Courses with no prerequisites.
- Courses whose prerequisites are not yet understood.

Normalize course identifiers consistently.

For example, different formatting such as `MATH-173A` and `MATH 173A` should resolve to the same course identity where appropriate.

Do not automatically merge different suffixes or special topics instances.

### Course offerings

Keep offerings separate from the course catalog.

```typescript
interface CourseOffering {
  courseId: string;
  termId: string;
  status: OfferingStatus;
  instructors?: string[];
  sections?: Section[];
  topic?: string;
  source: SourceReference;
}
```

Support offering statuses such as:

- Confirmed scheduled.
- Tentatively planned.
- Explicitly not offered.
- Historical offering.
- Unknown.

A course being present in the catalog does not mean that it is offered in every quarter.

A course being absent from a tentative schedule does not prove that it will not be offered.

### Source references

```typescript
interface SourceReference {
  url: string;
  sourceType: string;
  catalogYear?: string;
  retrievedAt?: string;
  verifiedAt?: string;
  notes?: string;
}
```

Expose relevant source links in the interface.

### Academic programs

Programs should be represented as data rather than hardcoded components.

```typescript
interface AcademicProgram {
  id: string;
  name: string;
  type: "major" | "minor" | "college" | "university";
  degreeType?: string;
  catalogYear: string;
  requirements: RequirementGroup[];
  overlapRules?: OverlapRule[];
  restrictions?: ProgramRestriction[];
  sources: SourceReference[];
}
```

### Academic terms

Use explicit academic term identifiers and ordering.

For example:

```text
2026-FA
2027-WI
2027-SP
2027-S1
2027-S2
2027-FA
```

Support regular quarters and summer sessions.

Do not rely on alphabetical string sorting to determine chronological order.

---

## 9. Student academic profile

The personal profile is the central source of truth for the application.

It should contain:

- University.
- College.
- Admission type, when relevant.
- Catalog year.
- Current academic quarter.
- Expected graduation quarter.
- Declared major or majors.
- Declared minor or minors.
- Academic history.
- Current courses.
- Transfer and examination credits.
- Personal exceptions.
- Academic interests.
- Course preferences.
- Wishlist.
- Preferred workload.
- Saved plans.
- Application settings.

Keep officially declared programs separate from hypothetical programs being explored.

A student should be able to investigate a minor without claiming that they have officially declared it.

### Profile onboarding

When opening the application for the first time, guide the user through a lightweight onboarding process.

Ask for:

1. College.
2. Catalog year.
3. Major or majors.
4. Minor or minors, if applicable.
5. Current quarter.
6. Expected graduation quarter.
7. Completed courses.
8. In-progress courses.
9. Optional academic interests.

Do not require users to complete every step immediately.

Allow users to skip optional information and complete their profile later.

Support loading a demonstration profile instead.

Do not request unnecessary personal information such as student identification numbers, legal names, or university login credentials.

---

## 10. Academic history and course tracking

Create a dedicated **My Courses** page.

The student should be able to:

- Search for courses.
- Add completed courses.
- Add in-progress courses.
- Record the quarter in which a course was taken.
- Record grades optionally.
- Record earned units.
- Correct previously entered information.
- Mark a course as withdrawn or failed.
- Record transfer or examination credit.
- Record course substitutions and equivalencies.
- Add custom courses that are not present in the catalog.

### Separate different types of status

Do not combine academic history, planning, enrollment and personal interest into a single status field.

A course can simultaneously be:

- Not yet completed.
- Waitlisted for an upcoming quarter.
- Planned.
- On the student's wishlist.

Keep the following concepts separate:

**Academic attempt status**

- Completed.
- In progress.
- Failed.
- Withdrawn.

**Future planning status**

- Planned for a quarter.
- Unscheduled.

**Optional enrollment status**

- Enrolled.
- Waitlisted.
- Not enrolled.

**Personal preference**

- Interested.
- Neutral.
- Low interest.
- Avoid.

When a course is marked as completed, update the academic history and all derived calculations.

When completing a planned course, avoid double-counting it as both historical and future coursework.

### Credit and units

Handle:

- Earned units.
- Attempted units.
- In-progress units.
- Planned units.
- Transfer units.
- Examination credits.
- Duplicate credit restrictions.

Do not simply assume that every course is four units.

Do not double-count equivalent or cross-listed courses toward earned university units.

Handle failed or withdrawn courses appropriately.

If information is incomplete, clearly indicate that totals may be partial.

### Bulk course entry

Manual entry should be convenient.

Support entering multiple course codes at once, for example:

```text
MATH 140A
MATH 140B
DSC 100
CSE 12
```

Resolve recognized courses automatically.

Show unresolved or ambiguous codes for review.

Support importing academic history from CSV or a documented structured format.

---

## 11. Dashboard

Create a personalized home dashboard.

The dashboard should summarize information without becoming cluttered.

Potential sections:

### Academic progress

- Completed units.
- In-progress units.
- Planned units.
- Graduation target.
- Number of future quarters.
- Progress toward each selected academic program.

### Current quarter

- Courses currently in progress.
- Units.
- Optional enrollment information.
- Courses expected to become available after completing the quarter.

### Looking ahead

- Important upcoming requirements.
- Newly eligible courses.
- Wishlist courses offered next quarter.
- Limited published offering opportunities.
- Potential prerequisite conflicts.
- Unsatisfied requirements.

### Quick actions

- Add completed courses.
- Discover next-quarter courses.
- Modify graduation plan.
- Review requirements.
- Import or export profile.

Progress indicators must be computed from actual supported requirement data.

Do not display arbitrary percentages.

Where a percentage is used, explain its denominator and meaning.

Prefer showing the number of satisfied requirement groups or completed required units when that is more interpretable.

---

## 12. Dynamic prerequisite engine

This is one of the most important technical components.

Course prerequisites are not always a simple list of required courses.

They can include:

- A single course.
- Multiple required courses.
- Alternative courses.
- Nested AND/OR conditions.
- Minimum grades.
- Concurrent enrollment.
- Major restrictions.
- Class standing restrictions.
- Instructor or department permission.
- Placement examinations.
- Course equivalencies.
- Approved exceptions.
- Recommended preparation.

Represent prerequisites using a structured logical expression.

For example:

```typescript
type PrerequisiteExpression =
  | { type: "none" }
  | { type: "course"; courseId: string; minimumGrade?: string }
  | { type: "all"; children: PrerequisiteExpression[] }
  | { type: "any"; children: PrerequisiteExpression[] }
  | { type: "standing"; minimumStanding: string }
  | { type: "permission"; description: string }
  | { type: "exam"; examId: string; minimumScore?: number }
  | { type: "unknown"; rawText: string };
```

Extend this representation when necessary.

For example:

```text
(A OR B) AND (C OR D)
```

must not be incorrectly interpreted as requiring all four courses.

### Evaluation

The engine should evaluate prerequisites relative to a selected academic quarter.

Distinguish between:

- Courses already completed.
- Courses currently in progress.
- Courses planned for earlier quarters.
- Courses planned for the same quarter.
- Courses planned for later quarters.

Ordinary prerequisites should generally be completed before the target quarter.

Allow concurrent courses only when the applicable prerequisite or corequisite rules permit them.

### Eligibility states

Represent academic eligibility using meaningful states:

**Eligible now**

All supported academic prerequisite conditions are satisfied using completed coursework and confirmed exceptions.

**Expected to be eligible**

The remaining prerequisites are currently in progress and expected to be completed before the target quarter.

**Eligible according to plan**

The remaining prerequisites are scheduled in earlier future quarters.

**Not eligible**

At least one known required condition is unsatisfied.

**Needs verification**

Eligibility depends on unknown grades, permission, unparsed prerequisites, unresolved equivalencies, or other uncertain information.

Maintain enrollment restrictions separately.

Meeting academic prerequisites does not guarantee enrollment, available seats, departmental approval, or enrollment priority.

### Explainability

Do not return only a Boolean value.

Return an explanation showing:

- Satisfied prerequisite conditions.
- In-progress conditions.
- Planned conditions.
- Missing conditions.
- Alternative ways to satisfy a condition.
- Unknown or unsupported conditions.

Example:

```text
Academic eligibility: Expected after this quarter

Completed:
  Course A

In progress:
  Course B

Alternative condition:
  Course C OR Course D — satisfied through Course C

Additional restriction:
  Department approval required
```

### Automatic updates

Whenever the academic history or future plan changes, automatically recompute eligibility.

Do not require users to manually maintain prerequisite checklists.

### Reverse prerequisite graph

Build a reverse index identifying which courses depend on each prerequisite.

Use this to answer:

- What courses does completing this course unlock?
- Which missing prerequisite appears in several wishlist courses?
- Which courses become available after completing my current quarter?

Be careful with OR conditions: a course appearing as one alternative does not necessarily mean it is required.

Identify newly unlocked courses by comparing actual eligibility before and after a hypothetical course completion.

Handle prerequisite graph cycles and incomplete information safely.

---

## 13. Degree requirement engine

Build a flexible, data-driven degree requirement evaluation engine.

Do not represent every requirement as a single specific course.

The engine should support different requirement types.

### Required course

A particular course must be completed.

### All-of requirement

All listed requirements must be satisfied.

### Choose-N requirement

Choose a specified number of courses from an approved set.

### Unit requirement

Complete a specified number of units from an approved set.

### Course range

Select courses from a department and specified course number ranges, with explicit exclusions.

### Approved elective list

Choose from an explicitly approved set of courses.

### Sequence requirement

Complete one of several approved course sequences.

### Upper-division requirement

Complete a specified number of upper-division courses or units.

### Non-course requirement

Examples include approved experiential learning, residency, examinations, or manually verified conditions.

### Conditional requirement

Different rules apply depending on admission type, catalog year, prior coursework, declared program, or other supported conditions.

### Requirement tree

Represent program requirements hierarchically.

An illustrative structure:

```text
Program
├── Lower-division preparation
│   ├── Mathematics
│   └── Programming
├── Upper-division core
├── Electives
│   ├── Choose two from Group A
│   └── Complete additional approved units
└── Program-specific restrictions
```

### Requirement states

Display:

- Completed.
- In progress.
- Planned.
- Partially satisfied.
- Unsatisfied.
- Needs verification.
- Manually satisfied through an approved exception.
- Unsupported.

The same requirement should be evaluated at multiple horizons:

1. Completed coursework only.
2. Completed plus in-progress coursework.
3. Completed, in-progress and planned coursework.

This lets the student distinguish their actual progress from projected progress.

### Requirement explanations

For every requirement, show:

- The original requirement description.
- Courses currently allocated to it.
- Remaining courses or units.
- Eligible alternative courses.
- Relevant restrictions.
- Source information.

---

## 14. Multiple majors, minors and overlap restrictions

Supporting multiple academic programs is a core feature, not an optional cosmetic feature.

The application must support evaluating multiple programs simultaneously.

### Important distinction

A course may be eligible to satisfy several requirements, but it may not be permitted to count toward all of them simultaneously.

Therefore, distinguish between:

- Potential applicability.
- Actual requirement allocation.
- Allowed overlap.
- Disallowed overlap.
- Unresolved overlap.

### University-specific rules

UC San Diego has university-wide and program-specific rules governing double majors and minors.

For example, university regulations require the equivalent of at least ten upper-division courses, or forty units, unique to each major in a double-major combination.

The university also specifies limits on upper-division coursework shared between majors and minors.

Verify exact applicable rules using official sources and the relevant catalog year.

Do not assume that every possible combination of two majors and a minor is permitted.

Do not automatically extrapolate a rule for one major and one minor to every three-program combination.

Represent unsupported or ambiguous combinations as requiring verification.

### Requirement allocation

The engine should attempt to allocate courses to requirements in a way that satisfies as many applicable requirements as possible while respecting all encoded restrictions.

This is potentially a constraint satisfaction or optimization problem.

Consider using:

- Bipartite matching for simple allocation problems.
- Backtracking with pruning.
- Integer programming.
- A browser-compatible constraint solver.

Choose a practical approach based on the size and complexity of the initial dataset.

Keep the allocation engine independent from the user interface.

### Allocation constraints

Depending on the applicable academic rules, the engine may need to enforce:

- A course cannot satisfy multiple incompatible requirements within one program.
- Some courses may satisfy both major and college requirements.
- Some courses may count toward multiple programs.
- Minimum unique upper-division coursework.
- Maximum permitted overlapping coursework.
- Approved substitution rules.
- Course-level and unit-level restrictions.
- Restrictions on transfer coursework.
- Minimum grade requirements.

Do not enforce a universal no-double-counting rule. Some forms of overlap are explicitly permitted.

### Optimization objectives

For automatic allocation, consider prioritizing:

1. Compliance with all hard restrictions.
2. Satisfaction of mandatory requirements.
3. Satisfaction of as many remaining requirements as possible.
4. Preservation of completed-course allocations where reasonable.
5. Respect for user-pinned allocations.
6. Minimization of unnecessary overlap.

Avoid declaring a plan impossible merely because a greedy allocation algorithm failed to find a valid assignment.

If an exact solution is not available, distinguish between:

- Verified feasible allocation.
- Verified infeasible allocation.
- Best allocation found so far.
- Allocation requiring manual review.

### Manual allocation

Allow users to inspect how a course is being counted.

For example:

```text
Course X

Potentially satisfies:
  Major A elective
  Major B elective
  Minor elective

Currently allocated:
  Major A elective

Other uses:
  Restricted by configured overlap rules
```

Allow users to pin or manually change allocations where appropriate.

Validate the consequences of manual allocation changes.

### Personal exceptions

Support recording:

- Approved course substitutions.
- Approved prerequisite waivers.
- Approved elective petitions.
- Approved requirement exceptions.

Keep confirmed exceptions separate from hypothetical exceptions that a student hopes to receive.

Do not allow a hypothetical exception to silently appear as an official requirement completion.

### Multiple-program dashboard

Display each program's progress independently and show their interactions.

Include a dedicated overlap analysis view with:

- Courses allocated to each program.
- Shared courses.
- Unique upper-division courses and units.
- Overlap allowances.
- Remaining requirements.
- Conflicts.
- Unsupported restrictions.

---

## 15. Course discovery — the main feature

Create a dedicated **Discover** or **Next Quarter** page.

This should be one of the most useful parts of the application.

The user selects an academic quarter, defaulting to the next quarter.

The application generates three personalized course lists:

1. Required.
2. Want to take.
3. Can take.

These are overlapping categories, not mutually exclusive classifications.

A course may appear in all three lists.

### Required

This list should include courses relevant to outstanding degree requirements.

Distinguish between:

**Mandatory courses**

Specific courses the student must complete.

**Requirement options**

Courses that could satisfy an outstanding elective, breadth, sequence, or other requirement.

Do not imply that every eligible elective is individually mandatory.

For each course, show:

- Which outstanding requirement it could satisfy.
- Whether it is available in the selected quarter.
- Whether the student is academically eligible.
- Whether an alternative course is available.
- Whether the requirement is already covered by the student's future plan.

Allow users to switch between:

- Remaining requirements based on completed coursework.
- Requirements not yet covered by the future plan.

### Want to take

Include:

- Courses explicitly saved to the wishlist.
- Courses matching personal subject interests.
- Courses similar to previously liked courses.
- Courses relevant to academic goals.
- Courses that help reach other desired courses.

Distinguish explicitly saved courses from algorithmic recommendations.

Provide controls to:

- Like a course.
- Remove it from the wishlist.
- Mark it as low interest.
- Hide or exclude it.
- Save it for a future quarter.

Wishlist courses should remain visible even when they are temporarily unavailable or the student does not satisfy prerequisites.

Clearly explain those limitations.

### Can take

Include courses for which the student:

- Already satisfies prerequisites.
- Is expected to satisfy prerequisites after completing the current quarter.
- Would satisfy prerequisites according to their future plan.

Provide filters for the different eligibility states.

Do not include completed non-repeatable courses by default.

Include courses from supported departments outside the student's major when appropriate.

Clearly distinguish:

- Academic eligibility.
- Course offering status.
- Enrollment restrictions.

### Course availability filters

Allow users to view:

- Confirmed scheduled courses.
- Tentatively planned courses.
- Courses with unknown future offerings.
- Courses explicitly not offered in the selected quarter.
- All courses, regardless of offering status.

By default, prioritize courses listed for the selected quarter.

Do not hide interesting courses permanently just because they are unavailable this quarter.

### Recommendation explanations

Each recommendation should explain itself.

For example:

```text
Recommended because:

- Matches your interest in statistical learning.
- Could satisfy a remaining major elective.
- Prerequisites are expected to be satisfied next quarter.
- Listed in the department's tentative schedule.
```

The user should never need to guess why a course appears in a recommendation list.

---

## 16. Personal interests and recommendation engine

Create an editable preference system.

The user should be able to express interests in topics such as:

- Probability.
- Statistics.
- Machine learning.
- Artificial intelligence.
- Optimization.
- Numerical analysis.
- Algorithms.
- Theoretical mathematics.
- Computer systems.
- Programming.
- Economics.
- Finance.
- Natural sciences.
- Languages.
- History.
- Arts.
- Psychology.
- Other academic subjects.

Do not hardcode the application to only mathematical or technical interests.

### Course tags

Courses should have meaningful topic tags.

Tags can be generated from:

- Department information.
- Course titles.
- Official descriptions.
- Manually defined keyword rules.
- Manually reviewed classifications.

Use a transparent and maintainable tagging strategy.

Do not require an AI API for classifying courses.

### Interest levels

Support several levels of interest:

- Strong interest.
- Interested.
- Neutral.
- Low interest.
- Avoid.

Allow preferences at multiple levels:

- Individual course.
- Department.
- Subject area.
- Academic topic.

Specific course-level preferences should generally take precedence over broader department preferences.

### Recommendation ranking

Use a transparent ranking algorithm.

Potential factors:

- Personal interest.
- Relevance to outstanding requirements.
- Explicit wishlist status.
- Prerequisite eligibility.
- Course availability.
- Number of desired courses unlocked.
- Whether a course is already included in the plan.
- Whether it fills a strategic gap in the plan.
- Whether there are limited published future offerings.

Separate hard filters from soft ranking preferences.

A low-interest course should generally be ranked lower rather than removed.

Explicitly excluded courses may be hidden by default, with an option to reveal them.

Required courses should not silently disappear because the student dislikes them.

### Avoid recommendation overconfidence

Do not claim that a course is easy, difficult, valuable, or suitable for a particular career unless there is a transparent basis for the statement.

Do not invent workload estimates, instructor ratings, or grade distributions.

Initially, use rule-based recommendations rather than machine learning.

This is preferable because recommendations can be explained and tested.

### Optional advanced recommendation features

If time permits:

- Let users adjust ranking priorities.
- Recommend related courses based on shared topics.
- Recommend prerequisites that unlock wishlist courses.
- Show personalized academic pathways.
- Display the marginal benefit of adding a course to the current plan.

---

## 17. General education discovery

Create a dedicated GE discovery experience.

The application should understand the student's college requirements and which GE categories remain unsatisfied.

It should identify courses that could satisfy those requirements.

### GE recommendations

For each remaining GE requirement, show:

- Eligible courses.
- Courses listed for the selected quarter.
- Courses matching personal preferences.
- Courses already included in the plan.
- Courses that might also satisfy another requirement, where allowed.
- Prerequisites and enrollment restrictions.

Use official approved GE lists.

Do not assume that every course in a particular department satisfies a GE category.

### GE preference system

Allow users to express preferences toward subjects such as:

- Art.
- Literature.
- Music.
- History.
- Politics.
- Psychology.
- Economics.
- Languages.
- Natural sciences.
- Social sciences.
- Other disciplines.

Support:

- Interested.
- Neutral.
- Low interest.
- Avoid.

The user should be able to exclude individual courses or entire departments.

However, preferences should primarily influence ranking.

If a user is not particularly interested in a subject, do not necessarily hide all courses in that subject.

Allow the user to see alternatives that are outside their preferred topics.

### GE exploration modes

Provide views such as:

- GEs I still need.
- GEs offered next quarter.
- GEs that match my interests.
- GEs with no known missing prerequisites.
- GEs already covered by my plan.
- All supported GE options.

### Incomplete offering coverage

GE approved-course lists may be larger than the available offering dataset.

If a course is approved for a GE requirement but its offering status is unknown, show that explicitly.

Do not incorrectly label it unavailable.

### Potential overlap

Show when a GE course could also satisfy a major, minor, or university requirement.

Validate whether the applicable rules actually permit the overlap.

---

## 18. Course explorer

Create a comprehensive searchable **Course Explorer**.

This is distinct from the personalized Discover page.

The explorer should allow the user to investigate any course in the supported dataset.

### Search

Support searching by:

- Course code.
- Department.
- Course title.
- Description.
- Topic tags.
- Subject area.

Search should feel fast and responsive.

### Filters

Support filters for:

- Department.
- Course level.
- Number of units.
- Academic quarter.
- Offering status.
- Academic eligibility.
- Enrollment restrictions.
- Personal interest.
- Wishlist status.
- Completed or not completed.
- Planned or not planned.
- Major requirements.
- Minor requirements.
- GE requirements.
- Courses satisfying outstanding requirements.
- Courses unlocking wishlist courses.
- Graduate courses.

Allow combining multiple filters.

Display the number of matching courses.

Provide a clear reset-filters button.

### Requirement-based exploration

This is especially important.

The user should be able to start from a specific unsatisfied requirement and click:

```text
Find courses satisfying this requirement
```

This should open the Course Explorer with the relevant filters already applied.

For example, a student might want to find:

- Mathematics electives offered in Winter 2027.
- Data Science electives they are eligible for.
- Courses satisfying an outstanding minor requirement.
- Approved GE courses matching their interests.
- Courses that could satisfy a requirement without increasing disallowed overlap.

Use the degree requirement engine to determine actual applicability.

Do not rely on department names alone.

### Course actions

From each course card, allow users to:

- View course details.
- Save to wishlist.
- Mark as low interest or avoid.
- Add to a future quarter.
- Mark as completed.
- Mark as in progress.
- Compare with other courses.

---

## 19. Course detail page

Every course should have a dedicated detail view.

Display:

### Basic information

- Course code.
- Course title.
- Description or concise summary.
- Units.
- Department.
- Course level.
- Topic tags.
- Source links.

### Academic eligibility

- Prerequisite expression.
- Individual prerequisite statuses.
- Missing conditions.
- Alternative prerequisite paths.
- Corequisites.
- Enrollment restrictions.

### Offerings

- Published upcoming quarters.
- Tentative offerings.
- Instructor information, if available.
- Historical offerings, if available.
- Data retrieval date.
- Unknown or unverified information.

### Degree applicability

Show:

- Which program requirements the course may satisfy.
- Which outstanding requirements it could help fulfill.
- Whether it is already allocated to a requirement.
- Potential overlap restrictions.
- Whether adding it would improve the current plan.

### Course relationships

Show:

- Courses that are prerequisites for this course.
- Courses for which this course is a possible prerequisite.
- Courses that would become newly eligible after completing this course.
- Related courses with similar topics.
- Alternative courses satisfying the same requirement.

### Personal information

Allow:

- Wishlist status.
- Interest rating.
- Personal notes.
- Planned quarter.
- Completion information.

The same course information should be reusable throughout the application, for example in a side panel opened from the planner or recommendation list.

---

## 20. Course unlocks and prerequisite pathways

Create a course unlocks feature.

This should answer questions such as:

- What courses can I take now that I could not take before?
- What will become available after completing my current quarter?
- Which courses become available according to my future plan?
- What prerequisites are missing for a course on my wishlist?
- Which prerequisite course would unlock the most interesting opportunities for me?

### Newly unlocked courses

Compare academic eligibility before and after completing a selected set of courses.

Do not simply count every outgoing edge in the prerequisite graph as a newly unlocked course.

For example, a course that requires both A and B is not fully unlocked by completing A alone if B is still missing.

### Prerequisite visualization

If practical, provide an interactive prerequisite graph.

Use consistent visual states:

- Completed.
- In progress.
- Planned.
- Missing.
- Eligible.
- Requires verification.

Represent alternative prerequisite paths accurately.

If the graph becomes too complex, show a readable tree or structured logical checklist instead.

Correctness and clarity are more important than a complicated visualization.

### Strategic prerequisite suggestions

Identify courses that could help the student access multiple wishlist courses.

For example:

```text
Taking Course A could help you become eligible for:

- Advanced Course B
- Advanced Course C
- Advanced Course D

Additional prerequisites may still be required.
```

Distinguish between partial progress toward eligibility and fully satisfying prerequisites.

---

## 21. Draggable academic planner

Create a dedicated **My Plan** page.

This should be a visual, modifiable, multi-quarter academic planner.

### Planner layout

Display academic quarters as columns or organized cards.

For example:

```text
Winter 2027        Spring 2027        Fall 2027

DSC 140A           DSC 102            MATH 189
DSC 140B           MATH 114           CSE 100
MATH 181E          MATH 194

16 units           12 units           8 units
```

Include:

- Current academic quarter.
- Future regular quarters.
- Optional summer sessions.
- An unscheduled course area or wishlist.
- Ability to add and remove future quarters.

Past completed courses may be displayed as read-only academic history, but should not be confused with hypothetical planned courses.

### Drag and drop

Users should be able to drag courses:

- Between quarters.
- From the wishlist into a quarter.
- From a quarter back into the wishlist.
- Within a quarter if order matters visually.

Provide accessible alternatives to drag-and-drop, such as a move-to-quarter menu.

Support keyboard interaction where practical.

### Planner course cards

Each course card should show:

- Course code.
- Units.
- Relevant requirement information.
- Interest status.
- Offering status.
- Prerequisite warnings.
- Optional personal notes.

Allow clicking a card to open course details.

### Automatic calculations

Whenever the user modifies the plan, recompute:

- Total units for every quarter.
- Projected academic progress.
- Prerequisite eligibility for future courses.
- Course availability warnings.
- Remaining degree requirements.
- Overlap restrictions.
- Graduation target feasibility.
- Wishlist opportunities.

### Warnings

Examples:

```text
This course is planned before one of its prerequisites.
```

```text
This course is not listed in the department's published offering data.
```

```text
This quarter exceeds your preferred workload.
```

```text
This course duplicates credit for a completed course.
```

```text
This combination may violate an encoded degree overlap restriction.
```

Distinguish between definite errors and uncertain warnings.

Unknown future offerings should not automatically make a plan invalid.

### Planner behavior

Do not automatically rearrange or remove courses when a conflict occurs.

Let the student decide.

Include:

- Undo and redo for planning actions, if practical.
- Clear quarter.
- Move course.
- Duplicate plan.
- Remove course from plan.
- Reset with confirmation.

Prevent accidental duplicate planned instances of non-repeatable courses.

Allow repeatable courses when their rules permit repeated enrollment.

### Workload

Allow the user to configure preferred units per quarter.

This is a personal workload preference, not necessarily a university enrollment limit.

Do not label exceeding the preferred workload as a university policy violation.

---

## 22. Alternative academic plans

Allow users to create multiple future plans.

For example:

```text
Plan A — Mathematics focus
Plan B — Machine learning focus
Plan C — Earlier graduation
Plan D — Additional minor
```

All plans should share the same actual academic history.

However, plans may have different:

- Future courses.
- Graduation targets.
- Hypothetical majors or minors.
- Course allocations.
- Planning assumptions.
- Workload preferences.

Changes to one plan should not unexpectedly modify another.

### Plan comparison

Provide a comparison view showing:

- Total planned units.
- Units by quarter.
- Requirement satisfaction.
- Remaining requirements.
- Prerequisite conflicts.
- Offering uncertainty.
- Number of wishlist courses included.
- Additional requirements caused by hypothetical programs.
- Earliest projected graduation, where it can be assessed.

Do not produce a misleading graduation date if important requirements are unsupported or unverified.

Allow users to copy a plan and use it as a starting point for experimentation.

---

## 23. Hypothetical majors and minors

Create a what-if exploration feature if time permits.

A student should be able to select an additional academic program and investigate its impact without officially changing their profile.

For example:

```text
What if I add a Computer Science minor?
```

The application should show:

- Which completed courses might satisfy its requirements.
- Which current courses might satisfy its requirements.
- Which planned courses might satisfy its requirements.
- Additional outstanding requirements.
- Potential overlap restrictions.
- Courses that are already eligible.
- Potential changes needed in the graduation plan.

Evaluate both the proposed program and its interaction with existing programs.

Do not merely compare each program in isolation.

The student should be able to create an alternative plan containing the hypothetical program.

Clearly identify hypothetical programs throughout the interface.

---

## 24. Strategic course opportunity analysis

I want the application to do more than check rules.

It should help users make better decisions about which courses to take and when.

Consider implementing the following explainable suggestions.

### Limited published offering opportunities

Identify courses on the wishlist or required for graduation that are listed in an upcoming quarter but have no later published offering.

Use careful wording:

```text
This course is listed for Winter 2027. No later offering is currently published.
```

Do not claim that a course will never be offered again.

If historical offering data is available, distinguish historical frequency from confirmed future offerings.

### Strategic prerequisites

Identify courses that would help unlock several desired advanced courses.

### Requirement efficiency

Identify courses that could help fulfill outstanding requirements efficiently while respecting overlap rules.

### Alternative courses

If a planned course is unavailable or has missing prerequisites, suggest alternatives that could fulfill the same requirement.

### Unscheduled interests

Show courses on the wishlist that are not currently included in any future quarter.

### Graduation risks

Identify potentially important unresolved issues, such as:

- A mandatory course not included in the plan.
- A prerequisite sequence that extends beyond the graduation target.
- An uncertain offering for a required course.
- Insufficient unique upper-division coursework.
- An unsupported requirement.
- Missing units.

Distinguish actual risks from incomplete data.

### Avoid excessive warnings

Prioritize meaningful, actionable recommendations.

Do not create a dashboard filled with repetitive alerts.

Group related warnings together where possible.

---

## 25. Import and export

Import and export are essential because the application is local-first and hosted on GitHub Pages.

### Complete profile export

Allow users to download a versioned JSON backup containing:

- Academic history.
- In-progress courses.
- Declared academic programs.
- College and catalog year.
- Personal exceptions.
- Course interests and exclusions.
- Wishlist.
- All future plans.
- Hypothetical programs.
- User-pinned allocations.
- Personal notes.
- Application preferences.

Include:

```json
{
  "schemaVersion": 1,
  "exportedAt": "...",
  "profile": {},
  "plans": []
}
```

Do not include unnecessary copies of the entire public university dataset.

### Complete profile import

Validate imported files before changing application state.

Show a preview including:

- Number of completed courses.
- Number of in-progress courses.
- Selected programs.
- Number of saved plans.
- Number of wishlist courses.
- Unknown course or program identifiers.
- Compatibility warnings.

Support restoring a backup or replacing the current profile.

If merging profiles is implemented, provide explicit conflict handling.

Never silently overwrite an existing profile.

Create a backup before replacing existing data where practical.

Treat imported files as untrusted data.

Do not execute imported content or allow imported text to inject HTML or JavaScript.

### Bulk academic history import

Support a documented CSV format, such as:

```csv
course_code,term,status,units,grade
MATH 140A,2025-FA,completed,4,A
MATH 140B,2026-WI,completed,4,A
DSC 100,2026-S1,completed,4,A
MATH 173A,2026-FA,in_progress,4,
```

Validate course identifiers, statuses, units and term identifiers.

Show unresolved courses for review.

### Graduation plan export

Allow exporting a future plan as CSV.

Include:

- Academic quarter.
- Course code.
- Course title.
- Units.
- Personal notes.
- Applicable requirement information.
- Prerequisite warnings.
- Offering status.

The result should be suitable for opening in Excel or Google Sheets.

Protect against spreadsheet formula injection when exporting arbitrary user-entered text.

### Printable plan

Provide a print-friendly version of:

- Future graduation plan.
- Degree requirement summary.
- Unresolved issues.
- Program allocations.

Browser printing and Save as PDF are acceptable.

Do not introduce a complicated PDF generation library unless needed.

This could be useful when meeting with an academic advisor.

---

## 26. Personal data storage

Store personal data in browser storage.

Automatically save changes when the user:

- Completes a course.
- Changes an interest preference.
- Adds a course to the wishlist.
- Modifies a plan.
- Changes a selected academic program.
- Records an exception.
- Modifies application preferences.

### Persistence requirements

- Namespace storage keys specifically for CourseAtlas.
- Include a data schema version.
- Support reasonable migrations between application versions.
- Handle malformed or outdated stored data gracefully.
- Avoid resetting user data during application updates.
- Warn the user if saving fails.
- Support manual backup and restore.

GitHub Pages projects on the same host may share a browser origin, so use application-specific storage keys.

Do not assume browser storage is a secure encrypted vault.

Avoid storing highly sensitive or unnecessary personal information.

### Data management settings

Provide actions such as:

- Export backup.
- Import backup.
- Restore demonstration profile.
- Reset application.
- Clear personal data.

Require confirmation before destructive actions.

Explain that browser storage is device- and browser-specific.

Clearing browser data may remove the profile.

Automatic cross-device synchronization is outside the initial scope.

---

## 27. User interface and navigation

I want the application to have a thoughtful, polished visual design.

It should feel like a modern academic exploration tool, not a generic administrative dashboard.

### Main navigation

Suggested structure:

```text
CourseAtlas

Home
Discover
My Plan
Requirements
Course Explorer
My Courses
Wishlist

Profile & Settings
```

Adapt the navigation if a different structure improves usability.

### Design philosophy

- Clean and modern.
- Calm and academic.
- Visually interesting without being cluttered.
- Generous spacing.
- Consistent typography.
- Clear hierarchy.
- Thoughtful use of color.
- Responsive layouts.

Avoid:

- Excessive gradients.
- Decorative cards without a purpose.
- Too many badges.
- Giant dashboard statistics.
- Unnecessary animations.
- Dense administrative tables on every page.
- Generic-looking AI-generated interface design.

### Color

Allow consistent course colors by:

- Department.
- Academic program.
- Personal preference.

For example, the user could assign distinct colors to Mathematics, Data Science, Computer Science and GE courses.

Use consistent colors across the planner, requirements and course discovery pages.

Status colors should have consistent meanings.

Do not rely exclusively on color to communicate important information.

### Course cards

Course cards should be compact enough to allow browsing many courses.

A possible card:

```text
MATH XXX

Course title
4 units · Upper division

Prerequisites expected to be satisfied
Tentatively offered Winter 2027

Could satisfy:
Applied Mathematics elective

Recommended because:
Matches your statistics interests

[Wishlist] [Details] [Add to plan]
```

Use actual verified data for production cards.

### Layout consistency

Prefer reusable components for:

- Course cards.
- Course detail panels.
- Requirement groups.
- Eligibility indicators.
- Offering indicators.
- Quarter columns.
- Filters.
- Search.
- Source links.
- Warning summaries.

### Responsive design

Prioritize the desktop experience because a multi-quarter academic planner benefits from screen space.

However, ensure that the application remains usable on smaller screens.

On mobile, replace horizontal drag-and-drop interaction with appropriate alternatives when necessary.

### Accessibility

Include:

- Keyboard-accessible controls.
- Meaningful labels.
- Appropriate contrast.
- Visible focus states.
- Accessible modal dialogs.
- Non-drag alternatives for moving courses.
- Screen-reader-friendly status descriptions.

Dark mode is desirable if it can be implemented consistently.

---

## 28. Suggested application architecture

Use a modular project structure.

For example:

```text
course-atlas/
├── README.md
├── AGENTS.md
├── package.json
├── package-lock.json
├── vite.config.ts
├── tsconfig.json
│
├── src/
│   ├── app/
│   ├── components/
│   │   ├── courses/
│   │   ├── planner/
│   │   ├── requirements/
│   │   ├── discovery/
│   │   └── common/
│   │
│   ├── pages/
│   │   ├── Dashboard.tsx
│   │   ├── Discover.tsx
│   │   ├── Planner.tsx
│   │   ├── Requirements.tsx
│   │   ├── Explorer.tsx
│   │   ├── MyCourses.tsx
│   │   └── Settings.tsx
│   │
│   ├── models/
│   ├── state/
│   ├── storage/
│   ├── hooks/
│   │
│   ├── engine/
│   │   ├── prerequisites/
│   │   ├── requirements/
│   │   ├── allocation/
│   │   ├── recommendations/
│   │   ├── planning/
│   │   └── validation/
│   │
│   └── utils/
│
├── public/
│   └── data/
│       ├── catalog/
│       ├── programs/
│       ├── offerings/
│       └── metadata/
│
├── scripts/
│   ├── collect_catalog.py
│   ├── collect_offerings.py
│   ├── normalize_data.py
│   ├── apply_overrides.py
│   └── validate_data.py
│
├── data/
│   └── overrides/
│
├── tests/
├── examples/
├── docs/
│
└── .github/
    └── workflows/
        ├── test.yml
        └── deploy.yml
```

This is a suggested structure.

Do not create unnecessary empty directories or abstractions simply to reproduce the example.

Introduce modules when they are useful.

### Separation of concerns

The main planning engine should not depend directly on React components.

Implement prerequisite evaluation, degree allocation, recommendation ranking and plan validation as testable functions.

Derived results should be computed from the current data and profile rather than stored as independently editable copies.

For example, do not separately persist a manually calculated prerequisite eligibility list that can become inconsistent with academic history.

---

## 29. Performance

The application may eventually contain thousands of courses.

Design for reasonable performance without overengineering.

Consider:

- Precomputed course indexes.
- Efficient course lookup by ID.
- Memoized derived calculations.
- Reverse prerequisite indexes.
- Indexed search.
- Avoiding unnecessary repeated requirement allocation.
- Pagination or virtualized course lists if needed.
- Lazy loading large datasets when appropriate.
- Web Workers for expensive allocation calculations, if necessary.

Keep interactions such as dragging courses and searching the catalog responsive.

Do not rerun a computationally expensive solver unnecessarily on every small UI change.

If a calculation is expensive or incomplete, communicate that honestly.

---

## 30. Data validation and testing

Testing is particularly important because the application provides academic planning information.

Incorrect results could mislead students.

### Data validation

Validate:

- Unique course identifiers.
- Valid prerequisite expressions.
- Referenced course identifiers.
- Academic term identifiers.
- Program requirement structures.
- Offering records.
- Source metadata.
- Manual overrides.
- Course equivalencies.
- Credit exclusion relationships.

Missing referenced courses should not be silently discarded.

Represent them as unresolved references.

### Prerequisite tests

Test:

- No prerequisites.
- Single prerequisite.
- AND conditions.
- OR conditions.
- Nested AND/OR conditions.
- In-progress courses.
- Prerequisites planned in earlier quarters.
- Prerequisites planned in later quarters.
- Concurrent enrollment rules.
- Minimum grades.
- Missing grades.
- Failed courses.
- Unknown prerequisites.
- Course equivalencies.
- Approved waivers.
- Permission requirements.
- Cycles in the prerequisite graph.
- Newly unlocked courses.

### Degree requirement tests

Test:

- Mandatory courses.
- Choose-N requirements.
- Unit requirements.
- Elective lists.
- Course ranges.
- Explicit exclusions.
- Course sequences.
- Duplicate credit.
- Completed versus planned coursework.
- Approved substitutions.
- Manual requirement completion.
- Unsupported requirements.

### Allocation tests

Test:

- A course eligible for multiple requirements within one program.
- Allocation cases where a greedy approach gives an incorrect result.
- Permitted overlap between programs.
- Restricted overlap between programs.
- Unique upper-division unit requirements.
- Major/minor interactions.
- Double major with a minor.
- Pinned allocations.
- Feasible and infeasible cases.
- Unknown or unsupported restrictions.

### Recommendation tests

Test:

- Required-course recommendations.
- Elective option recommendations.
- Wishlist recommendations.
- Interest-based ranking.
- Low-interest ranking.
- Explicit exclusions.
- Eligibility filtering.
- Offering-status filtering.
- GE requirement filtering.
- Required courses remaining visible despite negative preferences.

### Planner tests

Test:

- Adding and removing courses.
- Moving courses between quarters.
- Adding quarters.
- Unit calculations.
- Duplicate course detection.
- Prerequisite ordering.
- Unknown future offering warnings.
- Updating projected degree progress.
- Alternative plan isolation.
- Transitioning planned courses into completed history.

### Storage and import/export tests

Test:

- Automatic persistence.
- Reloading the application.
- Versioned profile export.
- Profile import.
- Invalid import files.
- Unknown course identifiers.
- Existing-profile preservation.
- Data migration.
- Plan CSV export.

### End-to-end tests

Test a realistic student workflow from onboarding through academic planning.

Use synthetic profiles and synthetic rule fixtures for automated tests.

Separately test real university data against manually reviewed examples.

Do not use a real student's private academic information in the public repository.

---

## 31. Demonstration profile

Include a realistic but synthetic demonstration profile.

The instructor should be able to open the deployed application and immediately explore its features.

The demo should include:

- A student with two majors.
- Several completed courses.
- Several in-progress courses.
- Some remaining degree requirements.
- A course wishlist.
- Personal subject preferences.
- A future graduation plan.
- A planned course with a prerequisite warning.
- A course expected to become eligible after the current quarter.
- An example of allowed or restricted overlap.
- Several GE requirements.
- An alternative graduation plan, if supported.

Use actual verified course and program data where possible, but fictionalize the student's personal history.

If using simplified synthetic degree rules, clearly label them as demonstration rules rather than official university requirements.

The demonstration mode must work without credentials or external services.

Loading the demo should not silently overwrite a user's existing personal profile.

---

## 32. Optional schedule generation

This is a stretch feature, not an initial requirement.

Once the planner, prerequisite engine and degree requirement engine work correctly, consider automatic graduation plan generation.

The problem could be formulated as a constraint optimization problem.

For example:

```text
x[c, q] = 1 if course c is assigned to quarter q
```

Potential constraints:

- Prerequisite ordering.
- Course availability.
- Maximum preferred units per quarter.
- Degree requirements.
- Program overlap restrictions.
- Graduation deadline.
- User-selected required courses.
- User-excluded courses.

Potential objectives:

- Minimize remaining quarters.
- Balance academic workload.
- Maximize preferred electives.
- Minimize uncertain offering dependencies.
- Preserve flexibility in future quarters.

Do not prioritize implementing this feature before the manually modifiable planner works.

If an optimizer is implemented, distinguish hard constraints from soft preferences.

Do not describe a solution as mathematically optimal unless optimality has actually been established.

---

## 33. Features explicitly outside the initial scope

Do not spend significant time on:

- User authentication.
- University account login.
- WebReg automation.
- Automatic course enrollment.
- Gradescope or Canvas integration.
- Live seat availability.
- Instructor rating aggregation.
- AI chatbots.
- AI-generated career advice.
- Full university-wide support.
- Automatic cross-device synchronization.
- Mobile native applications.
- Complicated backend infrastructure.
- Real-time scraping.
- Exact graduation scheduling optimization before the basic planner works.

These may be investigated in future versions.

The priority is a polished, useful academic discovery and planning experience.

---

## 34. Development roadmap

Do not attempt to implement the entire application at once.

Work incrementally, ensuring that each milestone produces a meaningful improvement.

### Milestone 1 — Data feasibility and technical foundation

- Inspect the existing repository and environment.
- Investigate official UCSD data sources.
- Identify which data can be collected reliably.
- Create a small representative dataset.
- Define the course, prerequisite, program and profile models.
- Establish a data verification strategy.
- Initialize React, TypeScript and Vite.
- Configure testing.
- Create a minimal deployable application.
- Verify GitHub Pages compatibility early.

Before investing heavily in interface design, establish that the data pipeline is practical.

### Milestone 2 — Academic profile and course catalog

- Implement profile onboarding.
- Implement academic history.
- Implement in-progress course tracking.
- Implement course search.
- Implement course details.
- Implement wishlist and preferences.
- Implement local persistence.
- Implement basic profile import and export.

The application should already allow browsing and recording courses.

### Milestone 3 — Prerequisite engine and discovery

- Implement structured prerequisite evaluation.
- Support completed, in-progress and planned coursework.
- Implement eligibility explanations.
- Add course offering filters.
- Implement Required, Want to take, and Can take views.
- Add personalized ranking.
- Implement newly unlocked course discovery.

This milestone should establish the core distinguishing feature of the application.

### Milestone 4 — Academic planner

- Implement future quarter data.
- Implement the drag-and-drop planner.
- Add wishlist integration.
- Compute unit totals.
- Validate prerequisite ordering.
- Display offering warnings.
- Add plan persistence.
- Support moving and removing courses safely.

### Milestone 5 — Degree requirement evaluation

- Encode verified Applied Mathematics requirements.
- Encode verified Data Science requirements.
- Implement requirement groups.
- Evaluate completed, in-progress and planned coursework.
- Implement requirement-based course exploration.
- Add requirement allocation explanations.

Do not fabricate degree data to complete this milestone.

### Milestone 6 — Multiple programs and GEs

- Implement double-major restrictions.
- Implement at least one supported minor.
- Implement combined program evaluation.
- Implement Seventh College GE requirements.
- Implement personalized GE discovery.
- Add overlap analysis.
- Add personal exceptions.

Prioritize correctness for the supported combinations.

Clearly label unsupported combinations.

### Milestone 7 — Advanced discovery and scenario planning

If time permits:

- Alternative graduation plans.
- Plan comparison.
- Hypothetical major/minor exploration.
- Strategic prerequisite suggestions.
- Limited-offering alerts.
- Course relationship visualization.
- Printable plan export.

### Milestone 8 — Polish and submission

- Review usability.
- Improve visual consistency.
- Add accessibility improvements.
- Complete synthetic demo mode.
- Run all tests.
- Verify production build.
- Verify deployed application.
- Complete README.
- Create GitHub Pages documentation.
- Add screenshots.
- Document data coverage and limitations.
- Prepare submission.txt using actual URLs.

---

## 35. Minimum acceptable release for the deadline

The specification describes the long-term vision.

However, the initial release should prioritize completing the following end-to-end functionality.

### Required for the first release

1. Real university course data for the supported departments.
2. Academic profile and course history.
3. Completed and in-progress course tracking.
4. Dynamic prerequisite evaluation.
5. Searchable course catalog.
6. Required, Want to take, and Can take discovery lists.
7. Personal interests and course wishlist.
8. Draggable future quarter planner.
9. Degree requirement tracking for the two initial majors.
10. Multiple-program support and verified overlap rules.
11. At least one supported minor.
12. Seventh College GE tracking and personalized GE exploration.
13. Requirement-based course search.
14. Browser persistence.
15. Complete profile import and export.
16. Public deployment and documentation.

### Highly desirable

- Alternative plans.
- What-if program exploration.
- Newly unlocked course lists.
- Course detail explanations.
- Manual exceptions.
- Course opportunity alerts.
- Plan CSV export.

### Stretch goals

- Interactive prerequisite graph.
- Sophisticated allocation optimization.
- Historical offering predictions.
- Automatic schedule generation.
- Automatic university dataset updates.

If the full requirement coverage cannot be completed reliably, reduce the supported data scope and document limitations.

Do not silently replace difficult functionality with fake demonstrations.

A smaller working implementation is preferable to a large interface with incorrect calculations.

---

## 36. Organic Git development

My professor requires an organic Git commit history.

Make meaningful commits throughout actual development.

Examples:

```text
Initialize CourseAtlas React application
Add UCSD course catalog data models
Implement catalog collection and validation scripts
Add academic profile and local persistence
Implement course search and details
Add structured prerequisite evaluation
Support conditional and projected eligibility
Implement personalized course discovery
Add course wishlist and interest preferences
Build draggable quarter planner
Validate future course plans
Encode Applied Mathematics requirements
Add Data Science requirement evaluation
Implement multi-program course allocation
Add personalized GE exploration
Support profile import and export
Add synthetic demonstration profile
Configure GitHub Pages deployment
Complete documentation and screenshots
```

These are illustrative milestones.

Do not fabricate commit history after implementation.

Do not backdate commits.

Inspect Git status before modifying an existing repository.

Preserve unrelated user changes.

Do not use destructive Git commands.

Do not publish or push to remote repositories unless authorized.

---

## 37. Documentation

Create a clear README explaining:

- What CourseAtlas is.
- The problem it solves.
- Supported features.
- How to run the application locally.
- How to access the deployed application.
- How to use the demo.
- How personal data is stored.
- How university data is collected.
- Which academic programs and catalog years are supported.
- Known limitations.
- How to run tests.
- How to update datasets.
- How to contribute additional academic programs.

Create a polished GitHub Pages documentation or landing page.

Include:

- Project overview.
- Motivation.
- Main functionality.
- Screenshots of the actual working application.
- Walkthrough of a representative student workflow.
- Data source explanations.
- Link to the working application.
- Link to the GitHub repository.

The documentation page and working application may live within the same GitHub Pages deployment.

Do not advertise unfinished features as completed.

Clearly state that CourseAtlas is an unofficial academic planning aid.

Students should verify important academic decisions with official university resources and academic advisors.

---

## 38. End-to-end acceptance scenario

The application should ultimately support the following realistic workflow.

1. A student opens CourseAtlas.
2. They select their college, catalog year, two majors and graduation target.
3. They import completed courses or enter them manually.
4. They mark several courses as currently in progress.
5. The dashboard updates academic progress.
6. The degree requirement engine identifies satisfied and outstanding requirements.
7. The prerequisite engine identifies academically eligible courses.
8. The student opens Discover and selects the next quarter.
9. The application generates Required, Want to take, and Can take lists.
10. The student investigates an interesting course.
11. The course detail view explains eligibility, offerings and potential degree applicability.
12. The student adds the course to a wishlist.
13. The application identifies missing prerequisites for another desired course.
14. The student opens an outstanding major requirement.
15. They discover eligible courses that could satisfy it.
16. They investigate remaining GE courses and configure personal preferences.
17. They add several courses to the future planner.
18. They drag courses between quarters.
19. The application updates unit totals, prerequisite warnings and projected degree progress.
20. They add a hypothetical minor.
21. The application evaluates additional requirements and applicable overlap rules.
22. They save an alternative future plan.
23. They mark a current course as completed.
24. Eligibility and requirement calculations automatically update.
25. Newly unlocked courses become visible.
26. They export a complete profile backup.
27. They reload the website and their information persists.
28. They import the backup into a fresh browser session and restore their profile.

The first release may omit optional scenario comparison or graph features, but the core academic workflow must work reliably.

---

## 39. Instructions for the AI coding agent

Act as a thoughtful software engineering collaborator and product designer.

I want you to make sensible architectural decisions, but I also want to participate in important product decisions.

### Before implementation

1. Inspect the existing project directory and Git repository.
2. Read any existing project instructions.
3. Review this specification carefully.
4. Investigate the official UCSD data sources.
5. Assess the feasibility of collecting course descriptions, prerequisites, offerings and degree rules.
6. Identify the most important technical risks.
7. Propose a practical data model.
8. Propose an initial application structure.
9. Identify what can be implemented reliably before December 9.
10. Save an implementation roadmap and relevant project guidance in repository documentation.

Start with the data feasibility investigation and architecture rather than immediately generating dozens of interface components.

### During implementation

- Work milestone by milestone.
- Make meaningful Git commits.
- Keep the application runnable throughout development.
- Write tests alongside the core academic logic.
- Explain significant decisions.
- Prefer maintainable, understandable solutions.
- Avoid unnecessary dependencies.
- Avoid premature optimization.
- Use verified university information.
- Clearly identify incomplete data.
- Do not invent course prerequisites or degree requirements.
- Do not use placeholder percentages or fake recommendation results in production.
- Do not claim a feature works unless it has been implemented and tested.
- Keep the interface visually consistent.
- Maintain GitHub Pages compatibility throughout development.

### Decisions requiring discussion

Ask for my input when a decision materially affects:

- The overall interface design.
- Initial academic program coverage.
- How the degree allocation engine behaves.
- Handling uncertain or unsupported requirements.
- How personal academic data is represented.
- Recommendation behavior.
- Major changes to the project scope.
- Existing project files or Git history.

Do not ask for confirmation on every minor implementation detail.

### Priorities

Prioritize, in order:

1. Academic data accuracy and transparency.
2. Correct prerequisite evaluation.
3. Useful personalized course discovery.
4. Flexible future course planning.
5. Correct degree requirement and overlap evaluation.
6. A pleasant and intuitive user interface.
7. Personal data persistence and portability.
8. Extensibility.
9. Course project submission requirements.

The long-term vision is ambitious, but the initial application should feel complete within its explicitly supported scope.

Begin by investigating the available UCSD data and proposing the implementation plan. Then work incrementally toward a functional, deployable application.

I want the final result to be something that I genuinely look forward to using whenever I plan my next academic quarter.
