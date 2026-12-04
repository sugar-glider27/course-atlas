/**
 * Course Explorer: search and filter the whole published dataset. All filters live in the URL
 * query, so other pages can deep-link here with filters already applied.
 */
import { Clock, Eye, EyeOff, Search, SearchX } from 'lucide-react'
import { useDeferredValue, useMemo, useState } from 'react'
import { setQuery, useRoute } from '../app/router'
import { CourseCard } from '../components/courses/CourseCard'
import { upcomingOfferings } from '../components/courses/badges'
import { Button, Empty, PageHeader, Segmented } from '../components/common/ui'
import { useData } from '../data/DataContext'
import { nominalUnits } from '../data/indexes'
import type { Course } from '../models/catalog'
import { compareTerms, termLabel } from '../models/terms'
import { PREFERENCE_META } from '../components/courses/preferences'
import type { PreferenceLevel } from '../models/profile'
import { historyStatus, isWishlisted, setCoursePreference } from '../state/profileActions'
import { useApp } from '../state/store'
import { useDerived } from '../state/derived'
import { EligibilityBadge } from '../components/courses/eligibility'
import { chosenRequirement, requirementMatcher } from '../engine/requirements/evaluate'

const PAGE = 60
const FILTER_KEYS = ['q', 'dept', 'level', 'units', 'term', 'avail', 'mine', 'wish', 'ver', 'pref', 'elig', 'req'] as const

export function Explorer() {
  const { index } = useData()
  const { query } = useRoute()
  const profile = useApp((s) => s.profile)
  const update = useApp((s) => s.update)
  const derived = useDerived()
  const [limit, setLimit] = useState(PAGE)
  const get = (k: (typeof FILTER_KEYS)[number]) => query.get(k) ?? ''
  const q = useDeferredValue(get('q'))
  const f = { dept: get('dept'), level: get('level'), units: get('units'), term: get('term'), avail: get('avail'), mine: get('mine'), wish: get('wish'), ver: get('ver'), pref: get('pref'), elig: get('elig'), req: get('req') }
  const futureTerms = index.terms.filter((t) => compareTerms(t, profile.currentTerm) >= 0)
  const eligTerm = f.term || derived.nextTerm
  const reqTarget = useMemo(() => {
    if (!f.req) return null
    const [programId, year, reqId] = f.req.split('|')
    const program = derived.programs.find((p) => p.id === programId && p.catalogYear === year)
    const requirement = program?.requirements.find((r) => r.id === reqId)
    return program && requirement ? { program, requirement, match: requirementMatcher(chosenRequirement(requirement, program.id, profile), index.byId) } : null
  }, [f.req, derived, index, profile])
  const activeFilters = FILTER_KEYS.filter((k) => k !== 'q' && query.get(k)).length

  const hideTaken = profile.settings.hideTaken ?? false
  // Hidden courses stay out of the list unless one of the two hidden lists is open.
  const view = query.get('hidden') === 'low' || query.get('hidden') === 'avoid' ? (query.get('hidden') as 'low' | 'avoid') : 'shown'
  const hiddenAs = (id: string) => { const p = profile.preferences.courses[id]; return p === 'low' || p === 'avoid' ? p : 'shown' }
  const countHidden = (level: 'low' | 'avoid') => Object.values(profile.preferences.courses).filter((x) => x === level).length
  const [undo, setUndo] = useState<{ id: string; previous: PreferenceLevel | null } | null>(null)
  const hide = (id: string, level: 'low' | 'avoid' | null) => {
    setUndo({ id, previous: profile.preferences.courses[id] ?? null })
    update((p) => setCoursePreference(p, id, level))
  }

  const matching = useMemo(() => {
    const matches = (c: Course) => {
      if (f.req && !(reqTarget?.match(c.id) || c.crossListedIds.some((x) => reqTarget?.match(x)))) return false
      if (f.dept && c.department !== f.dept) return false
      if (f.level && c.level !== f.level) return false
      if (f.units) {
        const u = nominalUnits(c.units)
        if (f.units === 'variable' ? u.exact && c.units !== null : String(c.units) !== f.units) return false
      }
      const offerings = index.offeringsByCourse.get(c.id)
      if (f.term && !(offerings ?? []).some((o) => o.termId === f.term && o.status !== 'not-offered')) return false
      if (f.avail === 'listed' && upcomingOfferings(offerings, profile.currentTerm).length === 0) return false
      if (f.avail === 'unknown' && upcomingOfferings(offerings, profile.currentTerm).length > 0) return false
      const status = historyStatus(profile, c.id)
      // The toggle gives way when the history filter asks for taken courses.
      if ((f.mine === 'not-taken' || (hideTaken && !f.mine)) && (status === 'completed' || status === 'in-progress')) return false
      if (f.mine === 'completed' && status !== 'completed') return false
      if (f.mine === 'in-progress' && status !== 'in-progress') return false
      if (f.wish === '1' && !isWishlisted(profile, c.id)) return false
      if (f.ver && c.prerequisiteVerification !== f.ver) return false
      if (f.pref === 'interested' && !['strong', 'interested'].includes(profile.preferences.courses[c.id] ?? '')) return false
      if (f.elig) {
        const state = derived.eligibility(c.id, eligTerm)?.state
        if (f.elig === 'eligible' ? !['eligible-now', 'expected', 'per-plan'].includes(state ?? '') : state !== f.elig) return false
      }
      return true
    }
    return index.search(q).filter(matches)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, q, profile, derived, eligTerm, reqTarget, f.req, f.dept, f.level, f.units, f.term, f.avail, f.mine, f.wish, f.ver, f.pref, f.elig])

  const results = matching.filter((c) => hiddenAs(c.id) === view)
  const alsoHidden = view === 'shown' ? matching.length - results.length : 0

  const select = (key: (typeof FILTER_KEYS)[number], label: string, options: [string, string][]) => (
    <label className="filter">
      <span className="sr-only">{label}</span>
      <select className={get(key) ? 'select is-set' : 'select'} value={get(key)} onChange={(e) => { setQuery({ [key]: e.target.value }); setLimit(PAGE) }} aria-label={label}>
        <option value="">{label}</option>
        {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </label>
  )

  return (
    <div className="page">
      <PageHeader title="Course Explorer"
        subtitle={<>Search every MATH, DSC and CSE course and the other-department courses your requirements refer to. <a href="#/data">What's included?</a></>} />
      <div className="search-bar">
        <Search size={18} aria-hidden="true" />
        <input id="explorer-search" className="search-input" type="search" placeholder="Search by code, title, department or topic (⌘K)"
          value={get('q')} onChange={(e) => { setQuery({ q: e.target.value }); setLimit(PAGE) }} aria-label="Search courses" autoComplete="off" />
      </div>
      <label className="check"><input type="checkbox" checked={hideTaken} onChange={(e) => { const on = e.target.checked; update((p) => { p.settings.hideTaken = on }); setLimit(PAGE) }} /> Hide courses I've already taken</label>
      {f.req && (
        <div className="callout req-filter">
          {reqTarget
            ? <>Courses that could satisfy <strong>{reqTarget.program.name} ({reqTarget.program.catalogYear}): {reqTarget.requirement.label}</strong>. Whether a course would actually be allocated there depends on your other courses; see Requirements.</>
            : <>That requirement is not available.</>}{' '}
          <button type="button" className="link-button" onClick={() => setQuery({ req: null })}>Show all courses</button>
        </div>
      )}
      <div className="filter-row" role="group" aria-label="Filters">
        {select('dept', 'Department', index.departments.map((d) => [d, d]))}
        {select('level', 'Level', [['lower', 'Lower division'], ['upper', 'Upper division'], ['graduate', 'Graduate'], ['other', 'Professional']])}
        {select('units', 'Units', [['2', '2 units'], ['4', '4 units'], ['5', '5 units'], ['variable', 'Variable units']])}
        {select('term', 'Listed for quarter', futureTerms.map((t) => [t, termLabel(t)]))}
        {select('avail', 'Availability', [['listed', 'Has an upcoming listing'], ['unknown', 'No published offering']])}
        {select('mine', 'My history', [['not-taken', 'Not taken yet'], ['completed', 'Completed'], ['in-progress', 'In progress']])}
        {select('wish', 'Wishlist', [['1', 'On my wishlist']])}
        {select('elig', `Eligibility · ${termLabel(eligTerm)}`, [['eligible', 'Any eligible state'], ['eligible-now', 'Eligible now'], ['expected', 'Expected after this quarter'], ['per-plan', 'Eligible according to plan'], ['not-eligible', 'Not eligible yet'], ['needs-verification', 'Needs verification']])}
        {select('pref', 'Interest', [['interested', 'Interested or strong']])}
        {select('ver', 'Prerequisite data', [['auto-parsed', 'Parsed from catalog'], ['needs-review', 'Needs review'], ['unknown', 'Unknown'], ['verified', 'Verified']])}
        {activeFilters > 0 && <Button variant="ghost" size="s" onClick={() => setQuery(Object.fromEntries(FILTER_KEYS.filter((k) => k !== 'q').map((k) => [k, null])))}>Reset filters</Button>}
      </div>
      {(view !== 'shown' || countHidden('low') + countHidden('avoid') > 0) && (
        <Segmented label="Hidden courses" value={view} onChange={(v) => { setQuery({ hidden: v === 'shown' ? null : v }); setLimit(PAGE) }}
          options={[{ value: 'shown', label: 'Courses' }, { value: 'low', label: `Maybe later (${countHidden('low')})` }, { value: 'avoid', label: `Not interested (${countHidden('avoid')})` }]} />
      )}
      {undo && (
        <div className="callout callout-action" role="status">
          <span><strong>{undo.id}</strong> {hiddenAs(undo.id) === 'shown' ? 'is back in the list.' : `moved to “${PREFERENCE_META[hiddenAs(undo.id) as PreferenceLevel].label}”.`}</span>
          <Button size="s" onClick={() => { update((p) => setCoursePreference(p, undo.id, undo.previous)); setUndo(null) }}>Undo</Button>
        </div>
      )}
      <p className="result-count" role="status">{results.length.toLocaleString()} {results.length === 1 ? 'course' : 'courses'}{f.term ? ` listed for ${termLabel(f.term)}` : ''}{alsoHidden > 0 ? ` · ${alsoHidden} hidden` : ''}</p>
      {results.length === 0 ? (
        <Empty icon={<SearchX size={28} />} title="No courses match">
          Try a shorter search or <button type="button" className="link-button" onClick={() => setQuery(Object.fromEntries(FILTER_KEYS.map((k) => [k, null])))}>clear everything</button>.
        </Empty>
      ) : (
        <>
          <div className="card-grid">{results.slice(0, limit).map((c) => <CourseCard key={c.id} course={c} term={f.term || undefined} extra={f.elig ? <ExplorerEligibility id={c.id} term={eligTerm} /> : undefined}
            footer={view === 'shown'
              ? <><button type="button" className="card-action" onClick={() => hide(c.id, 'low')} aria-label={`Maybe later: hide ${c.id} for now`}><Clock size={13} aria-hidden="true" /> Maybe later</button>
                  <button type="button" className="card-action" onClick={() => hide(c.id, 'avoid')} aria-label={`Not interested: hide ${c.id}`}><EyeOff size={13} aria-hidden="true" /> Not interested</button></>
              : <button type="button" className="card-action" onClick={() => hide(c.id, null)} aria-label={`Show ${c.id} again`}><Eye size={13} aria-hidden="true" /> Show again</button>} />)}</div>
          {results.length > limit && (
            <div className="load-more"><Button onClick={() => setLimit(limit + PAGE * 2)}>Show more ({(results.length - limit).toLocaleString()} remaining)</Button></div>
          )}
        </>
      )}
    </div>
  )
}

function ExplorerEligibility({ id, term }: { id: string; term: string }) {
  const e = useDerived().eligibility(id, term)
  return e ? <div><EligibilityBadge eligibility={e} withTerm /></div> : null
}
