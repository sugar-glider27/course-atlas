/**
 * Synthetic demonstration profile. The student and their history are fictional; course IDs are
 * real 2026-27 catalog entries. It deliberately includes situations the app should explain:
 * courses expected to unlock after the current quarter, a plan with a prerequisite out of
 * order, wishlist courses with missing prerequisites, and a hoped-for (not approved) petition.
 *
 * It lives in its own storage slot and never replaces the personal profile.
 */
import { emptyProfile, newId, type Attempt, type Profile } from '../models/profile'

type Row = [courseId: string, termId: string, status: Attempt['status'], grade?: Attempt['grade']]

const HISTORY: Row[] = [
  ['MATH 20A', '2024-FA', 'completed', 'A-'], ['DSC 10', '2024-FA', 'completed', 'A'], ['MUS 6', '2024-FA', 'completed', 'A'],
  ['MATH 20B', '2025-WI', 'completed', 'B+'], ['DSC 20', '2025-WI', 'completed', 'A-'], ['SYN 1', '2025-WI', 'completed', 'A-'],
  ['MATH 18', '2025-SP', 'completed', 'A'], ['DSC 40A', '2025-SP', 'completed', 'B+'], ['SYN 2', '2025-SP', 'completed', 'B+'],
  ['MATH 20C', '2025-FA', 'completed', 'B'], ['DSC 30', '2025-FA', 'completed', 'A-'], ['COGS 1', '2025-FA', 'completed', 'A'],
  ['MATH 109', '2026-WI', 'completed', 'B+'], ['DSC 40B', '2026-WI', 'completed', 'A-'], ['ECON 1', '2026-WI', 'completed', 'P'],
  ['MATH 20D', '2026-SP', 'completed', 'A-'], ['DSC 80', '2026-SP', 'completed', 'A'], ['PHIL 13', '2026-SP', 'completed', 'A-'],
  ['MATH 180A', '2026-FA', 'in-progress'], ['DSC 100', '2026-FA', 'in-progress'], ['MATH 140A', '2026-FA', 'in-progress'],
]

export function createDemoProfile(): Profile {
  const p = emptyProfile('demo', new Date('2026-11-29T12:00:00'))
  p.college = 'seventh'
  p.admission = 'first-year'
  p.entryTerm = '2024-FA'
  p.currentTerm = '2026-FA'
  p.graduationTerm = '2028-SP'
  p.programs = [
    { programId: 'applied-math', catalogYear: '2024-25' },
    { programId: 'data-science', catalogYear: '2024-25' },
  ]
  p.attempts = HISTORY.map(([courseId, termId, status, grade]) => ({
    id: newId('att'), courseId, termId: termId as Attempt['termId'], status, credit: 'ucsd' as const, ...(grade ? { grade } : {}),
  }))
  p.attempts.push({ id: newId('att'), courseId: null, termId: null, status: 'completed', credit: 'exam',
    custom: { code: 'AP Statistics', title: 'Advanced Placement Statistics (synthetic example)', units: 4 }, source: 'AP Statistics, score 4' })
  p.wishlist = ['DSC 140A', 'MATH 173A', 'MATH 194', 'CSE 151A', 'MATH 189', 'DSC 148', 'COGS 108']
    .map((courseId) => ({ courseId, addedAt: '2026-10-01T12:00:00.000Z' }))
  p.preferences = {
    courses: { 'MATH 194': 'strong', 'MUS 7': 'interested', 'CHEM 6A': 'low' },
    departments: { MATH: 'interested', DSC: 'interested', MGT: 'interested', PHYS: 'low' },
    topics: { 'machine learning': 'strong', probability: 'strong', optimization: 'interested', finance: 'interested' },
  }
  p.notes = { 'MATH 194': 'Fictional note: ask about the finance minor overlap.' }
  p.exceptions = [{
    id: newId('exc'), kind: 'elective-petition', status: 'hoped', courseId: 'COGS 108',
    description: 'Fictional example: hoping to petition COGS 108 as a Data Science elective. Not approved, so it never counts.',
    recordedAt: '2026-10-15T12:00:00.000Z',
  }]
  const plan = p.plans[0]
  plan.name = 'Main plan'
  // Exploring a minor without declaring it: shows hypothetical programs and major/minor overlap.
  plan.hypotheticalPrograms = [{ programId: 'finance-minor', catalogYear: '2024-25' }]
  plan.terms = ['2027-WI', '2027-SP', '2027-FA', '2028-WI', '2028-SP']
  const place = (courseId: string, termId: string | null) => plan.placements.push({ id: newId('plc'), courseId, termId: termId as Profile['currentTerm'] | null })
  place('DSC 140A', '2027-WI'); place('DSC 102', '2027-WI'); place('MATH 181B', '2027-WI') // planned before MATH 181A: a prerequisite-order warning
  place('MATH 181A', '2027-SP'); place('MATH 173A', '2027-SP'); place('DSC 106', '2027-SP')
  place('DSC 180A', '2027-FA'); place('MATH 189', '2027-FA')
  place('DSC 180B', '2028-WI'); place('MATH 194', '2028-SP'); place('MATH 183', null)
  // Not yet a specific course: a placeholder for a GE area, and an undecided either/or.
  plan.slots = [
    { id: newId('slot'), kind: 'placeholder', termId: '2028-WI', label: 'Seventh Alternatives: Arts', units: 4,
      requirement: { programId: 'seventh', catalogYear: '2024-25', requirementId: 'alt-arts' } },
    { id: newId('slot'), kind: 'choice', termId: '2028-WI', label: 'Data mining', options: ['DSC 148', 'CSE 158'] },
  ]
  p.onboarding = { completedAt: '2026-09-20T12:00:00.000Z', dismissed: true }
  return p
}
