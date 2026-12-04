/** Contract test: the Python-built dataset in public/data/v1 must parse with the app's Zod schemas. */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildIndex } from '../../src/data/indexes'
import { buildContext } from '../../src/engine/prerequisites/context'
import { evaluateCourseEligibility } from '../../src/engine/prerequisites/evaluate'
import { emptyProfile } from '../../src/models/profile'
import { historyStatus } from '../../src/state/profileActions'
import { CatalogFile, GeFile, MetadataFile, NamesFile, OfferingsFile } from '../../src/models/catalog'
import { ProgramsFileV2 } from '../../src/models/programs'
import { isTermId, sortTerms } from '../../src/models/terms'
import { dataUrl } from '../../src/data/load'

const read = (name: string) => JSON.parse(readFileSync(resolve(import.meta.dirname, '../../public/data/v1', name), 'utf8'))

describe('published dataset', () => {
  const catalog = CatalogFile.parse(read('catalog.json'))
  const offerings = OfferingsFile.parse(read('offerings.json'))
  const ge = GeFile.parse(read('ge.json'))
  const metadata = MetadataFile.parse(read('metadata.json'))
  const programs = ProgramsFileV2.parse(read('programs.json'))
  const ids = new Set(catalog.courses.map((c) => c.id))

  it('has unique course IDs and the core departments', () => {
    expect(ids.size).toBe(catalog.courses.length)
    for (const id of ['MATH 20C', 'MATH 173A', 'DSC 40B', 'DSC 140A', 'CSE 100']) expect(ids.has(id)).toBe(true)
  })
  it('never marks a course outside the catalog as having known prerequisites without a department source', () => {
    for (const c of catalog.courses.filter((c) => c.catalogStatus === 'not-in-catalog' && !c.sources.some((s) => s.sourceType === 'department'))) {
      expect(c.prerequisites.type).toBe('unknown')
      expect(c.prerequisiteVerification).toBe('unknown')
    }
  })
  it('keeps the explicit AND of ORs for DSC 140A (not four required courses)', () => {
    const dsc140a = catalog.courses.find((c) => c.id === 'DSC 140A')!
    expect(dsc140a.prerequisites.type).toBe('all')
    if (dsc140a.prerequisites.type === 'all') {
      expect(dsc140a.prerequisites.children.every((c) => c.type === 'any')).toBe(true)
    }
  })
  it('references only published courses and valid terms in offerings and GE lists', () => {
    for (const o of offerings.offerings) {
      expect(ids.has(o.courseId)).toBe(true)
      expect(isTermId(o.termId)).toBe(true)
    }
    for (const s of ge.sections) for (const g of s.courses) expect(ids.has(g.id)).toBe(true)
  })
  it('parses the program rules and references only published courses', () => {
    const refs = (r: (typeof programs.programs)[number]['requirements'][number]) => r.rule.type === 'sequences'
      ? r.rule.options.flatMap((o) => o.parts.flatMap((p) => ('all' in p ? p.all : p.from)))
      : 'from' in r.rule ? r.rule.from.courses ?? [] : []
    for (const p of programs.programs) for (const r of p.requirements) for (const id of refs(r)) expect(ids.has(id), `${p.id} ${r.id} ${id}`).toBe(true)
    expect(programs.programs.some((p) => p.id === 'applied-math' && p.catalogYear === '2024-25')).toBe(true)
  })
  it('lists offering terms in chronological order', () => {
    expect(metadata.coverage.offeringTerms).toEqual(sortTerms(metadata.coverage.offeringTerms))
  })
  it('reports coverage consistently', () => {
    expect(metadata.coverage.courses).toBe(catalog.courses.length)
    expect(metadata.coverage.coreCourses + metadata.coverage.referencedCourses).toBe(catalog.courses.length)
  })
  it('resolves data URLs relative to the /app/ page, including under a repository prefix', () => {
    expect(dataUrl('catalog.json', 'https://example.github.io/course-atlas/app/#/plan')).toBe('https://example.github.io/course-atlas/data/v1/catalog.json')
    expect(dataUrl('catalog.json', 'http://127.0.0.1:5173/app/')).toBe('http://127.0.0.1:5173/data/v1/catalog.json')
  })
})

// Source: https://datascience.ucsd.edu/current-students/course-descriptions-and-prerequisites/ (2026-12-03)
it('describes DSC 152 from the department page, since the 2026-27 catalog has no entry for it', () => {
  const { courses } = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../public/data/v1/catalog.json'), 'utf8')) as { courses: { id: string; title: string; units: number; prerequisites: { type: string; children: { children: { courseId: string }[] }[] } }[] }
  const c = courses.find((x) => x.id === 'DSC 152')!
  expect(c).toMatchObject({ title: 'Applied Statistical Data Analysis and Inference', units: 4, prerequisites: { type: 'all' } })
  expect(c.prerequisites.children.map((g) => g.children.map((x) => x.courseId))).toEqual([['DSC 80', 'DSC 80R'], ['SE 125', 'ECE 109', 'ECON 120A', 'MAE 108', 'MATH 180A', 'MATH 183', 'MATH 186']])
})

// Source: https://catalog.ucsd.edu/courses/CHIN.html ("previous course or department approval through placement interview")
it('asks for no check on CHIN 100CN when CHIN 100BN is planned the quarter before', () => {
  const index = buildIndex(CatalogFile.parse(read('catalog.json')).courses, [], NamesFile.parse(read('names.json')).courses)
  const check = (planned: [string, string][]) => {
    const p = emptyProfile('personal', new Date('2026-12-03T12:00:00'))
    p.currentTerm = '2026-FA'
    p.plans[0].placements = planned.map(([courseId, termId], i) => ({ id: `p${i}`, courseId, termId: termId as '2027-WI' }))
    return evaluateCourseEligibility(index.byId.get('CHIN 100CN')!, buildContext(p, p.plans[0], index.byId), '2027-SP').state
  }
  expect(check([['CHIN 100BN', '2027-WI']])).toBe('per-plan')
  expect(check([])).toBe('needs-verification') // department approval is still possible
})

it('treats a remote course as taken when the original was taken, but not a different course with an R', () => {
  const index = buildIndex(CatalogFile.parse(read('catalog.json')).courses, [], NamesFile.parse(read('names.json')).courses)
  const p = emptyProfile('personal')
  p.attempts = ['CSE 158', 'DSC 80R', 'MUS 132'].map((courseId, i) => ({ id: `a${i}`, courseId, termId: null, status: 'completed', credit: 'ucsd' }))
  expect(historyStatus(p, 'CSE 158R', index.byId)).toBe('completed')
  expect(historyStatus(p, 'DSC 80', index.byId)).toBe('completed')
  expect(historyStatus(p, 'MUS 132R', index.byId)).toBeNull()
})
