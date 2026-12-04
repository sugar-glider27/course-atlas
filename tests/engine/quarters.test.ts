import { describe, expect, it } from 'vitest'
import { buildIndex } from '../../src/data/indexes'
import { quarterTable } from '../../src/engine/quarters'
import { evaluateProgramView } from '../../src/engine/requirements/evaluate'
import { outstandingHits } from '../../src/engine/requirements/hits'
import type { ProgramV2 } from '../../src/models/programs'
import { countAsCourse, toggleOption } from '../../src/state/profileActions'
import { catalogOf, course, student } from '../fixtures'

// Synthetic demonstration data, not UCSD requirements.
const courses = ['A 1', 'A 2', 'B 1', 'B 2', 'C 1', 'C 2'].map((id) => course(id))
const cat = catalogOf(courses)
const program: ProgramV2 = {
  schemaVersion: 2, id: 'demo', name: 'Demo', type: 'major', catalogYear: '2024-25', coverage: 'partial', summary: '', sources: {},
  requirements: [{ id: 'seq', group: 'G', label: 'Two sequences', text: '', rule: { type: 'sequences', choose: 2, options: ['A', 'B', 'C'].map((x) => ({ label: x, parts: [{ all: [`${x} 1`, `${x} 2`] }] })) } }],
}

describe('courses by quarter', () => {
  it('puts each academic year in one row, with its summer, and totals the units', () => {
    const p = student([['A 1', 'completed'], ['A 2', 'withdrawn'], ['B 1', 'completed']], [['C 1', '2027-WI']])
    p.attempts[0].termId = '2026-FA'; p.attempts[1].termId = '2027-S1'; p.attempts[2].termId = null
    const t = quarterTable(p, p.plans[0], cat.byId)
    expect(t.years).toHaveLength(1)
    expect(t.years[0]).toMatchObject({ year: 2026, units: 8 }) // withdrawn units don't count
    expect(t.years[0].cells.Winter.entries[0]).toMatchObject({ code: 'C 1', state: 'planned' })
    expect(t.years[0].cells.Summer).toMatchObject({ units: 0 })
    expect(t.unassigned.map((a) => a.courseId)).toEqual(['B 1'])
  })
})

describe('chosen sequences', () => {
  const pick = (...labels: string[]) => { const p = student([]); for (const l of labels) toggleOption(p, 'demo', 'seq', l); return p }
  const view = (p: ReturnType<typeof student>) => evaluateProgramView(program, p, p.plans[0], cat.byId)
  const suggested = (p: ReturnType<typeof student>) => [...outstandingHits([{ view: view(p), hypothetical: false }], courses, cat.byId, 'completed').keys()]

  it('stops suggesting the other sequences once enough are chosen', () => {
    expect(suggested(pick('A'))).toHaveLength(6)
    expect(suggested(pick('A', 'B'))).toEqual(['A 1', 'A 2', 'B 1', 'B 2'])
    expect(view(pick('A', 'B')).byHorizon.completed.requirements[0].remaining).toBe('Complete A and B.')
  })

  it('works out the sequences from courses in progress when none were chosen', () => {
    const p = student([['A 1', 'completed', 'A'], ['A 2', 'completed', 'A'], ['B 1', 'completed', 'A'], ['B 2', 'in-progress']])
    expect(suggested(p)).toEqual([]) // B 2 finishes this quarter, so nothing is left to suggest
    // With only one sequence under way, the second is still open.
    expect(suggested(student([['A 1', 'completed', 'A'], ['A 2', 'in-progress']]))).toContain('C 1')
  })

  it('still gives credit for finishing a sequence that was not chosen', () => {
    const p = student(['A 1', 'A 2', 'C 1', 'C 2'].map((id) => [id, 'completed', 'A']))
    toggleOption(p, 'demo', 'seq', 'A'); toggleOption(p, 'demo', 'seq', 'B')
    expect(view(p).byHorizon.completed.requirements[0].state).toBe('complete')
  })
})

describe('recording any course', () => {
  it('counts custom credit as a UCSD course only when the student says so', () => {
    const p = student([])
    p.attempts = [{ id: 'x', courseId: null, custom: { code: 'A 1', title: 'College algebra', units: 4 }, termId: null, status: 'completed', credit: 'transfer' }]
    countAsCourse(p, 'x', 'A 1')
    expect(p.attempts[0]).toEqual({ id: 'x', courseId: 'A 1', termId: null, status: 'completed', credit: 'transfer', units: 4, source: 'A 1 · College algebra' })
  })

  it('finds courses outside the main dataset when adding, but not in the Explorer', () => {
    const index = buildIndex(courses, [], [['CHIN 10AN', 'First-Year Chinese', 5, 'lower', false, { type: 'none' }, 'auto-parsed', null, null]])
    expect(index.search('chin 10an')).toEqual([])
    expect(index.searchAll('chin 10an')[0]).toMatchObject({ id: 'CHIN 10AN', units: 5 })
    expect(index.byId.has('CHIN 10AN')).toBe(true)
  })
})
