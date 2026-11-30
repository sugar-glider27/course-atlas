/**
 * "How close am I to each minor?" Every encoded minor is evaluated beside the student's declared majors,
 * as if it were added to the active plan. Results are counts and course lists, never a percentage:
 * requirements met, courses that already count, an estimate of courses still needed, the courses shared
 * with the majors against the policy limit, and incompatible combinations. Manual checks are listed
 * separately and never counted as met.
 */
import type { Course } from '../../models/catalog'
import type { Plan, Profile } from '../../models/profile'
import type { OverlapPolicies, ProgramV2 } from '../../models/programs'
import { evaluateProgramView, type CoursesNeeded, type Horizon, type ProgramResult, type ProgramView } from './evaluate'
import { analyzeOverlap, coursesUsed, type OverlapCheck } from './overlap'
import { selectedPrograms } from './selections'

export interface MinorFit {
  program: ProgramV2
  view: ProgramView
  /** Already declared in the profile, or being explored in the active plan. */
  status: 'declared' | 'exploring' | 'not-selected'
  /** Requirements with rules the app can check (manual checks and non-applicable ones excluded). */
  checkable: number
  met: number
  inProgress: number
  planned: number
  manual: number
  needsReview: number
  /** Courses from the student's history (completed or in progress) that count toward the minor. */
  counting: string[]
  /** Courses that count only because they are in the plan. */
  countingPlanned: string[]
  /** Estimated courses still needed beyond completed and in-progress courses, and beyond the plan. */
  neededNow: CoursesNeeded
  neededAfterPlan: CoursesNeeded
  /** Major/minor sharing at the plan horizon, or null when no major is declared. */
  sharing: OverlapCheck | null
  incompatible: OverlapCheck[]
}

/** Courses still needed for a whole program: exclusive requirements add up; aggregates are lower bounds. */
export function programCoursesNeeded(result: ProgramResult): CoursesNeeded {
  let exclusive = 0
  let aggregate = 0
  let approximate = false
  for (const r of result.requirements) {
    if (!r.coursesNeeded) continue
    approximate ||= r.coursesNeeded.approximate
    if (r.requirement.rule.type === 'aggregate') aggregate = Math.max(aggregate, r.coursesNeeded.courses)
    else exclusive += r.coursesNeeded.courses
  }
  return { courses: Math.max(exclusive, aggregate), approximate }
}

interface Inputs {
  profile: Profile
  plan: Plan | undefined
  programs: ProgramV2[]
  policies: OverlapPolicies
  byId: Map<string, Course>
}

/** The catalog year to compare a minor in: the declared one, else the year the majors follow, else the latest. */
function yearFor(id: string, profile: Profile, programs: ProgramV2[]): ProgramV2 | undefined {
  const versions = programs.filter((p) => p.id === id)
  const declared = profile.programs.find((p) => p.programId === id)?.catalogYear
  const majorsYear = profile.programs[0]?.catalogYear
  return versions.find((p) => p.catalogYear === declared)
    ?? versions.find((p) => p.catalogYear === majorsYear)
    ?? [...versions].sort((a, b) => b.catalogYear.localeCompare(a.catalogYear))[0]
}

export function compareMinors({ profile, plan, programs, policies, byId }: Inputs): MinorFit[] {
  const ids = [...new Set(programs.filter((p) => p.type === 'minor').map((p) => p.id))]
  const majors = selectedPrograms(profile, plan, programs)
    .filter((s) => s.program?.type === 'major' && !s.hypothetical)
    .map((s) => ({ view: evaluateProgramView(s.program!, profile, plan, byId), hypothetical: false }))
  const horizon: Horizon = 'planned'

  return ids.flatMap((id) => {
    const program = yearFor(id, profile, programs)
    if (!program) return []
    const declared = profile.programs.some((p) => p.programId === id)
    const exploring = !declared && (plan?.hypotheticalPrograms ?? []).some((h) => h.programId === id)
    const view = evaluateProgramView(program, profile, plan, byId)
    const report = analyzeOverlap([...majors, { view, hypothetical: !declared }], policies, byId, horizon)
    const applicable = view.requirements.filter((r) => r.state !== 'not-applicable')
    const now = coursesUsed(view, 'in-progress')
    return [{
      program, view,
      status: declared ? 'declared' : exploring ? 'exploring' : 'not-selected',
      checkable: applicable.filter((r) => r.state !== 'manual').length,
      met: view.counts.completed + view.counts.exception + view.counts['needs-verification'],
      inProgress: view.counts['in-progress'],
      planned: view.counts.planned,
      manual: view.counts.manual,
      needsReview: applicable.filter((r) => r.requirement.verification === 'needs-review').length,
      counting: now,
      countingPlanned: coursesUsed(view, 'planned').filter((c) => !now.includes(c)),
      neededNow: programCoursesNeeded(view.byHorizon['in-progress']),
      neededAfterPlan: programCoursesNeeded(view.byHorizon.planned),
      sharing: report.checks.find((c) => c.id.startsWith(`minor-${program.id}-`)) ?? null,
      incompatible: report.checks.filter((c) => c.id.startsWith('incompatible-')),
    } satisfies MinorFit]
  }).sort((a, b) =>
    Number(b.status === 'declared') - Number(a.status === 'declared')
    || Number(a.incompatible.some((c) => c.status === 'violation')) - Number(b.incompatible.some((c) => c.status === 'violation'))
    || a.neededNow.courses - b.neededNow.courses
    || a.program.name.localeCompare(b.program.name))
}
