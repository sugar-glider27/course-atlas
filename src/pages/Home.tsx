import { ArrowRight, Bookmark, CircleDashed, FileUp, GraduationCap, Search } from 'lucide-react'
import { useMemo } from 'react'
import { href, navigate } from '../app/router'
import { CourseCard } from '../components/courses/CourseCard'
import { Badge, Button, PageHeader } from '../components/common/ui'
import { useData } from '../data/DataContext'
import { computeUnitTotals } from '../engine/units'
import { nextTerm, termLabel } from '../models/terms'
import { useApp } from '../state/store'

export function Home() {
  const { index, metadata } = useData()
  const profile = useApp((s) => s.profile)
  const kind = useApp((s) => s.kind)
  const totals = useMemo(() => computeUnitTotals(profile, index.byId), [profile, index])
  const next = nextTerm(profile.currentTerm)
  const current = profile.attempts.filter((a) => a.status === 'in-progress')
  const wishNext = profile.wishlist.filter((w) => (index.offeringsByCourse.get(w.courseId) ?? []).some((o) => o.termId === next))
  const programNames = profile.programs.map((p) => metadata.coverage.programs.find((x) => x.id === p.programId)?.name ?? p.programId)

  return (
    <div className="page">
      <PageHeader title={kind === 'demo' ? 'Welcome to the demo' : 'Home'}
        subtitle={kind === 'demo'
          ? 'You are exploring a fictional Applied Mathematics and Data Science student. Nothing here is a real record, and your own profile is untouched.'
          : `${termLabel(profile.currentTerm)} · ${programNames.length ? programNames.join(' + ') : 'No programs selected yet'}`} />

      <div className="dash-grid">
        <section className="panel">
          <h2 className="panel-title">Academic progress</h2>
          <dl className="kv">
            <div><dt>Units earned</dt><dd>{totals.earned}{totals.partial ? '+' : ''}</dd></div>
            <div><dt>In progress</dt><dd>{totals.inProgress}</dd></div>
            <div><dt>Graduation target</dt><dd>{profile.graduationTerm ? termLabel(profile.graduationTerm) : <span className="muted">Not set</span>}</dd></div>
          </dl>
          {totals.partial && <p className="hint">Some units are variable or unknown, so totals are lower bounds.</p>}
          <p className="hint">Requirement progress for your programs appears once the requirement engine is connected. Until then, no progress percentage is shown.</p>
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
            <Button icon={<Search size={16} />} onClick={() => navigate('/explorer', { term: next })}>Browse {termLabel(next)} listings</Button>
            <Button icon={<Bookmark size={16} />} onClick={() => navigate('/wishlist')}>Wishlist and interests</Button>
            <Button icon={<FileUp size={16} />} onClick={() => navigate('/settings')}>Import or export profile</Button>
          </div>
          <p className="hint">Discover (Required, Want to take, Can take), the planner and requirement tracking are being built next. <Badge>In development</Badge></p>
        </section>
      </div>
    </div>
  )
}
