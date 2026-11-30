import { describe, expect, it } from 'vitest'
import { compareCourseIds, normalizeCourseId } from '../../src/models/courseId'

describe('course IDs', () => {
  it('normalizes common spellings to one identity', () => {
    for (const input of ['MATH 173A', 'MATH-173A', 'math173a', ' Math 173a ', 'MATH_173A']) {
      expect(normalizeCourseId(input)).toBe('MATH 173A')
    }
    expect(normalizeCourseId('CSE-008A')).toBe('CSE 8A')
  })
  it('keeps different suffixes distinct', () => {
    expect(normalizeCourseId('DSC 80R')).toBe('DSC 80R')
    expect(normalizeCourseId('DSC 80')).not.toBe(normalizeCourseId('DSC 80R'))
  })
  it('rejects text that is not a course code', () => {
    expect(normalizeCourseId('hello world')).toBeNull()
    expect(normalizeCourseId('MATH')).toBeNull()
  })
  it('sorts by department, number, then suffix', () => {
    expect(['MATH 109', 'MATH 20C', 'DSC 10', 'MATH 20A'].sort(compareCourseIds)).toEqual(['DSC 10', 'MATH 20A', 'MATH 20C', 'MATH 109'])
  })
})
