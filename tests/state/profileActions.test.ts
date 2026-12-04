import { describe, expect, it } from 'vitest'
import { emptyProfile } from '../../src/models/profile'
import { addAttempt, historyStatus, rateCourse, removeAttempt, setCoursePreference, toggleWishlist, updateAttempt } from '../../src/state/profileActions'

describe('profile actions', () => {
  it('turns a planned course into history in every plan when it is completed', () => {
    const p = emptyProfile('personal')
    p.plans.push({ ...p.plans[0], id: 'plan_b', name: 'Plan B', placements: [] })
    for (const plan of p.plans) plan.placements.push({ id: `x_${plan.id}`, courseId: 'MATH 180A', termId: '2027-WI' })
    addAttempt(p, { courseId: 'MATH 180A', termId: '2027-WI', status: 'completed', credit: 'ucsd' })
    expect(p.plans.every((plan) => plan.placements.length === 0)).toBe(true)
    expect(historyStatus(p, 'MATH 180A')).toBe('completed')
  })

  it('keeps a failed attempt without removing future plans', () => {
    const p = emptyProfile('personal')
    p.plans[0].placements.push({ id: 'x', courseId: 'MATH 109', termId: '2027-SP' })
    addAttempt(p, { courseId: 'MATH 109', termId: '2026-FA', status: 'failed', grade: 'F', credit: 'ucsd' })
    expect(p.plans[0].placements).toHaveLength(1)
    expect(historyStatus(p, 'MATH 109')).toBe('failed')
  })

  it('reports the strongest status across repeated attempts', () => {
    const p = emptyProfile('personal')
    const first = addAttempt(p, { courseId: 'MATH 20C', termId: '2025-FA', status: 'withdrawn', grade: 'W', credit: 'ucsd' })
    addAttempt(p, { courseId: 'MATH 20C', termId: '2026-WI', status: 'completed', grade: 'B', credit: 'ucsd' })
    expect(historyStatus(p, 'MATH 20C')).toBe('completed')
    removeAttempt(p, first)
    expect(p.attempts).toHaveLength(1)
  })

  it('edits attempts and clears removed fields', () => {
    const p = emptyProfile('personal')
    const id = addAttempt(p, { courseId: 'DSC 10', termId: '2024-FA', status: 'in-progress', credit: 'ucsd' })
    updateAttempt(p, id, { status: 'completed', grade: 'A' })
    updateAttempt(p, id, { grade: undefined })
    expect(p.attempts[0]).not.toHaveProperty('grade')
    expect(p.attempts[0].status).toBe('completed')
  })

  it('toggles the wishlist and stores only non-neutral preferences', () => {
    const p = emptyProfile('personal')
    expect(toggleWishlist(p, 'MATH 194')).toBe(true)
    expect(toggleWishlist(p, 'MATH 194')).toBe(false)
    setCoursePreference(p, 'CHEM 6A', 'avoid')
    setCoursePreference(p, 'MUS 6', 'neutral')
    expect(p.preferences.courses).toEqual({ 'CHEM 6A': 'avoid' })
  })
})

describe('rating courses', () => {
  it('saves a rated course to the wishlist, and clearing the rating keeps it there', () => {
    const p = emptyProfile('personal')
    rateCourse(p, 'MATH 114', 4)
    expect(p.wishlist).toMatchObject([{ courseId: 'MATH 114', rating: 4 }])
    rateCourse(p, 'MATH 114', null)
    expect(p.wishlist[0]).not.toHaveProperty('rating')
    rateCourse(p, 'MATH 110', null)
    expect(p.wishlist).toHaveLength(1)
  })
})
