import { describe, expect, it } from 'vitest'
import { evaluateProgramView } from '../../src/engine/requirements/evaluate'
import { analyzeOverlap } from '../../src/engine/requirements/overlap'
import type { OverlapPolicies, ProgramV2 } from '../../src/models/programs'
import { catalogOf, course, student } from '../fixtures'

// Synthetic demonstration rules, not UCSD requirements.
const ids = Array.from({ length: 14 }, (_, i) => `M ${101 + i}`)
const cat = catalogOf(ids.map((id) => course(id)))
const policies: OverlapPolicies = {
  schemaVersion: 1, sources: {},
  doubleMajor: { uniqueUpperUnits: 16, text: '', sourceIds: ['s'] },
  majorMinor: { maxSharedUpperCourses: 2, maxSharedUpperUnits: 8, scope: 'per-major', text: '', sourceIds: ['s'] },
  incompatible: [{ programs: ['a', 'minor'], catalogYears: ['2026-27'], text: 'Not allowed.', sourceIds: ['s'] }],
}
const prog = (id: string, type: ProgramV2['type'], courses: string[], year = '2024-25'): ProgramV2 => ({
  schemaVersion: 2, id, name: id, type, catalogYear: year, coverage: 'partial', summary: '', sources: {},
  requirements: [{ id: 'r', group: 'G', label: 'r', text: 'r', rule: { type: 'choose', count: courses.length, from: { courses } } }],
})
const view = (p: ProgramV2, s = student(ids.map((id) => [id, 'completed', 'A']))) => ({ view: evaluateProgramView(p, s, s.plans[0], cat.byId), hypothetical: false })
const status = (r: ReturnType<typeof analyzeOverlap>, id: string) => r.checks.find((c) => c.id === id)?.status

describe('overlap rules', () => {
  it('checks unique upper-division units for each major of a double major', () => {
    const a = prog('a', 'major', ['M 101', 'M 102', 'M 103', 'M 104', 'M 105'])
    const b = prog('b', 'major', ['M 104', 'M 105', 'M 106', 'M 107'])
    const r = analyzeOverlap([view(a), view(b)], policies, cat.byId, 'planned')
    expect(status(r, 'unique-a-b')).toBe('violation') // M 101–103 unique: 12 units < 16
    expect(status(r, 'unique-b-a')).toBe('violation') // M 106–107 unique: 8 units
    // Not fully covered yet: the shortfall is "pending", not a conflict.
    const partial = student([['M 101', 'completed', 'A'], ['M 104', 'completed', 'A']])
    const pending = analyzeOverlap([view(a, partial), view(b, partial)], policies, cat.byId, 'planned')
    expect(status(pending, 'unique-a-b')).toBe('pending')
    const wide = prog('c', 'major', ['M 108', 'M 109', 'M 110', 'M 111'])
    expect(status(analyzeOverlap([view(a), view(wide)], policies, cat.byId, 'planned'), 'unique-a-c')).toBe('ok') // 20 units
  })
  it('flags too few unique units and too much minor overlap', () => {
    const a = prog('a', 'major', ['M 101', 'M 102', 'M 103', 'M 104', 'M 105', 'M 106'])
    const b = prog('b', 'major', ['M 104', 'M 105', 'M 106', 'M 107'])
    const minor = prog('minor', 'minor', ['M 101', 'M 102', 'M 103', 'M 108'])
    const r = analyzeOverlap([view(a), view(b), view(minor)], policies, cat.byId, 'planned')
    expect(r.checks.find((c) => c.id === 'unique-b-a')).toMatchObject({ status: 'violation' }) // only M 107 unique (4 units)
    expect(r.checks.find((c) => c.id === 'unique-a-b')?.status).toBe('violation') // M 101–103: 12 units < 16
    expect(r.checks.find((c) => c.id === 'minor-minor-a')).toMatchObject({ status: 'violation', courses: ['M 101', 'M 102', 'M 103'] })
    expect(status(r, 'minor-minor-b')).toBe('ok')
  })
  it('applies one minor limit across both majors when the policy says so', () => {
    const a = prog('a', 'major', ['M 101', 'M 109'])
    const b = prog('b', 'major', ['M 102', 'M 109'])
    const minor = prog('minor', 'minor', ['M 101', 'M 102', 'M 110'])
    const total = { ...policies, majorMinor: { ...policies.majorMinor, scope: 'all-majors' as const } }
    // One shared course with each major: fine per major, but two in total is still within the limit of two.
    const ok = analyzeOverlap([view(a), view(b), view(minor)], total, cat.byId, 'planned')
    expect(ok.checks.find((c) => c.id === 'minor-minor-a-b')).toMatchObject({ status: 'ok', courses: ['M 101', 'M 102'] })
    // A third shared course (with either major) exceeds the total limit even though each major alone shares at most two.
    const wider = prog('minor', 'minor', ['M 101', 'M 102', 'M 109'])
    const over = analyzeOverlap([view(a), view(b), view(wider)], total, cat.byId, 'planned')
    expect(over.checks.find((c) => c.id === 'minor-minor-a-b')).toMatchObject({ status: 'violation', courses: ['M 101', 'M 102', 'M 109'] })
    expect(status(analyzeOverlap([view(a), view(b), view(wider)], policies, cat.byId, 'planned'), 'minor-minor-a')).toBe('ok')
  })

  it('applies incompatible combinations only for the catalog years that state them', () => {
    const a = prog('a', 'major', ['M 101'])
    expect(status(analyzeOverlap([view(a), view(prog('minor', 'minor', ['M 110'], '2026-27'))], policies, cat.byId, 'planned'), 'incompatible-a-minor')).toBe('violation')
    expect(status(analyzeOverlap([view(a), view(prog('minor', 'minor', ['M 110']))], policies, cat.byId, 'planned'), 'incompatible-a-minor')).toBe('review')
  })

  describe('courses that could count for either program', () => {
    const pick = (id: string, count: number, courses: string[]): ProgramV2 => ({ ...prog(id, 'major', courses),
      requirements: [{ id: 'r', group: 'G', label: 'r', text: 'r', rule: { type: 'choose', count, from: { courses } } }] })
    const done = (...list: string[]) => list.map((id): [string, 'completed', string] => [id, 'completed', 'A'])

    it('does not report a conflict when planned courses can replace shared ones', () => {
      const a = prog('a', 'major', ['M 101', 'M 102', 'M 103', 'M 104'])
      const b = pick('b', 4, ['M 101', 'M 102', 'M 103', 'M 104', 'M 105', 'M 106', 'M 107', 'M 108'])
      const s = student(done('M 101', 'M 102', 'M 103', 'M 104'), ['M 105', 'M 106', 'M 107', 'M 108'].map((id) => [id, '2027-WI']))
      const views = [view(a, s), view(b, s)]
      const r = analyzeOverlap(views, policies, cat.byId, 'planned')
      expect(status(r, 'unique-a-b')).toBe('ok')
      expect(status(r, 'unique-b-a')).toBe('ok')
      expect(r.checks[0].message).toContain('This counts M 101, M 102, M 103, M 104 toward a only.')
      // The requirement rows themselves are not changed.
      expect(views[1].view.byHorizon.planned.requirements[0].allocated.map((c) => c.courseId)).toEqual(['M 101', 'M 102', 'M 103', 'M 104'])
    })

    it('gives a surplus course of one major to the other', () => {
      // Major a needs any 4 of its 8 courses, and b needs exactly 4 of those 8.
      const total: ProgramV2 = { ...prog('a', 'major', []), requirements: [{ id: 'r', group: 'G', label: 'r', text: 'r', rule: { type: 'aggregate', count: 4, from: { courses: ids.slice(0, 8) } } }] }
      const b = prog('b', 'major', ids.slice(4, 8))
      const r = analyzeOverlap([view(total), view(b)], policies, cat.byId, 'planned')
      expect([status(r, 'unique-a-b'), status(r, 'unique-b-a')]).toEqual(['ok', 'ok'])
    })

    it('still reports a definite conflict when the shared courses are unavoidable', () => {
      const a = prog('a', 'major', ['M 101', 'M 102', 'M 103', 'M 104', 'M 105'])
      const r = analyzeOverlap([view(a), view(prog('b', 'major', ['M 103', 'M 104', 'M 105', 'M 106', 'M 107', 'M 108', 'M 109']))], policies, cat.byId, 'planned')
      expect(status(r, 'unique-a-b')).toBe('violation')
      expect(status(r, 'unique-b-a')).toBe('ok')
    })

    it('never takes a pinned course away from its requirement', () => {
      const b = pick('b', 1, ['M 101', 'M 105'])
      const s = student(done('M 101', 'M 105'))
      const v = evaluateProgramView(b, s, s.plans[0], cat.byId, { pins: [{ courseId: 'M 101', requirementId: 'r' }] })
      expect(v.without('planned', new Set(['M 101'])).requirements[0].allocated.map((c) => c.courseId)).toEqual(['M 101'])
    })
  })
})
