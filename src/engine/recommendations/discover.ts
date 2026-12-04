/**
 * Discover: three overlapping lists for a chosen quarter (Required, Want to take, Can take).
 *
 * Hard filters decide what can appear (completed non-repeatable courses never do; graduate
 * courses only on request; courses marked "avoid" are hidden unless revealed, except required
 * ones). Ranking is a sum of itemized, labeled reasons. The UI shows the reasons, not the number.
 */
import type { Course, Offering } from '../../models/catalog'
import type { PreferenceLevel, Profile } from '../../models/profile'
import { compareTerms, sortTerms, termLabel } from '../../models/terms'
import { versionsOf } from '../../data/indexes'
import type { StudentContext } from '../prerequisites/context'
import { evaluateCourseEligibility, type Eligibility, type EligibilityState } from '../prerequisites/evaluate'
import type { StrategicSuggestion } from '../prerequisites/unlocks'
import type { RequirementHit } from '../requirements/hits'

export type ListName = 'required' | 'want' | 'can'
export type OfferingFit = 'listed' | 'unknown'

export interface Reason {
  kind: 'requirement' | 'wishlist' | 'interest' | 'eligibility' | 'offering' | 'unlocks' | 'last-listing' | 'low-interest' | 'graduate' | 'data'
  text: string
  weight: number
}

export interface Recommendation {
  course: Course
  eligibility: Eligibility
  offering: OfferingFit
  lists: Set<ListName>
  requirementHits: RequirementHit[]
  mandatory: boolean
  wishlisted: boolean
  interest: { level: PreferenceLevel; because: string } | null
  hiddenByAvoid: boolean
  /** Where the course sits in the active plan (termId null: the Might take list), or null. */
  planned: { termId: string | null } | null
  reasons: Reason[]
  score: number
}

export interface DiscoverInput {
  courses: Course[]
  offeringsByCourse: Map<string, Offering[]>
  profile: Profile
  ctx: StudentContext
  target: string
  requirementHits: Map<string, RequirementHit[]>
  strategic: Map<string, StrategicSuggestion>
  /** Terms covered by published offering data (to word "no later listing" carefully). */
  offeringTerms: string[]
  includeGraduate: boolean
}

const LEVEL_SCORE: Record<PreferenceLevel, number> = { strong: 2, interested: 1, neutral: 0, low: -1, avoid: -2 }
const ELIGIBLE: EligibilityState[] = ['eligible-now', 'expected', 'per-plan']

/** Effective interest: a course-level preference wins; otherwise the strongest topic or department signal. */
export function interestFor(course: Course, profile: Profile): { level: PreferenceLevel; because: string } | null {
  const own = profile.preferences.courses[course.id]
  if (own) return { level: own, because: `you marked ${course.id}` }
  const signals: { level: PreferenceLevel; because: string }[] = []
  for (const t of new Set([...course.topics, ...course.tags])) {
    const level = profile.preferences.topics[t]
    if (level) signals.push({ level, because: t })
  }
  const dept = profile.preferences.departments[course.department]
  if (dept) signals.push({ level: dept, because: `${course.department} courses` })
  if (!signals.length) return null
  const positive = signals.filter((s) => LEVEL_SCORE[s.level] > 0).sort((a, b) => LEVEL_SCORE[b.level] - LEVEL_SCORE[a.level])
  if (positive.length) return positive[0]
  return signals.sort((a, b) => LEVEL_SCORE[a.level] - LEVEL_SCORE[b.level])[0]
}

function historyOf(profile: Profile, ids: string[]) {
  return profile.attempts.filter((a) => a.courseId && ids.includes(a.courseId)).map((a) => a.status)
}

export function discover(input: DiscoverInput): Recommendation[] {
  const { profile, ctx, target } = input
  const plan = profile.plans.find((p) => p.id === profile.activePlanId)
  const wish = new Set(profile.wishlist.map((w) => w.courseId))
  const dataTerms = sortTerms(input.offeringTerms)
  const latestDataTerm = dataTerms.length ? dataTerms[dataTerms.length - 1] : target
  const out: Recommendation[] = []

  const byId = new Map(input.courses.map((c) => [c.id, c]))

  for (const course of input.courses) {
    const history = historyOf(profile, versionsOf(course.id, byId))
    const repeatable = course.repeatableText.length > 0
    if (!repeatable && (history.includes('completed') || history.includes('in-progress'))) continue
    const wishlisted = wish.has(course.id)
    const hits = input.requirementHits.get(course.id) ?? []
    if (course.level === 'graduate' && !input.includeGraduate && !wishlisted) continue
    if (course.level === 'other' && !wishlisted) continue

    const eligibility = evaluateCourseEligibility(course, ctx, target)
    const offerings = input.offeringsByCourse.get(course.id) ?? []
    const listedNow = offerings.find((o) => o.termId === target && o.status !== 'not-offered' && o.status !== 'historical')
    const offering: OfferingFit = listedNow ? 'listed' : 'unknown'
    const interest = interestFor(course, profile)
    const strategic = input.strategic.get(course.id)
    const reasons: Reason[] = []
    const add = (kind: Reason['kind'], text: string, weight: number) => reasons.push({ kind, text, weight })

    // Requirements (preliminary relevance, see engine/requirements/preliminary.ts).
    const mandatory = hits.some((h) => h.mandatory && !h.hypothetical)
    for (const h of hits.slice(0, 3)) {
      const verb = h.mandatory ? 'Required for' : h.aggregate ? 'Counts toward' : 'Could satisfy'
      add('requirement', `${verb} ${h.programName}${h.hypothetical ? ' (hypothetical)' : ''}: ${h.label}`, h.mandatory ? 30 : h.aggregate ? 6 : 18)
    }
    if (hits.length > 3) add('requirement', `…and ${hits.length - 3} more requirement groups`, 0)
    if (wishlisted) add('wishlist', 'On your wishlist', 40)
    if (interest) {
      const s = LEVEL_SCORE[interest.level]
      const own = interest.because.startsWith('you marked')
      const levelText = { strong: 'a strong interest', interested: 'interesting', neutral: 'neutral', low: 'low interest', avoid: 'a course to avoid' }[interest.level]
      if (own) add(s > 0 ? 'interest' : 'low-interest', `You marked this course as ${levelText}`, s === 2 ? 26 : s === 1 ? 16 : s === -1 ? -15 : -40)
      else if (s > 0) add('interest', `Matches your ${interest.level === 'strong' ? 'strong ' : ''}interest in ${interest.because}`, s === 2 ? 22 : 12)
      else add('low-interest', `${interest.level === 'avoid' ? 'You chose to avoid' : 'Lower interest:'} ${interest.because}`, s === -2 ? -40 : -15)
    }
    // "Eligible now" and "Expected after this quarter" are badges on the card, so they affect ranking without a reason line.
    const badgeWeight = eligibility.state === 'eligible-now' ? 10 : eligibility.state === 'expected' ? 8 : 0
    switch (eligibility.state) {
      case 'eligible-now': case 'expected': break
      case 'per-plan': add('eligibility', 'Prerequisites met by courses in your plan', 4); break
      case 'needs-verification': add('eligibility', 'Eligibility needs verification (permission, exam or unclear prerequisites)', 0); break
      default: add('eligibility', 'Prerequisites not met yet', -10)
    }
    if (eligibility.dataCaveat) add('data', 'Prerequisite data for this course needs review', 0)
    if (listedNow) {
      add('offering', `Listed in the tentative ${termLabel(target)} schedule${listedNow.topic ? ` (${listedNow.topic})` : ''}`, 15)
      const later = offerings.some((o) => compareTerms(o.termId, target) > 0 && o.status !== 'historical')
      if (!later && compareTerms(latestDataTerm, target) > 0 && (wishlisted || hits.length)) {
        add('last-listing', `Listed for ${termLabel(target)}. No later offering is currently published.`, 10)
      }
    } else add('offering', `No published listing for ${termLabel(target)} (unknown, not ruled out)`, 0)
    if (strategic?.unlocks.length) add('unlocks', `Would make ${strategic.unlocks.join(', ')} on your wishlist eligible`, Math.min(24, 8 * strategic.unlocks.length))
    else if (strategic?.closer.length) add('unlocks', `Brings ${strategic.closer.join(', ')} on your wishlist closer`, Math.min(10, 4 * strategic.closer.length))
    const placement = plan?.placements.find((p) => p.courseId === course.id)
    if (course.level === 'graduate') add('graduate', 'Graduate course: meeting prerequisites does not mean an undergraduate may enroll', 0)

    const lists = new Set<ListName>()
    if (hits.some((h) => !h.aggregate)) lists.add('required')
    if (wishlisted || (interest && LEVEL_SCORE[interest.level] > 0) || strategic?.unlocks.length) lists.add('want')
    if (ELIGIBLE.includes(eligibility.state)) lists.add('can')
    if (lists.size === 0) continue
    const own = profile.preferences.courses[course.id]
    const hiddenByAvoid = (interest?.level === 'avoid' || own === 'low') && !lists.has('required') && !wishlisted
    out.push({
      course, eligibility, offering, lists, requirementHits: hits, mandatory, wishlisted, interest, hiddenByAvoid,
      reasons: reasons.sort((a, b) => b.weight - a.weight), score: reasons.reduce((s, r) => s + r.weight, badgeWeight - (placement ? 5 : 0)),
      planned: placement ? { termId: placement.termId } : null,
    })
  }
  return out.sort((a, b) => b.score - a.score || a.course.id.localeCompare(b.course.id))
}
