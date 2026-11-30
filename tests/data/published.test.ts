/** Contract test: the Python-built dataset in public/data/v1 must parse with the app's Zod schemas. */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CatalogFile, GeFile, MetadataFile, OfferingsFile } from '../../src/models/catalog'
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
  it('never marks a course outside the catalog as having known prerequisites', () => {
    for (const c of catalog.courses.filter((c) => c.catalogStatus === 'not-in-catalog')) {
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
