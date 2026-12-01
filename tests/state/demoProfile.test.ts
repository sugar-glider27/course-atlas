import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { Profile } from '../../src/models/profile'
import { createDemoProfile } from '../../src/state/demoProfile'

const catalog = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../public/data/v1/catalog.json'), 'utf8')) as { courses: { id: string; catalogStatus: string }[] }
const listed = new Set(catalog.courses.filter((c) => c.catalogStatus === 'listed').map((c) => c.id))

describe('synthetic demo profile', () => {
  const demo = createDemoProfile()
  it('is a valid demo-kind profile', () => {
    expect(Profile.safeParse(demo).success).toBe(true)
    expect(demo.kind).toBe('demo')
  })
  it('uses only real catalog course IDs', () => {
    const ids = [
      ...demo.attempts.flatMap((a) => (a.courseId ? [a.courseId] : [])),
      ...demo.wishlist.map((w) => w.courseId),
      ...demo.plans.flatMap((p) => p.placements.map((x) => x.courseId)),
      ...demo.plans.flatMap((p) => p.slots.flatMap((s) => s.options ?? [])),
      ...Object.keys(demo.preferences.courses),
    ]
    expect(ids.filter((id) => !listed.has(id))).toEqual([])
  })
  it('marks its petition as hoped, never approved', () => {
    expect(demo.exceptions.every((e) => e.status === 'hoped')).toBe(true)
  })
})
