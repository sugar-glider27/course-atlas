import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import { Profile } from '../../src/models/profile'
import { newProfile } from '../../src/state/newProfile'

it('starts a new profile with published programs and no course history', () => {
  const p = newProfile()
  expect(Profile.safeParse(p).success).toBe(true)
  expect(p.attempts).toEqual([])
  const { programs } = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../public/data/v1/programs.json'), 'utf8')) as { programs: { id: string; catalogYear: string }[] }
  for (const s of p.programs) expect(programs.some((x) => x.id === s.programId && x.catalogYear === s.catalogYear)).toBe(true)
})
