import { describe, expect, it } from 'vitest'
import { comparePlans } from '../../src/engine/planning/compare'
import { planToCsv } from '../../src/engine/planning/exportCsv'
import { addPlacement, addSlot, clearTerm, duplicatePlan, fillSlot, moveSlot, removeTerm, slotsIn } from '../../src/engine/planning/plan'
import { slotUnits, termSummaries, validatePlan } from '../../src/engine/planning/validate'
import { evaluateProgram } from '../../src/engine/requirements/evaluate'
import { buildContext } from '../../src/engine/prerequisites/context'
import type { Offering } from '../../src/models/catalog'
import { emptyProfile, migrate, PlanSlot, Profile, PROFILE_SCHEMA_VERSION } from '../../src/models/profile'
import type { ProgramV2 } from '../../src/models/programs'
import { c, catalogOf, course, student } from '../fixtures'

// Synthetic demonstration data, not UCSD requirements.
const cat = catalogOf([
  course('A 1'), course('B 100', c('A 1')), course('C 100'), course('D 100'),
  course('V 199', { type: 'none' }, { units: { min: 2, max: 4 } }),
])
const major: ProgramV2 = {
  schemaVersion: 2, id: 'demo', name: 'Demo', type: 'major', catalogYear: '2024-25', coverage: 'partial', summary: '', sources: {},
  requirements: [{ id: 'elective', group: 'G', label: 'One elective', text: 'One elective', rule: { type: 'choose', count: 1, from: { courses: ['B 100', 'C 100', 'D 100'] } } }],
}

function planned(history: [string, 'completed' | 'in-progress'][] = []) {
  const p = student(history.map(([id, st]) => [id, st, st === 'completed' ? 'A' : undefined]))
  p.programs = [{ programId: 'demo', catalogYear: '2024-25' }]
  p.plans[0].terms = ['2027-WI', '2027-SP']
  return p
}
const placeholder = (termId: string | null, extra: Partial<PlanSlot> = {}) => ({ kind: 'placeholder' as const, termId: termId as PlanSlot['termId'], label: 'Upper-division elective', units: 4, ...extra })
const choice = (termId: string | null, options: string[]) => ({ kind: 'choice' as const, termId: termId as PlanSlot['termId'], label: '', options })
function validate(p: Profile, offerings: Offering[] = []) {
  const byCourse = new Map<string, Offering[]>()
  for (const o of offerings) byCourse.set(o.courseId, [...(byCourse.get(o.courseId) ?? []), o])
  return validatePlan({ profile: p, plan: p.plans[0], byId: cat.byId, offeringsByCourse: byCourse, ctx: buildContext(p, p.plans[0], cat.byId), offeringTerms: ['2027-WI', '2027-SP'] })
}

describe('profile schema version 2', () => {
  it('migrates a version 1 profile by giving every plan an empty slot list', () => {
    const v1 = JSON.parse(JSON.stringify(emptyProfile('personal')))
    v1.schemaVersion = 1
    delete v1.plans[0].slots
    const out = migrate(v1)!
    expect(out.migratedFrom).toBe(1)
    const parsed = Profile.safeParse(out.profile)
    expect(parsed.success).toBe(true)
    expect(parsed.data!.schemaVersion).toBe(PROFILE_SCHEMA_VERSION)
    expect(parsed.data!.plans[0].slots).toEqual([])
  })

  it('rejects a choice with fewer than two courses and a placeholder without a label', () => {
    expect(PlanSlot.safeParse({ id: 's', kind: 'choice', termId: null, label: '', options: ['A 1'] }).success).toBe(false)
    expect(PlanSlot.safeParse({ id: 's', kind: 'placeholder', termId: null, label: '  ' }).success).toBe(false)
  })
})

describe('slot operations', () => {
  it('adds, moves, clears and duplicates slots without losing them', () => {
    const p = planned()
    const plan = p.plans[0]
    const a = addSlot(plan, placeholder('2027-WI'))
    const b = addSlot(plan, choice('2027-WI', ['C 100', 'D 100', 'C 100']))
    expect(plan.slots.find((s) => s.id === b)!.options).toEqual(['C 100', 'D 100'])
    moveSlot(plan, b, '2027-SP')
    expect(slotsIn(plan, '2027-SP').map((s) => s.id)).toEqual([b])
    clearTerm(plan, '2027-WI')
    expect(plan.slots.find((s) => s.id === a)!.termId).toBeNull()
    removeTerm(plan, '2027-SP')
    expect(plan.slots.find((s) => s.id === b)!.termId).toBeNull()
    const copy = duplicatePlan(plan, 'Copy')
    expect(copy.slots).toHaveLength(2)
    expect(copy.slots.map((s) => s.id)).not.toContain(a)
  })

  it('turns a choice into a real course in the same quarter, and keeps the slot if the course cannot be added', () => {
    const p = planned()
    const plan = p.plans[0]
    addPlacement(plan, 'C 100', '2027-SP', cat.byId.get('C 100'))
    const id = addSlot(plan, choice('2027-WI', ['C 100', 'D 100']))
    expect(fillSlot(plan, id, 'C 100', cat.byId.get('C 100')).ok).toBe(false)
    expect(plan.slots).toHaveLength(1)
    expect(fillSlot(plan, id, 'D 100', cat.byId.get('D 100')).ok).toBe(true)
    expect(plan.slots).toHaveLength(0)
    expect(plan.placements.find((x) => x.courseId === 'D 100')!.termId).toBe('2027-WI')
  })
})

describe('slots in units, validation and requirements', () => {
  it('adds placeholder units, and the smallest option units (as a lower bound) for a choice that differs', () => {
    const p = planned()
    addSlot(p.plans[0], placeholder('2027-WI', { units: 2 }))
    addSlot(p.plans[0], choice('2027-WI', ['C 100', 'V 199']))
    expect(slotUnits(p.plans[0].slots[1], cat.byId)).toEqual({ value: 2, exact: false })
    expect(termSummaries(p.plans[0], cat.byId, 16)[0]).toMatchObject({ units: 4, partial: true })
  })

  it('checks each option of a choice as an item to check, never as a definite problem', () => {
    const p = planned([['C 100', 'completed']])
    addSlot(p.plans[0], choice('2027-WI', ['B 100', 'C 100', 'D 100']))
    const issues = validate(p)
    const options = issues.filter((i) => i.kind === 'slot-option')
    expect(options.every((i) => i.severity !== 'error')).toBe(true)
    expect(options.find((i) => i.courseId === 'B 100' && /prerequisites are not met/.test(i.message))).toBeDefined()
    expect(options.find((i) => i.courseId === 'C 100' && /already completed/.test(i.message))).toBeDefined()
    expect(options.filter((i) => i.courseId === 'D 100' && i.severity === 'warning')).toEqual([])
  })

  it('never counts a placeholder or a choice toward a requirement', () => {
    const p = planned()
    addSlot(p.plans[0], placeholder('2027-WI', { requirement: { programId: 'demo', catalogYear: '2024-25', requirementId: 'elective' } }))
    addSlot(p.plans[0], choice('2027-SP', ['C 100', 'D 100']))
    const r = evaluateProgram(major, p, p.plans[0], cat.byId, 'planned')
    expect(r.requirements[0].state).toBe('none')
  })

  it('keeps graduation unassessable while slots wait for a course, and exports them as their own rows', () => {
    const p = planned([['B 100', 'completed']])
    addSlot(p.plans[0], placeholder('2027-WI'))
    const [m] = comparePlans({ profile: p, byId: cat.byId, offeringsByCourse: new Map(), programs: [major], offeringTerms: [] })
    expect(m.openSlots).toEqual({ placeholders: 1, choices: 0 })
    expect(m.graduation).toMatchObject({ assessable: false, reason: '1 placeholder or choice still needs a specific course.' })
    const csv = planToCsv({ plan: p.plans[0], profile: p, byId: cat.byId, offeringsByCourse: new Map(), issues: [], requirementHits: new Map() })
    expect(csv.split('\r\n')[1]).toContain('Upper-division elective')
    expect(csv.split('\r\n')[1].endsWith(',placeholder')).toBe(true)
  })
})
