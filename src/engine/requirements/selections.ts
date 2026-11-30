/**
 * Which programs apply to a plan: the declared majors and minors, the plan's hypothetical programs,
 * and (for Seventh College students) the college and campus requirements. Pure, so any plan can be
 * evaluated, not only the active one.
 */
import type { Plan, Profile } from '../../models/profile'
import type { ProgramV2 } from '../../models/programs'

export interface ProgramSelectionResult {
  programId: string
  catalogYear: string
  hypothetical: boolean
  /** null when no rules are encoded for that program and catalog year. */
  program: ProgramV2 | null
}

export function selectedPrograms(profile: Profile, plan: Plan | undefined, programs: ProgramV2[]): ProgramSelectionResult[] {
  const selections = [
    ...profile.programs.map((p) => ({ ...p, hypothetical: false })),
    ...(plan?.hypotheticalPrograms ?? []).filter((h) => !profile.programs.some((p) => p.programId === h.programId)).map((p) => ({ ...p, hypothetical: true })),
  ]
  // College and university requirements apply to everyone in the college.
  if (profile.college === 'seventh') {
    const year = profile.programs[0]?.catalogYear ?? '2024-25'
    for (const id of ['seventh', 'university']) if (!selections.some((s) => s.programId === id)) selections.push({ programId: id, catalogYear: year, hypothetical: false })
  }
  return selections.map((s) => ({
    programId: s.programId, catalogYear: s.catalogYear, hypothetical: s.hypothetical,
    program: programs.find((p) => p.id === s.programId && p.catalogYear === s.catalogYear) ?? null,
  }))
}
