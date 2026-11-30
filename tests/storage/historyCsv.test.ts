import { describe, expect, it } from 'vitest'
import { parseCourseList, parseCsv, parseHistoryCsv } from '../../src/storage/historyCsv'

const known = (id: string) => ['MATH 140A', 'MATH 140B', 'DSC 100', 'MATH 173A', 'CSE 12'].includes(id)

describe('history CSV', () => {
  it('parses the documented format', () => {
    const { rows } = parseHistoryCsv('course_code,term,status,units,grade\nMATH 140A,2025-FA,completed,4,A\nMATH-173A,2026-FA,in_progress,4,\n', known)
    expect(rows.map((r) => r.attempt)).toEqual([
      { courseId: 'MATH 140A', termId: '2025-FA', status: 'completed', credit: 'ucsd', units: 4, grade: 'A' },
      { courseId: 'MATH 173A', termId: '2026-FA', status: 'in-progress', credit: 'ucsd', units: 4 },
    ])
  })
  it('reports each invalid row without stopping', () => {
    const { rows } = parseHistoryCsv('course_code,term,status,units,grade\nnot a course,2025-FA,completed,,\nDSC 100,Fall 2025,completed,,\nDSC 100,2025-FA,done,,\nDSC 100,2025-FA,completed,99,\nDSC 100,2025-FA,completed,,Z\nXYZ 999,,completed,,', known)
    expect(rows.map((r) => Boolean(r.error))).toEqual([true, true, true, true, true, false])
    expect(rows[5].unknownCourse).toBe(true)
  })
  it('requires a header', () => {
    expect(parseHistoryCsv('MATH 140A,2025-FA,completed', known).headerError).toBeTruthy()
  })
  it('handles quotes, CRLF and a byte-order mark', () => {
    expect(parseCsv('a,"b, c","d ""e"""\r\n1,2,3')).toEqual([['a', 'b, c', 'd "e"'], ['1', '2', '3']])
    expect(parseHistoryCsv('﻿course_code,status\r\nCSE 12,completed\r\n', known).rows[0].attempt?.courseId).toBe('CSE 12')
  })
  it('treats formula-looking text as plain data', () => {
    const { rows } = parseHistoryCsv('course_code,status\n=HYPERLINK("x"),completed', known)
    expect(rows[0].error).toMatch(/not a course code/)
  })
})

describe('pasted course lists', () => {
  it('normalizes and de-duplicates codes and keeps unrecognized tokens for review', () => {
    expect(parseCourseList('MATH 140A\nmath-140b, DSC 100;CSE 12\nDSC 100\nlinear algebra')).toEqual({
      codes: ['MATH 140A', 'MATH 140B', 'DSC 100', 'CSE 12'], invalid: ['linear algebra'],
    })
  })
})
