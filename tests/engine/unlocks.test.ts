import { describe, expect, it } from 'vitest'
import { buildContext } from '../../src/engine/prerequisites/context'
import { availableAfterCurrentQuarter, missingPath, strategicPrerequisites, unlocksOf } from '../../src/engine/prerequisites/unlocks'
import { all, any, c, catalogOf, course, student } from '../fixtures'

const courses = [
  course('A 1'), course('B 1'), course('C 1'),
  course('X 100', all(c('A 1'), c('B 1'))),        // needs both A and B
  course('Y 100', any(c('A 1'), c('C 1'))),        // A or C
  course('Z 100', c('A 1')),                       // A alone
  course('W 100', all(c('X 100'), c('B 1'))),      // deeper chain
]
const cat = catalogOf(courses)

describe('unlocks', () => {
  it('compares eligibility before and after instead of counting graph edges', () => {
    const ctx = buildContext(student([]), undefined, cat.byId)
    const r = unlocksOf('A 1', ctx, '2027-WI', cat)
    expect(r.unlocked).toEqual(['Y 100', 'Z 100'])
    expect(r.closer).toEqual(['X 100']) // still needs B 1
  })

  it('does not report courses that were already eligible through another alternative', () => {
    const ctx = buildContext(student([['C 1', 'completed']]), undefined, cat.byId)
    expect(unlocksOf('A 1', ctx, '2027-WI', cat).unlocked).toEqual(['Z 100'])
  })

  it('finds courses that become available after the current quarter', () => {
    const p = student([['B 1', 'completed'], ['A 1', 'in-progress']])
    const ctx = buildContext(p, undefined, cat.byId)
    const done = (id: string) => ['A 1', 'B 1'].includes(id)
    expect(availableAfterCurrentQuarter(courses, ctx, '2027-WI', done).map((x) => x.id)).toEqual(['X 100', 'Y 100', 'Z 100'])
  })

  it('follows missing prerequisites through a chain and stops at cycles', () => {
    const cyclic = catalogOf([...courses, course('P 1', c('Q 1')), course('Q 1', c('P 1'))])
    const ctx = buildContext(student([]), undefined, cyclic.byId)
    const path = missingPath('W 100', ctx, '2027-WI', cyclic.byId)
    expect(path.map((s) => s.options)).toEqual([['X 100'], ['B 1']])
    expect(path[0].needs.map((s) => s.options)).toEqual([['A 1'], ['B 1']])
    expect(() => missingPath('P 1', ctx, '2027-WI', cyclic.byId)).not.toThrow()
    expect(missingPath('P 1', ctx, '2027-WI', cyclic.byId)[0].needs[0].needs).toEqual([])
  })

  it('suggests prerequisites that move the most wishlist courses forward', () => {
    const ctx = buildContext(student([]), undefined, cat.byId)
    const s = strategicPrerequisites(['X 100', 'Y 100', 'Z 100'], ctx, '2027-WI', cat, () => false)
    expect(s[0]).toEqual({ courseId: 'A 1', unlocks: ['Y 100', 'Z 100'], closer: ['X 100'] })
  })
})
