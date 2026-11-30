/**
 * Regression tests pinning readings of the real 2024-25 rules (public/data/v1/programs.json) that were
 * confirmed by the project owner on 2026-11-30. Sources: catalog.ucsd.edu/archive/2024-25/curric/MATH-ug.html
 * and catalog.ucsd.edu/archive/2024-25/curric/DSC-ug.html. Student histories here are synthetic.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { evaluateProgram } from '../../src/engine/requirements/evaluate'
import { CatalogFile } from '../../src/models/catalog'
import { emptyProfile, type Attempt } from '../../src/models/profile'
import { ProgramsFileV2 } from '../../src/models/programs'

const read = (name: string) => JSON.parse(readFileSync(resolve(import.meta.dirname, '../../public/data/v1', name), 'utf8'))
const byId = new Map(CatalogFile.parse(read('catalog.json')).courses.map((c) => [c.id, c]))
const programs = ProgramsFileV2.parse(read('programs.json'))
const program = (id: string) => programs.programs.find((p) => p.id === id && p.catalogYear === '2024-25')!

function evaluate(id: string, history: [string, Attempt['credit']?][]) {
  const p = emptyProfile('personal', new Date('2026-11-30T12:00:00'))
  p.attempts = history.map(([courseId, credit = 'ucsd'], i) => ({ id: `a${i}`, courseId, termId: null, status: 'completed', grade: 'A', credit }))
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

describe('2024-25 Data Science (owner-confirmed readings)', () => {
  it('accepts MATH 31BH for multivariable calculus', () => {
    expect(evaluate('data-science', [['MATH 31BH']])['ld-calc-c'].state).toBe('complete')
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

  it('does not count BISP special studies automatically, but an approved petition can count one', () => {
    const history = [['BIMM 100'], ['BICD 100'], ['BIBC 100'], ['BIPN 100'], ['BISP 199']] as [string][]
    expect(evaluate('biology-minor', history)['upper'].state).not.toBe('complete')
    const p = emptyProfile('personal', new Date('2026-11-30T12:00:00'))
    p.attempts = history.map(([courseId], i) => ({ id: `a${i}`, courseId, termId: null, status: 'completed', grade: 'A', credit: 'ucsd', units: 4 }))
    p.exceptions = [{ id: 'e1', kind: 'elective-petition', status: 'approved', courseId: 'BISP 199', requirementId: 'biology-minor/upper', description: 'One BISP 199 allowed by the catalog', recordedAt: '2026-11-30' }]
    const r = evaluateProgram(program('biology-minor'), p, p.plans[0], byId, 'completed')
    expect(r.requirements.find((x) => x.requirement.id === 'upper')!.state).toBe('complete')
  })
})

describe('overlap policy', () => {
  it('limits minor overlap to two courses in total across both majors', () => {
    expect(programs.policies.majorMinor).toMatchObject({ maxSharedUpperCourses: 2, maxSharedUpperUnits: 8, scope: 'all-majors' })
  })
})
