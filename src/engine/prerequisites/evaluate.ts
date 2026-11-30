/**
 * Prerequisite evaluation relative to a target quarter.
 *
 * Every node evaluates to met / unmet / uncertain, and a met node records its basis, which is the
 * weakest source it relies on: completed (or an approved exception) < in progress < planned in an
 * earlier quarter < same quarter (only where concurrent enrollment is allowed).
 *
 * - ALL: unmet if any child is unmet; met if every child is met (basis = weakest child);
 *   otherwise uncertain.
 * - ANY: met if any child is met (basis = the strongest met child); otherwise uncertain if any
 *   child is uncertain; otherwise unmet.
 * - Permission, exams and text that was not understood are uncertain. They are never assumed met.
 * - Failed and withdrawn attempts never count. A completed course with no recorded grade is
 *   uncertain where a minimum grade applies.
 */
import type { Course, Prereq } from '../../models/catalog'
import { compareTerms, termLabel } from '../../models/terms'
import type { StudentContext } from './context'
import { unitsBefore } from './context'

export type Truth = 'met' | 'unmet' | 'uncertain'
export type Basis = 'completed' | 'exception' | 'in-progress' | 'planned' | 'same-term'
const BASIS_RANK: Record<Basis, number> = { completed: 0, exception: 0, 'in-progress': 1, planned: 2, 'same-term': 3 }

export interface EvalNode {
  expr: Prereq
  truth: Truth
  basis?: Basis
  /** For a met course leaf: the course that satisfied it (itself, a cross-listing or an equivalency). */
  via?: string
  /** Human-readable status, e.g. "Completed Fall 2025 (A-)" or "Planned for Spring 2027, too late". */
  note: string
  children?: EvalNode[]
}

export type EligibilityState = 'eligible-now' | 'expected' | 'per-plan' | 'not-eligible' | 'needs-verification'

export interface Eligibility {
  state: EligibilityState
  tree: EvalNode
  /** True when the prerequisite data itself is unreviewed or ambiguous (independent of the state). */
  dataCaveat: boolean
  waived: boolean
  targetTerm: string
}

const GRADE_ORDER = ['F', 'D-', 'D', 'D+', 'C-', 'C', 'C+', 'B-', 'B', 'B+', 'A-', 'A', 'A+']

/** Does a recorded grade meet a minimum? P (pass) means C- or better for UCSD undergraduates. */
export function gradeMeets(grade: string | undefined, minimum: string | undefined): Truth {
  if (!minimum) return grade && ['F', 'NP', 'U', 'W', 'I'].includes(grade) ? 'unmet' : 'met'
  if (!grade) return 'uncertain'
  const min = GRADE_ORDER.indexOf(minimum.replace('–', '-'))
  if (grade === 'P' || grade === 'S') return min <= GRADE_ORDER.indexOf('C-') ? 'met' : 'uncertain'
  const g = GRADE_ORDER.indexOf(grade)
  if (g === -1 || min === -1) return 'uncertain'
  return g >= min ? 'met' : 'unmet'
}

const STANDING_UNITS: Record<string, number | null> = {
  'lower-division': 0, sophomore: 45, junior: 90, 'upper-division': 90, senior: 135, graduate: null,
}

export function evaluateExpr(expr: Prereq, ctx: StudentContext, target: string): EvalNode {
  switch (expr.type) {
    case 'none':
      return { expr, truth: 'met', basis: 'completed', note: 'No prerequisites' }
    case 'course':
      return evaluateCourse(expr, ctx, target)
    case 'all': {
      const children = expr.children.map((c) => evaluateExpr(c, ctx, target))
      if (children.some((c) => c.truth === 'unmet')) return { expr, truth: 'unmet', children, note: 'Not all conditions are met' }
      if (children.every((c) => c.truth === 'met')) {
        const basis = children.reduce<Basis>((w, c) => (BASIS_RANK[c.basis!] > BASIS_RANK[w] ? c.basis! : w), 'completed')
        return { expr, truth: 'met', basis, children, note: 'All conditions met' }
      }
      return { expr, truth: 'uncertain', children, note: 'Some conditions need verification' }
    }
    case 'any': {
      const children = expr.children.map((c) => evaluateExpr(c, ctx, target))
      const met = children.filter((c) => c.truth === 'met').sort((a, b) => BASIS_RANK[a.basis!] - BASIS_RANK[b.basis!])
      if (met.length) return { expr, truth: 'met', basis: met[0].basis, children, note: 'Satisfied through one alternative' }
      if (children.some((c) => c.truth === 'uncertain')) return { expr, truth: 'uncertain', children, note: 'An alternative needs verification' }
      return { expr, truth: 'unmet', children, note: 'No alternative is met yet' }
    }
    case 'standing': {
      const needed = STANDING_UNITS[expr.minimum]
      if (needed === undefined) return { expr, truth: 'uncertain', note: `${expr.minimum} standing (not understood)` }
      if (needed === null) return { expr, truth: 'unmet', note: 'Requires graduate standing. Undergraduates may need instructor or department consent.' }
      const u = unitsBefore(ctx, target)
      const label = `${expr.minimum.replace('-', ' ')} standing (${needed}+ units)`
      if (u.completed >= needed) return { expr, truth: 'met', basis: 'completed', note: `${label}: met with ${u.completed} units` }
      if (u.withInProgress >= needed && compareTerms(target, ctx.currentTerm) > 0) return { expr, truth: 'met', basis: 'in-progress', note: `${label}: expected after this quarter` }
      if (u.withPlanned >= needed) return { expr, truth: 'met', basis: 'planned', note: `${label}: reached according to your plan` }
      if (ctx.units.partial) return { expr, truth: 'uncertain', note: `${label}: ${u.withPlanned} known units; some units are unknown` }
      return { expr, truth: 'unmet', note: `${label}: ${u.withPlanned} units expected by ${termLabel(target)}` }
    }
    case 'permission':
      return { expr, truth: 'uncertain', note: `Requires permission: ${expr.description}` }
    case 'exam':
      return { expr, truth: 'uncertain', note: `Exam or placement route: ${expr.description}. Check your official record.` }
    case 'program':
      return { expr, truth: 'uncertain', note: 'Program membership is checked by the department' }
    case 'unknown':
      return { expr, truth: 'uncertain', note: `Condition not understood: “${expr.rawText}”` }
  }
}

function evaluateCourse(expr: Extract<Prereq, { type: 'course' }>, ctx: StudentContext, target: string): EvalNode {
  const future = compareTerms(target, ctx.currentTerm) > 0
  const found: { best: EvalNode | null } = { best: null }
  let uncertain: EvalNode | null = null
  let tooLate: string | null = null
  const consider = (n: EvalNode) => {
    if (!found.best || BASIS_RANK[n.basis!] < BASIS_RANK[found.best.basis!]) found.best = n
  }
  for (const { record, via } of ctx.recordsFor(expr.courseId)) {
    const alias = via !== expr.courseId ? ` (as ${via})` : ''
    if (record.kind === 'completed') {
      if (record.termId && compareTerms(record.termId, target) >= 0) continue
      const g = gradeMeets(record.grade, expr.minimumGrade)
      const when = record.termId ? ` ${termLabel(record.termId)}` : ''
      if (g === 'met') consider({ expr, truth: 'met', basis: 'completed', via, note: `Completed${when}${record.grade ? ` (${record.grade})` : ''}${alias}` })
      else if (g === 'uncertain') uncertain ??= { expr, truth: 'uncertain', via, note: `Completed${when}${alias}, but the grade needed (${expr.minimumGrade} or better) can't be confirmed` }
      else tooLate ??= `Completed${alias} with ${record.grade}, below the required ${expr.minimumGrade}`
    } else if (record.kind === 'in-progress') {
      const term = record.termId ?? ctx.currentTerm
      const order = compareTerms(term, target)
      if (order < 0) consider({ expr, truth: 'met', basis: 'in-progress', via, note: `In progress${alias}${expr.minimumGrade ? `; assumes a grade of ${expr.minimumGrade} or better` : ''}` })
      else if (order === 0 && expr.concurrentAllowed) consider({ expr, truth: 'met', basis: 'same-term', via, note: `Taken in the same quarter${alias} (concurrent enrollment allowed)` })
      else tooLate ??= `In progress in ${termLabel(term)}${alias}, which is not before ${termLabel(target)}`
    } else if (record.termId) {
      const order = compareTerms(record.termId, target)
      if (!future && order < 0) continue
      if (order < 0) consider({ expr, truth: 'met', basis: 'planned', via, note: `Planned for ${termLabel(record.termId)}${alias}` })
      else if (order === 0 && expr.concurrentAllowed) consider({ expr, truth: 'met', basis: 'same-term', via, note: `Planned in the same quarter${alias} (concurrent enrollment allowed)` })
      else tooLate ??= `Planned for ${termLabel(record.termId)}${alias}, ${order === 0 ? 'the same quarter' : 'later'}, so it is not complete in time`
    }
  }
  if (found.best) return found.best
  if (uncertain) return uncertain
  return { expr, truth: 'unmet', note: tooLate ?? 'Not taken or planned' }
}

export function evaluateCourseEligibility(course: Course, ctx: StudentContext, target: string): Eligibility {
  const dataCaveat = course.prerequisiteVerification === 'needs-review' || course.prerequisiteVerification === 'unknown'
  if (ctx.waived.has(course.id)) {
    const tree: EvalNode = { expr: course.prerequisites, truth: 'met', basis: 'exception', note: 'Prerequisites waived by an approved exception' }
    return { state: 'eligible-now', tree, dataCaveat: false, waived: true, targetTerm: target }
  }
  const tree = evaluateExpr(course.prerequisites, ctx, target)
  return { state: stateOf(tree), tree, dataCaveat, waived: false, targetTerm: target }
}

export function stateOf(tree: EvalNode): EligibilityState {
  if (tree.truth === 'unmet') return 'not-eligible'
  if (tree.truth === 'uncertain') return 'needs-verification'
  switch (tree.basis) {
    case 'completed':
    case 'exception':
      return 'eligible-now'
    case 'in-progress':
      return 'expected'
    default:
      return 'per-plan'
  }
}

export const STATE_LABEL: Record<EligibilityState, string> = {
  'eligible-now': 'Eligible now',
  expected: 'Expected after this quarter',
  'per-plan': 'Eligible according to plan',
  'not-eligible': 'Not eligible yet',
  'needs-verification': 'Needs verification',
}

/** Flatten an evaluation into the summary lists the spec asks for. */
export function summarize(tree: EvalNode): { completed: EvalNode[]; inProgress: EvalNode[]; planned: EvalNode[]; missing: EvalNode[]; uncertain: EvalNode[] } {
  const out = { completed: [] as EvalNode[], inProgress: [] as EvalNode[], planned: [] as EvalNode[], missing: [] as EvalNode[], uncertain: [] as EvalNode[] }
  const walk = (n: EvalNode, inSatisfiedAny: boolean) => {
    if (n.children) {
      const satisfiedAny = n.expr.type === 'any' && n.truth === 'met'
      for (const c of n.children) walk(c, inSatisfiedAny || satisfiedAny)
      return
    }
    if (n.truth === 'met') {
      if (n.basis === 'completed' || n.basis === 'exception') out.completed.push(n)
      else if (n.basis === 'in-progress' || n.basis === 'same-term') out.inProgress.push(n)
      else out.planned.push(n)
    } else if (!inSatisfiedAny) {
      if (n.truth === 'unmet') out.missing.push(n)
      else out.uncertain.push(n)
    }
  }
  walk(tree, false)
  return out
}
