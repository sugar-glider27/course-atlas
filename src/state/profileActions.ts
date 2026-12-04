/**
 * Profile mutations as plain functions on a draft copy. The store clones the profile, applies
 * one of these, stamps updatedAt and saves. Keeping them pure makes them unit-testable.
 */
import { versionsOf } from '../data/indexes'
import type { Course } from '../models/catalog'
import { newId, type Attempt, type PreferenceLevel, type Profile, type ProgramSelection } from '../models/profile'

export type AttemptInput = Omit<Attempt, 'id'>

export function addAttempt(p: Profile, input: AttemptInput): string {
  const id = newId('att')
  p.attempts.push({ ...input, id })
  // Completing or starting a course that was planned turns the plan entry into history in every
  // plan, so it is never counted as both history and future coursework.
  if (input.courseId && (input.status === 'completed' || input.status === 'in-progress')) {
    for (const plan of p.plans) plan.placements = plan.placements.filter((x) => x.courseId !== input.courseId)
  }
  return id
}

export function updateAttempt(p: Profile, id: string, changes: Partial<AttemptInput>): void {
  const a = p.attempts.find((x) => x.id === id)
  if (!a) return
  Object.assign(a, changes)
  for (const key of Object.keys(a) as (keyof Attempt)[]) if (a[key] === undefined) delete a[key]
}

/** Move a saved course to where another one is, shifting the rest. */
export function moveWishlist(p: Profile, courseId: string, targetId: string): void {
  const from = p.wishlist.findIndex((w) => w.courseId === courseId)
  const to = p.wishlist.findIndex((w) => w.courseId === targetId)
  if (from === -1 || to === -1) return
  const [moving] = p.wishlist.splice(from, 1)
  p.wishlist.splice(to, 0, moving)
}

/** Count a course toward these majors only, or let CourseAtlas decide again with null. */
export function setCountsToward(p: Profile, courseId: string, programIds: string[] | null): void {
  if (programIds === null || programIds.length === 0) delete p.countsToward[courseId]
  else p.countsToward[courseId] = programIds
}

/** Turn custom credit into credit for a UC San Diego course, keeping its units and where it came from. */
export function countAsCourse(p: Profile, attemptId: string, courseId: string): void {
  const a = p.attempts.find((x) => x.id === attemptId)
  if (!a?.custom) return
  const source = [a.source, a.custom.code, a.custom.title].filter(Boolean).join(' · ').slice(0, 200)
  updateAttempt(p, attemptId, { courseId, custom: undefined, units: a.units ?? a.custom.units, source })
}

/** Choose or unchoose one option of a requirement that offers several. */
export function toggleOption(p: Profile, programId: string, requirementId: string, option: string): void {
  const entry = p.chosenOptions.find((c) => c.programId === programId && c.requirementId === requirementId)
  const options = entry?.options.includes(option) ? entry.options.filter((o) => o !== option) : [...(entry?.options ?? []), option]
  p.chosenOptions = p.chosenOptions.filter((c) => c !== entry)
  if (options.length) p.chosenOptions.push({ programId, requirementId, options })
}

export function removeAttempt(p: Profile, id: string): void {
  p.attempts = p.attempts.filter((x) => x.id !== id)
}

export function setCoursePreference(p: Profile, courseId: string, level: PreferenceLevel | null): void {
  if (level === null || level === 'neutral') delete p.preferences.courses[courseId]
  else p.preferences.courses[courseId] = level
}

export function setTopicPreference(p: Profile, area: 'departments' | 'topics', key: string, level: PreferenceLevel | null): void {
  if (level === null || level === 'neutral') delete p.preferences[area][key]
  else p.preferences[area][key] = level
}

export function isWishlisted(p: Profile, courseId: string): boolean {
  return p.wishlist.some((w) => w.courseId === courseId)
}

export function toggleWishlist(p: Profile, courseId: string, now = new Date()): boolean {
  if (isWishlisted(p, courseId)) {
    p.wishlist = p.wishlist.filter((w) => w.courseId !== courseId)
    return false
  }
  p.wishlist.push({ courseId, addedAt: now.toISOString() })
  return true
}

export function setNote(p: Profile, courseId: string, text: string): void {
  if (text.trim()) p.notes[courseId] = text
  else delete p.notes[courseId]
}

export function setPrograms(p: Profile, programs: ProgramSelection[]): void {
  p.programs = programs
}

/** Attempts for one course, most recent last (by entry order, since a term may be unknown). */
export function attemptsFor(p: Profile, courseId: string): Attempt[] {
  return p.attempts.filter((a) => a.courseId === courseId)
}

export type HistoryStatus = 'completed' | 'in-progress' | 'failed' | 'withdrawn' | null

/** The most meaningful status of a course in the student's history: completed > in progress > failed > withdrawn. */
/** Whether a course was taken. Its remote or original version counts as the same course. */
export function historyStatus(p: Profile, courseId: string, byId: Map<string, Course>): HistoryStatus {
  const statuses = new Set(versionsOf(courseId, byId).flatMap((id) => attemptsFor(p, id)).map((a) => a.status))
  for (const s of ['completed', 'in-progress', 'failed', 'withdrawn'] as const) if (statuses.has(s)) return s
  return null
}
