/** Course-set matching: explicit IDs, department number ranges, exclusions, level filters. */
import type { Course } from '../../models/catalog'
import type { CourseSet } from '../../models/programs'

export function courseNumber(id: string): number {
  return Number(/\d+/.exec(id.split(' ')[1] ?? '')?.[0] ?? NaN)
}

export function matcher(set: CourseSet, byId: Map<string, Course>): (courseId: string) => boolean {
  const explicit = new Set(set.courses ?? [])
  const excluded = new Set(set.exclude ?? [])
  return (id) => {
    if (excluded.has(id)) return false
    const course = byId.get(id)
    if (set.level && course && course.level !== set.level) return false
    if (set.level && !course) return false
    if (set.any) return true
    if (explicit.has(id)) return true
    const [dept] = id.split(' ')
    const n = courseNumber(id)
    return (set.ranges ?? []).some((r) => (r.dept === '*' || r.dept === dept) && n >= r.min && n <= r.max)
  }
}

/** Explicit course IDs mentioned by a set (for listing options); ranges are described separately. */
export function describeSet(set: CourseSet): string {
  const parts: string[] = []
  if (set.geSection) parts.push(`approved list “${set.geSection.replace(/ - \d+ courses?$/, '')}”`)
  else if (set.courses?.length) parts.push(set.courses.length > 6 ? `${set.courses.length} listed courses` : set.courses.join(', '))
  for (const r of set.ranges ?? []) parts.push(r.dept === '*' ? `any course numbered ${r.min}–${r.max}` : `${r.dept} ${r.min}–${r.max}`)
  if (set.exclude?.length) parts.push(`except ${set.exclude.join(', ')}`)
  for (const l of set.limits ?? []) parts.push(`at most ${l.max} of ${l.courses.join(', ')}`)
  if (set.any) parts.push(set.level === 'upper' ? 'any upper-division course' : 'any course')
  return parts.join('; ')
}
