import { ArrowRight, Bookmark, CircleDashed, Compass, FileUp, GraduationCap, Search } from 'lucide-react'
import { useMemo } from 'react'
import { href, navigate } from '../app/router'
import { CourseCard } from '../components/courses/CourseCard'
import { Badge, Button, PageHeader } from '../components/common/ui'
import { useData } from '../data/DataContext'
import { computeUnitTotals } from '../engine/units'
import { nextTerm, termLabel } from '../models/terms'
import { useApp } from '../state/store'
import { useDerived } from '../state/derived'
import { availableAfterCurrentQuarter } from '../engine/prerequisites/unlocks'
import { openCourse } from '../app/router'

export function Home() {
  const { index, metadata } = useData()
  const profile = useApp((s) => s.profile)
  const kind = useApp((s) => s.kind)
  const switchTo = useApp((s) => s.switchTo)
  const totals = useMemo(() => computeUnitTotals(profile, index.byId), [profile, index])
  const derived = useDerived()
  const unlockedNext = useMemo(() => {
    const wish = new Set(profile.wishlist.map((w) => w.courseId))
    const pool = index.courses.filter((c) => c.level !== 'graduate' && c.level !== 'other' && (c.tier === 'core' || wish.has(c.id)))
    return availableAfterCurrentQuarter(pool, derived.ctx, nextTerm(profile.currentTerm), derived.isDoneOrPlanned)
      .sort((a, b) => Number(wish.has(b.id)) - Number(wish.has(a.id)))
  }, [index, profile, derived])
  const strategic = [...derived.strategic(nextTerm(profile.currentTerm)).values()].slice(0, 3)
  const next = nextTerm(profile.currentTerm)
  const current = profile.attempts.filter((a) => a.status === 'in-progress')
  const wishNext = profile.wishlist.filter((w) => (index.offeringsByCourse.get(w.courseId) ?? []).some((o) => o.termId === next))
  const programViews = useMemo(() => derived.programViews().filter((v) => !v.missing), [derived])
  const programNames = profile.programs.map((p) => metadata.coverage.programs.find((x) => x.id === p.programId)?.name ?? p.programId)

  return (
    <div className="page">
      <PageHeader title={kind === 'demo' ? 'Welcome to the demo' : 'Home'}
        subtitle={kind === 'demo'
          ? 'You are exploring a fictional Applied Mathematics and Data Science student. Nothing here is a real record, and your own profile is untouched.'
          : `${termLabel(profile.currentTerm)} · ${programNames.length ? programNames.join(' + ') : 'No programs selected yet'}`} />

      {kind === 'personal' && profile.attempts.length === 0 && (
        <div className="callout callout-action">
          <span>Start by adding your courses in <a href={href('/courses')}>My Courses</a>. Your data stays in this browser.</span>
          <Button size="s" onClick={() => switchTo('demo')}>Explore the demo profile</Button>
        </div>
      )}
      <div className="dash-grid">
        <section className="panel">
          <h2 className="panel-title">Academic progress</h2>
          <dl className="kv">
            <div><dt>Units earned</dt><dd>{totals.earned}{totals.partial ? '+' : ''}</dd></div>
            <div><dt>In progress</dt><dd>{totals.inProgress}</dd></div>
            <div><dt>Graduation target</dt><dd>{profile.graduationTerm ? termLabel(profile.graduationTerm) : <span className="muted">Not set</span>}</dd></div>
          </dl>
          {totals.partial && <p className="hint">Some units are variable or unknown, so totals are lower bounds.</p>}
          {programViews.length === 0
            ? <p className="hint">Choose your majors, minors and college in <a href={href('/settings')}>Profile & Settings</a> to see requirement progress.</p>
            : (
              <ul className="home-programs">
                {programViews.map(({ view, hypothetical, programId, catalogYear }) => {
                  const counted = view.requirements.filter((r) => r.state !== 'not-applicable')
                  const c = view.counts
                  return (
                    <li key={`${programId}|${catalogYear}`}>
                      <span>{view.program.name}{hypothetical && <> <Badge tone="info">Hypothetical</Badge></>}</span>
                      <span className="muted small">
                        <strong>{c.completed + c.exception}</strong> of {counted.length} requirements completed
                        {c['in-progress'] > 0 && <> · {c['in-progress']} {c['in-progress'] === 1 ? 'finishes' : 'finish'} with this quarter</>}
                        {c.planned > 0 && <> · {c.planned} covered by your plan</>}
                        {c.manual > 0 && <> · {c.manual} manual {c.manual === 1 ? 'check' : 'checks'}</>}
                      </span>
                    </li>
                  )
                })}
              </ul>
            )}
          {programViews.length > 0 && <a className="small" href={href('/requirements')}>See every requirement</a>}
        </section>

        <section className="panel">
          <div className="panel-title-row"><h2 className="panel-title">This quarter · {termLabel(profile.currentTerm)}</h2>
            <a className="link-button" href={href('/courses')}>My Courses <ArrowRight size={14} /></a></div>
          {current.length === 0 ? <p className="muted">No in-progress courses recorded.</p> : (
            <ul className="plain-list compact">
              {current.map((a) => {
                const c = a.courseId ? index.byId.get(a.courseId) : undefined
                return <li key={a.id}><CircleDashed size={14} aria-hidden="true" /> <span className="mono">{a.courseId ?? a.custom?.code}</span> <span className="muted">{c?.title}</span></li>
              })}
            </ul>
          )}
        </section>

        <section className="panel span-2">
          <div className="panel-title-row"><h2 className="panel-title">Available after this quarter</h2>
            <a className="link-button" href={href('/discover', { list: 'can', elig: 'expected', avail: 'all' })}>See all in Discover <ArrowRight size={14} /></a></div>
          {unlockedNext.length === 0 ? (
            <p className="muted">{current.length === 0 ? 'Record in-progress courses to see what finishing them opens up.' : 'No additional MATH, DSC, CSE or wishlist course depends only on your current courses.'}</p>
          ) : (
            <>
              <p className="hint">MATH, DSC, CSE and wishlist courses whose prerequisites will be met once your in-progress courses are done.</p>
              <div className="chip-row">
                {unlockedNext.slice(0, 14).map((c) => (
                  <button key={c.id} type="button" className="course-chip" onClick={() => openCourse(c.id)} title={c.title ?? ''}>
                    <span className="mono">{c.id}</span> <span className="muted">{c.title}</span>
                  </button>
                ))}
                {unlockedNext.length > 14 && <span className="muted small">+{unlockedNext.length - 14} more</span>}
              </div>
            </>
          )}
          {strategic.length > 0 && (
            <p className="hint">Toward your wishlist: {strategic.map((s, i) => (
              <span key={s.courseId}>{i > 0 && '; '}<button type="button" className="link-button mono" onClick={() => openCourse(s.courseId)}>{s.courseId}</button>
                {s.unlocks.length ? ` would make ${s.unlocks.join(', ')} eligible` : ` brings ${s.closer.join(', ')} closer`}</span>
            ))}.</p>
          )}
        </section>

        <section className="panel span-2">
          <div className="panel-title-row"><h2 className="panel-title">Wishlist courses listed for {termLabel(next)}</h2>
            <a className="link-button" href={href('/wishlist')}>Wishlist <ArrowRight size={14} /></a></div>
          {wishNext.length === 0 ? (
            <p className="muted">{profile.wishlist.length === 0 ? 'Save courses from the Explorer to see them here.' : `None of your ${profile.wishlist.length} wishlist courses has a published listing for ${termLabel(next)}. That does not rule them out.`}</p>
          ) : (
            <div className="card-grid">{wishNext.map((w) => { const c = index.byId.get(w.courseId); return c ? <CourseCard key={c.id} course={c} term={next} /> : null })}</div>
          )}
        </section>

        <section className="panel span-2">
          <h2 className="panel-title">Quick actions</h2>
          <div className="quick-actions">
            <Button icon={<GraduationCap size={16} />} onClick={() => navigate('/courses')}>Add completed courses</Button>
            <Button icon={<Compass size={16} />} onClick={() => navigate('/discover')}>Discover {termLabel(next)} courses</Button>
            <Button icon={<Search size={16} />} onClick={() => navigate('/explorer', { term: next })}>Browse {termLabel(next)} listings</Button>
            <Button icon={<Bookmark size={16} />} onClick={() => navigate('/wishlist')}>Wishlist and interests</Button>
            <Button icon={<FileUp size={16} />} onClick={() => navigate('/settings')}>Import or export profile</Button>
          </div>
          <p className="hint">The planner and full requirement tracking are being built next. <Badge>In development</Badge></p>
        </section>
      </div>
    </div>
  )
}
