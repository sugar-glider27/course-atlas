/**
 * The student's situation, as the prerequisite engine sees it: what was completed (with grades),
 * what is in progress, what the active plan places in which quarter, and which approved exceptions
 * apply. Built from the profile, never stored.
 */
import type { Course } from '../../models/catalog'
import type { Plan, Profile } from '../../models/profile'
import { compareTerms } from '../../models/terms'
import { nominalUnits } from '../../data/indexes'

export type RecordKind = 'completed' | 'in-progress' | 'planned'

export interface CourseRecord {
  kind: RecordKind
  /** null: completed with no quarter recorded (treated as before every future quarter). */
  termId: string | null
  grade?: string
}

export interface StudentContext {
  currentTerm: string
  /** courseId → records that can count as that course (its own, cross-listings and approved equivalencies). */
  recordsFor: (courseId: string) => { record: CourseRecord; via: string }[]
  /** Courses whose prerequisites were waived by an approved exception. */
  waived: Set<string>
  /** Units earned (completed), in progress, and planned per quarter, for class standing. */
  units: { completed: number; inProgress: number; plannedByTerm: Map<string, number>; partial: boolean }
}

export function buildContext(profile: Profile, plan: Plan | undefined, byId: Map<string, Course>): StudentContext {
  const own = new Map<string, CourseRecord[]>()
  const push = (id: string, r: CourseRecord) => own.set(id, [...(own.get(id) ?? []), r])
  let completedUnits = 0
  let inProgressUnits = 0
  let partial = false
  for (const a of profile.attempts) {
    const units = a.units ?? (a.custom ? a.custom.units : undefined)
    const course = a.courseId ? byId.get(a.courseId) : undefined
    const u = units !== undefined ? { value: units, exact: true } : course ? nominalUnits(course.units) : { value: 0, exact: false }
    if (!u.exact) partial = true
    if (a.status === 'completed') completedUnits += u.value
    if (a.status === 'in-progress') inProgressUnits += u.value
    if (!a.courseId) continue
    if (a.status === 'completed') push(a.courseId, { kind: 'completed', termId: a.termId, grade: a.grade })
    else if (a.status === 'in-progress') push(a.courseId, { kind: 'in-progress', termId: a.termId ?? profile.currentTerm })
    // Failed and withdrawn attempts never satisfy a prerequisite.
  }
  const plannedByTerm = new Map<string, number>()
  for (const p of plan?.placements ?? []) {
    if (!p.termId) continue // unscheduled courses do not count toward any quarter
    push(p.courseId, { kind: 'planned', termId: p.termId })
    const course = byId.get(p.courseId)
    const u = course ? nominalUnits(course.units) : { value: 0, exact: false }
    if (!u.exact) partial = true
    plannedByTerm.set(p.termId, (plannedByTerm.get(p.termId) ?? 0) + u.value)
  }

  // What counts as a course: the course itself, its cross-listings, and approved equivalencies or
  // substitutions (taken course → course it stands in for). Hoped-for exceptions never count.
  const standsFor = new Map<string, string[]>()
  for (const e of profile.exceptions) {
    if (e.status !== 'approved' || !e.courseId || !e.targetCourseId) continue
    if (e.kind === 'equivalency' || e.kind === 'substitution') standsFor.set(e.targetCourseId, [...(standsFor.get(e.targetCourseId) ?? []), e.courseId])
  }
  const recordsFor = (courseId: string) => {
    const ids = [courseId, ...(byId.get(courseId)?.crossListedIds ?? []), ...(standsFor.get(courseId) ?? [])]
    return [...new Set(ids)].flatMap((via) => (own.get(via) ?? []).map((record) => ({ record, via })))
  }
  const waived = new Set(profile.exceptions.filter((e) => e.status === 'approved' && e.kind === 'prerequisite-waiver' && e.targetCourseId).map((e) => e.targetCourseId!))
  return { currentTerm: profile.currentTerm, recordsFor, waived, units: { completed: completedUnits, inProgress: inProgressUnits, plannedByTerm, partial } }
}

/** Units expected before a target quarter, split by how certain they are. */
export function unitsBefore(ctx: StudentContext, targetTerm: string): { completed: number; withInProgress: number; withPlanned: number } {
  const future = compareTerms(targetTerm, ctx.currentTerm) > 0
  const withInProgress = ctx.units.completed + (future ? ctx.units.inProgress : 0)
  let planned = 0
  for (const [term, units] of ctx.units.plannedByTerm) {
    if (compareTerms(term, ctx.currentTerm) > 0 && compareTerms(term, targetTerm) < 0) planned += units
  }
  return { completed: ctx.units.completed, withInProgress, withPlanned: withInProgress + planned }
}
