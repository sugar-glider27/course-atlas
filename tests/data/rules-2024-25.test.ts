/**
 * Regression tests pinning readings of the real 2024-25 rules (public/data/v1/programs.json) that were
 * confirmed by the project owner on 2026-11-30. Sources: catalog.ucsd.edu/archive/2024-25/curric/MATH-ug.html
 * and catalog.ucsd.edu/archive/2024-25/curric/DSC-ug.html. Student histories here are synthetic.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { evaluateProgram, evaluateProgramView } from '../../src/engine/requirements/evaluate'
import { evaluateSelections } from '../../src/engine/requirements/divide'
import { outstandingHits } from '../../src/engine/requirements/hits'
import { analyzeOverlap, coursesUsed } from '../../src/engine/requirements/overlap'
import { CatalogFile } from '../../src/models/catalog'
import { emptyProfile, type Attempt } from '../../src/models/profile'
import { ProgramsFileV2 } from '../../src/models/programs'

const read = (name: string) => JSON.parse(readFileSync(resolve(import.meta.dirname, '../../public/data/v1', name), 'utf8'))
const byId = new Map(CatalogFile.parse(read('catalog.json')).courses.map((c) => [c.id, c]))
const programs = ProgramsFileV2.parse(read('programs.json'))
const program = (id: string) => programs.programs.find((p) => p.id === id && p.catalogYear === '2024-25')!

function evaluate(id: string, history: [string, Attempt['credit']?, number?][]) {
  const p = emptyProfile('personal', new Date('2026-11-30T12:00:00'))
  p.attempts = history.map(([courseId, credit = 'ucsd', units], i) => ({ id: `a${i}`, courseId, termId: null, status: 'completed', grade: 'A', credit, ...(units ? { units } : {}) }))
  const r = evaluateProgram(program(id), p, p.plans[0], byId, 'completed')
  return Object.fromEntries(r.requirements.map((x) => [x.requirement.id, x]))
}

describe('2024-25 Applied Mathematics (owner-confirmed readings)', () => {
  it('lets MATH 180A count for the core and for the Probability sequence', () => {
    const r = evaluate('applied-math', [['MATH 180A'], ['MATH 180B'], ['MATH 180C'], ['MATH 171A'], ['MATH 171B']])
    expect(r['upper-probability'].state).toBe('complete')
    expect(r['upper-sequences']).toMatchObject({ state: 'complete', options: ['Optimization', 'Probability'] })
  })

  it('lets every core course count toward a sequence too, e.g. MATH 170A for Linear Algebra and Numerical Methods', () => {
    const r = evaluate('applied-math', [['MATH 170A'], ['MATH 170B'], ['MATH 170C'], ['MATH 180A'], ['MATH 180B'], ['MATH 180C']])
    expect(r['upper-linear'].state).toBe('complete')
    expect(r['upper-probability'].state).toBe('complete')
    expect(r['upper-sequences']).toMatchObject({ state: 'complete', options: ['Numerical Methods', 'Probability'] })
  })

  it('accepts honors MATH 31BH and 31CH for MATH 20C and 20E, with transfer credit for MATH 20A-B', () => {
    const r = evaluate('applied-math', [['MATH 18'], ['MATH 20A', 'transfer'], ['MATH 20B', 'transfer'], ['MATH 31BH'], ['MATH 20D'], ['MATH 31CH']])
    expect(r['lower-calculus'].state).toBe('complete')
  })

  it('still requires MATH 20D in the honors-equivalent path', () => {
    const r = evaluate('applied-math', [['MATH 18'], ['MATH 20A'], ['MATH 20B'], ['MATH 31BH'], ['MATH 31CH']])
    expect(r['lower-calculus'].state).toBe('partial')
    expect(r['lower-calculus'].remaining).toMatch(/MATH 20D/)
  })
})

describe('suggestions for the 2024-25 majors', () => {
  const hits = (history: [string, Attempt['status']][]) => {
    const p = emptyProfile('personal', new Date('2026-12-03T12:00:00'))
    p.currentTerm = '2026-FA'
    p.attempts = history.map(([courseId, status], i) => ({ id: `a${i}`, courseId, termId: status === 'in-progress' ? '2026-FA' : '2026-SP', status, credit: 'ucsd', ...(status === 'completed' ? { grade: 'A' as const } : {}) }))
    const views = ['applied-math', 'data-science'].map((id) => ({ view: evaluateProgramView(program(id), p, p.plans[0], byId), hypothetical: false }))
    return outstandingHits(views, [...byId.values()], byId, 'completed')
  }

  it('stops requiring other sequences while MATH 180C finishes Probability and Statistics', () => {
    const h = hits([...['MATH 180A', 'MATH 180B', 'MATH 181A', 'MATH 181B'].map((c): [string, Attempt['status']] => [c, 'completed']), ['MATH 180C', 'in-progress']])
    for (const id of ['MATH 110', 'MATH 130', 'MATH 158']) expect((h.get(id) ?? []).filter((x) => !x.aggregate)).toEqual([])
  })

  it('sticks with an analysis sequence that has been started, and counts this quarter as done', () => {
    const h = hits([['MATH 140A', 'completed'], ['MATH 180A', 'in-progress']])
    const reqs = (id: string) => (h.get(id) ?? []).filter((x) => x.programId === 'applied-math' && !x.aggregate).map((x) => x.requirementId)
    expect(reqs('MATH 140B')).toContain('upper-analysis')
    expect(reqs('MATH 142A')).toEqual([])
    expect(reqs('MATH 183')).toEqual([])
  })

  it('tells core requirements from electives', () => {
    const h = hits([])
    const kind = (id: string, requirement: string) => h.get(id)!.find((x) => x.requirementId === requirement)!.elective
    expect(kind('DSC 102', 'ud-102')).toBe(false)
    expect(kind('DSC 148', 'ud-mining')).toBe(false)
    expect(kind('DSC 104', 'ud-electives')).toBe(true)
  })
})

describe('2024-25 Data Science (owner-confirmed readings)', () => {
  it('accepts MATH 31BH for multivariable calculus', () => {
    expect(evaluate('data-science', [['MATH 31BH']])['ld-calc-c'].state).toBe('complete')
  })

  // Source: datascience.ucsd.edu/current-students/major-requirements/ (retrieved 2026-12-03).
  it('accepts DSC 152 in place of MATH 189, and no unused core option as an elective', () => {
    expect(evaluate('data-science', [['DSC 152']])['ud-189'].state).toBe('complete')
    const both = evaluate('data-science', [['MATH 189'], ['DSC 152'], ['DSC 140A'], ['CSE 150A']])
    expect(both['ud-electives'].allocated).toEqual([])
    expect(evaluate('data-science', [['POLI 117R']])['ud-electives'].allocated.map((c) => c.courseId)).toEqual(['POLI 117R'])
  })

  it('reads the Social Sciences domain as (POLI 5, 5D or ECON 5) and POLI 30', () => {
    expect(evaluate('data-science', [['ECON 5'], ['POLI 30']])['ld-domain'].state).toBe('complete')
    expect(evaluate('data-science', [['POLI 5D'], ['POLI 30']])['ld-domain'].state).toBe('complete')
    expect(evaluate('data-science', [['POLI 5'], ['ECON 5']])['ld-domain'].state).not.toBe('complete')
  })
})

// Source: catalog.ucsd.edu/archive/2024-25/curric/BIOL-ug.html ("Minor in Biological Sciences").
describe('2024-25 Biological Sciences minor', () => {
  it('reads the lower division as BILD 3 with BILD 1 or BILD 10', () => {
    expect(evaluate('biology-minor', [['BILD 1'], ['BILD 3']])['lower'].state).toBe('complete')
    expect(evaluate('biology-minor', [['BILD 10'], ['BILD 3']])['lower'].state).toBe('complete')
    expect(evaluate('biology-minor', [['BILD 1'], ['BILD 10']])['lower'].state).not.toBe('complete')
    expect(evaluate('biology-minor', [])['lower'].remaining).toBe('Complete BILD 3 with BILD 1 or BILD 10.')
  })

  it('needs 20 upper-division units from the School of Biological Sciences', () => {
    const four = [['BIMM 100'], ['BICD 100'], ['BIBC 100'], ['BIPN 100']] as [string][]
    expect(evaluate('biology-minor', four)['upper'].state).not.toBe('complete')
    expect(evaluate('biology-minor', [...four, ['BIMM 101']])['upper'].state).toBe('complete')
  })

  it('counts at most one of BISP 193, 195, 196, 197 or 199', () => {
    const four = [['BIMM 100'], ['BICD 100'], ['BIBC 100'], ['BIPN 100']] as [string][]
    // BISP 199 is variable-unit (2-4); without recorded units only the minimum counts.
    expect(evaluate('biology-minor', [...four, ['BISP 199']])['upper']).toMatchObject({ state: 'partial', have: 18 })
    expect(evaluate('biology-minor', [...four, ['BISP 199', 'ucsd', 4]])['upper'].state).toBe('complete')
    const twoSpecial = evaluate('biology-minor', [['BIMM 100'], ['BICD 100'], ['BIBC 100'], ['BISP 197', 'ucsd', 4], ['BISP 199', 'ucsd', 4]])['upper']
    expect(twoSpecial.state).not.toBe('complete')
    expect(twoSpecial.notes.join(' ')).toMatch(/at most 1 of BISP 193/)
  })
})

// Source: catalog.ucsd.edu/archive/2024-25/curric/ECON-ug.html ("Minors (Economics, Business Economics, and Management Science)").
describe('2024-25 Business Economics minor', () => {
  it('accepts MGT 45, or ECON 4 or MGT 4 together with MGT 5, for accounting', () => {
    expect(evaluate('business-economics-minor', [['MGT 45']])['accounting'].state).toBe('complete')
    expect(evaluate('business-economics-minor', [['ECON 4'], ['MGT 5']])['accounting'].state).toBe('complete')
    expect(evaluate('business-economics-minor', [['MGT 4']])['accounting'].state).not.toBe('complete')
  })

  it('counts only one of the lower-division Rady options (MGT 16, MGT 71)', () => {
    const both = evaluate('business-economics-minor', [['MGT 16'], ['MGT 71'], ['MGT 180']])['rady']
    expect(both.state).not.toBe('complete')
    expect(both.notes.join(' ')).toMatch(/at most 1 of MGT 16, MGT 71/)
    // MGT 100 and 180 could also fill the "one more upper-division MGT or ECON" slot, so a fourth course lets both complete.
    const one = evaluate('business-economics-minor', [['MGT 16'], ['MGT 100'], ['MGT 180'], ['MGT 164']])
    expect(one['rady'].state).toBe('complete')
    expect(one['either-upper'].state).toBe('complete')
  })

  it('needs two upper-division ECON courses and one more upper-division MGT or ECON course, each counted once', () => {
    const r = evaluate('business-economics-minor', [['ECON 120A'], ['ECON 173A'], ['MGT 100'], ['MGT 160'], ['MGT 164'], ['MGT 180']])
    expect(r['econ-upper'].state).toBe('complete')
    expect(r['rady'].state).toBe('complete')
    expect(r['either-upper'].state).toBe('complete')
    expect(evaluate('business-economics-minor', [['ECON 120A'], ['ECON 173A']])['either-upper'].state).not.toBe('complete')
  })

  it('accepts a P grade, as the catalog allows P/NP for minor courses', () => {
    const p = emptyProfile('personal', new Date('2026-11-30T12:00:00'))
    p.attempts = [{ id: 'a0', courseId: 'ECON 1', termId: null, status: 'completed', grade: 'P', credit: 'ucsd' }, { id: 'a1', courseId: 'ECON 3', termId: null, status: 'completed', grade: 'B', credit: 'ucsd' }]
    const r = evaluateProgram(program('business-economics-minor'), p, p.plans[0], byId, 'completed')
    expect(r.requirements.find((x) => x.requirement.id === 'lower')!.state).toBe('complete')
  })
})

describe('2024-25 Economics minor', () => {
  it('lets ECON 100A replace ECON 2 without counting it again among the five upper-division courses', () => {
    const r = evaluate('economics-minor', [['ECON 1'], ['ECON 100A'], ['ECON 3'], ['ECON 120A'], ['ECON 120B'], ['ECON 120C'], ['ECON 173A']])
    expect(r['micro'].state).toBe('complete')
    expect(r['upper']).toMatchObject({ state: 'partial', have: 4, need: 5 })
  })
})

// Applied Math takes 52 upper-division units and 40 must not be shared, so 12 units (three courses) can be.
describe('dividing courses between Applied Math and Data Science', () => {
  const divide = (countsToward: Record<string, string[]> = {}) => {
    const p = emptyProfile('personal', new Date('2026-12-03T12:00:00'))
    p.programs = ['applied-math', 'data-science'].map((programId) => ({ programId, catalogYear: '2024-25' }))
    p.attempts = ['MATH 140A', 'MATH 140B', 'MATH 170A', 'MATH 180A', 'MATH 180B', 'MATH 180C', 'MATH 181A', 'MATH 181B', 'MATH 173A', 'DSC 100']
      .map((courseId, i) => ({ id: `a${i}`, courseId, termId: null, status: 'completed', grade: 'A', credit: 'ucsd' }))
    p.countsToward = countsToward
    const views = evaluateSelections(p, p.plans[0], programs.programs, byId, programs.policies)
    const used = (id: string) => coursesUsed(views.find((v) => v.programId === id)!.view!, 'planned')
    return { math: used('applied-math'), dsc: used('data-science') }
  }

  it('shares three courses, and does not use MATH 180C as a Data Science elective', () => {
    const { math, dsc } = divide()
    expect(math.filter((id) => dsc.includes(id))).toHaveLength(3)
    expect(math).toContain('MATH 180C')
    expect(dsc).not.toContain('MATH 180C')
    expect(dsc).toContain('MATH 181A') // a core requirement in both majors stays shared
  })

  it("follows the student's own choice", () => {
    const { math, dsc } = divide({ 'MATH 181B': ['applied-math', 'data-science'], 'MATH 180B': ['applied-math'], 'MATH 173A': ['data-science'] })
    expect(dsc).toEqual(expect.arrayContaining(['MATH 181B', 'MATH 173A']))
    expect(dsc).not.toContain('MATH 180B')
    expect(math).not.toContain('MATH 173A')
  })
})

describe('overlap policy', () => {
  it('does not report a false conflict for Applied Math + Data Science when DSC electives are still planned', () => {
    const math = ['109', '102', '140A', '140B', '180A', '180B', '180C', '181A', '181B', '171A', '171B', '173A', '173B', '189'].map((n) => `MATH ${n}`)
    const other = ['MATH 18', 'MATH 20A', 'MATH 20B', 'MATH 20C', 'MATH 20D', 'MATH 20E', 'CSE 11', 'COGS 9', 'DSC 10', 'DSC 20', 'DSC 30', 'DSC 40A', 'DSC 40B', 'DSC 80', 'ECON 1', 'ECON 3',
      'DSC 100', 'DSC 102', 'DSC 106', 'DSC 140A', 'DSC 140B', 'DSC 148', 'DSC 180A', 'DSC 180B']
    const p = emptyProfile('personal', new Date('2026-11-30T12:00:00'))
    p.attempts = [...math, ...other].map((courseId, i) => ({ id: `a${i}`, courseId, termId: null, status: 'completed', grade: 'A', credit: 'ucsd' }))
    p.plans[0].placements = ['DSC 104', 'DSC 120', 'DSC 152', 'DSC 155', 'DSC 161'].map((courseId, i) => ({ id: `p${i}`, courseId, termId: '2027-WI' }))
    const views = ['applied-math', 'data-science'].map((id) => ({ view: evaluateProgramView(program(id), p, p.plans[0], byId), hypothetical: false }))
    const checks = analyzeOverlap(views, programs.policies, byId, 'planned').checks.filter((c) => c.id.startsWith('unique-'))
    expect(checks.map((c) => c.status)).toEqual(['ok', 'ok'])
  })

  it('limits minor overlap to two courses in total across both majors', () => {
    expect(programs.policies.majorMinor).toMatchObject({ maxSharedUpperCourses: 2, maxSharedUpperUnits: 8, scope: 'all-majors' })
  })
})
