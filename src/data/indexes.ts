/** Indexes over the public dataset, built once at load time. Pure functions, no React. */
import type { z } from 'zod'
import type { Course, NamesFile, Offering, Prereq } from '../models/catalog'
import { compareCourseIds, normalizeCourseId } from '../models/courseId'
import { compareTerms } from '../models/terms'

export interface CatalogIndex {
  courses: Course[]
  byId: Map<string, Course>
  offeringsByCourse: Map<string, Offering[]>
  /** courseId → courses whose prerequisite expression mentions it (any position, including OR alternatives). */
  mentionedBy: Map<string, string[]>
  departments: string[]
  terms: string[]
  search: (query: string) => Course[]
  /** Like search, plus courses outside the main dataset. For recording and planning courses. */
  searchAll: (query: string) => Course[]
}

type Names = z.infer<typeof NamesFile>['courses']

/** A course outside the main dataset: it can be recorded and planned, but is not in the Explorer. */
function nameOnly([id, title, units, level, repeatable, prerequisites, prerequisiteVerification, prerequisiteText, remoteVariantOf]: Names[number]): Course {
  return {
    id, department: id.split(' ')[0], number: id.split(' ')[1], title, units, level, catalogStatus: 'listed',
    prerequisites, prerequisiteVerification, prerequisiteNotes: [], prerequisiteText, remoteVariantOf, crossListedIds: [], sequenceIds: [],
    restrictionText: [], creditExclusionText: [], repeatableText: repeatable ? ['May be repeated for credit; see the catalog.'] : [],
    tags: [], topics: [], tier: 'referenced', sources: [],
  }
}

export function prereqCourseIds(expr: Prereq, out = new Set<string>()): Set<string> {
  if (expr.type === 'course') out.add(expr.courseId)
  else if (expr.type === 'all' || expr.type === 'any') for (const c of expr.children) prereqCourseIds(c, out)
  return out
}

/** A course together with its remote or original version ("CSE 158" and "CSE 158R"), as linked in the data. */
export function versionsOf(id: string, byId: Map<string, Course>): string[] {
  const original = byId.get(id)?.remoteVariantOf
  if (original) return [id, original]
  return byId.get(`${id}R`)?.remoteVariantOf === id ? [id, `${id}R`] : [id]
}

interface Entry { course: Course; code: string; compact: string; title: string; words: string[]; text: string }

export function buildIndex(courses: Course[], offerings: Offering[], names: Names = []): CatalogIndex {
  const sorted = [...courses].sort((a, b) => compareCourseIds(a.id, b.id))
  const others = names.map(nameOnly)
  const byId = new Map([...others, ...sorted].map((c) => [c.id, c]))
  const offeringsByCourse = new Map<string, Offering[]>()
  for (const o of offerings) {
    const list = offeringsByCourse.get(o.courseId) ?? []
    list.push(o)
    offeringsByCourse.set(o.courseId, list)
  }
  for (const list of offeringsByCourse.values()) list.sort((a, b) => compareTerms(a.termId, b.termId))
  const mentionedBy = new Map<string, string[]>()
  for (const c of sorted) {
    for (const ref of prereqCourseIds(c.prerequisites)) {
      const list = mentionedBy.get(ref) ?? []
      list.push(c.id)
      mentionedBy.set(ref, list)
    }
  }
  const entries: Entry[] = sorted.map((c) => {
    const title = (c.title ?? '').toLowerCase()
    return {
      course: c, code: c.id.toLowerCase(), compact: c.id.replace(' ', '').toLowerCase(), title,
      words: title.split(/[^a-z0-9]+/).filter(Boolean),
      text: [c.id, c.title, c.summary, c.department, ...c.tags].filter(Boolean).join(' ').toLowerCase(),
    }
  })

  // Without a query, show the core departments (MATH, DSC, CSE) first, then everything else.
  const browseOrder = [...sorted.filter((c) => c.tier === 'core'), ...sorted.filter((c) => c.tier !== 'core')]
  const search = (query: string): Course[] => {
    const q = query.trim().toLowerCase()
    if (!q) return browseOrder
    const asCode = normalizeCourseId(q)?.toLowerCase()
    const deptOnly = /^[a-z]{2,7}$/.test(q) ? q : null
    const tokens = q.split(/\s+/).filter(Boolean)
    const scored: { course: Course; score: number }[] = []
    for (const e of entries) {
      let score = 0
      if (asCode && e.code === asCode) score = 1000
      else if (e.compact.startsWith(q.replace(/\s+/g, '')) || e.code.startsWith(q)) score = 600
      else if (deptOnly && e.course.department.toLowerCase() === deptOnly) score = 500
      else if (tokens.every((t) => e.text.includes(t))) {
        score = 100
        if (e.title.includes(q)) score += 150
        score += tokens.filter((t) => e.words.some((w) => w.startsWith(t))).length * 20
      }
      if (score > 0) scored.push({ course: e.course, score })
    }
    // Array.prototype.sort is stable, so equal scores keep catalog order.
    // Stable sort: equal scores keep browse order, so core departments come first among ties.
    const rank = new Map(browseOrder.map((c, i) => [c.id, i]))
    return scored.sort((a, b) => b.score - a.score || rank.get(a.course.id)! - rank.get(b.course.id)!).map((s) => s.course)
  }

  const searchAll = (query: string): Course[] => {
    const q = query.trim().toLowerCase()
    if (!q) return search(query)
    const compact = q.replace(/\s+/g, '')
    const extra = others.filter((c) => c.id.replace(' ', '').toLowerCase().startsWith(compact) || (q.length > 3 && (c.title ?? '').toLowerCase().includes(q)))
    return [...search(query), ...extra].sort((a, b) => Number(b.id.toLowerCase() === q) - Number(a.id.toLowerCase() === q))
  }

  return {
    courses: sorted, byId, offeringsByCourse, mentionedBy,
    departments: [...new Set(sorted.map((c) => c.department))].sort(),
    terms: [...new Set(offerings.map((o) => o.termId))].sort(compareTerms),
    search, searchAll,
  }
}

/** Units as a short label: "4", "2–4", "2 or 4". Returns "?" when the catalog does not state units. */
export function unitsLabel(units: Course['units']): string {
  if (units === null) return '?'
  if (typeof units === 'number') return String(units)
  if (units.options && units.options.length <= 3) return units.options.join(' or ')
  return `${units.min}–${units.max}`
}

/** Units used for totals. Variable-unit courses count their minimum, and callers mark totals as partial. */
export function nominalUnits(units: Course['units']): { value: number; exact: boolean } {
  if (units === null) return { value: 0, exact: false }
  if (typeof units === 'number') return { value: units, exact: true }
  return { value: units.min, exact: units.min === units.max }
}
