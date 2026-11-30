/**
 * Plan validation. Definite errors are kept apart from uncertain warnings and informational notes.
 * An unknown future offering never makes a plan invalid, and a quarter above the student's
 * preferred units is labeled as a personal preference, not a university rule.
 */
import type { Course, Offering } from '../../models/catalog'
import type { Plan, Profile } from '../../models/profile'
import { nominalUnits } from '../../data/indexes'
import { compareTerms, sortTerms, termLabel } from '../../models/terms'
import type { StudentContext } from '../prerequisites/context'
import { evaluateCourseEligibility, type EvalNode } from '../prerequisites/evaluate'
import { isRepeatable } from './plan'

export type Severity = 'error' | 'warning' | 'info'
export type IssueKind = 'prerequisite-order' | 'prerequisite-missing' | 'prerequisite-uncertain' | 'already-taken' | 'duplicate'
  | 'duplicate-credit' | 'offering' | 'offering-unpublished' | 'workload' | 'graduate' | 'not-in-catalog' | 'after-graduation' | 'past-term'

export interface PlanIssue {
  severity: Severity
  kind: IssueKind
  message: string
  placementId?: string
  termId?: string
  courseId?: string
}

export interface TermSummary {
  termId: string
  units: number
  /** Units are a lower bound because a course has variable or unknown units. */
  partial: boolean
  overPreference: boolean
}

export interface ValidationInput {
  profile: Profile
  plan: Plan
  byId: Map<string, Course>
  offeringsByCourse: Map<string, Offering[]>
  ctx: StudentContext
  /** Quarters covered by any published offering data. */
  offeringTerms: string[]
}

function unmetCourseLeaves(tree: EvalNode, out: EvalNode[] = []): EvalNode[] {
  if (tree.truth === 'met') return out
  if (tree.expr.type === 'course') out.push(tree)
  tree.children?.forEach((c) => unmetCourseLeaves(c, out))
  return out
}

export function termSummaries(plan: Plan, byId: Map<string, Course>, preferredUnits: number): TermSummary[] {
  return plan.terms.map((termId) => {
    let units = 0
    let partial = false
    for (const p of plan.placements.filter((x) => x.termId === termId)) {
      const u = nominalUnits(byId.get(p.courseId)?.units ?? null)
      units += u.value
      if (!u.exact) partial = true
    }
    return { termId, units, partial, overPreference: units > preferredUnits }
  })
}

export function validatePlan(input: ValidationInput): PlanIssue[] {
  const { profile, plan, byId, offeringsByCourse, ctx } = input
  const issues: PlanIssue[] = []
  const dataTerms = sortTerms(input.offeringTerms)
  const lastDataTerm = dataTerms.length ? dataTerms[dataTerms.length - 1] : null
  const history = new Map<string, Set<string>>()
  for (const a of profile.attempts) if (a.courseId) history.set(a.courseId, (history.get(a.courseId) ?? new Set()).add(a.status))
  const scheduled = plan.placements.filter((p) => p.termId)
  const counts = new Map<string, number>()
  for (const p of scheduled) counts.set(p.courseId, (counts.get(p.courseId) ?? 0) + 1)
  const takenOrPlanned = (id: string) => history.get(id)?.has('completed') || history.get(id)?.has('in-progress') || scheduled.some((p) => p.courseId === id)

  for (const p of scheduled) {
    const termId = p.termId!
    const course = byId.get(p.courseId)
    const at = { placementId: p.id, termId, courseId: p.courseId }
    if (compareTerms(termId, profile.currentTerm) < 0) {
      issues.push({ ...at, severity: 'warning', kind: 'past-term', message: `${p.courseId} is planned for ${termLabel(termId)}, which has already passed. Record it in My Courses if you took it.` })
    }
    if (!course || course.catalogStatus === 'not-in-catalog') {
      issues.push({ ...at, severity: 'warning', kind: 'not-in-catalog', message: `${p.courseId} has no entry in the 2026-27 catalog, so its prerequisites and units are unknown.` })
      if (!course) continue
    }
    const repeatable = isRepeatable(course)
    const past = history.get(p.courseId)
    if (!repeatable && past?.has('completed')) issues.push({ ...at, severity: 'error', kind: 'already-taken', message: `${p.courseId} is already completed. It is planned again but is not listed as repeatable.` })
    else if (!repeatable && past?.has('in-progress')) issues.push({ ...at, severity: 'error', kind: 'already-taken', message: `${p.courseId} is in progress now and is also planned for ${termLabel(termId)}.` })
    if (!repeatable && (counts.get(p.courseId) ?? 0) > 1) issues.push({ ...at, severity: 'error', kind: 'duplicate', message: `${p.courseId} is planned more than once.` })

    // Duplicate credit: cross-listed twins, remote twins and reviewed credit exclusions.
    const twins = new Set([...course.crossListedIds, ...(course.reviewedCreditExclusions ?? [])])
    if (course.remoteVariantOf) twins.add(course.remoteVariantOf)
    if (byId.has(`${p.courseId}R`)) twins.add(`${p.courseId}R`)
    for (const twin of twins) {
      if (twin !== p.courseId && takenOrPlanned(twin)) {
        issues.push({ ...at, severity: 'error', kind: 'duplicate-credit', message: `${p.courseId} duplicates credit with ${twin}, which is ${history.get(twin)?.has('completed') ? 'completed' : history.get(twin)?.has('in-progress') ? 'in progress' : 'also planned'}.` })
      }
    }

    // Prerequisites, evaluated with everything else in this plan.
    const e = evaluateCourseEligibility(course, ctx, termId)
    if (e.state === 'not-eligible') {
      const missing = unmetCourseLeaves(e.tree)
      const tooLate = missing.filter((n) => /^(Planned for|In progress in)/.test(n.note))
      if (tooLate.length) {
        for (const n of tooLate) {
          const id = n.expr.type === 'course' ? n.expr.courseId : ''
          issues.push({ ...at, severity: 'error', kind: 'prerequisite-order', message: `${p.courseId} is planned before its prerequisite ${id}: ${n.note.charAt(0).toLowerCase()}${n.note.slice(1)}.` })
        }
      } else {
        const ids = [...new Set(missing.map((n) => (n.expr.type === 'course' ? n.expr.courseId : '')).filter(Boolean))]
        issues.push({ ...at, severity: 'error', kind: 'prerequisite-missing', message: `${p.courseId} in ${termLabel(termId)}: prerequisites not met${ids.length ? ` (missing ${ids.slice(0, 4).join(', ')}${ids.length > 4 ? '…' : ''})` : ''}.` })
      }
    } else if (e.state === 'needs-verification') {
      const tooLate = unmetCourseLeaves(e.tree).filter((n) => /^(Planned for|In progress in)/.test(n.note))
      for (const n of tooLate) {
        const id = n.expr.type === 'course' ? n.expr.courseId : ''
        issues.push({ ...at, severity: 'warning', kind: 'prerequisite-order', message: `${p.courseId} is planned before its prerequisite ${id} (${n.note.charAt(0).toLowerCase()}${n.note.slice(1)}). Only another route, such as instructor consent, would allow this order.` })
      }
      if (!tooLate.length) issues.push({ ...at, severity: 'warning', kind: 'prerequisite-uncertain', message: `${p.courseId} in ${termLabel(termId)}: eligibility depends on something that needs verification (permission, an exam, a grade or unclear catalog wording).` })
    }

    // Offerings: a missing listing is uncertain, never an error.
    const offerings = offeringsByCourse.get(p.courseId) ?? []
    const listed = offerings.some((o) => o.termId === termId && o.status !== 'not-offered')
    if (!listed) {
      if (lastDataTerm && compareTerms(termId, lastDataTerm) > 0) {
        issues.push({ ...at, severity: 'info', kind: 'offering-unpublished', message: `No offering data is published yet for ${termLabel(termId)}.` })
      } else {
        const elsewhere = [...new Set(offerings.filter((o) => o.status === 'tentative' && compareTerms(o.termId, profile.currentTerm) >= 0).map((o) => termLabel(o.termId)))]
        issues.push({ ...at, severity: elsewhere.length ? 'warning' : 'info', kind: 'offering',
          message: elsewhere.length
            ? `${p.courseId} is not listed for ${termLabel(termId)} in the department's tentative schedule. It is listed for ${elsewhere.join(', ')}.`
            : `${p.courseId} has no published listing for ${termLabel(termId)}. That does not mean it won't be offered.` })
      }
    }
    if (course.level === 'graduate') issues.push({ ...at, severity: 'info', kind: 'graduate', message: `${p.courseId} is a graduate course. Undergraduate enrollment usually needs approval.` })
    if (profile.graduationTerm && compareTerms(termId, profile.graduationTerm) > 0) {
      issues.push({ ...at, severity: 'warning', kind: 'after-graduation', message: `${p.courseId} is planned after your expected graduation (${termLabel(profile.graduationTerm)}).` })
    }
  }

  const preferred = plan.preferredUnits ?? profile.workload.preferredUnits
  for (const s of termSummaries(plan, byId, preferred)) {
    if (s.overPreference) issues.push({ severity: 'info', kind: 'workload', termId: s.termId, message: `${termLabel(s.termId)} has ${s.units}${s.partial ? '+' : ''} units, above your preferred ${preferred}. This is your preference, not a university limit.` })
  }
  return issues
}

export const SEVERITY_ORDER: Record<Severity, number> = { error: 0, warning: 1, info: 2 }
