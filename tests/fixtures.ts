/** Synthetic catalog fixtures for engine tests. These are not real UCSD rules. */
import type { Course, Prereq } from '../src/models/catalog'
import { emptyProfile, type Profile } from '../src/models/profile'

export const c = (courseId: string, extra: { minimumGrade?: string; concurrentAllowed?: boolean } = {}): Prereq => ({ type: 'course', courseId, ...extra })
export const all = (...children: Prereq[]): Prereq => ({ type: 'all', children })
export const any = (...children: Prereq[]): Prereq => ({ type: 'any', children })

export function course(id: string, prerequisites: Prereq = { type: 'none' }, extra: Partial<Course> = {}): Course {
  return {
    id, department: id.split(' ')[0], number: id.split(' ')[1], title: `Course ${id}`, units: 4,
    level: Number(id.split(' ')[1].match(/\d+/)![0]) >= 100 ? 'upper' : 'lower', catalogStatus: 'listed',
    prerequisites, prerequisiteVerification: 'auto-parsed', prerequisiteNotes: [], prerequisiteText: null,
    crossListedIds: [], sequenceIds: [], restrictionText: [], creditExclusionText: [], repeatableText: [], tags: [], topics: [], tier: 'core', sources: [], ...extra,
  }
}

export function catalogOf(courses: Course[]) {
  const byId = new Map(courses.map((x) => [x.id, x]))
  const mentionedBy = new Map<string, string[]>()
  const refs = (e: Prereq, out: Set<string>) => { if (e.type === 'course') out.add(e.courseId); if (e.type === 'all' || e.type === 'any') e.children.forEach((k) => refs(k, out)) }
  for (const x of courses) { const s = new Set<string>(); refs(x.prerequisites, s); for (const r of s) mentionedBy.set(r, [...(mentionedBy.get(r) ?? []), x.id]) }
  return { byId, mentionedBy }
}

/** A profile in Fall 2026 with the given history. */
export function student(history: [string, 'completed' | 'in-progress' | 'failed' | 'withdrawn', string?][], planned: [string, string | null][] = []): Profile {
  const p = emptyProfile('personal', new Date('2026-11-01T12:00:00'))
  p.currentTerm = '2026-FA'
  p.attempts = history.map(([courseId, status, grade], i) => ({
    id: `a${i}`, courseId, status, credit: 'ucsd' as const, termId: status === 'in-progress' ? '2026-FA' as const : '2026-SP' as const, ...(grade ? { grade: grade as never } : {}),
  }))
  p.plans[0].placements = planned.map(([courseId, termId], i) => ({ id: `p${i}`, courseId, termId: termId as never }))
  return p
}
