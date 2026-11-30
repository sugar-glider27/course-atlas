/**
 * Academic terms. IDs look like "2026-FA", "2027-WI", "2027-S1" and are ordered by
 * (academic year, season), never by string comparison. Fall 2026 starts academic year 2026;
 * Winter, Spring and Summer 2027 belong to that same academic year.
 */
export const SEASONS = ['FA', 'WI', 'SP', 'S1', 'S2', 'S3'] as const
export type Season = (typeof SEASONS)[number]
export type TermId = `${number}-${Season}`

const SEASON_NAMES: Record<Season, string> = {
  FA: 'Fall', WI: 'Winter', SP: 'Spring', S1: 'Summer Session I', S2: 'Summer Session II', S3: 'Special Summer Session',
}
/** Position of each season within an academic year that starts in the fall. */
const SEASON_ORDER: Record<Season, number> = { FA: 0, WI: 1, SP: 2, S1: 3, S2: 4, S3: 5 }
const REGULAR: Season[] = ['FA', 'WI', 'SP']
const TERM_PATTERN = /^(\d{4})-(FA|WI|SP|S1|S2|S3)$/

export interface Term { calendarYear: number; season: Season }

export function parseTerm(id: string): Term | null {
  const m = TERM_PATTERN.exec(id)
  return m ? { calendarYear: Number(m[1]), season: m[2] as Season } : null
}

export function isTermId(id: string): id is TermId {
  return TERM_PATTERN.test(id)
}

export function termId(t: Term): TermId {
  return `${t.calendarYear}-${t.season}` as TermId
}

/** The academic year a term belongs to, named by its starting calendar year. */
export function academicYear(t: Term): number {
  return t.season === 'FA' ? t.calendarYear : t.calendarYear - 1
}

function rank(id: string): number {
  const t = parseTerm(id)
  if (!t) throw new Error(`Invalid term ID: ${id}`)
  return academicYear(t) * 10 + SEASON_ORDER[t.season]
}

/** Negative if a is earlier than b, 0 if equal, positive if later. */
export function compareTerms(a: string, b: string): number {
  return rank(a) - rank(b)
}

export function sortTerms<T extends string>(ids: readonly T[]): T[] {
  return [...ids].sort(compareTerms)
}

export function termLabel(id: string): string {
  const t = parseTerm(id)
  return t ? `${SEASON_NAMES[t.season]} ${t.calendarYear}` : id
}

/** The next term, optionally including summer sessions. */
export function nextTerm(id: string, { includeSummer = false } = {}): TermId {
  const t = parseTerm(id)
  if (!t) throw new Error(`Invalid term ID: ${id}`)
  const order: Season[] = includeSummer ? ['FA', 'WI', 'SP', 'S1', 'S2'] : REGULAR
  let index = order.indexOf(t.season)
  if (index === -1) index = order.length - 1 // S3 or an excluded summer session: continue to fall
  const next = order[(index + 1) % order.length]
  const year = next === 'WI' ? t.calendarYear + 1 : t.calendarYear
  return termId({ calendarYear: year, season: next })
}

/** Every term from start to end inclusive (regular quarters, plus summers if requested). */
export function termRange(start: string, end: string, options: { includeSummer?: boolean } = {}): TermId[] {
  if (compareTerms(start, end) > 0) return []
  const out: TermId[] = []
  let current = start as TermId
  if (!options.includeSummer && parseTerm(start)?.season.startsWith('S')) current = nextTerm(start)
  while (compareTerms(current, end) <= 0) {
    out.push(current)
    current = nextTerm(current, options)
    if (out.length > 200) throw new Error('Term range too long')
  }
  return out
}
