/**
 * PRELIMINARY requirement relevance, used by Discover until the full requirement and allocation
 * engine exists (milestone 5).
 *
 * It answers one question: "Is this course listed in a requirement group of a selected program
 * that does not yet look satisfied?" Each requirement is checked on its own, without deciding
 * which requirement a course is allocated to, so the UI must present results as potential
 * applicability ("could satisfy"), never as progress. Manual requirements are never treated as done.
 */
import type { Course, Program, ProgramRequirement } from '../../models/catalog'
import type { Profile, ProgramSelection } from '../../models/profile'
import { nominalUnits } from '../../data/indexes'
import { compareTerms } from '../../models/terms'

export type CoverageMode = 'completed' | 'plan'

export interface RequirementHit {
  programId: string
  programName: string
  requirementId: string
  label: string
  group: string
  /** A specific course the program requires (not one option among several). */
  mandatory: boolean
  hypothetical: boolean
}

export interface RequirementStatus {
  requirement: ProgramRequirement
  program: Program
  satisfied: boolean
  manual: boolean
  counted: string[]
}

/** Course IDs that count as "done" for the chosen mode. */
export function doneCourses(profile: Profile, mode: CoverageMode, target?: string): Set<string> {
  const done = new Set(profile.attempts.filter((a) => a.courseId && a.status === 'completed').map((a) => a.courseId!))
  if (mode === 'plan') {
    for (const a of profile.attempts) if (a.courseId && a.status === 'in-progress') done.add(a.courseId)
    const plan = profile.plans.find((p) => p.id === profile.activePlanId)
    for (const p of plan?.placements ?? []) if (p.termId && (!target || compareTerms(p.termId, target) !== 0)) done.add(p.courseId)
  }
  return done
}

function isSatisfied(r: ProgramRequirement, done: Set<string>, byId: Map<string, Course>): { satisfied: boolean; counted: string[] } {
  const counted = r.courseIds.filter((id) => done.has(id))
  if (r.manual) return { satisfied: false, counted }
  if (r.alternatives) return { satisfied: r.alternatives.some((row) => row.every((id) => done.has(id))), counted }
  if (r.count !== undefined) return { satisfied: counted.length >= r.count, counted }
  if (r.units !== undefined && !r.aggregate) {
    const units = counted.reduce((sum, id) => sum + nominalUnits(byId.get(id)?.units ?? null).value, 0)
    return { satisfied: units >= r.units, counted }
  }
  return { satisfied: false, counted }
}

export function requirementStatuses(profile: Profile, programs: Program[], selections: ProgramSelection[], byId: Map<string, Course>, mode: CoverageMode, target?: string): RequirementStatus[] {
  const done = doneCourses(profile, mode, target)
  const out: RequirementStatus[] = []
  for (const sel of selections) {
    const program = programs.find((p) => p.id === sel.programId && p.catalogYear === sel.catalogYear)
    if (!program) continue
    for (const r of program.requirements) {
      if (r.admission && profile.admission && r.admission !== profile.admission) continue
      const s = isSatisfied(r, done, byId)
      out.push({ requirement: r, program, satisfied: s.satisfied, manual: Boolean(r.manual), counted: s.counted })
    }
  }
  return out
}

/** For every course, the outstanding requirements it could help satisfy. */
export function outstandingHits(profile: Profile, programs: Program[], byId: Map<string, Course>, mode: CoverageMode, target?: string): Map<string, RequirementHit[]> {
  const plan = profile.plans.find((p) => p.id === profile.activePlanId)
  const declared = profile.programs.map((p) => ({ ...p, hypothetical: false }))
  const hypothetical = (plan?.hypotheticalPrograms ?? []).filter((h) => !declared.some((d) => d.programId === h.programId)).map((p) => ({ ...p, hypothetical: true }))
  const hits = new Map<string, RequirementHit[]>()
  for (const sel of [...declared, ...hypothetical]) {
    for (const s of requirementStatuses(profile, programs, [sel], byId, mode, target)) {
      if (s.satisfied || s.manual) continue
      const r = s.requirement
      // "DSC 40B or DSC 40BR" is one course in two formats (in person or remote), so it is still mandatory.
      const distinct = new Set(r.courseIds.map((id) => (byId.get(id)?.remoteVariantOf ?? id)))
      const mandatory = (r.count !== undefined && r.count === distinct.size) || r.alternatives?.length === 1
      for (const id of r.courseIds) {
        const list = hits.get(id) ?? []
        list.push({ programId: s.program.id, programName: s.program.name, requirementId: r.id, label: r.label, group: r.group, mandatory, hypothetical: sel.hypothetical })
        hits.set(id, list)
      }
    }
  }
  return hits
}
