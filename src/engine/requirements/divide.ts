/**
 * Which major each course counts toward. A double major needs some upper-division units in each major
 * that the other doesn't use, so only a few courses can be shared: if a major takes 52 units and 40 must
 * be unshared, at most 12 can be shared. Without this, one major's electives would look filled by courses
 * the other major needs for itself.
 *
 * The student's own choices come first. After that, courses are taken away where it costs least: first
 * where the major stays just as complete, then from running totals, then from electives. A course that
 * both majors need as a core requirement always stays shared.
 */
import type { Course } from '../../models/catalog'
import type { Plan, Profile } from '../../models/profile'
import type { OverlapPolicies, ProgramV2 } from '../../models/programs'
import { evaluateProgramView, type Horizon, type ProgramResult, type ProgramView } from './evaluate'
import { isElective } from './hits'
import { usedIn, weaker } from './overlap'
import { selectedPrograms, type ProgramSelectionResult } from './selections'

const HORIZON: Horizon = 'planned'

/** 2: fills a core requirement, 1: an elective, 0: only counts toward a running total. */
function role(result: ProgramResult, courseId: string): number {
  const holds = result.requirements.filter((r) => [...r.allocated, ...r.counted].some((c) => c.courseId === courseId) && r.requirement.rule.type !== 'aggregate')
  return holds.length === 0 ? 0 : holds.some((r) => !isElective(r.requirement.rule)) ? 2 : 1
}

/** Upper-division units the majors may share, or Infinity when a major's total isn't known. */
export function sharedLimit(majors: ProgramView[], used: (v: ProgramView) => number, policies: OverlapPolicies): number {
  return Math.min(...majors.map((v) => Math.max(v.program.upperDivisionUnits ?? Infinity, used(v)) - policies.doubleMajor.uniqueUpperUnits))
}

/** Courses each major must leave to another major. */
export function divideCourses(majors: ProgramView[], profile: Profile, policies: OverlapPolicies, byId: Map<string, Course>): Map<string, Set<string>> {
  const chosen = profile.countsToward
  const exclude = new Map(majors.map((v) => [v.program.id, new Set(Object.keys(chosen).filter((id) => !chosen[id].includes(v.program.id)))]))
  const upper = (ids: string[]) => ids.filter((id) => byId.get(id)?.level === 'upper')
  const units = (ids: string[]) => ids.reduce((s, id) => { const u = byId.get(id)?.units; return s + (typeof u === 'number' ? u : u?.min ?? 0) }, 0)
  const result = (v: ProgramView) => v.without(HORIZON, exclude.get(v.program.id)!)
  const used = (v: ProgramView) => upper(usedIn(result(v)))

  for (let i = 0; i < majors.length; i++) {
    for (let j = i + 1; j < majors.length; j++) {
      const pair = [majors[i], majors[j]]
      // Once taking a course away makes a major less complete, it still does after taking away more.
      const costly = new Set<string>()
      for (;;) {
        const shared = used(pair[0]).filter((id) => used(pair[1]).includes(id))
        if (units(shared) <= sharedLimit(pair, (v) => units(used(v)), policies)) break
        const options = shared.filter((id) => !chosen[id]).flatMap((id) => pair.map((view) => {
          const key = `${view.program.id}|${id}`
          if (!costly.has(key) && weaker(view.without(HORIZON, new Set([...exclude.get(view.program.id)!, id])), result(view))) costly.add(key)
          return { id, view, cost: costly.has(key) ? 1 : 0, role: role(result(view), id) }
        })).filter((o) => o.role < 2)
        if (options.length === 0) break
        // Between equals, keep sharing the lower-numbered course.
        options.sort((a, b) => a.cost - b.cost || a.role - b.role || b.id.localeCompare(a.id))
        exclude.get(options[0].view.program.id)!.add(options[0].id)
      }
      // At the limit, a course one major uses can't slip into the other at an earlier horizon either.
      if (sharedLimit(pair, (v) => units(used(v)), policies) < Infinity) {
        const now = pair.map(used)
        pair.forEach((view, k) => { for (const id of now[1 - k]) if (!now[k].includes(id)) exclude.get(view.program.id)!.add(id) })
      }
    }
  }
  return exclude
}

export interface EvaluatedSelection extends ProgramSelectionResult { view: ProgramView | null }

/** Evaluate every selected program, with courses divided between the majors. */
export function evaluateSelections(profile: Profile, plan: Plan | undefined, programs: ProgramV2[], byId: Map<string, Course>, policies?: OverlapPolicies): EvaluatedSelection[] {
  const evaluate = (s: ProgramSelectionResult, exclude?: ReadonlySet<string>) => {
    const pins = (plan?.pinnedAllocations ?? []).filter((x) => x.programId === s.programId).map((x) => ({ courseId: x.courseId, requirementId: x.requirementId }))
    return s.program ? evaluateProgramView(s.program, profile, plan, byId, { pins, exclude }) : null
  }
  const all = selectedPrograms(profile, plan, programs).map((s) => ({ ...s, view: evaluate(s) }))
  const majors = all.flatMap((s) => (s.view?.program.type === 'major' ? [s.view] : []))
  if (!policies || majors.length < 2) return all
  const exclude = divideCourses(majors, profile, policies, byId)
  return all.map((s) => {
    const left = exclude.get(s.programId)
    if (!s.view || !left?.size) return s
    return { ...s, view: { ...evaluate(s, left)!, undivided: s.view } }
  })
}
