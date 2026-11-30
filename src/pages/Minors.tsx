/**
 * Minors: every encoded minor compared beside the declared majors, ranked by how many courses remain.
 * Counts and course lists only, no percentages. Manual checks are listed, never counted as met.
 */
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, CircleDashed, FlaskConical, Layers } from 'lucide-react'
import { useMemo, useState } from 'react'
import { href, openCourse } from '../app/router'
import { Badge, Button, Empty, PageHeader } from '../components/common/ui'
import { useData } from '../data/DataContext'
import type { DisplayState } from '../engine/requirements/evaluate'
import { compareMinors, type MinorFit } from '../engine/requirements/minorFit'
import { useApp } from '../state/store'

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

const STATE_LABEL: Record<DisplayState, string> = {
  completed: 'Met', 'in-progress': 'Finishes this quarter', planned: 'Covered by your plan', partial: 'Partly met',
  unsatisfied: 'Not started', 'needs-verification': 'Met, needs verification', exception: 'Exception', manual: 'Manual check', 'not-applicable': 'Does not apply',
}

function needed(n: MinorFit['neededNow']) {
  if (n.courses === 0) return 'No more courses needed'
  return `${n.approximate ? 'About ' : ''}${plural(n.courses, 'more course')}`
}

export function Minors() {
  const { index, programs } = useData()
  const profile = useApp((s) => s.profile)
  const plan = profile.plans.find((p) => p.id === profile.activePlanId) ?? profile.plans[0]
  const fits = useMemo(() => compareMinors({ profile, plan, programs: programs.programs, policies: programs.policies, byId: index.byId }),
    [profile, plan, programs, index])
  const hasMajor = profile.programs.some((p) => programs.programs.find((x) => x.id === p.programId)?.type === 'major')
  const majorsYear = profile.programs.find((p) => programs.programs.find((x) => x.id === p.programId)?.type === 'major')?.catalogYear

  return (
    <div className="page">
      <PageHeader title="Minors"
        subtitle={<>Every minor CourseAtlas has rules for, compared beside your majors and ranked by how many courses are left after your
          completed and in-progress courses. Unit requirements are converted at 4 units per course, so those counts are estimates.
          Manual checks are listed separately and never counted as met. <a href={href('/data')}>Which minors are covered?</a></>} />
      {!hasMajor && <div className="callout">Choose your majors in <a href={href('/settings')}>Profile &amp; Settings</a> to see how each minor shares courses with them.</div>}
      {fits.length === 0
        ? <Empty icon={<Layers size={20} />} title="No minors are encoded yet" />
        : <ol className="minor-list">{fits.map((f) => <MinorCard key={`${f.program.id}|${f.program.catalogYear}`} fit={f} planId={plan?.id} majorsYear={majorsYear} />)}</ol>}
    </div>
  )
}

function MinorCard({ fit, planId, majorsYear }: { fit: MinorFit; planId: string | undefined; majorsYear: string | undefined }) {
  const updatePlan = useApp((s) => s.updatePlan)
  const [open, setOpen] = useState(false)
  const { program: p } = fit
  const blocked = fit.incompatible.some((c) => c.status === 'violation')
  const setExploring = (on: boolean) => updatePlan(on ? 'Explore hypothetical program' : 'Remove hypothetical program', (d) => {
    const plan = d.plans.find((x) => x.id === planId)
    if (!plan) return
    plan.hypotheticalPrograms = plan.hypotheticalPrograms.filter((h) => h.programId !== p.id)
    if (on) plan.hypotheticalPrograms.push({ programId: p.id, catalogYear: p.catalogYear })
  })
  const chips = (ids: string[], basis: 'completed' | 'planned') => ids.map((id) => (
    <button key={id} type="button" className={`credit-chip basis-${basis}`} onClick={() => openCourse(id)}><span className="mono">{id}</span></button>
  ))

  return (
    <li className="program-section minor-card" aria-label={p.name}>
      <header className="minor-head">
        <div>
          <h2>{p.name}</h2>
          <div className="program-badges">
            <Badge>{p.catalogYear} catalog</Badge>
            {majorsYear && p.catalogYear !== majorsYear && <Badge tone="warn" title={`Only the ${p.catalogYear} rules are encoded. Your minor would follow the catalog year on your degree audit.`}>Your majors follow {majorsYear}</Badge>}
            {fit.status === 'declared' && <Badge tone="accent">Declared</Badge>}
            {fit.status === 'exploring' && <Badge tone="info" icon={<FlaskConical size={13} />}>Exploring in this plan</Badge>}
            {fit.needsReview > 0 && <Badge tone="warn" title="Some readings of the catalog wording are not yet confirmed.">{plural(fit.needsReview, 'rule')} {fit.needsReview === 1 ? 'needs' : 'need'} review</Badge>}
            {blocked && <Badge tone="danger" icon={<AlertTriangle size={13} />}>Not allowed with your majors</Badge>}
          </div>
        </div>
        <div className="minor-need">
          <strong>{needed(fit.neededNow)}</strong>
          <span className="muted small">{fit.neededNow.courses === 0 ? 'by the rules CourseAtlas can check' : 'beyond completed and in-progress courses'}</span>
          {fit.neededAfterPlan.courses !== fit.neededNow.courses && <span className="muted small">After your plan: {needed(fit.neededAfterPlan).toLowerCase()}</span>}
        </div>
      </header>

      <p className="minor-counts" aria-label="Requirement counts">
        <strong>{fit.met}</strong> of {plural(fit.checkable, 'requirement')} met
        {fit.inProgress > 0 && <> · {fit.inProgress} {fit.inProgress === 1 ? 'finishes' : 'finish'} this quarter</>}
        {fit.planned > 0 && <> · {fit.planned} covered by your plan</>}
        {fit.manual > 0 && <> · {plural(fit.manual, 'manual check')}</>}
      </p>

      <div className="minor-rows">
        <div><span className="muted small">Already counting</span>
          <div className="chip-row">{fit.counting.length ? chips(fit.counting, 'completed') : <span className="muted small">None of your courses yet</span>}</div></div>
        {fit.countingPlanned.length > 0 && <div><span className="muted small">From your plan</span><div className="chip-row">{chips(fit.countingPlanned, 'planned')}</div></div>}
        {fit.sharing && (
          <div><span className="muted small">Shared with your majors</span>
            <div className="minor-sharing">
              <Badge tone={fit.sharing.status === 'ok' ? 'ok' : 'danger'} icon={fit.sharing.status === 'ok' ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}>
                {fit.sharing.status === 'ok' ? 'Within limit' : 'Over the limit'}</Badge>
              <span className="small">{fit.sharing.message}</span>
            </div></div>
        )}
      </div>
      {fit.incompatible.map((c) => <div key={c.id} className={c.status === 'violation' ? 'callout danger' : 'callout'}>{c.message}</div>)}

      <div className="minor-actions">
        <Button size="s" variant="ghost" icon={open ? <ChevronDown size={14} /> : <ChevronRight size={14} />} aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Hide requirements' : 'Show requirements'}</Button>
        {fit.status === 'not-selected' && <Button size="s" icon={<FlaskConical size={14} />} onClick={() => setExploring(true)}>Explore in this plan</Button>}
        {fit.status === 'exploring' && <>
          <Button size="s" onClick={() => setExploring(false)}>Stop exploring</Button>
          <a className="small" href={href('/requirements')}>See it in Requirements</a></>}
      </div>

      {open && (
        <ul className="minor-reqs">
          {fit.view.requirements.filter((r) => r.state !== 'not-applicable').map((r) => {
            const planned = r.byHorizon.planned
            const done = ['completed', 'in-progress', 'planned', 'exception', 'needs-verification'].includes(r.state)
            return (
              <li key={r.requirement.id}>
                <span className="minor-req-state">{done ? <CheckCircle2 size={14} className="tone-text-ok" aria-hidden="true" /> : <CircleDashed size={14} className="muted" aria-hidden="true" />}{STATE_LABEL[r.state]}</span>
                <span><strong>{r.requirement.label}</strong>{r.state !== 'completed' && <span className="muted small block">{planned.remaining}</span>}</span>
              </li>
            )
          })}
          <li className="muted small">{p.summary}</li>
        </ul>
      )}
    </li>
  )
}
