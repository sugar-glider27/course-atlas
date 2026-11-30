/**
 * Unlock analysis by comparing eligibility before and after a hypothetical completion, never by
 * counting prerequisite-graph edges. A course that needs A and B is not unlocked by A alone; it
 * is at most "closer".
 */
import type { Course } from '../../models/catalog'
import type { StudentContext } from './context'
import { evaluateCourseEligibility, evaluateExpr, type EvalNode } from './evaluate'

export interface Catalog {
  byId: Map<string, Course>
  mentionedBy: Map<string, string[]>
}

/** A copy of the context in which the given courses count as already completed. */
export function withCompleted(ctx: StudentContext, courseIds: string[], byId: Map<string, Course>): StudentContext {
  const extra = new Set(courseIds)
  return {
    ...ctx,
    recordsFor: (id) => {
      const base = ctx.recordsFor(id)
      const aliases = [id, ...(byId.get(id)?.crossListedIds ?? [])].filter((x) => extra.has(x))
      return [...base, ...aliases.map((via) => ({ record: { kind: 'completed' as const, termId: null }, via }))]
    },
  }
}

/**
 * How far a course is from eligibility: the number of top-level required parts that are not met.
 * (For "A and (B or C) and D" with only A done, this is 2.)
 */
export function unmetParts(tree: EvalNode): number {
  if (tree.truth === 'met') return 0
  if (tree.expr.type === 'all' && tree.children) return tree.children.filter((c) => c.truth !== 'met').length
  return 1
}

const isEligible = (truth: EvalNode['truth']) => truth === 'met'

export interface UnlockResult {
  /** Courses that become eligible (all known conditions met) after completing the course. */
  unlocked: string[]
  /** Courses that get closer but still need something else. */
  closer: string[]
}

/** What completing `courseId` would change for the courses that mention it, evaluated for `target`. */
export function unlocksOf(courseId: string, ctx: StudentContext, target: string, catalog: Catalog, among?: Set<string>): UnlockResult {
  const after = withCompleted(ctx, [courseId], catalog.byId)
  const unlocked: string[] = []
  const closer: string[] = []
  const dependents = new Set([courseId, ...(catalog.byId.get(courseId)?.crossListedIds ?? [])].flatMap((id) => catalog.mentionedBy.get(id) ?? []))
  for (const dep of dependents) {
    if (among && !among.has(dep)) continue
    const course = catalog.byId.get(dep)
    if (!course || dep === courseId) continue
    const b = evaluateExpr(course.prerequisites, ctx, target)
    if (isEligible(b.truth)) continue
    const a = evaluateExpr(course.prerequisites, after, target)
    if (isEligible(a.truth)) unlocked.push(dep)
    else if (unmetParts(a) < unmetParts(b)) closer.push(dep)
  }
  return { unlocked: unlocked.sort(), closer: closer.sort() }
}

/** Courses whose eligibility for `target` depends on finishing in-progress work (state "expected"). */
export function availableAfterCurrentQuarter(courses: Course[], ctx: StudentContext, target: string, isDone: (id: string) => boolean): Course[] {
  return courses.filter((c) => !isDone(c.id) && evaluateCourseEligibility(c, ctx, target).state === 'expected')
}

export interface MissingStep {
  /** One requirement: a single course, or a set of alternatives where any one would do. */
  options: string[]
  /** For a single missing course, what it in turn still needs (depth-limited, cycle-safe). */
  needs: MissingStep[]
}

/** The prerequisite path still missing for a course, followed through single-course requirements. */
export function missingPath(courseId: string, ctx: StudentContext, target: string, byId: Map<string, Course>, depth = 4, seen = new Set<string>()): MissingStep[] {
  const course = byId.get(courseId)
  if (!course || seen.has(courseId) || depth === 0) return []
  const nextSeen = new Set(seen).add(courseId)
  const tree = evaluateExpr(course.prerequisites, ctx, target)
  const steps: MissingStep[] = []
  const collect = (n: EvalNode) => {
    if (n.truth === 'met') return
    if (n.expr.type === 'course') {
      const id = n.expr.courseId
      steps.push({ options: [id], needs: missingPath(id, ctx, target, byId, depth - 1, nextSeen) })
    } else if (n.expr.type === 'any' && n.children) {
      const ids = n.children.flatMap((c) => (c.expr.type === 'course' && c.truth !== 'met' ? [c.expr.courseId] : []))
      if (ids.length === n.children.length) steps.push({ options: ids, needs: [] })
      else n.children.forEach(collect) // mixed alternatives (courses, permission, exams): list each part
    } else if (n.expr.type === 'all' && n.children) {
      n.children.forEach(collect)
    }
  }
  collect(tree)
  return steps
}

export interface StrategicSuggestion {
  courseId: string
  unlocks: string[]
  closer: string[]
}

/** Prerequisites that would move the most target courses (e.g. the wishlist) toward eligibility. */
export function strategicPrerequisites(targets: string[], ctx: StudentContext, term: string, catalog: Catalog, isDoneOrPlanned: (id: string) => boolean, limit = 6): StrategicSuggestion[] {
  const targetSet = new Set(targets)
  const candidates = new Set<string>()
  for (const id of targets) {
    const course = catalog.byId.get(id)
    if (!course) continue
    const tree = evaluateExpr(course.prerequisites, ctx, term)
    const walk = (n: EvalNode) => {
      if (n.truth === 'met') return
      if (n.expr.type === 'course') candidates.add(n.expr.courseId)
      n.children?.forEach(walk)
    }
    walk(tree)
  }
  const out: StrategicSuggestion[] = []
  for (const c of candidates) {
    if (isDoneOrPlanned(c) || !catalog.byId.has(c)) continue
    const r = unlocksOf(c, ctx, term, catalog, targetSet)
    if (r.unlocked.length + r.closer.length > 0) out.push({ courseId: c, unlocks: r.unlocked, closer: r.closer })
  }
  return out.sort((a, b) => b.unlocks.length - a.unlocks.length || b.closer.length - a.closer.length || a.courseId.localeCompare(b.courseId)).slice(0, limit)
}
