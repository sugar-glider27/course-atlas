/**
 * Canonical course IDs are "DEPT NUMBER[SUFFIX]" with one space: "MATH 173A".
 * Different suffixes are different courses ("DSC 80" vs "DSC 80R"); they are never merged here.
 */
const CANONICAL = /^[A-Z]{2,7} \d{1,3}[A-Z]{0,3}$/

export function isCourseId(value: string): boolean {
  return CANONICAL.test(value)
}

/** Normalize user or source input such as "math-173a", "MATH173A" or "CSE-008A". Returns null if it is not a course code. */
export function normalizeCourseId(input: string): string | null {
  const m = /^\s*([A-Za-z]{2,7})[\s\-_.]*0*(\d{1,3})\s*([A-Za-z]{0,3})\s*$/.exec(input)
  if (!m) return null
  return `${m[1].toUpperCase()} ${m[2]}${m[3].toUpperCase()}`
}

/** Numeric part for sorting: "MATH 20C" → 20. */
export function courseNumber(id: string): number {
  return Number(/\d+/.exec(id.split(' ')[1] ?? '')?.[0] ?? NaN)
}

export function compareCourseIds(a: string, b: string): number {
  const [da, na = ''] = a.split(' ')
  const [db, nb = ''] = b.split(' ')
  return da.localeCompare(db) || courseNumber(a) - courseNumber(b) || na.localeCompare(nb)
}
