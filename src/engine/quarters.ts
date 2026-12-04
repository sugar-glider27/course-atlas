/**
 * Courses laid out by academic year and season, like a planning spreadsheet: history first, then the
 * active plan. Totals count completed, in-progress and planned units, not failed or withdrawn ones.
 */
import type { Course } from '../models/catalog'
import type { Attempt, Plan, Profile } from '../models/profile'
import { academicYear, compareTerms, parseTerm, type Season } from '../models/terms'
import { nominalUnits } from '../data/indexes'
import { slotUnits } from './planning/validate'
import { attemptUnits } from './units'

export const COLUMNS = ['Fall', 'Winter', 'Spring', 'Summer'] as const
export type Column = (typeof COLUMNS)[number]
const COLUMN_OF: Record<Season, Column> = { FA: 'Fall', WI: 'Winter', SP: 'Spring', S1: 'Summer', S2: 'Summer', S3: 'Summer' }

export interface QuarterEntry {
  key: string
  termId: string
  code: string
  title: string
  /** Catalog course to open, or null for custom credit and placeholders. */
  courseId: string | null
  units: number
  exactUnits: boolean
  state: Attempt['status'] | 'planned'
}
export interface QuarterCell { entries: QuarterEntry[]; units: number; partial: boolean }
export interface QuarterYear { year: number; cells: Record<Column, QuarterCell>; units: number; partial: boolean }
export interface QuarterTable { years: QuarterYear[]; unassigned: Attempt[] }

export function quarterTable(profile: Profile, plan: Plan | undefined, byId: Map<string, Course>): QuarterTable {
  const entries: QuarterEntry[] = []
  for (const a of profile.attempts) {
    if (!a.termId) continue
    const course = a.courseId ? byId.get(a.courseId) : undefined
    const u = attemptUnits(a, course)
    entries.push({ key: a.id, termId: a.termId, code: a.courseId ?? a.custom?.code ?? 'Custom', title: course?.title ?? a.custom?.title ?? '', courseId: a.courseId, units: u.value, exactUnits: u.exact, state: a.status })
  }
  for (const p of plan?.placements ?? []) {
    if (!p.termId) continue
    const course = byId.get(p.courseId)
    const u = nominalUnits(course?.units ?? null)
    entries.push({ key: p.id, termId: p.termId, code: p.courseId, title: course?.title ?? '', courseId: p.courseId, units: u.value, exactUnits: u.exact, state: 'planned' })
  }
  for (const s of plan?.slots ?? []) {
    if (!s.termId) continue
    const u = slotUnits(s, byId)
    entries.push({ key: s.id, termId: s.termId, code: s.kind === 'choice' ? (s.options ?? []).join(' or ') : s.label, title: s.kind === 'choice' ? s.label : '', courseId: null, units: u.value, exactUnits: u.exact, state: 'planned' })
  }

  const years = new Map<number, QuarterYear>()
  const yearOf = (year: number) => {
    if (!years.has(year)) years.set(year, { year, units: 0, partial: false, cells: Object.fromEntries(COLUMNS.map((c) => [c, { entries: [], units: 0, partial: false }])) as unknown as Record<Column, QuarterCell> })
    return years.get(year)!
  }
  for (const e of [...entries].sort((a, b) => compareTerms(a.termId, b.termId))) {
    const t = parseTerm(e.termId)!
    const row = yearOf(academicYear(t))
    const cell = row.cells[COLUMN_OF[t.season]]
    cell.entries.push(e)
    if (e.state === 'failed' || e.state === 'withdrawn') continue
    for (const total of [cell, row]) {
      total.units += e.units
      if (!e.exactUnits) total.partial = true
    }
  }
  return { years: [...years.values()].sort((a, b) => a.year - b.year), unassigned: profile.attempts.filter((a) => !a.termId) }
}
