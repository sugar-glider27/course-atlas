import { describe, expect, it } from 'vitest'
import { addPlacement, addTerm, clearTerm, defaultTerms, duplicatePlan, movePlacement, placementsIn, removePlacement, removeTerm } from '../../src/engine/planning/plan'
import { emptyProfile, type Plan } from '../../src/models/profile'
import { course } from '../fixtures'

function plan(): Plan {
  const p = emptyProfile('personal').plans[0]
  p.terms = ['2027-WI', '2027-SP']
  return p
}
const ids = (p: Plan, t: string | null) => placementsIn(p, t).map((x) => x.courseId)

describe('plan operations', () => {
  it('adds and removes courses', () => {
    const p = plan()
    const r = addPlacement(p, 'M 1', '2027-WI', course('M 1'))
    expect(r.ok).toBe(true)
    expect(ids(p, '2027-WI')).toEqual(['M 1'])
    if (r.ok) removePlacement(p, r.placementId)
    expect(p.placements).toEqual([])
  })

  it('prevents duplicate planned instances of non-repeatable courses but allows repeatable ones', () => {
    const p = plan()
    addPlacement(p, 'M 1', '2027-WI', course('M 1'))
    expect(addPlacement(p, 'M 1', '2027-SP', course('M 1'))).toMatchObject({ ok: false })
    const topics = course('M 190', { type: 'none' }, { repeatableText: ['May be taken for credit up to four times.'] })
    addPlacement(p, 'M 190', '2027-WI', topics)
    expect(addPlacement(p, 'M 190', '2027-SP', topics).ok).toBe(true)
  })

  it('moves courses between quarters, into the tray and within a quarter', () => {
    const p = plan()
    for (const id of ['A 1', 'B 1', 'C 1']) addPlacement(p, id, '2027-WI', course(id))
    const b = p.placements[1].id
    movePlacement(p, b, '2027-SP')
    expect(ids(p, '2027-WI')).toEqual(['A 1', 'C 1'])
    expect(ids(p, '2027-SP')).toEqual(['B 1'])
    movePlacement(p, b, '2027-WI', 0)
    expect(ids(p, '2027-WI')).toEqual(['B 1', 'A 1', 'C 1'])
    movePlacement(p, b, null)
    expect(ids(p, null)).toEqual(['B 1'])
  })

  it('adds quarters in chronological order and keeps courses when a quarter is removed or cleared', () => {
    const p = plan()
    addTerm(p, '2026-FA')
    addTerm(p, '2027-S1')
    expect(p.terms).toEqual(['2026-FA', '2027-WI', '2027-SP', '2027-S1'])
    addPlacement(p, 'A 1', '2027-SP', course('A 1'))
    addPlacement(p, 'B 1', '2027-WI', course('B 1'))
    removeTerm(p, '2027-SP')
    clearTerm(p, '2027-WI')
    expect(ids(p, null)).toEqual(['A 1', 'B 1'])
    expect(p.terms).not.toContain('2027-SP')
  })

  it('adds a missing quarter when a course is placed there', () => {
    const p = plan()
    addPlacement(p, 'A 1', '2028-FA', course('A 1'))
    expect(p.terms).toContain('2028-FA')
  })

  it('duplicates a plan without sharing placement identities', () => {
    const p = plan()
    addPlacement(p, 'A 1', '2027-WI', course('A 1'))
    const copy = duplicatePlan(p, 'Plan B')
    copy.placements[0].termId = '2027-SP'
    expect(p.placements[0].termId).toBe('2027-WI')
    expect(copy.id).not.toBe(p.id)
    expect(copy.placements[0].id).not.toBe(p.placements[0].id)
  })

  it('defaults to the quarters from next quarter through graduation', () => {
    const profile = emptyProfile('personal')
    profile.currentTerm = '2026-FA'
    profile.graduationTerm = '2027-FA'
    expect(defaultTerms(profile)).toEqual(['2027-WI', '2027-SP', '2027-FA'])
  })
})
