import { describe, expect, it } from 'vitest'
import { buildContext } from '../../src/engine/prerequisites/context'
import { discover, interestFor, type DiscoverInput } from '../../src/engine/recommendations/discover'
import { outstandingHits, type CoverageMode } from '../../src/engine/requirements/hits'
import { evaluateProgramView } from '../../src/engine/requirements/evaluate'
import type { Course, Offering } from '../../src/models/catalog'
import type { ProgramV2 } from '../../src/models/programs'
import type { Profile } from '../../src/models/profile'
import { all, c, catalogOf, course, student } from '../fixtures'

// Synthetic demonstration rules, not UCSD requirements.
const program: ProgramV2 = {
  schemaVersion: 2, id: 'demo-major', name: 'Demo Major', type: 'major', catalogYear: '2026-27', coverage: 'partial', summary: '', sources: {},
  requirements: [
    { id: 'core', label: 'Core course', group: 'Core', text: 'M 100', rule: { type: 'choose', count: 1, from: { courses: ['M 100'] } } },
    { id: 'elective', label: 'One elective', group: 'Electives', text: 'one of M 110, 120, 130', rule: { type: 'choose', count: 1, from: { courses: ['M 110', 'M 120', 'M 130'] } } },
    { id: 'review', label: 'Advisor review', group: 'Review', text: 'Check with an advisor', rule: { type: 'manual', instructions: 'Check with an advisor' } },
  ],
}
const hitsFor = (profile: Profile, mode: CoverageMode) =>
  outstandingHits([{ view: evaluateProgramView(program, profile, profile.plans[0], cat.byId), hypothetical: false }], courses, cat.byId, mode)
const courses: Course[] = [
  course('M 1'), course('M 100', c('M 1')), course('M 110', c('M 1'), { topics: ['probability'] }),
  course('M 120', c('M 1'), { topics: ['music'] }), course('M 130', all(c('M 1'), c('M 2'))), course('M 2'),
  course('ART 10', { type: 'none' }, { topics: ['arts'] }), course('G 200', { type: 'none' }, { level: 'graduate' }),
  course('Q 5', { type: 'none' }),
]
const cat = catalogOf(courses)
const offerings: Offering[] = [{ courseId: 'M 110', termId: '2027-WI', status: 'tentative', sourceId: 's' }]

function run(profile: Profile, extra: Partial<DiscoverInput> = {}) {
  profile.programs = [{ programId: 'demo-major', catalogYear: '2026-27' }]
  const ctx = buildContext(profile, profile.plans[0], cat.byId)
  const recs = discover({
    courses, offeringsByCourse: new Map(offerings.map((o) => [o.courseId, [o]])), profile, ctx, target: '2027-WI',
    requirementHits: hitsFor(profile, 'completed'), strategic: new Map(), offeringTerms: ['2026-FA', '2027-WI', '2027-SP'],
    includeGraduate: false, ...extra,
  })
  return Object.fromEntries(recs.map((r) => [r.course.id, r]))
}

describe('Discover', () => {
  it('separates mandatory courses from requirement options', () => {
    const r = run(student([['M 1', 'completed']]))
    expect(r['M 100'].mandatory).toBe(true)
    expect(r['M 110'].mandatory).toBe(false)
    expect(r['M 110'].reasons.some((x) => x.text.startsWith('Could satisfy Demo Major: One elective'))).toBe(true)
  })

  it('drops requirements already satisfied, and never treats manual requirements as done or listed', () => {
    const r = run(student([['M 1', 'completed'], ['M 120', 'completed']]))
    expect(r['M 110']?.lists.has('required') ?? false).toBe(false)
    expect(r['M 120']).toBeUndefined() // completed and not repeatable
  })

  it('lists courses the student can take with their eligibility basis', () => {
    const r = run(student([['M 1', 'in-progress']]))
    expect(r['M 100'].eligibility.state).toBe('expected')
    expect(r['M 100'].lists.has('can')).toBe(true)
    expect(r['M 130'].lists.has('can')).toBe(false) // needs M 2 as well
  })

  it('keeps wishlist courses visible even when not eligible and explains why', () => {
    const p = student([])
    p.wishlist.push({ courseId: 'M 130', addedAt: '' })
    const r = run(p)
    expect(r['M 130'].lists.has('want')).toBe(true)
    expect(r['M 130'].reasons.map((x) => x.text)).toContain('Prerequisites not met yet')
  })

  it('ranks by interest and lowers, rather than removes, low-interest courses', () => {
    const p = student([['M 1', 'completed']])
    p.preferences.topics = { probability: 'strong', music: 'low' }
    const r = run(p)
    expect(r['M 110'].score).toBeGreaterThan(r['M 120'].score)
    expect(r['M 120'].lists.has('can')).toBe(true)
    expect(r['M 120'].hiddenByAvoid).toBe(false)
  })

  it('hides avoided courses by default but never hides required ones', () => {
    const p = student([['M 1', 'completed']])
    p.preferences.topics = { arts: 'avoid' }
    p.preferences.courses = { 'M 100': 'avoid' }
    const r = run(p)
    expect(r['ART 10'].hiddenByAvoid).toBe(true)
    expect(r['M 100'].hiddenByAvoid).toBe(false)
    expect(r['M 100'].lists.has('required')).toBe(true)
  })

  it('reports offering status for the quarter without treating unknown as unavailable', () => {
    const r = run(student([['M 1', 'completed']]))
    expect(r['M 110'].offering).toBe('listed')
    expect(r['M 100'].offering).toBe('unknown')
    expect(r['M 100'].reasons.some((x) => x.text.includes('unknown, not ruled out'))).toBe(true)
  })

  it('excludes graduate courses unless requested', () => {
    expect(run(student([]))['G 200']).toBeUndefined()
    expect(run(student([]), { includeGraduate: true })['G 200'].reasons.some((x) => x.kind === 'graduate')).toBe(true)
  })

  it('gives course-level preferences precedence over topics and departments', () => {
    const p = student([])
    p.preferences.departments = { M: 'avoid' }
    p.preferences.courses = { 'M 110': 'strong' }
    expect(interestFor(cat.byId.get('M 110')!, p)?.level).toBe('strong')
    expect(interestFor(cat.byId.get('M 120')!, p)?.level).toBe('avoid')
  })

  it('switches between requirements left by completed work and those not covered by the plan', () => {
    const p = student([['M 1', 'completed']], [['M 100', '2027-SP']])
    p.programs = [{ programId: 'demo-major', catalogYear: '2026-27' }]
    expect(hitsFor(p, 'completed').has('M 100')).toBe(true)
    expect(hitsFor(p, 'plan').has('M 100')).toBe(false)
  })
})

describe('Discover reason wording', () => {
  it('words course-level preferences as the student’s own choice', () => {
    const p = student([['M 1', 'completed']])
    p.preferences.courses = { 'M 110': 'strong' }
    const r = run(p)
    expect(r['M 110'].reasons.map((x) => x.text)).toContain('You marked this course as a strong interest')
  })
})
