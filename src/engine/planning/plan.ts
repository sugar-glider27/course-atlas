/**
 * Plan operations on a draft plan. Pure functions (no React), so they can be tested directly.
 * The planner never rearranges or removes courses on its own: these functions do exactly what
 * the student asked, and validation explains any problems.
 */
import type { Course } from '../../models/catalog'
import { newId, type Placement, type Plan, type PlanSlot, type Profile } from '../../models/profile'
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

/** Remove a quarter. Its courses and slots move to the unscheduled tray rather than disappearing. */
export function removeTerm(plan: Plan, termId: string): void {
  plan.terms = plan.terms.filter((t) => t !== termId)
  clearTerm(plan, termId)
}

/** Move every course and slot in a quarter to the unscheduled tray. */
export function clearTerm(plan: Plan, termId: string): void {
  for (const p of plan.placements) if (p.termId === termId) p.termId = null
  for (const s of plan.slots) if (s.termId === termId) s.termId = null
}

/* ---------- slots: placeholders and either/or choices ---------- */

export type SlotInput = Omit<PlanSlot, 'id'>

export function addSlot(plan: Plan, input: SlotInput): string {
  if (input.termId) addTerm(plan, input.termId)
  const slot: PlanSlot = { ...input, id: newId('slot'), options: input.options ? [...new Set(input.options)] : undefined }
  plan.slots.push(slot)
  return slot.id
}

export function updateSlot(plan: Plan, slotId: string, changes: Partial<SlotInput>): void {
  const slot = plan.slots.find((s) => s.id === slotId)
  if (slot) Object.assign(slot, changes, changes.options ? { options: [...new Set(changes.options)] } : {})
}

/** Move a slot to another quarter (or the tray), at a position among that quarter's slots. */
export function moveSlot(plan: Plan, slotId: string, termId: string | null, index?: number): void {
  const from = plan.slots.findIndex((s) => s.id === slotId)
  if (from === -1) return
  const [moving] = plan.slots.splice(from, 1)
  moving.termId = termId as PlanSlot['termId']
  const siblings = plan.slots.filter((s) => s.termId === moving.termId)
  const at = index === undefined || index >= siblings.length
    ? (siblings.length ? plan.slots.indexOf(siblings[siblings.length - 1]) + 1 : plan.slots.length)
    : plan.slots.indexOf(siblings[Math.max(0, index)])
  plan.slots.splice(at, 0, moving)
}

export function removeSlot(plan: Plan, slotId: string): void {
  plan.slots = plan.slots.filter((s) => s.id !== slotId)
}

export function slotsIn(plan: Plan, termId: string | null): PlanSlot[] {
  return plan.slots.filter((s) => s.termId === termId)
}

/**
 * Turn a slot into a real course in the same quarter: pick one option of a choice, or fill a placeholder.
 * The slot is removed only when the course could be added.
 */
export function fillSlot(plan: Plan, slotId: string, courseId: string, course: Course | undefined): AddResult {
  const slot = plan.slots.find((s) => s.id === slotId)
  if (!slot) return { ok: false, reason: 'That slot is no longer in this plan.' }
  const result = addPlacement(plan, courseId, slot.termId, course)
  if (result.ok) {
    const placement = plan.placements.find((p) => p.id === result.placementId)
    if (placement && slot.note) placement.note = slot.note
    removeSlot(plan, slotId)
  }
  return result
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
  copy.slots = copy.slots.map((s) => ({ ...s, id: newId('slot') }))
  return copy
}
