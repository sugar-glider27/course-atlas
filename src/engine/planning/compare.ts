/**
 * Side-by-side metrics for every plan. All plans share the same academic history; each plan has
 * its own future courses and hypothetical programs. A graduation quarter is projected only when
 * the plan covers every course-based requirement and has no definite problems. Otherwise the
 * reason it cannot be assessed is given instead of a misleading date.
 */
import type { Course, Offering } from '../../models/catalog'
import type { Plan, Profile } from '../../models/profile'
import type { ProgramV2 } from '../../models/programs'
import { compareTerms, sortTerms } from '../../models/terms'
import { buildContext } from '../prerequisites/context'
import { evaluateProgramView } from '../requirements/evaluate'
import { selectedPrograms } from '../requirements/selections'
import { termSummaries, validatePlan } from './validate'

export interface ProgramCoverage {
  programId: string
  name: string
  catalogYear: string
  hypothetical: boolean
  /** Course-based requirements (manual checks, waivers and not-applicable ones are excluded). */
  total: number
  completed: number
  /** Complete once in-progress and planned courses are done. */
  covered: number
  uncovered: number
  manual: number
}

export interface PlanMetrics {
  planId: string
  name: string
  terms: string[]
  unitsByTerm: { termId: string; units: number; partial: boolean; overPreference: boolean }[]
  totalUnits: number
  partialUnits: boolean
  preferredUnits: number
  issues: { error: number; warning: number; info: number }
  /** Scheduled courses with / without a published listing for their quarter. */
  listed: number
  unlisted: number
  scheduled: number
  unscheduled: number
  wishlistIncluded: number
  wishlistTotal: number
  /** Placeholders and either/or choices still waiting for a specific course. */
  openSlots: { placeholders: number; choices: number }
  programs: ProgramCoverage[]
  missingPrograms: string[]
  graduation: { assessable: true; term: string } | { assessable: false; reason: string }
}

export interface CompareInput {
  profile: Profile
  byId: Map<string, Course>
  offeringsByCourse: Map<string, Offering[]>
  programs: ProgramV2[]
  offeringTerms: string[]
}

export function planMetrics(plan: Plan, input: CompareInput): PlanMetrics {
  const { profile, byId, offeringsByCourse } = input
  const ctx = buildContext(profile, plan, byId)
  const preferred = plan.preferredUnits ?? profile.workload.preferredUnits
  const issues = validatePlan({ profile, plan, byId, offeringsByCourse, ctx, offeringTerms: input.offeringTerms })
  const count = (s: 'error' | 'warning' | 'info') => issues.filter((i) => i.severity === s).length
  const summaries = termSummaries(plan, byId, preferred)
  const scheduled = plan.placements.filter((p) => p.termId)
  const listed = scheduled.filter((p) => (offeringsByCourse.get(p.courseId) ?? []).some((o) => o.termId === p.termId && o.status !== 'not-offered')).length

  const selections = selectedPrograms(profile, plan, input.programs)
  const programs: ProgramCoverage[] = selections.filter((s) => s.program).map((s) => {
    const pins = plan.pinnedAllocations.filter((x) => x.programId === s.programId).map((x) => ({ courseId: x.courseId, requirementId: x.requirementId }))
    const view = evaluateProgramView(s.program!, profile, plan, byId, { pins })
    const relevant = view.requirements.filter((r) => !['manual', 'exception', 'not-applicable'].includes(r.state))
    const completed = relevant.filter((r) => r.state === 'completed' || r.state === 'needs-verification').length
    const covered = relevant.filter((r) => ['completed', 'needs-verification', 'in-progress', 'planned'].includes(r.state)).length
    return {
      programId: s.programId, name: s.program!.name, catalogYear: s.catalogYear, hypothetical: s.hypothetical,
      total: relevant.length, completed, covered, uncovered: relevant.length - covered,
      manual: view.requirements.filter((r) => r.state === 'manual').length,
    }
  })
  const uncovered = programs.reduce((n, p) => n + p.uncovered, 0)
  const errors = count('error')
  const usedTerms = sortTerms([...new Set([...scheduled.map((p) => p.termId!), ...plan.slots.flatMap((s) => (s.termId ? [s.termId] : []))])])
  const open = plan.slots.length
  const lastTerm = usedTerms.length ? usedTerms[usedTerms.length - 1] : profile.currentTerm
  const graduation: PlanMetrics['graduation'] = selections.some((s) => !s.program)
    ? { assessable: false, reason: 'Some programs have no encoded rules for the chosen catalog year.' }
    : uncovered > 0
      ? { assessable: false, reason: `${uncovered} requirement${uncovered === 1 ? ' is' : 's are'} not yet covered by this plan.` }
      : errors > 0
        ? { assessable: false, reason: `The plan has ${errors} definite problem${errors === 1 ? '' : 's'} to resolve first.` }
        : open > 0
          ? { assessable: false, reason: `${open} placeholder${open === 1 ? ' or choice still needs' : 's or choices still need'} a specific course.` }
          : { assessable: true, term: compareTerms(lastTerm, profile.currentTerm) >= 0 ? lastTerm : profile.currentTerm }

  const wish = new Set(profile.wishlist.map((w) => w.courseId))
  return {
    planId: plan.id, name: plan.name, terms: plan.terms,
    unitsByTerm: summaries.map((s) => ({ termId: s.termId, units: s.units, partial: s.partial, overPreference: s.overPreference })),
    totalUnits: summaries.reduce((n, s) => n + s.units, 0), partialUnits: summaries.some((s) => s.partial), preferredUnits: preferred,
    issues: { error: errors, warning: count('warning'), info: count('info') },
    listed, unlisted: scheduled.length - listed, scheduled: scheduled.length, unscheduled: plan.placements.length - scheduled.length,
    wishlistIncluded: [...new Set(plan.placements.map((p) => p.courseId))].filter((id) => wish.has(id)).length, wishlistTotal: wish.size,
    openSlots: { placeholders: plan.slots.filter((s) => s.kind === 'placeholder').length, choices: plan.slots.filter((s) => s.kind === 'choice').length },
    programs, missingPrograms: selections.filter((s) => !s.program).map((s) => `${s.programId} (${s.catalogYear})`),
    graduation,
  }
}

export function comparePlans(input: CompareInput): PlanMetrics[] {
  return input.profile.plans.map((plan) => planMetrics(plan, input))
}
