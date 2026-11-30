/**
 * Plan operations on a draft plan. Pure functions (no React), so they can be tested directly.
 * The planner never rearranges or removes courses on its own: these functions do exactly what
 * the student asked, and validation explains any problems.
 */
import type { Course } from '../../models/catalog'
import { newId, type Placement, type Plan, type Profile } from '../../models/profile'
import { compareTerms, nextTerm, sortTerms, termRange } from '../../models/terms'

export type AddResult = { ok: true; placementId: string } | { ok: false; reason: string }

export function isRepeatable(course: Course | undefined): boolean {
  return (course?.repeatableText.length ?? 0) > 0
}

/** Add a course to a quarter (or to the unscheduled tray with termId null). */
export function addPlacement(plan: Plan, courseId: string, termId: string | null, course: Course | undefined, index?: number): AddResult {
  const existing = plan.placements.find((p) => p.courseId === courseId)
  if (existing && !isRepeatable(course)) {
    return { ok: false, reason: `${courseId} is already in this plan${existing.termId ? ` (${existing.termId})` : ' (unscheduled)'}. Move it instead, or check the catalog if it can be repeated.` }
  }
  if (termId && !plan.terms.includes(termId as Plan['terms'][number])) addTerm(plan, termId)
  const placement: Placement = { id: newId('plc'), courseId, termId: termId as Placement['termId'] }
  const siblings = plan.placements.filter((p) => p.termId === placement.termId)
  if (index === undefined || index >= siblings.length) plan.placements.push(placement)
  else plan.placements.splice(plan.placements.indexOf(siblings[Math.max(0, index)]), 0, placement)
  return { ok: true, placementId: placement.id }
}

/** Move a placement to another quarter (or the tray) at a position among that quarter's courses. */
export function movePlacement(plan: Plan, placementId: string, termId: string | null, index?: number): void {
  const from = plan.placements.findIndex((p) => p.id === placementId)
  if (from === -1) return
  const [moving] = plan.placements.splice(from, 1)
  moving.termId = termId as Placement['termId']
  const siblings = plan.placements.filter((p) => p.termId === moving.termId)
  if (index === undefined || index >= siblings.length) {
    // Insert after the last sibling to keep quarters visually grouped in storage order.
    const last = siblings.length ? plan.placements.indexOf(siblings[siblings.length - 1]) + 1 : plan.placements.length
    plan.placements.splice(last, 0, moving)
  } else {
    plan.placements.splice(plan.placements.indexOf(siblings[Math.max(0, index)]), 0, moving)
  }
}

export function removePlacement(plan: Plan, placementId: string): void {
  plan.placements = plan.placements.filter((p) => p.id !== placementId)
}

export function placementsIn(plan: Plan, termId: string | null): Placement[] {
  return plan.placements.filter((p) => p.termId === termId)
}

export function addTerm(plan: Plan, termId: string): void {
  if (!plan.terms.includes(termId as Plan['terms'][number])) plan.terms = sortTerms([...plan.terms, termId as Plan['terms'][number]])
}

/** Remove a quarter. Its courses move to the unscheduled tray rather than disappearing. */
export function removeTerm(plan: Plan, termId: string): void {
  plan.terms = plan.terms.filter((t) => t !== termId)
  for (const p of plan.placements) if (p.termId === termId) p.termId = null
}

/** Move every course in a quarter to the unscheduled tray. */
export function clearTerm(plan: Plan, termId: string): void {
  for (const p of plan.placements) if (p.termId === termId) p.termId = null
}

/** The next regular quarter after the plan's last quarter (or after the current quarter). */
export function nextQuarterToAdd(plan: Plan, currentTerm: string): string {
  const last = plan.terms.length ? sortTerms(plan.terms)[plan.terms.length - 1] : currentTerm
  return nextTerm(last)
}

/** Give an empty plan the quarters from next quarter through graduation (or two years). */
export function defaultTerms(profile: Profile): string[] {
  const start = nextTerm(profile.currentTerm)
  const end = profile.graduationTerm && compareTerms(profile.graduationTerm, start) >= 0
    ? profile.graduationTerm
    : nextTerm(nextTerm(nextTerm(nextTerm(nextTerm(start)))))
  return termRange(start, end)
}

export function duplicatePlan(plan: Plan, name: string, now = new Date()): Plan {
  const copy = structuredClone(plan)
  copy.id = newId('plan')
  copy.name = name
  copy.createdAt = now.toISOString()
  copy.placements = copy.placements.map((p) => ({ ...p, id: newId('plc') }))
  return copy
}
