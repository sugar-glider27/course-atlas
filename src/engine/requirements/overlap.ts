/**
 * Overlap rules between programs, checked on top of each program's own allocation.
 *
 * - Double major: each major needs at least N upper-division units not used by the other major.
 * - Major and minor: a minor may share at most K upper-division courses (U units) with a major.
 * - A course used by a minor and by both majors is flagged for review (sources differ).
 * - Incompatible combinations are flagged; a rule documented only for another catalog year is
 *   flagged for review rather than applied silently.
 * College and university requirements may overlap freely (stated by the sources) and are only reported.
 * These checks explain conflicts. They do not re-allocate courses automatically.
 */
import type { Course } from '../../models/catalog'
import type { OverlapPolicies } from '../../models/programs'
import type { Horizon, ProgramView } from './evaluate'

/** 'pending': not met yet, but the programs are not fully covered, so later courses may still fix it. */
export type OverlapStatus = 'ok' | 'violation' | 'pending' | 'review' | 'info'

export interface OverlapCheck {
  id: string
  status: OverlapStatus
  title: string
  message: string
  courses: string[]
  sourceIds: string[]
}

export interface OverlapReport {
  horizon: Horizon
  checks: OverlapCheck[]
  /** Upper-division courses used by each program at this horizon. */
  upperByProgram: { programId: string; name: string; type: string; courses: string[]; units: number }[]
}

interface Selected { view: ProgramView; hypothetical: boolean }

export function coursesUsed(view: ProgramView, horizon: Horizon): string[] {
  const out = new Set<string>()
  for (const r of view.byHorizon[horizon].requirements) {
    if (r.requirement.rule.type === 'aggregate' && r.requirement.rule.from.any) continue
    for (const c of [...r.allocated, ...r.counted]) if (!c.custom) out.add(c.courseId)
  }
  return [...out].sort()
}

export function analyzeOverlap(selected: Selected[], policies: OverlapPolicies, byId: Map<string, Course>, horizon: Horizon): OverlapReport {
  const upper = (ids: string[]) => ids.filter((id) => byId.get(id)?.level === 'upper')
  const units = (ids: string[]) => ids.reduce((s, id) => {
    const u = byId.get(id)?.units
    return s + (typeof u === 'number' ? u : u ? u.min : 0)
  }, 0)
  const label = (s: Selected) => `${s.view.program.name}${s.hypothetical ? ' (hypothetical)' : ''}`
  const majors = selected.filter((s) => s.view.program.type === 'major')
  const minors = selected.filter((s) => s.view.program.type === 'minor')
  const used = new Map(selected.map((s) => [s.view.program.id, coursesUsed(s.view, horizon)]))
  const checks: OverlapCheck[] = []
  const when = horizon === 'completed' ? 'with completed courses' : horizon === 'in-progress' ? 'including this quarter' : 'according to your plan'
  // A program is "covered" when every course-based requirement is complete at this horizon.
  const covered = (s: Selected) => s.view.byHorizon[horizon].requirements.every((r) =>
    ['complete', 'manual', 'exception', 'not-applicable'].includes(r.state) || (r.requirement.rule.type === 'aggregate' && r.requirement.rule.from.any))

  for (let i = 0; i < majors.length; i++) {
    for (let j = 0; j < majors.length; j++) {
      if (i === j) continue
      const a = majors[i], b = majors[j]
      const other = new Set(used.get(b.view.program.id))
      const unique = upper(used.get(a.view.program.id)!).filter((id) => !other.has(id))
      const u = units(unique)
      const need = policies.doubleMajor.uniqueUpperUnits
      const final = covered(a) && covered(b)
      checks.push({
        id: `unique-${a.view.program.id}-${b.view.program.id}`, status: u >= need ? 'ok' : final ? 'violation' : 'pending',
        title: `${label(a)}: upper-division units not shared with ${label(b)}`,
        message: `${u} of the required ${need} units ${when}${u >= need ? '.'
          : final ? `, and both majors are fully covered. ${need - u} more unique upper-division units are needed: choose courses that count for only one major.`
          : `. ${need - u} more are needed by graduation. Courses still to be chosen, and electives that count for only one major, can close the gap.`}`,
        courses: unique, sourceIds: policies.doubleMajor.sourceIds,
      })
    }
  }

  for (const m of minors) {
    const minorUpper = upper(used.get(m.view.program.id)!)
    for (const a of majors) {
      const shared = minorUpper.filter((id) => used.get(a.view.program.id)!.includes(id))
      const over = shared.length > policies.majorMinor.maxSharedUpperCourses || units(shared) > policies.majorMinor.maxSharedUpperUnits
      checks.push({
        id: `minor-${m.view.program.id}-${a.view.program.id}`, status: over ? 'violation' : 'ok',
        title: `${label(m)} shares with ${label(a)}`,
        message: `${shared.length} upper-division course${shared.length === 1 ? '' : 's'} (${units(shared)} units) ${when}; the limit is ${policies.majorMinor.maxSharedUpperCourses} courses (${policies.majorMinor.maxSharedUpperUnits} units).${over ? ' Choose different courses for the minor or the major.' : ''}`,
        courses: shared, sourceIds: policies.majorMinor.sourceIds,
      })
    }
    if (majors.length >= 2) {
      const inAll = minorUpper.filter((id) => majors.every((a) => used.get(a.view.program.id)!.includes(id)))
      const acrossBoth = minorUpper.filter((id) => majors.some((a) => used.get(a.view.program.id)!.includes(id)))
      const overUnion = acrossBoth.length > policies.majorMinor.maxSharedUpperCourses
      if (inAll.length || overUnion) {
        checks.push({
          id: `minor-two-majors-${m.view.program.id}`, status: 'review', title: `${label(m)} with two majors`,
          message: `${inAll.length ? `${inAll.join(', ')} count${inAll.length === 1 ? 's' : ''} toward the minor and both majors. ` : ''}${overUnion ? `Across both majors the minor shares ${acrossBoth.length} upper-division courses. ` : ''}${policies.minorWithTwoMajors.text}`,
          courses: [...new Set([...inAll, ...acrossBoth])], sourceIds: policies.minorWithTwoMajors.sourceIds,
        })
      }
    }
  }

  for (const rule of policies.incompatible) {
    const pair = rule.programs.map((id) => selected.find((s) => s.view.program.id === id))
    if (!pair[0] || !pair[1]) continue
    const applies = pair.some((s) => rule.catalogYears.includes(s!.view.program.catalogYear))
    checks.push({
      id: `incompatible-${rule.programs.join('-')}`, status: applies ? 'violation' : 'review', title: `${label(pair[0])} with ${label(pair[1])}`,
      message: applies ? rule.text : `${rule.text} This is stated in the ${rule.catalogYears.join(', ')} catalog; confirm whether it applies to your catalog year.`,
      courses: [], sourceIds: rule.sourceIds,
    })
  }

  for (const s of selected.filter((x) => x.view.program.type === 'college')) {
    const shared = used.get(s.view.program.id)!.filter((id) => [...majors, ...minors].some((p) => used.get(p.view.program.id)!.includes(id)))
    if (shared.length) checks.push({
      id: `college-${s.view.program.id}`, status: 'info', title: `${label(s)} overlap`,
      message: `${shared.length} course${shared.length === 1 ? '' : 's'} also count toward a major or minor. ${s.view.program.overlap?.text ?? ''}`.trim(),
      courses: shared, sourceIds: s.view.program.overlap?.sourceIds ?? [],
    })
  }

  return {
    horizon, checks,
    upperByProgram: [...majors, ...minors].map((s) => {
      const list = upper(used.get(s.view.program.id)!)
      return { programId: s.view.program.id, name: label(s), type: s.view.program.type, courses: list, units: units(list) }
    }),
  }
}
