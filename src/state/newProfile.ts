/**
 * A new personal profile starts with the programs CourseAtlas is built around, so there is no setup
 * step. Everything can be changed in Profile & Settings. No course history is ever preset.
 */
import { emptyProfile, type Profile } from '../models/profile'

export function newProfile(now = new Date()): Profile {
  const p = emptyProfile('personal', now)
  p.college = 'seventh'
  p.admission = 'first-year'
  p.programs = ['applied-math', 'data-science'].map((programId) => ({ programId, catalogYear: '2024-25' }))
  return p
}
