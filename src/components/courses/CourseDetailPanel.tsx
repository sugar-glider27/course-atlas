/**
 * Contextual course details, opened from anywhere with ?course=ID. It slides in beside the
 * current page, so the student never loses their place.
 */
import { Bookmark, BookmarkCheck, ExternalLink, Plus, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { openCourse, setQuery } from '../../app/router'
import { unitsLabel } from '../../data/indexes'
import { useData } from '../../data/DataContext'
import type { Course } from '../../models/catalog'
import { compareTerms, nextTerm, termLabel, termRange } from '../../models/terms'
import { useDerived } from '../../state/derived'
import { missingPath, unlocksOf, type MissingStep } from '../../engine/prerequisites/unlocks'
import { EligibilityBadge, EligibilityExplanation, TermPicker } from './eligibility'
import { addAttempt, attemptsFor, historyStatus, isWishlisted, setCoursePreference, setNote, toggleWishlist } from '../../state/profileActions'
import { addPlacement, movePlacement, removePlacement } from '../../engine/planning/plan'
import { useApp } from '../../state/store'
import { Badge, Button, DeptMark } from '../common/ui'
import { AttemptForm, STATUS_LABEL } from './AttemptForm'
import { HistoryBadge, levelLabel, PrereqTree, VerificationBadge } from './badges'
import { PreferenceSelect } from './preferences'

export function CourseDetailPanel({ courseId }: { courseId: string }) {
  const { index } = useData()
  const course = index.byId.get(courseId)
  const close = () => setQuery({ course: null }, { replace: false })
  const panel = useRef<HTMLElement>(null)
  useEffect(() => { panel.current?.focus() }, [courseId])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) close() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  return (
    <aside className="detail-panel" ref={panel} tabIndex={-1} aria-label={`Details for ${courseId}`}>
      <div className="detail-toolbar">
        <span className="muted">Course details</span>
        <Button variant="ghost" size="s" icon={<X size={16} />} onClick={close} aria-label="Close details" title="Close (Esc)" />
      </div>
      {course ? <CourseDetail course={course} /> : (
        <div className="detail-body"><h2 className="mono">{courseId}</h2><p className="muted">This course is not in the published dataset.</p></div>
      )}
    </aside>
  )
}

function CourseDetail({ course }: { course: Course }) {
  const { index } = useData()
  const profile = useApp((s) => s.profile)
  const update = useApp((s) => s.update)
  const [adding, setAdding] = useState(false)
  const derived = useDerived()
  const [term, setTerm] = useState(derived.nextTerm)
  const eligibility = derived.eligibility(course.id, term)
  const pickTerms = termRange(profile.currentTerm, nextTerm(nextTerm(nextTerm(nextTerm(nextTerm(profile.currentTerm))))))
  const done = derived.isDoneOrPlanned(course.id)
  const unlocks = unlocksOf(course.id, derived.ctx, nextTerm(term), index)
  const path = eligibility && eligibility.state === 'not-eligible' ? missingPath(course.id, derived.ctx, term, index.byId) : []
  const saved = isWishlisted(profile, course.id)
  const attempts = attemptsFor(profile, course.id)
  const offerings = index.offeringsByCourse.get(course.id) ?? []
  const upcoming = offerings.filter((o) => o.status !== 'historical' && compareTerms(o.termId, profile.currentTerm) >= 0)
  const past = offerings.filter((o) => o.status === 'historical' || compareTerms(o.termId, profile.currentTerm) < 0)
  const mentionedBy = index.mentionedBy.get(course.id) ?? []
  const related = [...course.crossListedIds, ...course.sequenceIds, ...(course.remoteVariantOf ? [course.remoteVariantOf] : [])]
  const suggestedTerms = termRange(profile.entryTerm ?? '2022-FA', profile.currentTerm).reverse()

  return (
    <div className="detail-body">
      <header className="detail-header">
        <div className="detail-code"><DeptMark department={course.department} /><span className="mono">{course.id}</span></div>
        <h2>{course.title ?? 'Not in the 2026-27 catalog'}</h2>
        <p className="detail-meta">{unitsLabel(course.units)} units · {levelLabel(course.level)} · {course.department}</p>
        <div className="detail-badges">
          <HistoryBadge status={historyStatus(profile, course.id, index.byId)} />
          {course.catalogStatus === 'not-in-catalog' && <Badge tone="warn">{course.title ? 'Not in the General Catalog yet: details come from the department' : 'Provisional: listed by a department or program but not in the catalog'}</Badge>}
          {course.level === 'graduate' && <Badge tone="info" title="Meeting academic prerequisites does not mean an undergraduate may enroll">Graduate course</Badge>}
          {course.tags.map((t) => <Badge key={t}>{t}</Badge>)}
        </div>
        <div className="detail-actions">
          <Button variant={saved ? 'secondary' : 'primary'} icon={saved ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}
            onClick={() => update((p) => void toggleWishlist(p, course.id))} aria-pressed={saved}>
            {saved ? 'On wishlist' : 'Save to wishlist'}
          </Button>
          <PreferenceSelect label="Interest in this course" value={profile.preferences.courses[course.id] ?? 'neutral'}
            onChange={(level) => update((p) => setCoursePreference(p, course.id, level))} />
          <Button icon={<Plus size={16} />} onClick={() => setAdding(true)}>Record attempt</Button>
        </div>
      </header>

      <AddToPlan course={course} />

      {adding && (
        <section className="detail-section is-boxed">
          <AttemptForm courseLabel={course.id} suggestedTerms={suggestedTerms} submitLabel="Add to My Courses"
            initial={{ courseId: course.id, termId: profile.currentTerm, status: 'in-progress', credit: 'ucsd' }}
            onCancel={() => setAdding(false)}
            onSubmit={(value) => { update((p) => void addAttempt(p, value)); setAdding(false) }} />
        </section>
      )}

      {attempts.length > 0 && (
        <section className="detail-section">
          <h3>Your history</h3>
          <ul className="plain-list">
            {attempts.map((a) => (
              <li key={a.id}>{STATUS_LABEL[a.status]}{a.termId ? `, ${termLabel(a.termId)}` : ''}{a.grade ? ` · ${a.grade}` : ''}{a.credit !== 'ucsd' ? ` · ${a.credit} credit` : ''}</li>
            ))}
          </ul>
        </section>
      )}

      {course.summary && (
        <section className="detail-section">
          <h3>Summary</h3>
          <p>{course.summary} <span className="muted">(short summary written for CourseAtlas)</span></p>
        </section>
      )}

      <section className="detail-section">
        <div className="section-title-row"><h3>Academic eligibility</h3><TermPicker value={term} terms={pickTerms} onChange={setTerm} label="Quarter to check" /></div>
        {eligibility && <div><EligibilityBadge eligibility={eligibility} withTerm /></div>}
        {eligibility && <EligibilityExplanation eligibility={eligibility} known={(id) => index.byId.has(id)} />}
        {path.length > 0 && (
          <div className="missing-path">
            <h4>Still needed</h4>
            <MissingList steps={path} />
          </div>
        )}
        <p className="hint">Academic eligibility only. Enrollment restrictions, seats and approvals are separate.</p>
      </section>

      {!done && (unlocks.unlocked.length > 0 || unlocks.closer.length > 0) && (
        <section className="detail-section">
          <h3>What completing it would open</h3>
          {unlocks.unlocked.length > 0 && <p><span className="muted">Becomes eligible by {termLabel(nextTerm(term))}:</span> <CourseLinks ids={unlocks.unlocked} /></p>}
          {unlocks.closer.length > 0 && <p><span className="muted">Closer, but still needs something else:</span> <CourseLinks ids={unlocks.closer} /></p>}
        </section>
      )}

      <section className="detail-section">
        <div className="section-title-row"><h3>Prerequisites as listed</h3><VerificationBadge course={course} /></div>
        <PrereqTree expr={course.prerequisites} known={(id) => index.byId.has(id)} statusOf={(id) => historyStatus(profile, id, index.byId)} />
        {course.prerequisiteText && (
          <details className="disclosure">
            <summary>Catalog wording and parsing notes</summary>
            <blockquote>{course.prerequisiteText}</blockquote>
            {course.prerequisiteNotes.length > 0 && <ul className="notes">{course.prerequisiteNotes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
          </details>
        )}
      </section>

      {(course.restrictionText.length > 0 || course.creditExclusionText.length > 0 || course.repeatableText.length > 0) && (
        <section className="detail-section">
          <h3>Enrollment and credit</h3>
          <p className="hint">Restrictions are separate from academic prerequisites. Meeting prerequisites does not guarantee a seat or approval.</p>
          <ul className="plain-list">
            {[...course.restrictionText, ...course.creditExclusionText, ...course.repeatableText].map((t, i) => <li key={i}>{t}</li>)}
          </ul>
        </section>
      )}

      <section className="detail-section">
        <h3>Offerings</h3>
        {upcoming.length === 0 && <p className="muted">No upcoming offering is published in the collected department schedules. That does not mean the course won't be offered.</p>}
        {upcoming.length > 0 && (
          <table className="mini-table">
            <thead><tr><th>Quarter</th><th>Status</th><th>Instructors</th></tr></thead>
            <tbody>{upcoming.map((o, i) => (
              <tr key={i}><td>{termLabel(o.termId)}</td><td>Tentative{o.topic ? ` · ${o.topic}` : ''}</td><td>{o.instructors?.join(', ') || <span className="muted">Not listed</span>}</td></tr>
            ))}</tbody>
          </table>
        )}
        {past.length > 0 && <p className="hint">Previously planned: {[...new Set(past.map((o) => termLabel(o.termId)))].join(', ')}</p>}
      </section>

      {(mentionedBy.length > 0 || related.length > 0) && (
        <section className="detail-section">
          <h3>Related courses</h3>
          {related.length > 0 && <p><span className="muted">Cross-listed, sequence or remote version:</span> <CourseLinks ids={related} /></p>}
          {mentionedBy.length > 0 && (
            <p><span className="muted">Appears in the prerequisites of</span> <CourseLinks ids={mentionedBy} />
              <span className="hint block">Sometimes only as one alternative. The unlock analysis will show what completing it actually makes available.</span></p>
          )}
        </section>
      )}

      <section className="detail-section">
        <h3>Notes</h3>
        <textarea className="textarea" rows={3} placeholder="Private notes, saved in this browser" defaultValue={profile.notes[course.id] ?? ''}
          key={course.id} maxLength={4000} onBlur={(e) => update((p) => setNote(p, course.id, e.target.value))} aria-label={`Notes for ${course.id}`} />
      </section>

      <footer className="detail-sources">
        {course.sources.map((s) => (
          <a key={s.url} href={s.url} target="_blank" rel="noreferrer" className="source-link">
            <ExternalLink size={13} /> UCSD catalog {s.catalogYear}{s.retrievedAt ? `, retrieved ${s.retrievedAt}` : ''}
          </a>
        ))}
      </footer>
    </div>
  )
}

function AddToPlan({ course }: { course: Course }) {
  const profile = useApp((s) => s.profile)
  const updatePlan = useApp((s) => s.updatePlan)
  const { index } = useData()
  const plan = profile.plans.find((p) => p.id === profile.activePlanId) ?? profile.plans[0]
  const placed = plan.placements.filter((p) => p.courseId === course.id)
  const [problem, setProblem] = useState<string | null>(null)
  const status = historyStatus(profile, course.id, index.byId)
  const options = [...plan.terms.map((t) => ({ value: t, label: termLabel(t) })), { value: 'none', label: 'Might take' }]
  const edit = (label: string, recipe: (draft: typeof plan) => void) => updatePlan(label, (p) => { const d = p.plans.find((x) => x.id === plan.id); if (d) recipe(d) })
  return (
    <section className="detail-section is-boxed plan-box">
      <div className="section-title-row"><h3>In “{plan.name}”</h3>{profile.plans.length > 1 && <span className="muted small">{profile.plans.length} plans</span>}</div>
      {placed.length > 0 ? placed.map((p) => (
        <div key={p.id} className="button-row">
          <span>Planned for</span>
          <select className="select inline-select" value={p.termId ?? 'none'} aria-label={`Quarter for ${course.id}`}
            onChange={(e) => edit(`Move ${course.id}`, (d) => movePlacement(d, p.id, e.target.value === 'none' ? null : e.target.value))}>
            {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <Button size="s" variant="ghost" onClick={() => edit(`Remove ${course.id}`, (d) => removePlacement(d, p.id))}>Remove</Button>
        </div>
      )) : (
        <div className="button-row">
          <select className="select inline-select" defaultValue={plan.terms[0] ?? 'none'} id={`plan-term-${course.id}`} aria-label={`Quarter to plan ${course.id}`}>
            {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <Button size="s" variant="primary" icon={<Plus size={14} />} onClick={() => {
            const value = (document.getElementById(`plan-term-${course.id}`) as HTMLSelectElement | null)?.value ?? 'none'
            let reason: string | null = null
            edit(`Add ${course.id}`, (d) => { const r = addPlacement(d, course.id, value === 'none' ? null : value, index.byId.get(course.id)); if (!r.ok) reason = r.reason })
            setProblem(reason)
          }}>Add to plan</Button>
        </div>
      )}
      {status === 'completed' && <p className="hint">You've already completed this course.</p>}
      {problem && <p className="small tone-text-danger" role="alert">{problem}</p>}
    </section>
  )
}

function MissingList({ steps }: { steps: MissingStep[] }) {
  return (
    <ul className="missing-list">
      {steps.map((s, i) => (
        <li key={i}>
          {s.options.length > 1 ? <>One of <CourseLinks ids={s.options} /></> : <CourseLinks ids={s.options} />}
          {s.needs.length > 0 && <><span className="muted"> which needs</span><MissingList steps={s.needs} /></>}
        </li>
      ))}
    </ul>
  )
}

function CourseLinks({ ids }: { ids: string[] }) {
  const { index } = useData()
  return (
    <span className="course-links">
      {ids.map((id) => index.byId.has(id)
        ? <button key={id} type="button" className="link-button mono" onClick={() => openCourse(id)}>{id}</button>
        : <span key={id} className="mono muted">{id}</span>)}
    </span>
  )
}
