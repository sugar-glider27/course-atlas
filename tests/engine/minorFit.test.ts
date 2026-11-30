import { describe, expect, it } from 'vitest'
import { compareMinors } from '../../src/engine/requirements/minorFit'
import type { OverlapPolicies, ProgramV2, Requirement } from '../../src/models/programs'
import { catalogOf, course, student } from '../fixtures'

// Synthetic demonstration rules, not UCSD requirements.
const ids = Array.from({ length: 12 }, (_, i) => `M ${101 + i}`)
const cat = catalogOf([...ids.map((id) => course(id)), course('L 10', undefined, { level: 'lower' })])
const policies: OverlapPolicies = {
  schemaVersion: 1, sources: {},
  doubleMajor: { uniqueUpperUnits: 16, text: '', sourceIds: ['s'] },
  majorMinor: { maxSharedUpperCourses: 2, maxSharedUpperUnits: 8, scope: 'all-majors', text: '', sourceIds: ['s'] },
  incompatible: [{ programs: ['major', 'blocked'], catalogYears: ['2024-25'], text: 'Not allowed.', sourceIds: ['s'] }],
}
const req = (id: string, rule: Requirement['rule']): Requirement => ({ id, group: 'G', label: id, text: id, rule })
const prog = (id: string, type: ProgramV2['type'], requirements: Requirement[], year = '2024-25'): ProgramV2 =>
  ({ schemaVersion: 2, id, name: id, type, catalogYear: year, coverage: 'partial', summary: '', sources: {}, requirements })

const major = prog('major', 'major', [req('core', { type: 'choose', count: 3, from: { courses: ['M 101', 'M 102', 'M 103'] } })])
const near = prog('near', 'minor', [
  req('a', { type: 'choose', count: 2, from: { courses: ['M 101', 'M 104', 'M 105'] } }),
  req('check', { type: 'manual', instructions: 'Check the GPA.' }),
])
const far = prog('far', 'minor', [req('u', { type: 'units', units: 16, from: { courses: ['M 108', 'M 109', 'M 110', 'M 111', 'M 112'] } })])
const blocked = prog('blocked', 'minor', [req('a', { type: 'choose', count: 1, from: { courses: ['M 106'] } })])

function run(history: [string, 'completed' | 'in-progress'][], planned: [string, string | null][] = [], programs = [major, near, far, blocked]) {
  const s = student(history.map(([id, st]) => [id, st, st === 'completed' ? 'A' : undefined]), planned)
  s.programs = [{ programId: 'major', catalogYear: '2024-25' }]
  return compareMinors({ profile: s, plan: s.plans[0], programs, policies, byId: cat.byId })
}

describe('minor comparison', () => {
  it('ranks minors by courses still needed and puts incompatible ones last', () => {
    const r = run([['M 101', 'completed'], ['M 102', 'completed'], ['M 103', 'completed'], ['M 104', 'in-progress']])
    expect(r.map((m) => m.program.id)).toEqual(['near', 'far', 'blocked'])
    const nearFit = r[0]
    expect(nearFit).toMatchObject({ checkable: 1, inProgress: 1, manual: 1, neededNow: { courses: 0, approximate: false } })
    expect(nearFit.counting).toEqual(['M 101', 'M 104'])
    expect(r[2].incompatible[0]).toMatchObject({ status: 'violation' })
  })

  it('estimates unit rules at four units a course and says it is approximate', () => {
    const far = run([['M 108', 'completed']]).find((m) => m.program.id === 'far')!
    expect(far.neededNow).toEqual({ courses: 3, approximate: true })
  })

  it('separates planned courses from history and counts what the plan covers', () => {
    const fit = run([['M 101', 'completed']], [['M 105', '2027-WI']]).find((m) => m.program.id === 'near')!
    expect(fit.counting).toEqual(['M 101'])
    expect(fit.countingPlanned).toEqual(['M 105'])
    expect(fit.neededNow.courses).toBe(1)
    expect(fit.neededAfterPlan.courses).toBe(0)
    expect(fit.planned).toBe(1)
  })

  it('reports courses shared with the majors against the limit', () => {
    const fit = run([['M 101', 'completed'], ['M 104', 'completed']]).find((m) => m.program.id === 'near')!
    expect(fit.sharing).toMatchObject({ status: 'ok', courses: ['M 101'] })
  })

  it('never counts a manual check as met', () => {
    const fit = run([['M 101', 'completed'], ['M 104', 'completed']]).find((m) => m.program.id === 'near')!
    expect(fit.met).toBe(1)
    expect(fit.checkable).toBe(1)
    expect(fit.manual).toBe(1)
  })

  it('compares each minor in the catalog year the majors follow when it exists', () => {
    const older = prog('near', 'minor', near.requirements, '2023-24')
    const r = run([], [], [major, older, near])
    expect(r.find((m) => m.program.id === 'near')!.program.catalogYear).toBe('2024-25')
  })
})
