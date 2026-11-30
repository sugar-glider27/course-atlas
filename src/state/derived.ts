/**
 * Derived academic results, computed from the public data and the profile and never stored.
 * Memoized per profile version so typing or opening panels doesn't recompute everything.
 */
import { useMemo } from 'react'
import { useData } from '../data/DataContext'
import { buildContext, type StudentContext } from '../engine/prerequisites/context'
import { evaluateCourseEligibility, type Eligibility } from '../engine/prerequisites/evaluate'
import { strategicPrerequisites, type StrategicSuggestion } from '../engine/prerequisites/unlocks'
import { outstandingHits, type CoverageMode, type RequirementHit } from '../engine/requirements/hits'
import { evaluateProgramView, type ProgramView } from '../engine/requirements/evaluate'
import type { ProgramV2 } from '../models/programs'
import { compareTerms, nextTerm } from '../models/terms'
import { useApp } from './store'

export interface Derived {
  ctx: StudentContext
  nextTerm: string
  eligibility: (courseId: string, term: string) => Eligibility | null
  requirementHits: (mode: CoverageMode, term?: string) => Map<string, RequirementHit[]>
  strategic: (term: string) => Map<string, StrategicSuggestion>
  /** Completed, in progress, or placed in the active plan. */
  isDoneOrPlanned: (courseId: string) => boolean
  programs: ProgramV2[]
  /** Evaluations of the declared programs and the active plan's hypothetical programs. */
  programViews: () => { view: ProgramView; hypothetical: boolean; missing: boolean; programId: string; catalogYear: string }[]
}

export function useDerived(): Derived {
  const { index, programs } = useData()
  const profile = useApp((s) => s.profile)
  return useMemo(() => {
    const plan = profile.plans.find((p) => p.id === profile.activePlanId) ?? profile.plans[0]
    const ctx = buildContext(profile, plan, index.byId)
    const cache = new Map<string, Eligibility | null>()
    const hitCache = new Map<string, Map<string, RequirementHit[]>>()
    const strategicCache = new Map<string, Map<string, StrategicSuggestion>>()
    const taken = new Set(profile.attempts.filter((a) => a.courseId && (a.status === 'completed' || a.status === 'in-progress')).map((a) => a.courseId!))
    const planned = new Set(plan?.placements.map((p) => p.courseId) ?? [])
    const isDoneOrPlanned = (id: string) => taken.has(id) || planned.has(id)
    let views: ReturnType<Derived['programViews']> | null = null
    const programViews = () => {
      if (!views) {
        const selections = [
          ...profile.programs.map((p) => ({ ...p, hypothetical: false })),
          ...(plan?.hypotheticalPrograms ?? []).filter((h) => !profile.programs.some((p) => p.programId === h.programId)).map((p) => ({ ...p, hypothetical: true })),
        ]
        // College and university requirements apply to everyone in the college.
        if (profile.college === 'seventh') {
          const year = profile.programs[0]?.catalogYear ?? '2024-25'
          for (const id of ['seventh', 'university']) if (!selections.some((s) => s.programId === id)) selections.push({ programId: id, catalogYear: year, hypothetical: false })
        }
        views = selections.map((sel) => {
          const program = programs.programs.find((p) => p.id === sel.programId && p.catalogYear === sel.catalogYear)
          const pins = (plan?.pinnedAllocations ?? []).filter((x) => x.programId === sel.programId).map((x) => ({ courseId: x.courseId, requirementId: x.requirementId }))
          return { view: program ? evaluateProgramView(program, profile, plan, index.byId, { pins }) : (null as unknown as ProgramView), hypothetical: sel.hypothetical, missing: !program, programId: sel.programId, catalogYear: sel.catalogYear }
        })
      }
      return views
    }
    return {
      programViews,
      ctx,
      nextTerm: nextTerm(profile.currentTerm),
      programs: programs.programs,
      isDoneOrPlanned,
      eligibility: (courseId, term) => {
        const key = `${courseId}|${term}`
        if (!cache.has(key)) {
          const course = index.byId.get(courseId)
          cache.set(key, course ? evaluateCourseEligibility(course, ctx, term) : null)
        }
        return cache.get(key)!
      },
      requirementHits: (mode, term) => {
        const key = `${mode}|${term ?? ''}`
        if (!hitCache.has(key)) hitCache.set(key, outstandingHits(programViews().filter((v) => !v.missing), index.courses, index.byId, mode))
        return hitCache.get(key)!
      },
      strategic: (term) => {
        if (!strategicCache.has(term)) {
          const targets = profile.wishlist.map((w) => w.courseId).filter((id) => !taken.has(id))
          // Evaluate wishlist courses one quarter after the suggestion would be taken.
          const later = compareTerms(term, profile.currentTerm) > 0 ? nextTerm(term) : nextTerm(profile.currentTerm)
          const list = strategicPrerequisites(targets, ctx, later, index, isDoneOrPlanned, 8)
          strategicCache.set(term, new Map(list.map((s) => [s.courseId, s])))
        }
        return strategicCache.get(term)!
      },
    }
  }, [profile, index, programs])
}
