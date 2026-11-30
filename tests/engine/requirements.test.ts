import { describe, expect, it } from 'vitest'
import { evaluateProgram, evaluateProgramView, type Horizon } from '../../src/engine/requirements/evaluate'
import type { ProgramV2, Requirement } from '../../src/models/programs'
import type { Profile } from '../../src/models/profile'
import { catalogOf, course, student } from '../fixtures'

// Synthetic demonstration rules, not UCSD requirements.
const ids = ['M 18', 'M 20', 'M 109', 'M 140A', 'M 140B', 'M 180A', 'M 180B', 'M 180C', 'M 183', 'M 181A', 'M 181B', 'M 185', 'M 189',
  'M 31AH', 'M 31BH', 'M 31CH', 'M 150', 'M 160', 'M 170', 'M 195', 'D 100', 'D 120', 'D 130', 'D 140', 'D 150', 'D 197', 'X 101', 'X 102']
const cat = catalogOf([...ids.map((id) => course(id)), course('V 199', { type: 'none' }, { units: { min: 2, max: 4 } }), course('Y 10', { type: 'none' }, { crossListedIds: ['M 20'] })])

function program(requirements: Requirement[], extra: Partial<ProgramV2> = {}): ProgramV2 {
  return { schemaVersion: 2, id: 'demo', name: 'Demo', type: 'major', catalogYear: '2024-25', coverage: 'partial', summary: '', sources: {}, requirements, ...extra }
}
const req = (id: string, rule: Requirement['rule'], extra: Partial<Requirement> = {}): Requirement => ({ id, group: 'G', label: id, text: id, rule, ...extra })
const choose = (count: number, courses: string[]) => ({ type: 'choose' as const, count, from: { courses } })
function evalAt(p: ProgramV2, profile: Profile, horizon: Horizon = 'completed', pins?: { courseId: string; requirementId: string }[]) {
  const r = evaluateProgram(p, profile, profile.plans[0], cat.byId, horizon, { pins })
  return Object.fromEntries(r.requirements.map((x) => [x.requirement.id, x]))
}
const done = (...list: string[]) => student(list.map((id) => [id, 'completed', 'A']))

describe('requirement evaluation', () => {
  describe('sub-list limits ("at most one of these may count")', () => {
    const special = ['D 197', 'M 195']
    const limited = (rule: 'choose' | 'units' | 'aggregate') => {
      const from = { courses: ['D 100', 'D 120', ...special], limits: [{ courses: special, max: 1 }] }
      return rule === 'choose' ? { type: 'choose' as const, count: 3, from }
        : rule === 'units' ? { type: 'units' as const, units: 12, from }
        : { type: 'aggregate' as const, count: 3, from }
    }

    it('counts only one course from the sub-list in a choose rule and explains why', () => {
      const r = evalAt(program([req('x', limited('choose'))]), done('D 100', 'D 197', 'M 195'))
      expect(r.x).toMatchObject({ state: 'partial', have: 2 })
      expect(r.x.notes.join(' ')).toMatch(/does not count here: at most 1 of D 197, M 195 may count/)
      expect(evalAt(program([req('x', limited('choose'))]), done('D 100', 'D 120', 'D 197', 'M 195')).x.state).toBe('complete')
    })

    it('applies the limit to units and aggregate rules', () => {
      expect(evalAt(program([req('x', limited('units'))]), done('D 100', 'D 197', 'M 195')).x).toMatchObject({ state: 'partial', have: 8 })
      const agg = evalAt(program([req('x', limited('aggregate'))]), done('D 100', 'D 197', 'M 195')).x
      expect(agg).toMatchObject({ state: 'partial', have: 2 })
      expect(agg.notes).toHaveLength(1)
    })

    it('lets the search give the limited slot to whichever course leaves the most requirements complete', () => {
      // M 195 is needed elsewhere, so D 197 should be the one special course counted here.
      const p = program([req('only', choose(1, ['M 195'])), req('x', { type: 'choose', count: 2, from: { courses: ['D 100', ...special], limits: [{ courses: special, max: 1 }] } })])
      const r = evalAt(p, done('D 100', 'D 197', 'M 195'))
      expect(r.only.state).toBe('complete')
      expect(r.x.state).toBe('complete')
      expect(r.x.allocated.map((c) => c.courseId).sort()).toEqual(['D 100', 'D 197'])
    })

    it('adds nothing when no limit is reached', () => {
      expect(evalAt(program([req('x', limited('choose'))]), done('D 100', 'D 120', 'D 197')).x).toMatchObject({ state: 'complete', notes: [] })
    })
  })

  it('evaluates required courses and choose-N with partial progress', () => {
    const r = evalAt(program([req('core', choose(1, ['M 109'])), req('two', choose(2, ['D 100', 'D 120', 'D 130']))]), done('M 109', 'D 120'))
    expect(r.core.state).toBe('complete')
    expect(r.two).toMatchObject({ state: 'partial', have: 1, need: 2 })
    expect(r.two.remaining).toMatch(/1 more course/)
  })

  it('finds the allocation a greedy approach would miss', () => {
    // Core: M 180A or M 183. Depth sequence: M 180A-B-C. Taking M 180A for the core would break the sequence.
    const p = program([
      req('core', choose(1, ['M 180A', 'M 183'])),
      req('depth', { type: 'sequences', choose: 1, options: [{ label: 'Probability', parts: [{ all: ['M 180A', 'M 180B', 'M 180C'] }] }] }),
    ])
    const r = evalAt(p, done('M 180A', 'M 180B', 'M 180C', 'M 183'))
    expect(r.core.allocated.map((c) => c.courseId)).toEqual(['M 183'])
    expect(r.depth.state).toBe('complete')
  })

  it('never counts one course twice within a program', () => {
    const p = program([req('a', choose(1, ['M 189'])), req('b', choose(1, ['M 189', 'M 185']))])
    const r = evalAt(p, done('M 189'))
    expect([r.a.state, r.b.state].filter((s) => s === 'complete')).toHaveLength(1)
  })

  it('fills unit requirements from courses not used elsewhere', () => {
    const p = program([req('core', choose(1, ['D 100'])), req('elect', { type: 'units', units: 12, from: { ranges: [{ dept: 'D', min: 100, max: 199 }], exclude: ['D 197'] } })])
    const r = evalAt(p, done('D 100', 'D 120', 'D 130', 'D 197'))
    expect(r.core.state).toBe('complete')
    expect(r.elect).toMatchObject({ state: 'partial', have: 8, need: 12 })
    expect(r.elect.allocated.map((c) => c.courseId).sort()).toEqual(['D 120', 'D 130'])
  })

  it('counts aggregate requirements across courses used elsewhere', () => {
    const p = program([req('core', choose(1, ['M 109'])), req('total', { type: 'aggregate', count: 3, units: 12, from: { ranges: [{ dept: 'M', min: 100, max: 194 }] } })])
    const r = evalAt(p, done('M 109', 'M 150', 'M 160', 'M 195'))
    expect(r.core.state).toBe('complete')
    expect(r.total).toMatchObject({ state: 'complete', have: 12 })
    expect(r.total.counted.map((c) => c.courseId)).not.toContain('M 195')
  })

  it('distinguishes completed, in-progress and planned horizons', () => {
    const p = program([req('a', choose(1, ['M 150'])), req('b', choose(1, ['M 160'])), req('c', choose(1, ['M 170']))])
    const s = student([['M 150', 'completed', 'A'], ['M 160', 'in-progress']], [['M 170', '2027-WI']])
    const view = evaluateProgramView(p, s, s.plans[0], cat.byId)
    expect(view.requirements.map((r) => r.state)).toEqual(['completed', 'in-progress', 'planned'])
  })

  it('applies minimum and letter grades, and marks missing grades for verification', () => {
    const p = program([req('a', choose(1, ['M 150'])), req('b', choose(1, ['M 160'])), req('c', choose(1, ['M 170']))], { defaults: { minimumGrade: 'C-', letterGrade: true } })
    const s = student([['M 150', 'completed', 'D'], ['M 160', 'completed', 'P'], ['M 170', 'completed']])
    const r = evalAt(p, s)
    expect(r.a.state).toBe('none')
    expect(r.a.uncertain[0]).toMatch(/below the required/)
    expect(r.b.state).toBe('none')
    expect(r.c.state).toBe('complete')
    const view = evaluateProgramView(p, s, s.plans[0], cat.byId)
    expect(view.requirements[2].state).toBe('needs-verification')
  })

  it('lets a shared option count courses also used elsewhere (honors substitution)', () => {
    const p = program([
      req('lower', { type: 'sequences', choose: 1, options: [{ label: 'Honors', parts: [{ all: ['M 31AH', 'M 31BH', 'M 31CH'] }] }] }),
      req('reasoning', { type: 'sequences', choose: 1, options: [
        { label: 'M 109', parts: [{ all: ['M 109'] }] },
        { label: 'Honors substitution', shared: true, parts: [{ all: ['M 31AH', 'M 31BH', 'M 31CH'] }] },
      ] }),
    ])
    const r = evalAt(p, done('M 31AH', 'M 31BH', 'M 31CH'))
    expect(r.lower.state).toBe('complete')
    expect(r.reasoning).toMatchObject({ state: 'complete', options: ['Honors substitution'] })
  })

  it('requires distinct areas when choosing sequences', () => {
    const p = program([req('two', { type: 'sequences', choose: 2, distinctAreas: true, options: [
      { area: 'stats', label: 'Stats A', parts: [{ all: ['M 181A', 'M 181B'] }] },
      { area: 'stats', label: 'Stats B', parts: [{ count: 2, from: ['M 185', 'M 189'] }] },
      { area: 'prob', label: 'Probability', parts: [{ all: ['M 180A', 'M 180B'] }] },
    ] })])
    expect(evalAt(p, done('M 181A', 'M 181B', 'M 185', 'M 189')).two.state).toBe('partial')
    expect(evalAt(p, done('M 181A', 'M 181B', 'M 180A', 'M 180B')).two.state).toBe('complete')
  })

  it('handles admission conditions, waivers, petitions and pins', () => {
    const p = program([req('fy', choose(1, ['M 150']), { admission: 'first-year' }), req('waive', choose(1, ['M 160'])), req('elect', choose(1, ['D 100'])), req('x', choose(1, ['M 189', 'M 185'])), req('y', choose(1, ['M 189']))])
    const s = done('X 101', 'M 189', 'M 185')
    s.admission = 'transfer'
    s.exceptions.push({ id: 'w', kind: 'requirement-waiver', status: 'approved', requirementId: 'demo/waive', description: '', recordedAt: '' })
    s.exceptions.push({ id: 'p', kind: 'elective-petition', status: 'approved', courseId: 'X 101', requirementId: 'demo/elect', description: '', recordedAt: '' })
    s.exceptions.push({ id: 'h', kind: 'elective-petition', status: 'hoped', courseId: 'X 102', requirementId: 'demo/elect', description: '', recordedAt: '' })
    const r = evalAt(p, s)
    expect(r.fy.state).toBe('not-applicable')
    expect(r.waive.state).toBe('exception')
    expect(r.elect.allocated.map((c) => c.courseId)).toEqual(['X 101'])
    expect(r.y.allocated.map((c) => c.courseId)).toEqual(['M 189']) // optimal: M 185 → x, M 189 → y
    const pinned = evalAt(p, s, 'completed', [{ courseId: 'M 189', requirementId: 'x' }])
    expect(pinned.x.allocated.map((c) => c.courseId)).toEqual(['M 189'])
    expect(pinned.y.state).toBe('none')
  })

  it('counts a repeated course once, accepts cross-listings and approved substitutions', () => {
    const p = program([req('total', { type: 'aggregate', count: 2, from: { ranges: [{ dept: 'M', min: 1, max: 199 }] } }), req('calc', choose(1, ['M 20']))])
    const s = student([['M 150', 'failed', 'F'], ['M 150', 'completed', 'B'], ['M 150', 'completed', 'A']])
    expect(evalAt(p, s).total.have).toBe(1)
    expect(evalAt(p, done('Y 10')).calc.state).toBe('complete')
    const sub = done('X 102')
    sub.exceptions.push({ id: 's', kind: 'substitution', status: 'approved', courseId: 'X 102', targetCourseId: 'M 20', description: '', recordedAt: '' })
    expect(evalAt(p, sub).calc.state).toBe('complete')
  })

  it('reports best-found rather than optimal when the search budget runs out', () => {
    const reqs = Array.from({ length: 8 }, (_, i) => req(`r${i}`, choose(2, ['M 150', 'M 160', 'M 170', 'M 180A', 'M 180B', 'M 180C'])))
    const r = evaluateProgram(program(reqs), done('M 150', 'M 160', 'M 170', 'M 180A', 'M 180B', 'M 180C'), undefined, cat.byId, 'completed', { budget: 50 })
    expect(r.search).toBe('best-found')
  })
})

describe('requirement explanations', () => {
  it('names the courses an option still needs and hides options with no progress', () => {
    const p = program([
      req('calc', { type: 'sequences', choose: 1, options: [
        { label: 'Regular', parts: [{ all: ['M 18', 'M 20'] }] },
        { label: 'Honors', parts: [{ all: ['M 31AH', 'M 31BH'] }] },
      ] }),
      req('none', { type: 'sequences', choose: 1, options: [{ label: 'A', parts: [{ all: ['D 100'] }] }, { label: 'B', parts: [{ all: ['D 120'] }] }] }),
      req('two', { type: 'sequences', choose: 2, options: [
        { label: 'Stats', parts: [{ count: 2, from: ['M 181A', 'M 181B', 'M 185'] }] },
        { label: 'Prob', parts: [{ all: ['M 180A', 'M 180B'] }] },
        { label: 'Opt', parts: [{ all: ['M 150', 'M 160'] }] },
      ] }),
    ])
    const r = evalAt(p, done('M 18', 'M 181A'))
    expect(r.calc.remaining).toBe('Regular still needs M 20.')
    expect(r.none.options).toEqual([])
    expect(r.none.remaining).toBe('Choose one of: A; B.')
    expect(r.two.remaining).toBe('Stats still needs 1 of M 181B, M 185; plus one more of: Prob; Opt.')
  })
})
