/**
 * Unit totals from academic history. Rules:
 * - Completed attempts earn units; failed and withdrawn attempts earn none (they count as attempted).
 * - A non-repeatable course completed twice, or two cross-listed courses, earn units once.
 * - Variable-unit courses without recorded units, and courses without catalog units, make the total partial.
 */
import type { Course } from '../models/catalog'
import type { Attempt, Profile } from '../models/profile'
import { nominalUnits } from '../data/indexes'

export interface UnitTotals {
  earned: number
  inProgress: number
  attempted: number
  transfer: number
  exam: number
  /** True when at least one number is a lower bound. */
  partial: boolean
  notes: string[]
}

export function attemptUnits(a: Attempt, course: Course | undefined): { value: number; exact: boolean } {
  if (a.units !== undefined) return { value: a.units, exact: true }
  if (a.custom) return { value: a.custom.units, exact: true }
  return course ? nominalUnits(course.units) : { value: 0, exact: false }
}

export function computeUnitTotals(profile: Profile, byId: Map<string, Course>): UnitTotals {
  const t: UnitTotals = { earned: 0, inProgress: 0, attempted: 0, transfer: 0, exam: 0, partial: false, notes: [] }
  const credited = new Set<string>() // course identities already earning units
  const identity = (courseId: string): string[] => [courseId, ...(byId.get(courseId)?.crossListedIds ?? [])]
  for (const a of profile.attempts) {
    const course = a.courseId ? byId.get(a.courseId) : undefined
    const u = attemptUnits(a, course)
    if (!u.exact) t.partial = true
    if (a.status === 'in-progress') { t.inProgress += u.value; continue }
    t.attempted += u.value
    if (a.status !== 'completed') continue
    if (a.courseId) {
      const repeatable = (course?.repeatableText.length ?? 0) > 0
      if (!repeatable && identity(a.courseId).some((id) => credited.has(id))) {
        t.notes.push(`${a.courseId} is recorded more than once, or together with its cross-listed course, so its units count only once.`)
        continue
      }
      if (repeatable && credited.has(a.courseId) && !t.notes.some((n) => n.startsWith(a.courseId!))) {
        t.notes.push(`${a.courseId} can be repeated, so every time counts. The app doesn't check the catalog's limit on repeats.`)
      }
      credited.add(a.courseId)
    }
    t.earned += u.value
    if (a.credit === 'transfer') t.transfer += u.value
    if (a.credit === 'exam') t.exam += u.value
  }
  if (t.partial) t.notes.push('Some units are unknown or variable, so totals are lower bounds.')
  return t
}
