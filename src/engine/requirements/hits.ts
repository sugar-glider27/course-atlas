/**
 * Which courses could help with an outstanding requirement. Built from real program evaluations:
 * a requirement is outstanding if it is not complete at the chosen horizon. "Could satisfy" is
 * potential applicability; whether the course would actually be allocated there is shown on the
 * Requirements page.
 */
import type { Course } from '../../models/catalog'
import type { Requirement } from '../../models/programs'
import { requirementMatcher, type Horizon, type ProgramView } from './evaluate'

export type CoverageMode = 'completed' | 'plan'

export interface RequirementHit {
  programId: string
  programName: string
  catalogYear: string
  requirementId: string
  label: string
  group: string
  /** A specific course the program requires, not one option among several. */
  mandatory: boolean
  /** The student picks from a long list or a range (electives, GE), rather than a specific course or short choice. */
  elective: boolean
  /** The requirement is a running total (e.g. thirteen upper-division courses). */
  aggregate: boolean
  hypothetical: boolean
}

/** Lists at least this long are a free choice, not a core requirement. */
const LONG_LIST = 8

export function isElective(rule: Requirement['rule']): boolean {
  if (rule.type === 'units') return true
  return rule.type === 'choose' && Boolean(rule.from.ranges?.length || rule.from.geSection || rule.from.any || (rule.from.courses?.length ?? 0) >= LONG_LIST)
}

export function outstandingHits(views: { view: ProgramView; hypothetical: boolean }[], courses: Course[], byId: Map<string, Course>, mode: CoverageMode): Map<string, RequirementHit[]> {
  // Suggestions are for later quarters, so this quarter's courses count as done.
  const horizon: Horizon = mode === 'completed' ? 'in-progress' : 'planned'
  const hits = new Map<string, RequirementHit[]>()
  for (const { view, hypothetical } of views) {
    view.requirements.forEach((rv) => {
      const res = rv.byHorizon[horizon]
      const req = rv.requirement
      if (res.state === 'complete' || res.state === 'manual' || res.state === 'exception' || res.state === 'not-applicable') return
      if (req.rule.type === 'aggregate' && req.rule.from.any) return // total units: every course counts
      const used = new Set([...res.allocated, ...res.counted].map((c) => c.courseId))
      const match = requirementMatcher(rv.open, byId)
      const rule = rv.open.rule
      const distinct = (ids: string[]) => new Set(ids.map((id) => byId.get(id)?.remoteVariantOf ?? id)).size
      for (const c of courses) {
        if (used.has(c.id) || view.excluded?.has(c.id) || !match(c.id)) continue
        let mandatory = false
        if (rule.type === 'choose' && rule.from.courses && !rule.from.ranges && !rule.from.geSection) mandatory = distinct(rule.from.courses) <= rule.count
        if (rule.type === 'sequences' && rule.options.length <= rule.choose) mandatory = rule.options.some((o) => o.parts.some((p) => 'all' in p && p.all.includes(c.id)))
        const list = hits.get(c.id) ?? []
        list.push({
          programId: view.program.id, programName: view.program.name, catalogYear: view.program.catalogYear, requirementId: req.id,
          label: req.label, group: req.group, mandatory, elective: isElective(rule), aggregate: rule.type === 'aggregate', hypothetical,
        })
        hits.set(c.id, list)
      }
    })
  }
  return hits
}
