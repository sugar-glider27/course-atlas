import { describe, expect, it } from 'vitest'
import { emptyProfile } from '../../src/models/profile'
import { createDemoProfile } from '../../src/state/demoProfile'
import { exportBackup, parseBackup } from '../../src/storage/backup'

const known = (id: string) => id !== 'FAKE 101'
const programs = (id: string) => ['applied-math', 'data-science', 'finance-minor'].includes(id)

describe('profile backups', () => {
  it('round-trips the full profile in the documented shape', () => {
    const demo = createDemoProfile()
    const text = exportBackup(demo, new Date('2026-12-01T00:00:00Z'))
    const json = JSON.parse(text)
    expect(Object.keys(json)).toEqual(['format', 'schemaVersion', 'exportedAt', 'profile', 'plans'])
    expect(json.profile.plans).toBeUndefined()
    const parsed = parseBackup(text, known, programs)
    expect(parsed.ok).toBe(true)
    if (parsed.ok) {
      expect(parsed.profile).toEqual(demo)
      expect(parsed.preview).toMatchObject({ completed: 19, inProgress: 3, plans: 1, wishlist: 7, unknownCourses: [], unknownPrograms: [] })
    }
  })
  it('lists unknown course and program IDs instead of dropping them', () => {
    const p = emptyProfile('personal')
    p.wishlist.push({ courseId: 'FAKE 101', addedAt: p.createdAt })
    p.programs.push({ programId: 'astrology', catalogYear: '2024-25' })
    const parsed = parseBackup(exportBackup(p), known, programs)
    expect(parsed.ok && parsed.preview).toMatchObject({ unknownCourses: ['FAKE 101'], unknownPrograms: ['astrology'] })
  })
  it('rejects invalid, foreign, newer and malformed files with a reason', () => {
    expect(parseBackup('not json', known, programs)).toMatchObject({ ok: false, error: expect.stringMatching(/JSON/) })
    expect(parseBackup('{"hello":1}', known, programs)).toMatchObject({ ok: false, error: expect.stringMatching(/not a CourseAtlas backup/) })
    const newer = JSON.parse(exportBackup(emptyProfile('personal')))
    newer.schemaVersion = 7
    expect(parseBackup(JSON.stringify(newer), known, programs)).toMatchObject({ ok: false, error: expect.stringMatching(/newer version/) })
    const broken = JSON.parse(exportBackup(emptyProfile('personal')))
    broken.profile.attempts = [{ courseId: '<script>', status: 'completed' }]
    expect(parseBackup(JSON.stringify(broken), known, programs).ok).toBe(false)
  })
})
