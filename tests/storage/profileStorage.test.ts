import { describe, expect, it } from 'vitest'
import { emptyProfile, Profile, PROFILE_SCHEMA_VERSION } from '../../src/models/profile'
import { ProfileStorage } from '../../src/storage/profileStorage'
import { MemoryStorage } from '../memoryStorage'

describe('profile storage', () => {
  it('round-trips a profile under a namespaced key', () => {
    const mem = new MemoryStorage()
    const s = new ProfileStorage(mem)
    const p = emptyProfile('personal')
    p.wishlist.push({ courseId: 'MATH 173A', addedAt: p.createdAt })
    s.save(p)
    expect(mem.keys()).toEqual(['courseatlas:v1:profile:personal'])
    const loaded = s.load('personal')
    expect(loaded.fresh).toBe(false)
    expect(loaded.profile).toEqual(p)
  })

  it('treats a browser as a first visit until a profile is chosen or saved, and never for existing users', () => {
    const mem = new MemoryStorage()
    const s = new ProfileStorage(mem)
    expect(s.isFirstVisit()).toBe(true)
    s.setActiveKind('personal')
    expect(s.isFirstVisit()).toBe(false)
    const existing = new ProfileStorage(new MemoryStorage())
    existing.save(emptyProfile('personal')) // saved before the welcome dialog existed
    expect(existing.isFirstVisit()).toBe(false)
  })

  it('migrates a saved version 1 profile and keeps version 1 backups', () => {
    const mem = new MemoryStorage()
    const s = new ProfileStorage(mem)
    const v1 = JSON.parse(JSON.stringify(emptyProfile('personal')))
    v1.schemaVersion = 1
    delete v1.plans[0].slots
    v1.notes['MATH 18'] = 'kept'
    mem.setItem('courseatlas:v1:profile:personal', JSON.stringify(v1))
    mem.setItem('courseatlas:v1:backups', JSON.stringify([{ savedAt: '2026-11-01T00:00:00.000Z', reason: 'test', profile: v1 }]))
    const loaded = s.load('personal')
    expect(loaded.issue).toBeUndefined()
    expect(loaded.profile.schemaVersion).toBe(PROFILE_SCHEMA_VERSION)
    expect(loaded.profile.plans[0].slots).toEqual([])
    expect(loaded.profile.notes['MATH 18']).toBe('kept')
    expect(s.backups()).toHaveLength(1)
    expect(s.backups()[0].profile.schemaVersion).toBe(PROFILE_SCHEMA_VERSION)
  })

  it('keeps personal and demo profiles separate', () => {
    const s = new ProfileStorage(new MemoryStorage())
    const personal = emptyProfile('personal')
    personal.notes['MATH 18'] = 'mine'
    s.save(personal)
    s.save(emptyProfile('demo'))
    expect(s.load('personal').profile.notes['MATH 18']).toBe('mine')
    expect(s.load('demo').profile.notes['MATH 18']).toBeUndefined()
  })

  it('copies unreadable data aside instead of deleting it', () => {
    const mem = new MemoryStorage()
    mem.setItem('courseatlas:v1:profile:personal', '{not json')
    const loaded = new ProfileStorage(mem).load('personal')
    expect(loaded.fresh).toBe(true)
    expect(loaded.issue?.kind).toBe('unreadable')
    expect(loaded.issue?.blockSave).toBe(false)
    expect(mem.getItem(loaded.issue!.quarantineKey!)).toBe('{not json')
  })

  it('blocks saving when unreadable data cannot be copied aside', () => {
    const mem = new MemoryStorage()
    mem.setItem('courseatlas:v1:profile:personal', JSON.stringify({ schemaVersion: 1, nonsense: true }))
    mem.failWrites = true
    const loaded = new ProfileStorage(mem).load('personal')
    expect(loaded.issue?.blockSave).toBe(true)
  })

  it('refuses to downgrade data from a newer app version', () => {
    const mem = new MemoryStorage()
    const future = JSON.stringify({ ...emptyProfile('personal'), schemaVersion: 99 })
    mem.setItem('courseatlas:v1:profile:personal', future)
    const loaded = new ProfileStorage(mem).load('personal')
    expect(loaded.issue).toMatchObject({ kind: 'newer-version', blockSave: true })
    expect(mem.getItem('courseatlas:v1:profile:personal')).toBe(future)
  })

  it('keeps the three most recent backups', () => {
    const s = new ProfileStorage(new MemoryStorage())
    for (let i = 0; i < 5; i++) s.backup(emptyProfile('personal'), `reason ${i}`, new Date(2026, 0, i + 1))
    expect(s.backups().map((b) => b.reason)).toEqual(['reason 4', 'reason 3', 'reason 2'])
  })

  it('surfaces write failures to the caller', () => {
    const mem = new MemoryStorage()
    mem.failWrites = true
    expect(() => new ProfileStorage(mem).save(emptyProfile('personal'))).toThrow()
  })

  it('produces profiles that satisfy the schema', () => {
    expect(Profile.safeParse(emptyProfile('personal', new Date('2026-11-29'))).success).toBe(true)
    expect(emptyProfile('personal', new Date('2026-11-29')).currentTerm).toBe('2026-FA')
    expect(emptyProfile('personal', new Date('2027-02-10')).currentTerm).toBe('2027-WI')
    expect(emptyProfile('personal', new Date('2027-07-10')).currentTerm).toBe('2027-FA')
  })
})
