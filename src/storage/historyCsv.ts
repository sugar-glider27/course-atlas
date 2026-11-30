/**
 * Academic history CSV import. Documented format (header row required):
 *
 *   course_code,term,status,units,grade
 *   MATH 20C,2025-FA,completed,4,A-
 *   DSC 80,2026-SP,completed,,
 *   MATH 180A,2026-FA,in_progress,4,
 *
 * course_code accepts "MATH 20C", "MATH-20C" or "math20c". term is optional (2025-FA, 2026-WI,
 * 2026-SP, 2026-S1…). status is completed, in_progress, failed or withdrawn. units and grade are
 * optional. Rows are validated but never executed or rendered as HTML.
 */
import { normalizeCourseId } from '../models/courseId'
import { GRADES, type Attempt } from '../models/profile'
import { isTermId } from '../models/terms'

export interface CsvRowResult {
  line: number
  raw: string
  attempt?: Omit<Attempt, 'id'>
  error?: string
  /** Course code is well formed but not in the published dataset. */
  unknownCourse?: boolean
}

/** Minimal RFC 4180 parsing: quoted fields, escaped quotes, CRLF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++ }
      else if (ch === '"') quoted = false
      else field += ch
    } else if (ch === '"' && field === '') quoted = true
    else if (ch === ',') { row.push(field); field = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(field); rows.push(row); row = []; field = ''
    } else field += ch
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row) }
  return rows.filter((r) => r.some((c) => c.trim() !== ''))
}

const STATUS: Record<string, Attempt['status']> = {
  completed: 'completed', complete: 'completed', in_progress: 'in-progress', 'in-progress': 'in-progress', inprogress: 'in-progress',
  failed: 'failed', withdrawn: 'withdrawn',
}

export function parseHistoryCsv(text: string, known: (courseId: string) => boolean): { rows: CsvRowResult[]; headerError?: string } {
  const table = parseCsv(text.replace(/^﻿/, ''))
  if (table.length === 0) return { rows: [], headerError: 'The file is empty.' }
  const header = table[0].map((h) => h.trim().toLowerCase())
  const col = (name: string) => header.indexOf(name)
  if (col('course_code') === -1 || col('status') === -1) {
    return { rows: [], headerError: 'The first row must be a header with at least course_code and status (also allowed: term, units, grade).' }
  }
  const rows = table.slice(1).map((cells, i): CsvRowResult => {
    const get = (name: string) => (col(name) >= 0 ? (cells[col(name)] ?? '').trim() : '')
    const line = i + 2
    const raw = cells.join(',')
    const id = normalizeCourseId(get('course_code'))
    if (!id) return { line, raw, error: `“${get('course_code')}” is not a course code.` }
    const status = STATUS[get('status').toLowerCase()]
    if (!status) return { line, raw, error: `Status “${get('status')}” must be completed, in_progress, failed or withdrawn.` }
    const term = get('term').toUpperCase()
    if (term && !isTermId(term)) return { line, raw, error: `Term “${get('term')}” must look like 2025-FA.` }
    const unitsText = get('units')
    const units = unitsText === '' ? undefined : Number(unitsText)
    if (units !== undefined && (!Number.isFinite(units) || units < 0 || units > 40)) return { line, raw, error: `Units “${unitsText}” must be a number from 0 to 40.` }
    const grade = get('grade').toUpperCase().replace('–', '-')
    if (grade && !(GRADES as readonly string[]).includes(grade)) return { line, raw, error: `Grade “${get('grade')}” is not a recognized grade.` }
    return {
      line, raw, unknownCourse: !known(id),
      attempt: {
        courseId: id, termId: (term || null) as Attempt['termId'], status, credit: 'ucsd',
        ...(units !== undefined ? { units } : {}), ...(grade ? { grade: grade as Attempt['grade'] } : {}),
      },
    }
  })
  return { rows }
}

/** Split pasted text ("MATH 140A\nDSC 100, CSE 12") into normalized codes and unrecognized tokens. */
export function parseCourseList(text: string): { codes: string[]; invalid: string[] } {
  const tokens = text.split(/[\n,;]+/).map((t) => t.trim()).filter(Boolean)
  const codes: string[] = []
  const invalid: string[] = []
  for (const token of tokens) {
    const id = normalizeCourseId(token)
    if (id) { if (!codes.includes(id)) codes.push(id) } else invalid.push(token)
  }
  return { codes, invalid }
}
