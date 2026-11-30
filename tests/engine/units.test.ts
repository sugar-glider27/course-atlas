import { describe, expect, it } from 'vitest'
import type { Course } from '../../src/models/catalog'
import { emptyProfile } from '../../src/models/profile'
import { computeUnitTotals } from '../../src/engine/units'

function course(id: string, units: Course['units'], extra: Partial<Course> = {}): Course {
  return {
    id, department: id.split(' ')[0], number: id.split(' ')[1], title: id, units, level: 'upper', catalogStatus: 'listed',
    prerequisites: { type: 'none' }, prerequisiteVerification: 'auto-parsed', prerequisiteNotes: [], prerequisiteText: null,
    crossListedIds: [], sequenceIds: [], restrictionText: [], creditExclusionText: [], repeatableText: [], tags: [], topics: [], tier: 'core', sources: [], ...extra,
  }
}
const catalog = new Map([
  ['MATH 180A', course('MATH 180A', 4)], ['DSC 190', course('DSC 190', 4, { repeatableText: ['May be taken for credit up to four times.'] })],
  ['BENG 181', course('BENG 181', 4, { crossListedIds: ['CSE 181'] })], ['CSE 181', course('CSE 181', 4, { crossListedIds: ['BENG 181'] })],
  ['MATH 199', course('MATH 199', { min: 2, max: 4 })],
].map(([k, v]) => [k as string, v as Course]))

describe('unit totals', () => {
  const base = () => emptyProfile('personal')
  it('separates earned, in-progress and attempted units', () => {
    const p = base()
    p.attempts.push({ id: '1', courseId: 'MATH 180A', termId: '2026-WI', status: 'failed', credit: 'ucsd' })
    p.attempts.push({ id: '2', courseId: 'MATH 180A', termId: '2026-SP', status: 'completed', credit: 'ucsd' })
    p.attempts.push({ id: '3', courseId: 'DSC 190', termId: '2026-FA', status: 'in-progress', credit: 'ucsd' })
    expect(computeUnitTotals(p, catalog)).toMatchObject({ earned: 4, attempted: 8, inProgress: 4, partial: false })
  })
  it('does not double count a repeated non-repeatable course or a cross-listing', () => {
    const p = base()
    p.attempts.push({ id: '1', courseId: 'MATH 180A', termId: '2026-WI', status: 'completed', credit: 'ucsd' })
    p.attempts.push({ id: '2', courseId: 'MATH 180A', termId: '2026-SP', status: 'completed', credit: 'ucsd' })
    p.attempts.push({ id: '3', courseId: 'BENG 181', termId: '2026-SP', status: 'completed', credit: 'ucsd' })
    p.attempts.push({ id: '4', courseId: 'CSE 181', termId: '2026-FA', status: 'completed', credit: 'ucsd' })
    expect(computeUnitTotals(p, catalog).earned).toBe(8)
  })
  it('counts repeatable topics courses each time', () => {
    const p = base()
    p.attempts.push({ id: '1', courseId: 'DSC 190', termId: '2026-WI', status: 'completed', credit: 'ucsd' })
    p.attempts.push({ id: '2', courseId: 'DSC 190', termId: '2026-SP', status: 'completed', credit: 'ucsd' })
    expect(computeUnitTotals(p, catalog).earned).toBe(8)
  })
  it('marks totals partial for variable units and uses recorded units when given', () => {
    const p = base()
    p.attempts.push({ id: '1', courseId: 'MATH 199', termId: '2026-WI', status: 'completed', credit: 'ucsd' })
    expect(computeUnitTotals(p, catalog)).toMatchObject({ earned: 2, partial: true })
    p.attempts[0].units = 4
    expect(computeUnitTotals(p, catalog)).toMatchObject({ earned: 4, partial: false })
  })
  it('includes exam and transfer credit', () => {
    const p = base()
    p.attempts.push({ id: '1', courseId: null, termId: null, status: 'completed', credit: 'exam', custom: { code: 'AP Calc BC', title: 'AP', units: 8 } })
    expect(computeUnitTotals(p, catalog)).toMatchObject({ earned: 8, exam: 8 })
  })
})
