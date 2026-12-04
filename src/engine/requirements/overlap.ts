/**
 * Overlap rules between programs, checked on top of each program's own allocation.
 *
 * - Double major: each major needs at least N upper-division units not used by the other major.
 * - Major and minor: a minor may share at most K upper-division courses (U units) with the majors,
 *   either in total across all majors or per major, as the policy's scope says.
 * - Incompatible combinations are flagged; a rule documented only for another catalog year is
 *   flagged for review rather than applied silently.
 * College and university requirements may overlap freely (stated by the sources) and are only reported.
 * A course that could count for several programs is assigned to fewer of them when that leaves every
 * program just as complete (see assignShared). This affects only these checks, not the requirement rows.
 * "violation" means no assignment can satisfy the rule. When none was found but one might exist, the
 * status is "review".
 */
import type { Course } from '../../models/catalog'
import type { OverlapPolicies } from '../../models/programs'
import type { Horizon, ProgramResult, ProgramView } from './evaluate'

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
  return usedIn(view.byHorizon[horizon])
}

function usedIn(result: ProgramResult): string[] {
  const out = new Set<string>()
  for (const r of result.requirements) {
    if (r.requirement.rule.type === 'aggregate' && r.requirement.rule.from.any) continue
    for (const c of [...r.allocated, ...r.counted]) if (!c.custom) out.add(c.courseId)
  }
  return [...out].sort()
}

/** True when `next` leaves some requirement less complete than `base`. */
function weaker(next: ProgramResult, base: ProgramResult): boolean {
  return next.requirements.some((r, i) => {
    const b = base.requirements[i]
    return (b.state === 'complete' && r.state !== 'complete') || (b.state !== 'complete' && r.have < b.have - 1e-6)
  })
}

/** Courses the program cannot do without: leaving out any one of them makes it less complete. */
function necessary(view: ProgramView, horizon: Horizon, among: string[]): Set<string> {
  return new Set(among.filter((id) => weaker(view.without(horizon, new Set([id])), view.byHorizon[horizon])))
}

/**
 * Assign courses used by several programs to fewer of them, as long as no program becomes less complete
 * and the total shortfall against the overlap rules does not grow. Tried in both program orders; the
 * assignment with the smaller shortfall wins.
 */
function assignShared(programs: Selected[], horizon: Horizon, isUpper: (id: string) => boolean, shortfall: (used: Map<string, string[]>) => number): Map<string, string[]> {
  const start = new Map(programs.map((s) => [s.view.program.id, coursesUsed(s.view, horizon)]))
  let best = { used: start, value: shortfall(start) }
  for (const order of [programs, [...programs].reverse()]) {
    if (best.value === 0) break
    let used = start
    let value = shortfall(start)
    for (const { view } of order) {
      const id = view.program.id
      const others = new Set([...used].filter(([k]) => k !== id).flatMap(([, list]) => list).filter(isUpper))
      const mine = new Set(used.get(id))
      // Leaving out courses this program doesn't use changes nothing, and keeps them from replacing others.
      let exclude = new Set([...others].filter((c) => !mine.has(c)))
      for (const course of [...mine].filter((c) => others.has(c))) {
        const trial = new Set([...exclude, course])
        const result = view.without(horizon, trial)
        if (weaker(result, view.byHorizon[horizon])) continue
        const next = new Map(used).set(id, usedIn(result))
        const nextValue = shortfall(next)
        if (nextValue > value) continue
        exclude = trial
        used = next
        value = nextValue
      }
    }
    if (value < best.value) best = { used, value }
  }
  return best.used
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
  const mm = policies.majorMinor
  // With scope "all-majors", one limit covers every major together; otherwise each major separately.
  const groups = mm.scope === 'all-majors' ? (majors.length ? [majors] : []) : majors.map((a) => [a])
  const sharedWith = (u: Map<string, string[]>, minor: Selected, group: Selected[]) =>
    upper(u.get(minor.view.program.id)!).filter((id) => group.some((a) => u.get(a.view.program.id)!.includes(id)))
  const uniqueTo = (u: Map<string, string[]>, a: Selected, b: Selected) => {
    const other = new Set(u.get(b.view.program.id))
    return upper(u.get(a.view.program.id)!).filter((id) => !other.has(id))
  }
  const shortfall = (u: Map<string, string[]>) => {
    let total = 0
    for (const a of majors) for (const b of majors) if (a !== b) total += Math.max(0, policies.doubleMajor.uniqueUpperUnits - units(uniqueTo(u, a, b)))
    for (const m of minors) for (const g of groups) {
      const shared = sharedWith(u, m, g)
      total += Math.max(0, units(shared) - mm.maxSharedUpperUnits, shared.length - mm.maxSharedUpperCourses)
    }
    return total
  }
  const original = new Map(selected.map((s) => [s.view.program.id, coursesUsed(s.view, horizon)]))
  const used = new Map([...original, ...assignShared([...majors, ...minors], horizon, (id) => byId.get(id)?.level === 'upper', shortfall)])
  /** Courses `from` would also have used, left to `to` alone. */
  const assigned = (to: Selected, from: Selected) => upper(used.get(to.view.program.id)!).filter((id) =>
    original.get(from.view.program.id)!.includes(id) && !used.get(from.view.program.id)!.includes(id))
  // A search that stopped early can't prove that no other assignment works.
  const exact = (...list: Selected[]) => list.every((s) => s.view.search === 'optimal')
  const assignedNote = (to: Selected, froms: Selected[]) => {
    const list = [...new Set(froms.flatMap((f) => assigned(to, f)))]
    return list.length ? ` This counts ${list.join(', ')} toward ${label(to)} only.` : ''
  }
  const checks: OverlapCheck[] = []
  const when = horizon === 'completed' ? 'with completed courses' : horizon === 'in-progress' ? 'including this quarter' : 'according to your plan'
  // A program is "covered" when every course-based requirement is complete at this horizon.
  const covered = (s: Selected) => s.view.byHorizon[horizon].requirements.every((r) =>
    ['complete', 'manual', 'exception', 'not-applicable'].includes(r.state) || (r.requirement.rule.type === 'aggregate' && r.requirement.rule.from.any))

  for (let i = 0; i < majors.length; i++) {
    for (let j = 0; j < majors.length; j++) {
      if (i === j) continue
      const a = majors[i], b = majors[j]
      const unique = uniqueTo(used, a, b)
      const u = units(unique)
      const need = policies.doubleMajor.uniqueUpperUnits
      const final = covered(a) && covered(b)
      // Proof of a real conflict: even every course this major could use, minus those the other cannot do without, is too few.
      const possible = () => {
        const taken = necessary(b.view, horizon, original.get(b.view.program.id)!)
        return units(upper(a.view.byHorizon[horizon].eligible).filter((id) => !taken.has(id)))
      }
      const status: OverlapStatus = u >= need ? 'ok' : !final ? 'pending' : exact(a, b) && possible() < need ? 'violation' : 'review'
      checks.push({
        id: `unique-${a.view.program.id}-${b.view.program.id}`, status,
        title: `${label(a)}: upper-division units not shared with ${label(b)}`,
        message: `${u} of the required ${need} units ${when}${u >= need ? '.'
          : status === 'review' ? `, the most CourseAtlas could find. Another way of dividing your courses between the majors might reach ${need}, so check with your advisors.`
          : final ? `, and both majors are fully covered. ${need - u} more unique upper-division units are needed: choose courses that count for only one major.`
          : `. ${need - u} more are needed by graduation. Courses still to be chosen, and electives that count for only one major, can close the gap.`}${assignedNote(a, [b])}`,
        courses: unique, sourceIds: policies.doubleMajor.sourceIds,
      })
    }
  }

  for (const m of minors) {
    for (const group of groups) {
      const shared = sharedWith(used, m, group)
      const over = shared.length > mm.maxSharedUpperCourses || units(shared) > mm.maxSharedUpperUnits
      const names = group.map(label).join(' and ')
      // Proof of a real conflict: the minor and the majors cannot do without more shared courses than allowed.
      const definite = () => {
        const forced = [...necessary(m.view, horizon, shared)].filter((id) => group.some((a) => necessary(a.view, horizon, [id]).has(id)))
        return forced.length > mm.maxSharedUpperCourses || units(forced) > mm.maxSharedUpperUnits
      }
      const status: OverlapStatus = !over ? 'ok' : exact(m, ...group) && definite() ? 'violation' : 'review'
      checks.push({
        id: `minor-${m.view.program.id}-${group.map((a) => a.view.program.id).join('-')}`, status,
        title: `${label(m)} shares with ${names}`,
        message: `${shared.length} upper-division course${shared.length === 1 ? '' : 's'} (${units(shared)} units) ${when}; the limit is ${mm.maxSharedUpperCourses} courses (${mm.maxSharedUpperUnits} units)${group.length > 1 ? ' in total across both majors' : ''}.${status === 'violation' ? ' Choose different courses for the minor or the majors.' : status === 'review' ? ' Another way of dividing your courses might fit the limit, so check with your advisors.' : ''}${assignedNote(m, group)}`,
        courses: shared, sourceIds: mm.sourceIds,
      })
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
