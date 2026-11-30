import { describe, expect, it } from 'vitest'
import { buildContext } from '../../src/engine/prerequisites/context'
import { addPlacement } from '../../src/engine/planning/plan'
import { termSummaries, validatePlan } from '../../src/engine/planning/validate'
import type { Course, Offering } from '../../src/models/catalog'
import type { Profile } from '../../src/models/profile'
import { all, any, c, catalogOf, course, student } from '../fixtures'

const courses: Course[] = [
  course('A 1'), course('B 100', c('A 1')), course('C 100', all(c('B 100'), { type: 'permission', description: 'consent' })),
  course('D 80'), course('D 80R', { type: 'none' }, { remoteVariantOf: 'D 80' }), course('G 200', { type: 'none' }, { level: 'graduate' }),
  course('V 199', { type: 'none' }, { units: { min: 2, max: 4 } }),
  course('E 100', any(c('B 100'), { type: 'permission', description: 'consent of instructor' })),
]
const cat = catalogOf(courses)

function issuesFor(profile: Profile, offerings: Offering[] = [], offeringTerms = ['2026-FA', '2027-WI', '2027-SP']) {
  const plan = profile.plans[0]
  const ctx = buildContext(profile, plan, cat.byId)
  const byCourse = new Map<string, Offering[]>()
  for (const o of offerings) byCourse.set(o.courseId, [...(byCourse.get(o.courseId) ?? []), o])
  return validatePlan({ profile, plan, byId: cat.byId, offeringsByCourse: byCourse, ctx, offeringTerms })
}
function withPlan(placements: [string, string | null][], history: [string, 'completed' | 'in-progress'][] = []) {
  const p = student(history)
  p.plans[0].terms = ['2027-WI', '2027-SP', '2027-FA']
  for (const [id, term] of placements) addPlacement(p.plans[0], id, term, cat.byId.get(id))
  return p
}
const kinds = (list: ReturnType<typeof issuesFor>, severity?: string) => list.filter((i) => !severity || i.severity === severity).map((i) => `${i.kind}:${i.courseId ?? i.termId}`)

describe('plan validation', () => {
  it('flags a course planned before its prerequisite as an error', () => {
    const issues = issuesFor(withPlan([['B 100', '2027-WI'], ['A 1', '2027-SP']]))
    expect(kinds(issues, 'error')).toEqual(['prerequisite-order:B 100'])
  })

  it('warns (not errors) when only another route such as consent would allow the order', () => {
    const p = withPlan([['E 100', '2027-WI'], ['B 100', '2027-SP']], [['A 1', 'completed']])
    const issues = issuesFor(p)
    expect(kinds(issues, 'warning')).toContain('prerequisite-order:E 100')
    expect(kinds(issues, 'error')).toEqual([])
  })

  it('accepts a prerequisite planned in an earlier quarter', () => {
    const issues = issuesFor(withPlan([['A 1', '2027-WI'], ['B 100', '2027-SP']]))
    expect(kinds(issues, 'error')).toEqual([])
  })

  it('flags missing prerequisites as errors and uncertain ones as warnings', () => {
    expect(kinds(issuesFor(withPlan([['B 100', '2027-WI']])), 'error')).toEqual(['prerequisite-missing:B 100'])
    expect(kinds(issuesFor(withPlan([['C 100', '2027-SP']], [['B 100', 'completed']])), 'warning')).toContain('prerequisite-uncertain:C 100')
  })

  it('flags completed, in-progress and duplicated courses and duplicate credit', () => {
    const p = withPlan([['A 1', '2027-WI'], ['D 80R', '2027-SP']], [['D 80', 'completed']])
    p.attempts.push({ id: 'x', courseId: 'A 1', termId: '2026-SP', status: 'completed', credit: 'ucsd' })
    expect(kinds(issuesFor(p), 'error').sort()).toEqual(['already-taken:A 1', 'duplicate-credit:D 80R'])
  })

  it('treats missing offering listings as uncertain, and unpublished quarters as information', () => {
    const offerings: Offering[] = [{ courseId: 'A 1', termId: '2027-SP', status: 'tentative', sourceId: 's' }]
    const issues = issuesFor(withPlan([['A 1', '2027-WI'], ['D 80', '2027-FA']]), offerings)
    expect(kinds(issues, 'warning')).toEqual(['offering:A 1'])
    expect(kinds(issues, 'info')).toEqual(['offering-unpublished:D 80'])
    expect(kinds(issues, 'error')).toEqual([])
  })

  it('labels workload above the personal preference as information, with partial totals', () => {
    const p = withPlan([['A 1', '2027-WI'], ['D 80', '2027-WI'], ['V 199', '2027-WI']])
    p.workload.preferredUnits = 8
    const issues = issuesFor(p)
    expect(issues.find((i) => i.kind === 'workload')).toMatchObject({ severity: 'info', termId: '2027-WI' })
    expect(issues.find((i) => i.kind === 'workload')?.message).toMatch(/not a university limit/)
    expect(termSummaries(p.plans[0], cat.byId, 8)[0]).toMatchObject({ units: 10, partial: true, overPreference: true })
  })

  it('notes graduate courses and courses after the graduation target', () => {
    const p = withPlan([['G 200', '2027-FA']])
    p.graduationTerm = '2027-SP'
    const issues = issuesFor(p)
    expect(kinds(issues, 'info')).toContain('graduate:G 200')
    expect(kinds(issues, 'warning')).toContain('after-graduation:G 200')
  })

  it('finds the last covered quarter chronologically, not alphabetically', () => {
    // As strings, 2027-WI sorts after 2027-SP; chronologically Spring 2027 is the last covered quarter.
    const issues = issuesFor(withPlan([['A 1', '2027-SP']]), [], ['2027-SP', '2027-WI', '2026-FA'])
    expect(kinds(issues, 'info')).toEqual(['offering:A 1'])
  })

  it('ignores unscheduled courses', () => {
    expect(issuesFor(withPlan([['B 100', null]]))).toEqual([])
  })
})
