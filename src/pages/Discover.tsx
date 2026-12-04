/**
 * Discover: for a chosen quarter, what you need (Required), what you'd like (Want to take) and
 * what you can take (Can take). The lists overlap, and every course explains why it is there.
 */
import { CalendarCheck, Compass, Lightbulb } from 'lucide-react'
import { useMemo } from 'react'
import { href, openCourse, setQuery, useRoute } from '../app/router'
import { CourseCard } from '../components/courses/CourseCard'
import { RankedCourses } from '../components/courses/RankedCourses'
import { historyStatus } from '../state/profileActions'
import { EligibilityBadge, TermPicker } from '../components/courses/eligibility'
import { Badge, Empty, PageHeader, Segmented } from '../components/common/ui'
import { useData } from '../data/DataContext'
import { discover, type ListName, type Recommendation } from '../engine/recommendations/discover'
import type { EligibilityState } from '../engine/prerequisites/evaluate'
import { nextTerm, termLabel, termRange } from '../models/terms'
import { useDerived } from '../state/derived'
import { useApp } from '../state/store'

const LISTS: { id: ListName; label: string }[] = [
  { id: 'required', label: 'Required' },
  { id: 'want', label: 'Want to take' },
  { id: 'can', label: 'Can take' },
]
const LIMIT = 100

export function Discover() {
  const { index, metadata } = useData()
  const profile = useApp((s) => s.profile)
  const derived = useDerived()
  const { query } = useRoute()
  const term = query.get('term') ?? derived.nextTerm
  const list = (query.get('list') as ListName) || 'can'
  // Few departments publish schedules early, so requirement options are shown whether or not they are listed yet.
  const availFor = (l: ListName) => query.get('avail') ?? (l === 'required' ? 'all' : 'listed')
  const avail = availFor(list)
  const elig = (query.get('elig') ?? 'all') as 'all' | EligibilityState
  const mode = query.get('mode') === 'plan' ? 'plan' : 'completed'
  const grad = query.get('grad') === '1'
  const program = query.get('program') ?? ''
  const programOptions = derived.programViews().filter((v) => !v.missing && v.view.program.type !== 'university').map((v) => ({ id: v.programId, name: `${v.view.program.name}${v.hypothetical ? ' (hypothetical)' : ''}` }))
  const college = derived.programViews().find((v) => !v.missing && v.view.program.type === 'college')
  const reveal = query.get('reveal') === '1'
  const terms = termRange(profile.currentTerm, nextTerm(nextTerm(nextTerm(nextTerm(nextTerm(profile.currentTerm))))), { includeSummer: false })

  const recs = useMemo(() => discover({
    courses: index.courses, offeringsByCourse: index.offeringsByCourse, profile, ctx: derived.ctx, target: term,
    requirementHits: derived.requirementHits(mode, term), strategic: derived.strategic(term),
    offeringTerms: metadata.coverage.offeringTerms, includeGraduate: grad,
  }), [index, profile, derived, term, mode, grad, metadata])

  const visible = (r: Recommendation, l: ListName) =>
    r.lists.has(l) && (reveal || !r.hiddenByAvoid) &&
    (availFor(l) === 'all' || r.offering === availFor(l) || (l === 'want' && r.wishlisted && availFor(l) === 'listed')) &&
    (l !== 'can' || elig === 'all' || r.eligibility.state === elig) &&
    // General education has hundreds of options, so it is listed only when chosen in the program filter.
    (l !== 'required' || r.requirementHits.some((h) => !h.aggregate && (program ? h.programId === program : h.programId !== college?.programId)))
  const counts = Object.fromEntries(LISTS.map(({ id }) => [id, recs.filter((r) => visible(r, id)).length])) as Record<ListName, number>
  const shown = recs.filter((r) => visible(r, list))
  // Want to take: the student's own list is always complete, whatever the filters.
  const recById = new Map(recs.map((r) => [r.course.id, r]))
  const wanted = list === 'want' ? profile.wishlist.map((w) => w.courseId).filter((id) => !['completed', 'in-progress'].includes(historyStatus(profile, id, index.byId) ?? '')) : []
  // Required: courses with a core requirement first, then those that only fill electives or GE.
  const isCore = (r: Recommendation) => r.requirementHits.some((h) => !h.aggregate && !h.elective && (!program || h.programId === program))
  const sections = list === 'required'
    ? [
        { title: 'Core courses', hint: 'Specific courses your programs require, and the sequences you chose.', recs: shown.filter(isCore) },
        { title: 'Electives', hint: 'Courses you pick from a longer list. Only MATH, DSC and CSE publish schedules early, so most others show “Unknown”.', recs: shown.filter((r) => !isCore(r)) },
      ].filter((s) => s.recs.length > 0)
    : list === 'want'
      ? [{ title: 'Suggestions', hint: 'Based on your interests. Use the bookmark to add one to your list.', recs: shown.filter((r) => !r.wishlisted) }].filter((s) => s.recs.length > 0)
      : [{ title: '', hint: '', recs: shown }]
  const hiddenAvoid = recs.filter((r) => r.lists.has(list) && r.hiddenByAvoid).length
  const strategic = [...derived.strategic(term).values()]
  const noPrograms = profile.programs.length === 0

  return (
    <div className="page">
      <PageHeader title="Discover"
        subtitle="Three overlapping views of what you could take. A course can appear in all three, and each one says why it's here."
        actions={<TermPicker value={term} terms={terms} onChange={(t) => setQuery({ term: t })} label="Quarter to plan" />} />

      <div className="tabs" role="tablist" aria-label="Discover lists">
        {LISTS.map((l) => (
          <button key={l.id} type="button" role="tab" aria-selected={list === l.id} className={list === l.id ? 'tab is-active' : 'tab'} onClick={() => setQuery({ list: l.id })}>
            {l.label} <span className="tab-count">{counts[l.id]}</span>
          </button>
        ))}
      </div>

      <div className="filter-row">
        <Segmented label="Offering status" value={avail} onChange={(v) => setQuery({ avail: v })}
          options={[{ value: 'listed', label: `Listed for ${termLabel(term)}` }, { value: 'unknown', label: 'No published listing' }, { value: 'all', label: 'All' }]} />
        {list === 'can' && (
          <select className={elig !== 'all' ? 'select is-set' : 'select'} value={elig} aria-label="Eligibility" onChange={(e) => setQuery({ elig: e.target.value === 'all' ? null : e.target.value })}>
            <option value="all">Any eligible state</option><option value="eligible-now">Eligible now</option>
            <option value="expected">Expected after this quarter</option><option value="per-plan">Eligible according to plan</option>
          </select>
        )}
        {list === 'required' && programOptions.length > 1 && (
          <select className={program ? 'select is-set' : 'select'} value={program} aria-label="Program" onChange={(e) => setQuery({ program: e.target.value || null })}>
            <option value="">All programs</option>
            {programOptions.map((p) => <option key={p.id} value={p.id}>{p.id === 'seventh' ? 'Seventh College GE' : p.name}</option>)}
          </select>
        )}
        {list === 'required' && (
          <Segmented label="Requirement view" value={mode} onChange={(v) => setQuery({ mode: v === 'plan' ? 'plan' : null })}
            options={[{ value: 'completed', label: 'Not yet completed' }, { value: 'plan', label: 'Not covered by my plan' }]} />
        )}
        <label className="check"><input type="checkbox" checked={grad} onChange={(e) => setQuery({ grad: e.target.checked ? '1' : null })} /> Include graduate courses</label>
        {hiddenAvoid > 0 && <label className="check"><input type="checkbox" checked={reveal} onChange={(e) => setQuery({ reveal: e.target.checked ? '1' : null })} /> Show {hiddenAvoid} course{hiddenAvoid === 1 ? '' : 's'} you hid</label>}
      </div>

      <p className="hint legend">* Based on prerequisite data that needs review. “Tentative” means listed in a department's planned schedule; “unknown” means no listing is published, not that the course won't be offered.</p>

      {list === 'required' && (
        <div className="callout">
          {noPrograms
            ? <>Choose your majors and minors in <a href={href('/settings')}>Profile & Settings</a> to see requirement options.</>
            : <>Courses that could satisfy a requirement that is not yet {mode === 'plan' ? 'covered by your plan' : 'complete, counting this quarter’s courses'}, using the catalog year chosen for each program. See <a href={href('/requirements')}>Requirements</a> for how your courses are allocated.
              {college && !program && <> General education courses are in <button type="button" className="link-button" onClick={() => setQuery({ program: college.programId })}>their own list</button>.</>}</>}
        </div>
      )}

      <div className={list === 'want' && strategic.length ? 'discover-layout' : undefined}>
        <div>
          {wanted.length > 0 && (
            <section className="discover-section" aria-label="Your list">
              <header><h2>Your list <span className="tab-count">{wanted.length}</span></h2><p className="hint">Most wanted first. Drag a course, or type its new position.</p></header>
              <RankedCourses ids={wanted} highlight={(id) => Boolean(recById.get(id)?.planned?.termId)} detail={(id) => {
                const r = recById.get(id)
                if (!r) return null
                return <>{r.planned && <PlanBadge planned={r.planned} />}<EligibilityBadge eligibility={r.eligibility} />{r.offering === 'listed' && <Badge tone="info">Listed {termLabel(term)}</Badge>}</>
              }} />
            </section>
          )}
          {shown.length === 0 && wanted.length === 0 ? (
            <Empty icon={<Compass size={28} />} title={`Nothing in “${LISTS.find((l) => l.id === list)!.label}” with these filters`}>
              {avail === 'listed' ? <>Many courses have no published listing yet. Try <button type="button" className="link-button" onClick={() => setQuery({ avail: 'all' })}>all offering statuses</button>.</>
                : list === 'want' ? <>Save courses or set interests on the <a href={href('/wishlist')}>Wishlist</a> page.</> : null}
            </Empty>
          ) : (
            <>
              {sections.map((s) => (
                <section key={s.title} className="discover-section" aria-label={s.title || undefined}>
                  {s.title && <header><h2>{s.title} <span className="tab-count">{s.recs.length}</span></h2><p className="hint">{s.hint}</p></header>}
                  <div className="card-grid">
                    {s.recs.slice(0, LIMIT).map((r) => (
                      <CourseCard key={r.course.id} course={r.course} term={term} highlight={Boolean(r.planned?.termId)} extra={<RecommendationDetail rec={r} list={list} />} />
                    ))}
                  </div>
                </section>
              ))}
              {sections.some((s) => s.recs.length > LIMIT) && <p className="hint">Showing the top {LIMIT} of each list. Use the <a href={href('/explorer', { term })}>Explorer</a> for the full list.</p>}
            </>
          )}
        </div>
        {list === 'want' && strategic.length > 0 && (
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

function RecommendationDetail({ rec, list }: { rec: Recommendation; list: ListName }) {
  const reasons = rec.reasons.filter((r) => (r.kind !== 'offering' || list !== 'can') && (r.kind !== 'wishlist' || list !== 'want'))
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
