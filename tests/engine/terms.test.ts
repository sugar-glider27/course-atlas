import { describe, expect, it } from 'vitest'
import { compareTerms, nextTerm, sortTerms, termLabel, termRange } from '../../src/models/terms'

describe('academic terms', () => {
  it('orders chronologically, not alphabetically', () => {
    // Alphabetical order would put 2027-FA before 2027-SP and 2027-WI.
    expect(sortTerms(['2027-FA', '2027-SP', '2026-FA', '2027-WI', '2027-S1'])).toEqual(
      ['2026-FA', '2027-WI', '2027-SP', '2027-S1', '2027-FA'])
    expect(compareTerms('2027-WI', '2026-FA')).toBeGreaterThan(0)
    expect(compareTerms('2027-S2', '2027-S1')).toBeGreaterThan(0)
  })
  it('steps through regular quarters and optionally summer', () => {
    expect(nextTerm('2026-FA')).toBe('2027-WI')
    expect(nextTerm('2027-SP')).toBe('2027-FA')
    expect(nextTerm('2027-SP', { includeSummer: true })).toBe('2027-S1')
    expect(nextTerm('2027-S2', { includeSummer: true })).toBe('2027-FA')
  })
  it('builds inclusive ranges', () => {
    expect(termRange('2026-FA', '2027-FA')).toEqual(['2026-FA', '2027-WI', '2027-SP', '2027-FA'])
    expect(termRange('2027-FA', '2026-FA')).toEqual([])
  })
  it('labels terms for people', () => {
    expect(termLabel('2027-WI')).toBe('Winter 2027')
    expect(termLabel('2027-S1')).toBe('Summer Session I 2027')
  })
  it('rejects malformed IDs', () => {
    expect(() => compareTerms('2026-XX', '2026-FA')).toThrow()
  })
})
