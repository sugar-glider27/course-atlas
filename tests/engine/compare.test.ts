import { describe, expect, it } from 'vitest'
import { addPlacement } from '../../src/engine/planning/plan'
import { comparePlans } from '../../src/engine/planning/compare'
import { duplicatePlan } from '../../src/engine/planning/plan'
import type { Offering } from '../../src/models/catalog'
import type { ProgramV2 } from '../../src/models/programs'
import { c, catalogOf, course, student } from '../fixtures'

// Synthetic demonstration rules, not UCSD requirements.
const cat = catalogOf([course('A 1'), course('B 100', c('A 1')), course('C 100'), course('M 150')])
const major: ProgramV2 = {
  schemaVersion: 2, id: 'demo', name: 'Demo', type: 'major', catalogYear: '2024-25', coverage: 'partial', summary: '', sources: {},
  requirements: [
    { id: 'b', group: 'G', label: 'B', text: 'B 100', rule: { type: 'choose', count: 1, from: { courses: ['B 100'] } } },
    { id: 'c', group: 'G', label: 'C', text: 'C 100', rule: { type: 'choose', count: 1, from: { courses: ['C 100'] } } },
    { id: 'm', group: 'G', label: 'check', text: 'manual', rule: { type: 'manual', instructions: 'check' } },
  ],
}
const minor: ProgramV2 = { ...major, id: 'minor', name: 'Minor', type: 'minor', requirements: [{ id: 'x', group: 'G', label: 'M', text: 'M 150', rule: { type: 'choose', count: 1, from: { courses: ['M 150'] } } }] }
const offerings: Offering[] = [{ courseId: 'B 100', termId: '2027-SP', status: 'tentative', sourceId: 's' }]

function setup() {
  const p = student([['A 1', 'completed', 'A']])
  p.programs = [{ programId: 'demo', catalogYear: '2024-25' }]
  p.wishlist = [{ courseId: 'C 100', addedAt: '' }]
  const a = p.plans[0]
  a.name = 'Plan A'
  a.terms = ['2027-WI', '2027-SP']
  addPlacement(a, 'B 100', '2027-SP', cat.byId.get('B 100'))
  addPlacement(a, 'C 100', '2027-WI', cat.byId.get('C 100'))
  const b = duplicatePlan(a, 'Plan B')
  b.placements = b.placements.filter((x) => x.courseId !== 'C 100')
  b.hypotheticalPrograms = [{ programId: 'minor', catalogYear: '2024-25' }]
  p.plans.push(b)
  return p
}
const run = (p: ReturnType<typeof setup>) => comparePlans({ profile: p, byId: cat.byId, offeringsByCourse: new Map([['B 100', offerings]]), programs: [major, minor], offeringTerms: ['2027-WI', '2027-SP'] })

describe('plan comparison', () => {
  it('reports units, listings and wishlist courses per plan without mixing plans', () => {
    const [a, b] = run(setup())
    expect(a).toMatchObject({ totalUnits: 8, scheduled: 2, listed: 1, unlisted: 1, wishlistIncluded: 1, wishlistTotal: 1 })
    expect(a.unitsByTerm).toEqual([{ termId: '2027-WI', units: 4, partial: false, overPreference: false }, { termId: '2027-SP', units: 4, partial: false, overPreference: false }])
    expect(b).toMatchObject({ totalUnits: 4, wishlistIncluded: 0 })
  })

  it('counts requirement coverage per program, excluding manual checks, and includes hypothetical programs', () => {
    const [a, b] = run(setup())
    expect(a.programs).toEqual([expect.objectContaining({ programId: 'demo', total: 2, completed: 0, covered: 2, uncovered: 0, manual: 1, hypothetical: false })])
    expect(b.programs.map((x) => [x.programId, x.hypothetical, x.uncovered])).toEqual([['demo', false, 1], ['minor', true, 1]])
  })

  it('projects graduation only when every requirement is covered and nothing is definitely wrong', () => {
    const [a, b] = run(setup())
    expect(a.graduation).toEqual({ assessable: true, term: '2027-SP' })
    expect(b.graduation).toEqual({ assessable: false, reason: '2 requirements are not yet covered by this plan.' })
    const p = setup()
    p.plans[0].placements.find((x) => x.courseId === 'B 100')!.termId = '2027-WI'
    p.attempts = [] // B 100 now lacks its prerequisite A 1: a definite problem
    p.plans[0].placements.push({ id: 'z', courseId: 'A 1', termId: '2027-SP' })
    expect(run(p)[0].graduation).toMatchObject({ assessable: false, reason: expect.stringMatching(/definite problem/) })
  })

  it('refuses to project graduation when a program has no encoded rules', () => {
    const p = setup()
    p.programs.push({ programId: 'unknown-major', catalogYear: '2024-25' })
    const [a] = run(p)
    expect(a.missingPrograms).toEqual(['unknown-major (2024-25)'])
    expect(a.graduation).toMatchObject({ assessable: false })
  })
})
