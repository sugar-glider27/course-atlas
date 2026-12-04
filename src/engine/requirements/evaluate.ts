/**
 * Degree requirement evaluation and course allocation for one program at one horizon.
 *
 * Horizons: "completed" (history only), "in-progress" (+ current courses) and "planned"
 * (+ courses scheduled in the active plan).
 *
 * Within a program, a course counts toward at most one requirement. The exceptions are rules
 * that never consume courses: aggregates ("13 upper-division courses including those above"),
 * manual checks, and sequence options marked "shared". Which course goes where is decided by an
 * exact branch-and-bound search that maximizes, in order: requirements fully satisfied, overall
 * progress, and reliance on completed rather than planned work. A greedy choice can block a
 * later requirement; the search cannot. If the search hits its node budget, the result is
 * reported as "best found", never as optimal.
 *
 * Cross-program overlap limits (double majors, major and minor) are applied separately.
 */
import type { Course } from '../../models/catalog'
import type { Plan, Profile } from '../../models/profile'
import type { CourseSet, ProgramV2, Requirement, SequenceOption } from '../../models/programs'
import { nominalUnits } from '../../data/indexes'
import { gradeMeets } from '../prerequisites/evaluate'
import { courseNumber, describeSet, matcher } from './courseSet'

export type Horizon = 'completed' | 'in-progress' | 'planned'
export const HORIZONS: Horizon[] = ['completed', 'in-progress', 'planned']
const BASIS_RANK: Record<Horizon, number> = { completed: 0, 'in-progress': 1, planned: 2 }

export interface Credit {
  key: string
  courseId: string
  /** IDs this credit can count as: itself, cross-listings, approved substitutions and petitions. */
  aliases: string[]
  units: number
  unitsExact: boolean
  level: Course['level'] | null
  basis: Horizon
  termId: string | null
  grade?: string
  source: 'ucsd' | 'transfer' | 'exam'
  custom: boolean
}

export type ReqState = 'complete' | 'partial' | 'none' | 'manual' | 'exception' | 'not-applicable'

export interface RequirementResult {
  requirement: Requirement
  state: ReqState
  allocated: Credit[]
  /** Credits that count here without being consumed (aggregates, shared options). */
  counted: Credit[]
  /** Labels of the chosen sequence options, if any. */
  options: string[]
  have: number
  need: number
  measure: 'courses' | 'units' | 'options' | null
  remaining: string
  /** Reasons the result depends on something unverified (missing grade, unclear rule). */
  uncertain: string[]
  /** Explanations that are not uncertainty, e.g. a course left out because a sub-list limit is full. */
  notes: string[]
  /**
   * Courses still needed for this requirement at this horizon. Unit rules assume 4 units per course and
   * are marked approximate. null for manual checks, exceptions and requirements that don't apply.
   */
  coursesNeeded: CoursesNeeded | null
}

export interface CoursesNeeded { courses: number; approximate: boolean }
const UNITS_PER_COURSE = 4
const byUnits = (units: number): CoursesNeeded => ({ courses: Math.ceil(Math.max(0, units) / UNITS_PER_COURSE), approximate: units > 0 })

export interface ProgramResult {
  program: ProgramV2
  horizon: Horizon
  requirements: RequirementResult[]
  search: 'optimal' | 'best-found'
  nodes: number
  /** Every course that could count toward some requirement, whether or not it was used. */
  eligible: string[]
}

export interface EvaluateOptions {
  pins?: { courseId: string; requirementId: string }[]
  /** Courses this program must not use (pinned courses are still used). See overlap.ts. */
  exclude?: ReadonlySet<string>
  budget?: number
}

/* ------------------------------------------------------------------ credits */

export function buildCredits(profile: Profile, plan: Plan | undefined, byId: Map<string, Course>, horizon: Horizon): Credit[] {
  const credits: Credit[] = []
  const substitutes = new Map<string, string[]>()
  for (const e of profile.exceptions) {
    if (e.status !== 'approved' || !e.courseId || !e.targetCourseId) continue
    if (e.kind === 'equivalency' || e.kind === 'substitution') substitutes.set(e.courseId, [...(substitutes.get(e.courseId) ?? []), e.targetCourseId])
  }
  const make = (key: string, courseId: string, basis: Horizon, termId: string | null, extra: Partial<Credit>): Credit => {
    const course = byId.get(courseId)
    const u = extra.units !== undefined ? { value: extra.units, exact: true } : nominalUnits(course?.units ?? null)
    return {
      key, courseId, aliases: [courseId, ...(course?.crossListedIds ?? []), ...(substitutes.get(courseId) ?? [])],
      units: u.value, unitsExact: u.exact, level: course?.level ?? null, basis, termId, source: 'ucsd', custom: false, ...extra,
    }
  }
  const taken = new Map<string, Credit>()
  for (const a of profile.attempts) {
    const counts = a.status === 'completed' || (a.status === 'in-progress' && horizon !== 'completed')
    if (!counts) continue
    const basis: Horizon = a.status === 'completed' ? 'completed' : 'in-progress'
    if (!a.courseId) {
      credits.push({ key: a.id, courseId: `custom:${a.custom?.code ?? a.id}`, aliases: [], units: a.custom?.units ?? a.units ?? 0, unitsExact: true, level: null, basis, termId: a.termId, source: a.credit, custom: true })
      continue
    }
    const repeatable = (byId.get(a.courseId)?.repeatableText.length ?? 0) > 0
    const credit = make(a.id, a.courseId, basis, a.termId, { grade: a.grade, source: a.credit, ...(a.units !== undefined ? { units: a.units } : {}) })
    const previous = taken.get(a.courseId)
    if (previous && !repeatable) {
      // A repeated course counts once: keep the better attempt (completed, then higher grade).
      const better = BASIS_RANK[credit.basis] < BASIS_RANK[previous.basis] || (credit.basis === previous.basis && gradeMeets(credit.grade, previous.grade ?? 'F') === 'met')
      if (better) credits[credits.indexOf(previous)] = credit
      if (better) taken.set(a.courseId, credit)
      continue
    }
    taken.set(a.courseId, credit)
    credits.push(credit)
  }
  if (horizon === 'planned') {
    for (const p of plan?.placements ?? []) {
      if (!p.termId) continue
      const repeatable = (byId.get(p.courseId)?.repeatableText.length ?? 0) > 0
      if (taken.has(p.courseId) && !repeatable) continue
      const credit = make(p.id, p.courseId, 'planned', p.termId, {})
      taken.set(p.courseId, credit)
      credits.push(credit)
    }
  }
  return credits
}

/* ------------------------------------------------------------------ grades */

type GradeFit = 'ok' | 'unknown' | 'fails'

function gradeFit(credit: Credit, req: Requirement, program: ProgramV2): { fit: GradeFit; note?: string } {
  if (credit.basis !== 'completed' || credit.source !== 'ucsd') return { fit: 'ok' }
  const minimum = req.minimumGrade ?? program.defaults?.minimumGrade
  const letter = req.letterGrade ?? program.defaults?.letterGrade
  const g = credit.grade
  if (letter && g && ['P', 'NP', 'S', 'U'].includes(g)) return { fit: 'fails', note: `${credit.courseId} was taken ${g}, but a letter grade is required` }
  if (minimum) {
    const m = gradeMeets(g, minimum)
    if (m === 'unmet') return { fit: 'fails', note: `${credit.courseId} grade ${g} is below the required ${minimum.replace('-', '–')}` }
    if (m === 'uncertain') return { fit: 'unknown', note: `${credit.courseId} has no recorded grade (needs ${minimum.replace('-', '–')} or better)` }
  }
  if (letter && !g) return { fit: 'unknown', note: `${credit.courseId} has no recorded grade (letter grade required)` }
  return { fit: 'ok' }
}

/* ------------------------------------------------------------------ allocation */

interface OptionDetail { label: string; progress: number; missing: string[]; have: number; need: number }

interface Assignment {
  consumed: string[]
  sharedKeys: string[]
  complete: boolean
  /** Fraction of the requirement covered, 0..1. */
  progress: number
  options: string[]
  details: OptionDetail[]
  basisPenalty: number
}

const EMPTY: Assignment = { consumed: [], sharedKeys: [], complete: false, progress: 0, options: [], details: [], basisPenalty: 0 }
const MAX_ASSIGNMENTS = 300

function combinations<T>(items: T[], k: number, cap = 400): T[][] {
  const out: T[][] = []
  const walk = (start: number, acc: T[]) => {
    if (out.length >= cap) return
    if (acc.length === k) { out.push(acc.slice()); return }
    for (let i = start; i <= items.length - (k - acc.length); i++) { acc.push(items[i]); walk(i + 1, acc); acc.pop() }
  }
  if (k <= 0) return [[]]
  if (k > items.length) return [items.slice()]
  walk(0, [])
  return out
}

const penalty = (cs: Credit[]) => cs.reduce((s, c) => s + BASIS_RANK[c.basis], 0)
const byBasis = (a: Credit, b: Credit) => BASIS_RANK[a.basis] - BASIS_RANK[b.basis] || a.courseId.localeCompare(b.courseId)

function optionAssignments(option: SequenceOption, unused: Credit[], all: Credit[]): Assignment[] {
  // A shared option may use courses already counted elsewhere in the program.
  const pool = option.shared ? all : unused
  // Each part picks from credits not already used by earlier parts of the same option.
  let partials: { picked: Credit[]; have: number; need: number; missing: string[] }[] = [{ picked: [], have: 0, need: 0, missing: [] }]
  for (const part of option.parts) {
    const next: typeof partials = []
    for (const p of partials) {
      const available = pool.filter((c) => !p.picked.includes(c))
      if ('all' in part) {
        const picked = [...p.picked]
        let have = 0
        const missing: string[] = []
        for (const id of part.all) {
          const c = available.filter((x) => x.aliases.includes(id) && !picked.includes(x)).sort(byBasis)[0]
          if (c) { picked.push(c); have++ } else missing.push(id)
        }
        next.push({ picked, have: p.have + have, need: p.need + part.all.length, missing: [...p.missing, ...missing] })
      } else {
        const matches = available.filter((c) => part.from.some((id) => c.aliases.includes(id))).sort(byBasis)
        const combos = matches.length >= part.count ? combinations(matches, part.count, 40) : [matches]
        for (const combo of combos) {
          const left = part.count - Math.min(combo.length, part.count)
          next.push({ picked: [...p.picked, ...combo], have: p.have + part.count - left, need: p.need + part.count,
            missing: left ? [...p.missing, `${left} of ${part.from.filter((id) => !combo.some((c) => c.aliases.includes(id))).join(', ')}`] : p.missing })
        }
      }
    }
    partials = next.slice(0, MAX_ASSIGNMENTS)
  }
  return partials.map((p) => ({
    consumed: option.shared ? [] : p.picked.map((c) => c.key), sharedKeys: option.shared ? p.picked.map((c) => c.key) : [],
    complete: p.have >= p.need, progress: p.need ? p.have / p.need : 0, options: [option.label],
    details: [{ label: option.label, progress: p.need ? p.have / p.need : 0, missing: p.missing, have: p.have, need: p.need }], basisPenalty: penalty(p.picked),
  }))
}

function sequenceAssignments(rule: Extract<Requirement['rule'], { type: 'sequences' }>, pool: Credit[], all: Credit[]): Assignment[] {
  const perOption = rule.options.map((o) => optionAssignments(o, pool, all).sort((a, b) => Number(b.complete) - Number(a.complete) || b.progress - a.progress).slice(0, 12))
  const indexCombos = combinations(rule.options.map((_, i) => i), Math.min(rule.choose, rule.options.length))
  const out: Assignment[] = []
  for (const combo of indexCombos) {
    if (rule.distinctAreas) {
      const areas = combo.map((i) => rule.options[i].area ?? rule.options[i].label)
      if (new Set(areas).size !== areas.length) continue
    }
    // Cartesian product of the chosen options' assignments, keeping credits disjoint.
    let acc: Assignment[] = [{ ...EMPTY }]
    for (const i of combo) {
      const next: Assignment[] = []
      for (const a of acc) {
        for (const b of perOption[i]) {
          const keysA = new Set([...a.consumed, ...a.sharedKeys])
          if ([...b.consumed, ...b.sharedKeys].some((k) => keysA.has(k))) continue
          next.push({
            consumed: [...a.consumed, ...b.consumed], sharedKeys: [...a.sharedKeys, ...b.sharedKeys], complete: false,
            progress: a.progress + b.progress, options: [...a.options, ...b.options], details: [...a.details, ...b.details], basisPenalty: a.basisPenalty + b.basisPenalty,
          })
        }
      }
      acc = next.slice(0, MAX_ASSIGNMENTS)
    }
    for (const a of acc) {
      const progress = a.progress / rule.choose
      out.push({ ...a, progress, complete: progress >= 1 - 1e-9 })
    }
  }
  return out.sort((a, b) => Number(b.complete) - Number(a.complete) || b.progress - a.progress || a.basisPenalty - b.basisPenalty).slice(0, MAX_ASSIGNMENTS)
}

/* ------------------------------------------------------------------ sub-list limits */

type Limits = NonNullable<CourseSet['limits']>
const inLimit = (c: Credit, l: Limits[number]) => l.courses.some((id) => c.aliases.includes(id))

/** True when no sub-list limit is exceeded by these credits. */
function fitsLimits(picked: Credit[], limits: Limits): boolean {
  return limits.every((l) => picked.filter((c) => inLimit(c, l)).length <= l.max)
}

/** Keep credits in order, skipping any that would exceed a sub-list limit. */
function trimToLimits(ordered: Credit[], limits: Limits): Credit[] {
  const kept: Credit[] = []
  for (const c of ordered) if (fitsLimits([...kept, c], limits)) kept.push(c)
  return kept
}

/** Explain eligible credits left out because a limit is already full with the credits that count here. */
function limitNotes(used: Credit[], eligible: Credit[], limits: Limits): string[] {
  const notes: string[] = []
  for (const l of limits) {
    const inside = used.filter((c) => inLimit(c, l))
    if (inside.length < l.max) continue
    const left = eligible.filter((c) => inLimit(c, l) && !used.includes(c)).map((c) => c.courseId)
    if (left.length) notes.push(`${[...new Set(left)].join(', ')} ${left.length === 1 ? 'does' : 'do'} not count here: at most ${l.max} of ${l.courses.join(', ')} may count, and ${inside.map((c) => c.courseId).join(', ')} already ${inside.length === 1 ? 'does' : 'do'}.`)
  }
  return notes
}

function chooseAssignments(count: number, pool: Credit[], limits: Limits = []): Assignment[] {
  const sorted = pool.slice().sort(byBasis)
  let combos: Credit[][]
  if (!limits.length) combos = sorted.length > count ? combinations(sorted, count, 200) : [sorted]
  else {
    // The greedy pick always respects the limits; enumerated combinations add alternatives for the search.
    const greedy = trimToLimits(sorted, limits).slice(0, count)
    const others = sorted.length > count ? combinations(sorted, count, 200).filter((c) => fitsLimits(c, limits)) : []
    combos = [greedy, ...others.filter((c) => c.some((x) => !greedy.includes(x)))]
  }
  return combos.map((combo) => ({
    consumed: combo.map((c) => c.key), sharedKeys: [], complete: combo.length >= count, progress: Math.min(1, combo.length / count),
    options: [], details: [], basisPenalty: penalty(combo),
  }))
}

function unitsAssignment(units: number, pool: Credit[], limits: Limits = []): Assignment {
  const sorted = pool.slice().sort((a, b) => BASIS_RANK[a.basis] - BASIS_RANK[b.basis] || b.units - a.units || a.courseId.localeCompare(b.courseId))
  const picked: Credit[] = []
  let total = 0
  for (const c of sorted) {
    if (total >= units) break
    if (limits.length && !fitsLimits([...picked, c], limits)) continue
    picked.push(c)
    total += c.units
  }
  return { consumed: picked.map((c) => c.key), sharedKeys: [], complete: total >= units, progress: Math.min(1, total / units), options: [], details: [], basisPenalty: penalty(picked) }
}

/* ------------------------------------------------------------------ program evaluation */

export function setFor(req: Requirement): CourseSet | null {
  return 'from' in req.rule ? req.rule.from : null
}

/**
 * The requirement with only the options the student chose, once they have chosen enough of them.
 * Used for suggestions and "still needs" text. Credit is never withheld: finishing other options still counts.
 */
export function chosenRequirement(req: Requirement, programId: string, profile: Profile): Requirement {
  const rule = req.rule
  if (rule.type !== 'sequences') return req
  const labels = profile.chosenOptions.find((c) => c.programId === programId && c.requirementId === req.id)?.options ?? []
  const options = rule.options.filter((o) => labels.includes(o.label))
  const areas = new Set(options.map((o) => (rule.distinctAreas ? o.area ?? o.label : o.label))).size
  return areas >= rule.choose ? { ...req, rule: { ...rule, options } } : req
}

/**
 * What is still open for suggestions: the sequences the student chose, or else the ones their current
 * courses or plan complete, or (when only one is needed) the ones they have already started.
 */
function openRequirement(req: Requirement, programId: string, profile: Profile, later: RequirementResult[], taken: ReadonlySet<string>): Requirement {
  const chosen = chosenRequirement(req, programId, profile)
  if (chosen !== req || req.rule.type !== 'sequences') return chosen
  const rule = req.rule
  const finished = later.find((r) => r.state === 'complete')
  const started = rule.options.filter((o) => o.parts.some((p) => ('all' in p ? p.all : p.from).some((id) => taken.has(id))))
  const options = finished ? rule.options.filter((o) => finished.options.includes(o.label)) : rule.choose === 1 ? started : []
  return options.length ? { ...req, rule: { ...rule, options } } : req
}

/** Every course ID a requirement could use (explicit lists and sequence parts; ranges via matcher). */
export function requirementMatcher(req: Requirement, byId: Map<string, Course>): (courseId: string) => boolean {
  const rule = req.rule
  if (rule.type === 'manual') return () => false
  if (rule.type === 'sequences') {
    const ids = new Set(rule.options.flatMap((o) => o.parts.flatMap((p) => ('all' in p ? p.all : p.from))))
    return (id) => ids.has(id)
  }
  return matcher(rule.from, byId)
}

export function appliesTo(req: Requirement, profile: Profile): boolean {
  return !req.admission || !profile.admission || req.admission === profile.admission
}

export function evaluateProgram(program: ProgramV2, profile: Profile, plan: Plan | undefined, byId: Map<string, Course>, horizon: Horizon, opts: EvaluateOptions = {}): ProgramResult {
  const credits = buildCredits(profile, plan, byId, horizon)
  const budget = opts.budget ?? 60000
  const waived = new Set(profile.exceptions.filter((e) => e.status === 'approved' && e.kind === 'requirement-waiver' && e.requirementId).map((e) => e.requirementId!))
  const petitions = profile.exceptions.filter((e) => e.status === 'approved' && e.kind === 'elective-petition' && e.requirementId && e.courseId)
  const pins = new Map((opts.pins ?? []).map((p) => [p.courseId, p.requirementId]))
  const uncertainByReq = new Map<string, string[]>()
  const excluded = (c: Credit) => Boolean(opts.exclude?.has(c.courseId)) && !pins.has(c.courseId)

  // Eligible credits for each requirement (grade rules and pins applied).
  const eligible = new Map<string, Credit[]>()
  for (const req of program.requirements) {
    const match = requirementMatcher(req, byId)
    const petitioned = new Set(petitions.filter((e) => e.requirementId === `${program.id}/${req.id}`).map((e) => e.courseId!))
    const list: Credit[] = []
    for (const c of credits) {
      if (c.custom || excluded(c)) continue
      const pinned = pins.get(c.courseId)
      if (pinned && pinned !== req.id) continue
      if (!c.aliases.some((id) => match(id)) && !petitioned.has(c.courseId)) continue
      const g = gradeFit(c, req, program)
      if (g.fit === 'fails') { uncertainByReq.set(req.id, [...(uncertainByReq.get(req.id) ?? []), `${g.note}, so it does not count here.`]); continue }
      if (g.fit === 'unknown') uncertainByReq.set(req.id, [...(uncertainByReq.get(req.id) ?? []), `${g.note}.`])
      list.push(c)
    }
    eligible.set(req.id, list)
  }

  const applicable = program.requirements.filter((r) => appliesTo(r, profile) && !waived.has(`${program.id}/${r.id}`))
  const exclusive = applicable.filter((r) => r.rule.type === 'choose' || r.rule.type === 'units' || r.rule.type === 'sequences')

  // Requirements whose candidate credits no other exclusive requirement wants can be decided directly.
  const demand = new Map<string, number>()
  for (const r of exclusive) for (const c of eligible.get(r.id)!) demand.set(c.key, (demand.get(c.key) ?? 0) + 1)
  const contended = (r: Requirement) => eligible.get(r.id)!.some((c) => (demand.get(c.key) ?? 0) > 1)
  const order = [...exclusive].sort((a, b) => {
    const units = (r: Requirement) => (r.rule.type === 'units' ? 1 : 0)
    return units(a) - units(b) || eligible.get(a.id)!.length - eligible.get(b.id)!.length
  })

  const gen = (req: Requirement, used: Set<string>): Assignment[] => {
    const all = eligible.get(req.id)!
    const pool = all.filter((c) => !used.has(c.key))
    const rule = req.rule
    let list: Assignment[]
    if (rule.type === 'choose') list = chooseAssignments(rule.count, pool, rule.from.limits)
    else if (rule.type === 'units') list = [unitsAssignment(rule.units, pool, rule.from.limits)]
    else if (rule.type === 'sequences') {
      list = sequenceAssignments(rule, pool, all)
      const chosen = chosenRequirement(req, program.id, profile)
      if (chosen !== req && chosen.rule.type === 'sequences' && !list.some((a) => a.complete)) list = sequenceAssignments(chosen.rule, pool, all)
    }
    else return [EMPTY]
    // A course pinned to this requirement must be used here when an assignment can include it.
    const forced = pool.filter((c) => pins.get(c.courseId) === req.id).map((c) => c.key)
    if (forced.length) {
      const withPins = list.filter((a) => forced.every((k) => a.consumed.includes(k) || a.sharedKeys.includes(k)))
      if (withPins.length) return withPins
      if (rule.type === 'choose') return chooseAssignments(rule.count, [...pool.filter((c) => forced.includes(c.key)), ...pool.filter((c) => !forced.includes(c.key))], rule.from.limits).slice(0, 1)
    }
    return list
  }

  let nodes = 0
  let truncated = false
  let best: { score: number; picks: Assignment[] } = { score: -Infinity, picks: [] }
  const score = (picks: Assignment[]) =>
    picks.filter((a) => a.complete).length * 1000 + picks.reduce((s, a) => s + a.progress, 0) * 10 - picks.reduce((s, a) => s + a.basisPenalty, 0) * 0.01
  const search = (i: number, used: Set<string>, picks: Assignment[], satisfied: number, progress: number) => {
    nodes++
    if (nodes > budget) { truncated = true; return }
    if (i === order.length) {
      const s = score(picks)
      if (s > best.score) best = { score: s, picks: picks.slice() }
      return
    }
    const remaining = order.length - i
    if ((satisfied + remaining) * 1000 + (progress + remaining) * 10 <= best.score) return
    const req = order[i]
    const options = gen(req, used)
    const candidates = contended(req) ? [...options, EMPTY] : options.slice(0, 1)
    for (const a of candidates) {
      const nextUsed = a.consumed.length ? new Set([...used, ...a.consumed]) : used
      picks.push(a)
      search(i + 1, nextUsed, picks, satisfied + (a.complete ? 1 : 0), progress + a.progress)
      picks.pop()
      if (nodes > budget) break
    }
  }
  search(0, new Set(), [], 0, 0)
  const chosen = new Map(order.map((r, i) => [r.id, best.picks[i] ?? EMPTY]))
  const byKey = new Map(credits.map((c) => [c.key, c]))

  const results: RequirementResult[] = program.requirements.map((req) => {
    const base = { requirement: req, allocated: [] as Credit[], counted: [] as Credit[], options: [] as string[], uncertain: uncertainByReq.get(req.id) ?? [], notes: [] as string[], coursesNeeded: null as CoursesNeeded | null }
    if (!appliesTo(req, profile)) return { ...base, state: 'not-applicable', have: 0, need: 0, measure: null, remaining: `Applies to ${req.admission} students only.` }
    if (waived.has(`${program.id}/${req.id}`)) return { ...base, state: 'exception', have: 0, need: 0, measure: null, remaining: 'Satisfied by an approved exception.' }
    const rule = req.rule
    if (rule.type === 'manual') return { ...base, state: 'manual', have: 0, need: 0, measure: null, remaining: rule.instructions }
    if (rule.type === 'aggregate') {
      const match = matcher(rule.from, byId)
      const seen = new Set<string>()
      const kept: Credit[] = []
      const skipped: Credit[] = []
      const counted = credits.filter((c) => {
        if (rule.from.any && !rule.from.level) return !seen.has(c.key) && seen.add(c.key)
        if (c.custom || excluded(c)) return false
        if (!c.aliases.some((id) => match(id)) || seen.has(c.courseId)) return false
        if (gradeFit(c, req, program).fit === 'fails') return false
        if (rule.from.limits && !fitsLimits([...kept, c], rule.from.limits)) { skipped.push(c); return false }
        seen.add(c.courseId)
        kept.push(c)
        return true
      })
      const notes = rule.from.limits ? limitNotes(counted, [...counted, ...skipped], rule.from.limits) : []
      const count = counted.length
      const units = counted.reduce((s, c) => s + c.units, 0)
      const needCount = rule.count ?? 0
      const needUnits = rule.units ?? 0
      const done = count >= needCount && units >= needUnits
      const partialUnits = counted.some((c) => !c.unitsExact)
      const unc = [...base.uncertain]
      if (partialUnits) unc.push('Some courses have variable units; units are a lower bound.')
      if (rule.from.level === 'upper' && credits.some((c) => c.custom)) unc.push('Transfer or exam credit without a known level is not counted as upper-division.')
      const remainingParts = [needCount > count ? `${needCount - count} more course${needCount - count === 1 ? '' : 's'}` : '', needUnits > units ? `${needUnits - units} more units` : ''].filter(Boolean)
      return {
        ...base, uncertain: unc, notes, counted, state: done ? 'complete' : count || units ? 'partial' : 'none',
        have: rule.units ? units : count, need: rule.units ?? needCount, measure: rule.units ? 'units' : 'courses',
        remaining: done ? 'Complete.' : `${remainingParts.join(' and ')} (${describeSet(rule.from)}).`,
        coursesNeeded: done ? { courses: 0, approximate: false }
          : needUnits > units ? (() => { const u = byUnits(needUnits - units); return u.courses >= needCount - count ? u : { courses: needCount - count, approximate: false } })()
          : { courses: needCount - count, approximate: false },
      }
    }
    const a = chosen.get(req.id) ?? EMPTY
    const allocated = a.consumed.map((k) => byKey.get(k)!).filter(Boolean)
    const counted = a.sharedKeys.map((k) => byKey.get(k)!).filter(Boolean)
    const state: ReqState = a.complete ? 'complete' : a.progress > 0 ? 'partial' : 'none'
    if ((rule.type === 'choose' || rule.type === 'units') && rule.from.limits) base.notes = limitNotes(allocated, eligible.get(req.id) ?? [], rule.from.limits)
    if (rule.type === 'choose') {
      const left = rule.count - allocated.length
      return { ...base, allocated, counted, state, have: allocated.length, need: rule.count, measure: 'courses',
        remaining: left <= 0 ? 'Complete.' : `${left} more course${left === 1 ? '' : 's'} from ${describeSet(rule.from)}.`,
        coursesNeeded: { courses: Math.max(0, left), approximate: false } }
    }
    if (rule.type === 'units') {
      const have = allocated.reduce((s, c) => s + c.units, 0)
      return { ...base, allocated, counted, state, have, need: rule.units, measure: 'units',
        remaining: have >= rule.units ? 'Complete.' : `${rule.units - have} more units from ${describeSet(rule.from)}.`,
        coursesNeeded: byUnits(rule.units - have) }
    }
    // sequences: report only options with progress; name exactly what each still needs.
    const started = a.details.filter((d) => d.progress > 0)
    const open = rule.choose - started.length
    const narrowed = chosenRequirement(req, program.id, profile).rule
    const available = narrowed.type === 'sequences' ? narrowed.options : rule.options
    const others = available.filter((o) => !started.some((d) => d.label === o.label)).map((o) => o.label)
    const parts = started.filter((d) => d.missing.length).map((d) => `${d.label} still needs ${d.missing.join(' and ')}`)
    // When every remaining option is needed there is no choice to offer ("choose one of: X" with one X).
    if (open > 0 && open >= others.length) parts.push(`${started.length ? 'plus ' : 'complete '}${others.join(' and ')}`)
    else if (open > 0) parts.push(`${started.length ? `plus ${open === 1 ? 'one more' : open + ' more'}` : `choose ${open === 1 ? 'one' : open}`} of: ${others.join('; ')}`)
    return {
      ...base, allocated, counted, options: started.map((d) => d.label), state, have: Math.round(a.progress * rule.choose * 100) / 100, need: rule.choose, measure: 'options',
      remaining: a.complete ? 'Complete.' : `${parts.join('; ')}.`.replace(/^./, (ch) => ch.toUpperCase()),
      // Started options need their missing courses; open slots take the smallest unstarted options.
      coursesNeeded: a.complete ? { courses: 0, approximate: false } : {
        courses: a.details.filter((d) => d.progress > 0).reduce((n, d) => n + d.need - d.have, 0)
          + available.filter((o) => !started.some((d) => d.label === o.label))
            .map((o) => o.parts.reduce((n, part) => n + ('all' in part ? part.all.length : part.count), 0))
            .sort((x, y) => x - y).slice(0, Math.max(0, open)).reduce((n, x) => n + x, 0),
        approximate: false,
      },
    }
  })
  return { program, horizon, requirements: results, search: truncated ? 'best-found' : 'optimal', nodes,
    eligible: [...new Set([...eligible.values()].flat().map((c) => c.courseId))] }
}

/* ------------------------------------------------------------------ combined view */

export type DisplayState = 'completed' | 'in-progress' | 'planned' | 'partial' | 'unsatisfied' | 'needs-verification' | 'exception' | 'manual' | 'not-applicable'

export interface RequirementView {
  requirement: Requirement
  /** The requirement as it guides suggestions: only the sequences the student chose or is finishing. */
  open: Requirement
  state: DisplayState
  byHorizon: Record<Horizon, RequirementResult>
}

export interface ProgramView {
  program: ProgramV2
  requirements: RequirementView[]
  byHorizon: Record<Horizon, ProgramResult>
  counts: Record<DisplayState, number>
  search: 'optimal' | 'best-found'
  /** Courses left to another major, and the view before they were (see divide.ts). */
  excluded?: ReadonlySet<string>
  undivided?: ProgramView
  /** The same evaluation with some more courses left to other programs. Results are cached. */
  without: (horizon: Horizon, exclude: ReadonlySet<string>) => ProgramResult
}

export function evaluateProgramView(program: ProgramV2, profile: Profile, plan: Plan | undefined, byId: Map<string, Course>, opts: EvaluateOptions = {}): ProgramView {
  const byHorizon = Object.fromEntries(HORIZONS.map((h) => [h, evaluateProgram(program, profile, plan, byId, h, opts)])) as Record<Horizon, ProgramResult>
  const taken = new Set(byHorizon['in-progress'].eligible)
  const requirements = program.requirements.map((requirement, i): RequirementView => {
    const r = (h: Horizon) => byHorizon[h].requirements[i]
    const c = r('completed')
    let state: DisplayState
    if (c.state === 'not-applicable') state = 'not-applicable'
    else if (c.state === 'exception') state = 'exception'
    else if (c.state === 'manual') state = 'manual'
    else if (c.state === 'complete') state = c.uncertain.some((u) => u.includes('no recorded grade')) || requirement.verification === 'needs-review' ? 'needs-verification' : 'completed'
    else if (r('in-progress').state === 'complete') state = 'in-progress'
    else if (r('planned').state === 'complete') state = 'planned'
    else if (r('planned').state === 'partial' || c.state === 'partial') state = 'partial'
    else state = 'unsatisfied'
    return { requirement, open: openRequirement(requirement, program.id, profile, [r('in-progress'), r('planned')], taken), state, byHorizon: { completed: c, 'in-progress': r('in-progress'), planned: r('planned') } }
  })
  const counts = Object.fromEntries((['completed', 'in-progress', 'planned', 'partial', 'unsatisfied', 'needs-verification', 'exception', 'manual', 'not-applicable'] as DisplayState[])
    .map((s) => [s, requirements.filter((r) => r.state === s).length])) as Record<DisplayState, number>
  const search = HORIZONS.some((h) => byHorizon[h].search === 'best-found') ? 'best-found' : 'optimal'
  const cache = new Map<string, ProgramResult>()
  const without = (horizon: Horizon, exclude: ReadonlySet<string>) => {
    const key = `${horizon}|${[...exclude].sort().join(',')}`
    if (!cache.has(key)) cache.set(key, exclude.size ? evaluateProgram(program, profile, plan, byId, horizon, { ...opts, exclude: new Set([...(opts.exclude ?? []), ...exclude]) }) : byHorizon[horizon])
    return cache.get(key)!
  }
  return { program, requirements, byHorizon, counts, search, without, excluded: opts.exclude }
}

export { courseNumber }
