/**
 * Requirements: every selected program evaluated against completed, in-progress and planned
 * courses, with the courses allocated to each requirement and the original wording.
 */
import { CheckCircle2, CircleDashed, CalendarClock, CircleHelp, ExternalLink, ListChecks, MinusCircle, Search, ShieldCheck, Wrench, XCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import { href, openCourse } from '../app/router'
import { Badge, Button, Empty, PageHeader, type Tone } from '../components/common/ui'
import type { Credit, DisplayState, ProgramView, RequirementView } from '../engine/requirements/evaluate'
import { termLabel } from '../models/terms'
import { useDerived } from '../state/derived'
import { useApp } from '../state/store'
import { setCountsToward, toggleOption } from '../state/profileActions'
import { sharedLimit } from '../engine/requirements/divide'
import { UnmatchedCredit } from '../components/courses/UnmatchedCredit'
import { useData } from '../data/DataContext'
import { compareCourseIds } from '../models/courseId'
import { nominalUnits } from '../data/indexes'
import { analyzeOverlap, coursesUsed, type OverlapStatus } from '../engine/requirements/overlap'
import { AlertTriangle, Printer } from 'lucide-react'

const STATE: Record<DisplayState, { label: string; tone: Tone; icon: ReactNode }> = {
  completed: { label: 'Completed', tone: 'ok', icon: <CheckCircle2 size={14} /> },
  'in-progress': { label: 'In progress', tone: 'accent', icon: <CircleDashed size={14} /> },
  planned: { label: 'Planned', tone: 'info', icon: <CalendarClock size={14} /> },
  partial: { label: 'Partly satisfied', tone: 'warn', icon: <CircleDashed size={14} /> },
  unsatisfied: { label: 'Not started', tone: 'neutral', icon: <XCircle size={14} /> },
  'needs-verification': { label: 'Needs verification', tone: 'warn', icon: <CircleHelp size={14} /> },
  exception: { label: 'Approved exception', tone: 'ok', icon: <ShieldCheck size={14} /> },
  manual: { label: 'Manual check', tone: 'neutral', icon: <Wrench size={14} /> },
  'not-applicable': { label: 'Not applicable', tone: 'neutral', icon: <MinusCircle size={14} /> },
}

/** Placeholders and either/or choices that relate to a requirement: shown as planned, never counted. */
type SlotNotes = (programId: string, catalogYear: string, requirementId: string) => string[]

function useSlotNotes(): SlotNotes {
  const derived = useDerived()
  const profile = useApp((s) => s.profile)
  const plan = profile.plans.find((p) => p.id === profile.activePlanId) ?? profile.plans[0]
  const hits = derived.requirementHits('completed')
  return (programId, catalogYear, requirementId) => (plan?.slots ?? []).flatMap((s) => {
    const when = s.termId ? termLabel(s.termId) : 'your Might take list'
    if (s.kind === 'placeholder') {
      const r = s.requirement
      return r && r.programId === programId && r.catalogYear === catalogYear && r.requirementId === requirementId
        ? [`Placeholder in ${when}: “${s.label}”. Not counted until you choose a course.`] : []
    }
    const fits = (s.options ?? []).filter((id) => (hits.get(id) ?? []).some((h) => h.programId === programId && h.catalogYear === catalogYear && h.requirementId === requirementId))
    return fits.length ? [`Either/or in ${when}: ${fits.join(' or ')} could count here if chosen. Not counted until you pick one.`] : []
  })
}

export function Requirements() {
  const derived = useDerived()
  const views = derived.programViews()
  const slotNotes = useSlotNotes()
  return (
    <div className="page">
      <p className="print-only">CourseAtlas requirement summary, printed {new Date().toLocaleDateString()}. Unofficial planning aid: your official degree audit is the authority.</p>
      <PageHeader title="Requirements"
        actions={<Button icon={<Printer size={15} />} onClick={() => {
          document.querySelectorAll<HTMLDetailsElement>('.req-details').forEach((d) => { d.open = true })
          window.print()
        }}>Print summary</Button>}
        subtitle={<>Each program is checked three ways: completed courses only, then with this quarter's courses, then with your plan. Within a program a course counts toward one requirement, chosen to satisfy as many requirements as possible. Overlap limits between programs are checked below. <a href={href('/data')}>About the rules</a></>} />
      {views.length === 0 && (
        <Empty icon={<ListChecks size={28} />} title="No programs selected">
          Choose your majors, minors and college in <a href={href('/settings')}>Profile & Settings</a>.
        </Empty>
      )}
      <UnmatchedCredit />
      <OverlapSection />
      {views.map((v) => v.missing
        ? <div key={`${v.programId}-${v.catalogYear}`} className="callout">Rules for {v.programId} ({v.catalogYear} catalog) are not encoded yet. Choose another catalog year in Profile & Settings.</div>
        : <ProgramSection key={`${v.programId}-${v.catalogYear}`} view={v.view} hypothetical={v.hypothetical} slotNotes={slotNotes} />)}
      <p className="hint">CourseAtlas is an unofficial planning aid. Your official degree audit is the authority; check important decisions with your advisors.</p>
    </div>
  )
}

function ProgramSection({ view, hypothetical, slotNotes }: { view: ProgramView; hypothetical: boolean; slotNotes: SlotNotes }) {
  const p = view.program
  const counted = view.requirements.filter((r) => r.state !== 'not-applicable')
  const groups = [...new Set(counted.map((r) => r.requirement.group))]
  const c = view.counts
  return (
    <section className="program-section" aria-label={p.name}>
      <header className="program-header">
        <div>
          <h2>{p.name}{p.degree ? ` ${p.degree}` : ''}</h2>
          <div className="program-badges">
            <Badge>{p.type}</Badge>
            <Badge>{p.catalogYear} catalog</Badge>
            {hypothetical && <Badge tone="info">Hypothetical: not declared</Badge>}
            <Badge tone={p.coverage === 'full' ? 'ok' : 'warn'} title={p.summary}>{p.coverage === 'full' ? 'Fully encoded' : 'Partially encoded'}</Badge>
          </div>
        </div>
        <p className="program-summary" aria-label="Requirement counts">
          <strong>{c.completed + c.exception}</strong> of {counted.length} requirements completed
          {c['in-progress'] > 0 && <> · <strong>{c['in-progress']}</strong> {c['in-progress'] === 1 ? 'finishes' : 'finish'} with this quarter</>}
          {c.planned > 0 && <> · <strong>{c.planned}</strong> covered by your plan</>}
          {c['needs-verification'] > 0 && <> · {c['needs-verification']} need verification</>}
          {c.manual > 0 && <> · {c.manual} manual {c.manual === 1 ? 'check' : 'checks'}</>}
        </p>
      </header>
      <p className="hint">{p.summary} Counts are of requirements, not units or courses.{view.search === 'best-found' ? ' The allocation search stopped early, so this is the best allocation found, not a proven optimum.' : ''}</p>
      {groups.map((g) => (
        <div key={g} className="req-group">
          <h3 className="req-group-title">{g}</h3>
          <ul className="req-list">{counted.filter((r) => r.requirement.group === g).map((r) => <RequirementRow key={r.requirement.id} rv={r} view={view} slotNotes={slotNotes(p.id, p.catalogYear, r.requirement.id)} />)}</ul>
        </div>
      ))}
      {(p.notes?.length ?? 0) > 0 && <ul className="notes">{p.notes!.map((n) => <li key={n}>{n}</li>)}</ul>}
    </section>
  )
}

function RequirementRow({ rv, view, slotNotes }: { rv: RequirementView; view: ProgramView; slotNotes: string[] }) {
  const r = rv.requirement
  const planned = rv.byHorizon.planned
  const completed = rv.byHorizon.completed
  const meta = STATE[rv.state]
  const credits = [...planned.allocated, ...planned.counted]
  const remaining = rv.state === 'completed' || rv.state === 'exception' || rv.state === 'needs-verification' ? null
    : rv.state === 'manual' ? completed.remaining
    : rv.state === 'in-progress' ? 'Complete once this quarter’s courses are finished.'
    : rv.state === 'planned' ? 'Complete according to your plan.'
    : planned.remaining
  const uncertain = [...new Set([...completed.uncertain, ...planned.uncertain, ...planned.notes])]
  const sources = (r.sourceIds ?? view.program.defaults?.sourceIds ?? []).map((id) => view.program.sources[id]).filter(Boolean)
  const findable = r.rule.type !== 'manual' && !(r.rule.type === 'aggregate' && r.rule.from.any)
  return (
    <li className={`req-row state-${rv.state}`}>
      <div className="req-main">
        <Badge tone={meta.tone} icon={meta.icon}>{meta.label}</Badge>
        <div className="req-body">
          <div className="req-title">
            <span className="req-label">{r.label}</span>
            {r.rule.type === 'aggregate' && <span className="muted small"> · {planned.have}/{planned.need} {planned.measure}</span>}
            {r.rule.type === 'units' && <span className="muted small"> · {planned.have}/{planned.need} units</span>}
          </div>
          {credits.length > 0 && (
            <div className="req-credits">
              {(r.rule.type === 'aggregate' ? credits.slice(0, 16) : credits).map((cr) => <CreditChip key={cr.key} credit={cr} />)}
              {r.rule.type === 'aggregate' && credits.length > 16 && <span className="muted small">+{credits.length - 16} more</span>}
            </div>
          )}
          {planned.options.length > 0 && <div className="small muted">Using: {planned.options.join('; ')}</div>}
          {remaining && <div className="req-remaining">{remaining}</div>}
          {remaining && r.rule.type === 'sequences' && r.rule.options.length > r.rule.choose && <OptionPicker programId={view.program.id} requirementId={r.id} rule={r.rule} />}
          {uncertain.length > 0 && <ul className="notes">{uncertain.map((u) => <li key={u}>{u}</li>)}</ul>}
          {slotNotes.length > 0 && !['completed', 'exception', 'needs-verification'].includes(rv.state) && (
            <ul className="notes slot-notes" aria-label="Planned but not counted">{slotNotes.map((n) => <li key={n}>{n}</li>)}</ul>
          )}
        </div>
        {findable && (
          <a className="btn btn-ghost btn-s find-link" href={href('/explorer', { req: `${view.program.id}|${view.program.catalogYear}|${r.id}`, mine: 'not-taken' })}>
            <Search size={14} /><span>Find courses</span>
          </a>
        )}
      </div>
      <details className="disclosure req-details">
        <summary>Requirement wording{r.verification === 'needs-review' ? ' · needs review' : ''}</summary>
        <blockquote>{r.text}</blockquote>
        {r.notes?.map((n) => <p key={n} className="small">{n}</p>)}
        {r.verification === 'needs-review' && <p className="small tone-text-warn">This rule's encoding needs review against the source before you rely on it.</p>}
        {sources.map((s) => <a key={s.url} className="source-link" href={s.url} target="_blank" rel="noreferrer"><ExternalLink size={13} /> {s.title}</a>)}
      </details>
    </li>
  )
}

/** Pick which sequences you want. Once enough are picked, the others stop being suggested. */
function OptionPicker({ programId, requirementId, rule }: { programId: string; requirementId: string; rule: Extract<RequirementView['requirement']['rule'], { type: 'sequences' }> }) {
  const chosen = useApp((s) => s.profile.chosenOptions.find((c) => c.programId === programId && c.requirementId === requirementId)?.options)
  const update = useApp((s) => s.update)
  const picked = rule.options.filter((o) => chosen?.includes(o.label))
  const full = picked.length >= rule.choose
  return (
    <details className="option-picker">
      <summary>{full ? `Your choice: ${picked.map((o) => o.label).join('; ')} (change)` : `Choose which ${rule.choose === 1 ? 'one' : rule.choose} you want${picked.length ? ` (${picked.length} chosen)` : ''}`}</summary>
      {rule.options.map((o) => {
        const on = picked.includes(o)
        const sameArea = rule.distinctAreas && picked.some((p) => p !== o && p.area && p.area === o.area)
        return (
          <label key={o.label} className="check">
            <input type="checkbox" checked={on} disabled={!on && (full || Boolean(sameArea))} onChange={() => update((p) => toggleOption(p, programId, requirementId, o.label))} /> {o.label}
          </label>
        )
      })}
      <p className="hint">The others are hidden from suggestions, but still count if you finish them.</p>
    </details>
  )
}

function CreditChip({ credit }: { credit: Credit }) {
  const label = credit.basis === 'completed' ? (credit.grade ? credit.grade : 'done') : credit.basis === 'in-progress' ? 'now' : credit.termId ? termLabel(credit.termId) : 'planned'
  return (
    <button type="button" className={`credit-chip basis-${credit.basis}`} onClick={() => openCourse(credit.courseId)}
      title={credit.basis === 'completed' ? 'Completed' : credit.basis === 'in-progress' ? 'In progress this quarter' : `Planned for ${credit.termId ? termLabel(credit.termId) : 'a future quarter'}`}>
      <span className="mono">{credit.courseId}</span><span className="credit-basis">{label}</span>
    </button>
  )
}

const OVERLAP_META: Record<OverlapStatus, { label: string; tone: Tone; icon: ReactNode }> = {
  ok: { label: 'Within limit', tone: 'ok', icon: <CheckCircle2 size={14} /> },
  violation: { label: 'Conflict', tone: 'danger', icon: <AlertTriangle size={14} /> },
  pending: { label: 'Not yet met', tone: 'warn', icon: <CircleDashed size={14} /> },
  review: { label: 'Needs review', tone: 'warn', icon: <CircleHelp size={14} /> },
}

/** Which major each course counts toward, when it could count for both. */
function MajorDivision({ majors }: { majors: ProgramView[] }) {
  const { index, programs } = useData()
  const chosen = useApp((s) => s.profile.countsToward)
  const update = useApp((s) => s.update)
  if (majors.length !== 2) return null
  const [a, b] = majors
  const isUpper = (id: string) => index.byId.get(id)?.level === 'upper'
  const eligible = (v: ProgramView) => (v.undivided ?? v).byHorizon.planned.eligible.filter(isUpper)
  const usedBy = majors.map((v) => new Set(coursesUsed(v, 'planned').filter(isUpper)))
  const courses = eligible(a).filter((id) => eligible(b).includes(id)).sort(compareCourseIds)
  if (courses.length === 0) return null
  const units = (ids: Iterable<string>) => [...ids].reduce((n, id) => n + nominalUnits(index.byId.get(id)?.units ?? null).value, 0)
  const shared = courses.filter((id) => usedBy.every((u) => u.has(id)))
  const limit = sharedLimit(majors, (v) => units(usedBy[majors.indexOf(v)]), programs.policies)
  const both = `${a.program.id}+${b.program.id}`
  return (
    <details className="division">
      <summary>Choose which major each course counts toward <span className="muted">({units(shared)}{limit < Infinity ? ` of ${limit}` : ''} shared units used)</span></summary>
      {limit < Infinity && <p className="hint">Each major needs {programs.policies.doubleMajor.uniqueUpperUnits} upper-division units the other doesn't use, so you can share {limit} units for now. CourseAtlas divides the rest; change any course to match your degree audit.</p>}
      <ul>
        {courses.map((id) => {
          const now = usedBy.every((u) => u.has(id)) ? both : usedBy[0].has(id) ? a.program.id : usedBy[1].has(id) ? b.program.id : ''
          return (
            <li key={id}>
              <button type="button" className="link-button mono" onClick={() => openCourse(id)}>{id}</button>
              <span className="division-title">{index.byId.get(id)?.title}</span>
              <select className="select inline-select" aria-label={`${id} counts toward`} value={chosen[id] ? (chosen[id].length > 1 ? both : chosen[id][0]) : 'auto'}
                onChange={(e) => update((p) => setCountsToward(p, id, e.target.value === 'auto' ? null : e.target.value.split('+')))}>
                <option value="auto">Automatic: {now === both ? 'both majors' : now === a.program.id ? a.program.name : now === b.program.id ? b.program.name : 'not used'}</option>
                <option value={a.program.id}>{a.program.name} only</option>
                <option value={b.program.id}>{b.program.name} only</option>
                <option value={both}>Both majors</option>
              </select>
            </li>
          )
        })}
      </ul>
    </details>
  )
}

function OverlapSection() {
  const { index, programs } = useData()
  const derived = useDerived()
  const selected = derived.programViews().filter((v) => !v.missing).map((v) => ({ view: v.view, hypothetical: v.hypothetical }))
  const academic = selected.filter((s) => s.view.program.type === 'major' || s.view.program.type === 'minor')
  if (academic.length < 2) return null
  const report = analyzeOverlap(selected, programs.policies, index.byId, 'planned')
  const sources = programs.policies.sources
  const order: OverlapStatus[] = ['violation', 'review', 'pending', 'ok']
  return (
    <section className="program-section overlap" aria-label="Program overlap">
      <header className="program-header">
        <div><h2>Program overlap</h2><p className="hint">Checked according to your plan, with each course counted toward the majors shown here.</p></div>
      </header>
      {report.upperByProgram.length > 1 && (
        <div className="overlap-grid">
          {report.upperByProgram.map((p) => (
            <div key={p.programId} className="overlap-card"><strong>{p.name}</strong><span className="muted small">{p.courses.length} upper-division course{p.courses.length === 1 ? '' : 's'} · {p.units} units</span></div>
          ))}
        </div>
      )}
      <MajorDivision majors={selected.filter((s) => s.view.program.type === 'major' && !s.hypothetical).map((s) => s.view)} />
      <ul className="req-list">
        {[...report.checks].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status)).map((c) => {
          const meta = OVERLAP_META[c.status]
          return (
            <li key={c.id} className="req-row">
              <div className="req-main">
                <Badge tone={meta.tone} icon={meta.icon}>{meta.label}</Badge>
                <div className="req-body">
                  <span className="req-label">{c.title}</span>
                  <span className="req-remaining">{c.message}</span>
                  {c.courses.length > 0 && <div className="req-credits">{c.courses.map((id) => <button key={id} type="button" className="credit-chip" onClick={() => openCourse(id)}><span className="mono">{id}</span></button>)}</div>}
                  <div className="source-links">{c.sourceIds.map((sid) => sources[sid] ? <a key={sid} className="source-link" href={sources[sid].url} target="_blank" rel="noreferrer"><ExternalLink size={13} /> {sources[sid].title}</a> : null)}</div>
                </div>
                <span />
              </div>
            </li>
          )
        })}
        {report.checks.length === 0 && <li className="req-row muted">No overlap rules apply to these programs.</li>}
      </ul>
    </section>
  )
}
