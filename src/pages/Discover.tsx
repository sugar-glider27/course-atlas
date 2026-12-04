/**
 * Discover, for a chosen quarter: the core courses your programs still need, the electives you can
 * pick from, and your own ranking of courses you want. Every course explains why it is there.
 */
import { CalendarCheck, Compass, Eye, EyeOff, Lightbulb } from 'lucide-react'
import { useMemo } from 'react'
import { href, openCourse, setQuery, useRoute } from '../app/router'
import { CourseCard } from '../components/courses/CourseCard'
import { RankedCourses } from '../components/courses/RankedCourses'
import { historyStatus, setCoursePreference } from '../state/profileActions'
import { EligibilityBadge, TermPicker } from '../components/courses/eligibility'
import { Badge, Empty, PageHeader, Segmented } from '../components/common/ui'
import { useData } from '../data/DataContext'
import { discover, type Recommendation } from '../engine/recommendations/discover'
import { nextTerm, termLabel, termRange } from '../models/terms'
import { useDerived } from '../state/derived'
import { useApp } from '../state/store'

const TABS = [
  { id: 'core', label: 'Core courses' },
  { id: 'electives', label: 'Electives' },
  { id: 'ranking', label: 'Ranking' },
] as const
type TabId = (typeof TABS)[number]['id']
const LIMIT = 120

export function Discover() {
  const { index, metadata } = useData()
  const profile = useApp((s) => s.profile)
  const update = useApp((s) => s.update)
  const derived = useDerived()
  const { query } = useRoute()
  const term = query.get('term') ?? derived.nextTerm
  const list: TabId = TABS.find((t) => t.id === query.get('list'))?.id ?? 'core'
  // Few departments publish schedules early, so requirement options are shown whether or not they are listed yet.
  const avail = query.get('avail') ?? (list === 'ranking' ? 'listed' : 'all')
  const mode = query.get('mode') === 'plan' ? 'plan' : 'completed'
  const grad = query.get('grad') === '1'
  const canTake = query.get('can') === '1'
  const program = query.get('program') ?? ''
  const programs = derived.programViews().filter((v) => !v.missing && v.view.program.type !== 'university')
  const college = programs.find((v) => v.view.program.type === 'college')
  const terms = termRange(profile.currentTerm, nextTerm(nextTerm(nextTerm(nextTerm(nextTerm(profile.currentTerm))))), { includeSummer: false })

  const recs = useMemo(() => discover({
    courses: index.courses, offeringsByCourse: index.offeringsByCourse, profile, ctx: derived.ctx, target: term,
    requirementHits: derived.requirementHits(mode, term), strategic: derived.strategic(term),
    offeringTerms: metadata.coverage.offeringTerms, includeGraduate: grad,
  }), [index, profile, derived, term, mode, grad, metadata])

  const listedAs = (r: Recommendation, fallback: string) => { const a = query.get('avail') ?? fallback; return a === 'all' || r.offering === a }
  const options = recs.filter((r) => r.lists.has('required') && listedAs(r, 'all') && (!canTake || r.lists.has('can')))
  const isCore = (r: Recommendation) => r.requirementHits.some((h) => !h.aggregate && !h.elective && (!program || h.programId === program))
  // General education has hundreds of options, so it is listed only when chosen in the program filter.
  // A course can be a core option for one major and an elective for another, so it may be in both tabs.
  const isElective = (r: Recommendation) => r.requirementHits.some((h) => !h.aggregate && h.elective && (program ? h.programId === program : h.programId !== college?.programId))
  const isHidden = (r: Recommendation) => ['low', 'avoid'].includes(profile.preferences.courses[r.course.id] ?? '')
  const core = options.filter(isCore)
  const electives = options.filter((r) => isElective(r) && !isHidden(r))
  const hidden = options.filter((r) => isElective(r) && isHidden(r))
  // The student's own list is always complete, whatever the filters.
  const recById = new Map(recs.map((r) => [r.course.id, r]))
  const wanted = profile.wishlist.map((w) => w.courseId).filter((id) => !['completed', 'in-progress'].includes(historyStatus(profile, id, index.byId) ?? ''))
  const suggestions = recs.filter((r) => r.lists.has('want') && !r.wishlisted && !r.hiddenByAvoid && !isHidden(r) && listedAs(r, 'listed'))
  const counts: Record<TabId, number> = { core: core.length, electives: electives.length, ranking: wanted.length }
  const shown = { core, electives, ranking: suggestions }[list]
  const strategic = [...derived.strategic(term).values()]
  const noPrograms = profile.programs.length === 0
  const setHidden = (id: string, hide: boolean) => update((p) => setCoursePreference(p, id, hide ? 'low' : null))

  return (
    <div className="page">
      <PageHeader title="Discover"
        subtitle="What your programs still need, what you can choose from, and what you want most."
        actions={<TermPicker value={term} terms={terms} onChange={(t) => setQuery({ term: t })} label="Quarter to plan" />} />

      <div className="tabs" role="tablist" aria-label="Discover lists">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={list === t.id} className={list === t.id ? 'tab is-active' : 'tab'} onClick={() => setQuery({ list: t.id })}>
            {t.label} <span className="tab-count">{counts[t.id]}</span>
          </button>
        ))}
      </div>

      <div className="filter-row">
        <Segmented label="Offering status" value={avail} onChange={(v) => setQuery({ avail: v })}
          options={[{ value: 'listed', label: `Listed for ${termLabel(term)}` }, { value: 'unknown', label: 'No published listing' }, { value: 'all', label: 'All' }]} />
        {list !== 'ranking' && (
          <>
            <Segmented label="Requirement view" value={mode} onChange={(v) => setQuery({ mode: v === 'plan' ? 'plan' : null })}
              options={[{ value: 'completed', label: 'Not yet completed' }, { value: 'plan', label: 'Not covered by my plan' }]} />
            {programs.length > 1 && (
              <label className="filter">
                <select className={program ? 'select is-set' : 'select'} value={program} aria-label="Program" onChange={(e) => setQuery({ program: e.target.value || null })}>
                  <option value="">All programs</option>
                  {programs.map((v) => <option key={v.programId} value={v.programId}>{v.view.program.name}{v.view.program.type === 'college' ? ' GE' : ''}{v.hypothetical ? ' (hypothetical)' : ''}</option>)}
                </select>
              </label>
            )}
            <label className="check"><input type="checkbox" checked={canTake} onChange={(e) => setQuery({ can: e.target.checked ? '1' : null })} /> Only courses I can take</label>
          </>
        )}
        {list === 'ranking' && <label className="check"><input type="checkbox" checked={grad} onChange={(e) => setQuery({ grad: e.target.checked ? '1' : null })} /> Include graduate courses</label>}
      </div>

      <p className="hint legend">* Based on prerequisite data that needs review. “Tentative” means listed in a department's planned schedule; “unknown” means no listing is published, not that the course won't be offered.</p>

      {list !== 'ranking' && noPrograms && (
        <div className="callout">Choose your majors and minors in <a href={href('/settings')}>Profile & Settings</a> to see requirement options.</div>
      )}
      {list === 'core' && !noPrograms && <p className="hint">Specific courses your programs require, and the sequences you chose.</p>}
      {list === 'electives' && !noPrograms && (
        <p className="hint">Courses you pick from a longer list.
          {college && !program && <> General education has <button type="button" className="link-button" onClick={() => setQuery({ program: college.programId })}>its own list</button>.</>}</p>
      )}

      <div className={list === 'ranking' && strategic.length ? 'discover-layout' : undefined}>
        <div>
          {list === 'ranking' && wanted.length > 0 && (
            <section className="discover-section" aria-label="Your list">
              <header><h2>Your list <span className="tab-count">{wanted.length}</span></h2><p className="hint">Most wanted first. Drag a course, or type its new position.</p></header>
              <RankedCourses ids={wanted} highlight={(id) => Boolean(recById.get(id)?.planned?.termId)} detail={(id) => {
                const r = recById.get(id)
                if (!r) return null
                return <>{r.planned && <PlanBadge planned={r.planned} />}<EligibilityBadge eligibility={r.eligibility} />{r.offering === 'listed' && <Badge tone="info">Listed {termLabel(term)}</Badge>}</>
              }} />
            </section>
          )}
          {shown.length === 0 && hidden.length === 0 && (list !== 'ranking' || wanted.length === 0) && (
            <Empty icon={<Compass size={28} />} title={`Nothing in “${TABS.find((t) => t.id === list)!.label}” with these filters`}>
              {avail === 'listed' ? <>Many courses have no published listing yet. Try <button type="button" className="link-button" onClick={() => setQuery({ avail: 'all' })}>all offering statuses</button>.</>
                : list === 'ranking' ? <>Save courses or set interests on the <a href={href('/wishlist')}>Wishlist</a> page.</> : null}
            </Empty>
          )}
          {shown.length > 0 && (
            <section className="discover-section" aria-label={list === 'ranking' ? 'Suggestions' : TABS.find((t) => t.id === list)!.label}>
              {list === 'ranking' && <header><h2>Suggestions <span className="tab-count">{shown.length}</span></h2><p className="hint">Based on your interests. Use the bookmark to add one to your list.</p></header>}
              <div className="card-grid">
                {shown.slice(0, LIMIT).map((r) => (
                  <CourseCard key={r.course.id} course={r.course} term={term} highlight={Boolean(r.planned?.termId)} extra={<RecommendationDetail rec={r} list={list} />}
                    footer={list === 'electives' && <button type="button" className="card-action" onClick={() => setHidden(r.course.id, true)} aria-label={`Hide ${r.course.id}`}><EyeOff size={13} aria-hidden="true" /> Hide</button>} />
                ))}
              </div>
              {shown.length > LIMIT && <p className="hint">Showing the top {LIMIT}. Use the <a href={href('/explorer', { term })}>Explorer</a> for the full list.</p>}
            </section>
          )}
          {list === 'electives' && hidden.length > 0 && (
            <details className="disclosure discover-hidden">
              <summary>Hidden electives ({hidden.length})</summary>
              <div className="card-grid">
                {hidden.map((r) => (
                  <CourseCard key={r.course.id} course={r.course} dense
                    footer={<button type="button" className="card-action" onClick={() => setHidden(r.course.id, false)} aria-label={`Show ${r.course.id} again`}><Eye size={13} aria-hidden="true" /> Show again</button>} />
                ))}
              </div>
            </details>
          )}
        </div>
        {list === 'ranking' && strategic.length > 0 && (
          <aside className="panel strategic">
            <h2 className="panel-title"><Lightbulb size={15} aria-hidden="true" /> Prerequisites that open doors</h2>
            <p className="hint">Courses that would move your wishlist forward. Other prerequisites may still be needed.</p>
            <ul className="plain-list">
              {strategic.map((s) => (
                <li key={s.courseId}>
                  <button type="button" className="link-button mono" onClick={() => openCourse(s.courseId)}>{s.courseId}</button>{' '}
                  <span className="muted">{index.byId.get(s.courseId)?.title}</span>
                  {s.unlocks.length > 0 && <div className="small">Makes eligible: {s.unlocks.join(', ')}</div>}
                  {s.closer.length > 0 && <div className="small muted">Brings closer: {s.closer.join(', ')}</div>}
                </li>
              ))}
            </ul>
          </aside>
        )}
      </div>
    </div>
  )
}

function PlanBadge({ planned }: { planned: { termId: string | null } }) {
  return <Badge tone={planned.termId ? 'accent' : 'neutral'} icon={<CalendarCheck size={13} />}>{planned.termId ? `In your plan: ${termLabel(planned.termId)}` : 'Might take'}</Badge>
}

function RecommendationDetail({ rec, list }: { rec: Recommendation; list: TabId }) {
  const reasons = rec.reasons.filter((r) => r.kind !== 'wishlist' || list !== 'ranking')
  return (
    <div className="rec-detail">
      <div className="course-badges">
        {rec.planned && <PlanBadge planned={rec.planned} />}
        <EligibilityBadge eligibility={rec.eligibility} />
        {rec.mandatory && <Badge tone="accent">Mandatory course</Badge>}
      </div>
      <ul className="reasons" aria-label="Why this course appears">
        {reasons.slice(0, 4).map((r, i) => <li key={i} className={r.weight < 0 ? 'is-negative' : undefined}>{r.text}</li>)}
      </ul>
    </div>
  )
}
