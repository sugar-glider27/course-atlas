import { describe, expect, it } from 'vitest'
import { buildContext } from '../../src/engine/prerequisites/context'
import { evaluateCourseEligibility, gradeMeets, summarize } from '../../src/engine/prerequisites/evaluate'
import { all, any, c, catalogOf, course, student } from '../fixtures'
import type { Course, Prereq } from '../../src/models/catalog'
import type { Profile } from '../../src/models/profile'

const NEXT = '2027-WI'
function check(prereq: Prereq, profile: Profile, target = NEXT, extra: Course[] = [], courseExtra: Partial<Course> = {}) {
  const target_ = course('X 100', prereq, courseExtra)
  const cat = catalogOf([target_, ...extra])
  const ctx = buildContext(profile, profile.plans[0], cat.byId)
  return evaluateCourseEligibility(target_, ctx, target)
}

describe('prerequisite evaluation', () => {
  it('treats a course with no prerequisites as eligible now', () => {
    expect(check({ type: 'none' }, student([])).state).toBe('eligible-now')
  })

  it('handles a single prerequisite', () => {
    expect(check(c('A 1'), student([['A 1', 'completed']])).state).toBe('eligible-now')
    expect(check(c('A 1'), student([])).state).toBe('not-eligible')
  })

  it('requires every part of an AND', () => {
    expect(check(all(c('A 1'), c('B 1')), student([['A 1', 'completed']])).state).toBe('not-eligible')
    expect(check(all(c('A 1'), c('B 1')), student([['A 1', 'completed'], ['B 1', 'completed']])).state).toBe('eligible-now')
  })

  it('needs only one alternative of an OR', () => {
    expect(check(any(c('A 1'), c('B 1')), student([['B 1', 'completed']])).state).toBe('eligible-now')
  })

  it('does not read (A or B) and (C or D) as all four', () => {
    const expr = all(any(c('A 1'), c('B 1')), any(c('C 1'), c('D 1')))
    expect(check(expr, student([['A 1', 'completed'], ['D 1', 'completed']])).state).toBe('eligible-now')
    expect(check(expr, student([['A 1', 'completed'], ['B 1', 'completed']])).state).toBe('not-eligible')
  })

  it('reports in-progress prerequisites as expected for a later quarter, but not for the current one', () => {
    const p = student([['A 1', 'in-progress']])
    expect(check(c('A 1'), p).state).toBe('expected')
    expect(check(c('A 1'), p, '2026-FA').state).toBe('not-eligible')
  })

  it('uses courses planned in earlier quarters, but not later or the same quarter', () => {
    expect(check(c('A 1'), student([], [['A 1', '2027-WI']]), '2027-SP').state).toBe('per-plan')
    expect(check(c('A 1'), student([], [['A 1', '2027-SP']]), '2027-WI').state).toBe('not-eligible')
    expect(check(c('A 1'), student([], [['A 1', '2027-WI']]), '2027-WI').state).toBe('not-eligible')
    expect(check(c('A 1'), student([], [['A 1', null]]), '2027-SP').state).toBe('not-eligible') // unscheduled
  })

  it('allows the same quarter only for concurrent enrollment', () => {
    expect(check(c('A 1', { concurrentAllowed: true }), student([], [['A 1', '2027-WI']]), '2027-WI').state).toBe('per-plan')
  })

  it('takes the weakest basis across an AND', () => {
    expect(check(all(c('A 1'), c('B 1')), student([['A 1', 'completed'], ['B 1', 'in-progress']])).state).toBe('expected')
    expect(check(all(c('A 1'), c('B 1')), student([['A 1', 'in-progress']], [['B 1', '2027-WI']]), '2027-SP').state).toBe('per-plan')
  })

  it('checks minimum grades and treats a missing grade as needing verification', () => {
    expect(check(c('A 1', { minimumGrade: 'C-' }), student([['A 1', 'completed', 'B']])).state).toBe('eligible-now')
    expect(check(c('A 1', { minimumGrade: 'C-' }), student([['A 1', 'completed', 'D']])).state).toBe('not-eligible')
    expect(check(c('A 1', { minimumGrade: 'C-' }), student([['A 1', 'completed']])).state).toBe('needs-verification')
    expect(check(c('A 1', { minimumGrade: 'C-' }), student([['A 1', 'completed', 'P']])).state).toBe('eligible-now')
    expect(check(c('A 1', { minimumGrade: 'B' }), student([['A 1', 'completed', 'P']])).state).toBe('needs-verification')
  })

  it('never counts failed or withdrawn attempts', () => {
    expect(check(c('A 1'), student([['A 1', 'failed', 'F']])).state).toBe('not-eligible')
    expect(check(c('A 1'), student([['A 1', 'withdrawn', 'W']])).state).toBe('not-eligible')
  })

  it('never treats unknown text, permission or exams as satisfied', () => {
    expect(check({ type: 'unknown', rawText: '???' }, student([])).state).toBe('needs-verification')
    expect(check(any(c('A 1'), { type: 'permission', description: 'consent of instructor' }), student([])).state).toBe('needs-verification')
    expect(check(all(c('A 1'), { type: 'exam', description: 'AP' }), student([['A 1', 'completed']])).state).toBe('needs-verification')
    // But a met alternative beats an uncertain one.
    expect(check(any(c('A 1'), { type: 'permission', description: 'consent' }), student([['A 1', 'completed']])).state).toBe('eligible-now')
    // And a definitely unmet part beats an uncertain one.
    expect(check(all(c('A 1'), { type: 'unknown', rawText: '?' }), student([])).state).toBe('not-eligible')
  })

  it('counts cross-listed courses and approved equivalencies, but not hoped-for ones', () => {
    const cross = [course('A 1', { type: 'none' }, { crossListedIds: ['B 1'] }), course('B 1', { type: 'none' }, { crossListedIds: ['A 1'] })]
    expect(check(c('A 1'), student([['B 1', 'completed']]), NEXT, cross).state).toBe('eligible-now')
    const p = student([['Z 9', 'completed']])
    p.exceptions.push({ id: 'e', kind: 'equivalency', status: 'hoped', courseId: 'Z 9', targetCourseId: 'A 1', description: 'hoped', recordedAt: '' })
    expect(check(c('A 1'), p).state).toBe('not-eligible')
    p.exceptions[0].status = 'approved'
    expect(check(c('A 1'), p).state).toBe('eligible-now')
  })

  it('applies approved prerequisite waivers', () => {
    const p = student([])
    p.exceptions.push({ id: 'w', kind: 'prerequisite-waiver', status: 'approved', targetCourseId: 'X 100', description: 'waived', recordedAt: '' })
    const r = check(c('A 1'), p)
    expect(r.state).toBe('eligible-now')
    expect(r.waived).toBe(true)
  })

  it('evaluates class standing from earned, in-progress and planned units', () => {
    const history: [string, 'completed'][] = Array.from({ length: 22 }, (_, i) => [`H ${i}`, 'completed'])
    const known = [...history.map(([id]) => course(id)), course('H 99')]
    const standing = { type: 'standing', minimum: 'upper-division' } as const
    expect(check(standing, student(history), NEXT, known).state).toBe('not-eligible') // 88 units
    expect(check(standing, student([...history, ['H 99', 'in-progress'] as never]), NEXT, known).state).toBe('expected')
    expect(check({ type: 'standing', minimum: 'graduate' }, student(history), NEXT, known).state).toBe('not-eligible')
    // Units of courses outside the dataset are unknown, so the answer is "needs verification", not "no".
    expect(check(standing, student(history)).state).toBe('needs-verification')
  })

  it('flags unreviewed prerequisite data separately from the state', () => {
    const r = check(c('A 1'), student([['A 1', 'completed']]), NEXT, [], { prerequisiteVerification: 'needs-review' })
    expect(r).toMatchObject({ state: 'eligible-now', dataCaveat: true })
  })

  it('explains satisfied, in-progress, planned, missing and uncertain parts', () => {
    const expr = all(c('A 1'), c('B 1'), any(c('C 1'), c('D 1')), c('E 1'), { type: 'permission', description: 'consent' })
    const r = check(expr, student([['A 1', 'completed'], ['B 1', 'in-progress']], [['C 1', '2027-WI']]), '2027-SP')
    const s = summarize(r.tree)
    expect(s.completed.map((n) => n.expr)).toEqual([c('A 1')])
    expect(s.inProgress.map((n) => n.expr)).toEqual([c('B 1')])
    expect(s.planned.map((n) => n.expr)).toEqual([c('C 1')])
    expect(s.missing.map((n) => n.expr)).toEqual([c('E 1')]) // D 1 is not "missing": C 1 satisfies the OR
    expect(s.uncertain).toHaveLength(1)
  })

  it('grade comparison handles plus and minus grades', () => {
    expect(gradeMeets('C', 'C-')).toBe('met')
    expect(gradeMeets('C-', 'C')).toBe('unmet')
    expect(gradeMeets('A+', 'A')).toBe('met')
    expect(gradeMeets(undefined, undefined)).toBe('met')
  })
})
