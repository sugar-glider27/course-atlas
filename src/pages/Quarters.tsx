/** Courses by quarter: one row per academic year, with Fall, Winter, Spring and Summer columns. */
import { CalendarRange } from 'lucide-react'
import { useMemo, useState } from 'react'
import { href, openCourse } from '../app/router'
import { Button, cx, Empty, PageHeader } from '../components/common/ui'
import { useData } from '../data/DataContext'
import { COLUMNS, quarterTable, type Column, type QuarterEntry } from '../engine/quarters'
import type { Attempt } from '../models/profile'
import { termLabel, termRange } from '../models/terms'
import { updateAttempt } from '../state/profileActions'
import { useApp } from '../state/store'

const NOTE: Partial<Record<QuarterEntry['state'], string>> = { 'in-progress': 'now', planned: 'planned', failed: 'not passed', withdrawn: 'withdrawn' }
const total = (t: { units: number; partial: boolean }) => `${t.units}${t.partial ? '+' : ''}`

export function Quarters() {
  const { index } = useData()
  const profile = useApp((s) => s.profile)
  const plan = profile.plans.find((p) => p.id === profile.activePlanId) ?? profile.plans[0]
  const [showPlan, setShowPlan] = useState(true)
  const table = useMemo(() => quarterTable(profile, showPlan ? plan : undefined, index.byId), [profile, plan, showPlan, index])

  return (
    <div className="page planner-page">
      <PageHeader title="Quarters" subtitle="Your courses by quarter, one academic year per row."
        actions={<label className="check"><input type="checkbox" checked={showPlan} onChange={(e) => setShowPlan(e.target.checked)} /> Include planned courses (<em>in italics</em>)</label>} />
      {table.years.length === 0 && table.unassigned.length === 0 && (
        <Empty icon={<CalendarRange size={28} />} title="No courses yet">Add them in <a href={href('/courses')}>My Courses</a>.</Empty>
      )}
      {table.years.length > 0 && (
        <div className="quarter-table-wrap">
          <table className="quarter-table">
            {table.years.map((y) => (
              <tbody key={y.year}>
                <tr>{COLUMNS.map((c) => <th key={c} scope="col" className={`season-${c.toLowerCase()}`}>{c} {c === 'Fall' ? y.year : y.year + 1}</th>)}</tr>
                <tr>{COLUMNS.map((c) => <Cell key={c} column={c} entries={y.cells[c].entries} units={total(y.cells[c])} />)}</tr>
                <tr className="quarter-table-total"><td colSpan={COLUMNS.length}>{y.year}–{String(y.year + 1).slice(2)} total: <strong>{total(y)}</strong> units</td></tr>
              </tbody>
            ))}
          </table>
        </div>
      )}
      {table.unassigned.length > 0 && <Unassigned attempts={table.unassigned} />}
    </div>
  )
}

function Cell({ entries, units }: { column: Column; entries: QuarterEntry[]; units: string }) {
  return (
    <td>
      <ul>
        {entries.map((e) => (
          <li key={e.key} className={cx(`is-${e.state}`)}>
            {e.courseId ? <button type="button" className="link-button mono" onClick={() => openCourse(e.courseId!)}>{e.code}</button> : <span>{e.code}</span>}
            <span className="quarter-table-units">{e.units}{e.exactUnits ? '' : '+'}</span>
            <span className="quarter-table-title" title={e.title}>{e.title}</span>
            {NOTE[e.state] && <span className={e.state === 'planned' ? 'sr-only' : 'quarter-table-note'}>{NOTE[e.state]}</span>}
          </li>
        ))}
      </ul>
      {entries.length > 0 && <div className="quarter-table-sum" aria-label={`${units} units`}>{units}</div>}
    </td>
  )
}

/** Courses without a quarter: pick several, then set their quarter together. */
function Unassigned({ attempts }: { attempts: Attempt[] }) {
  const profile = useApp((s) => s.profile)
  const update = useApp((s) => s.update)
  const [picked, setPicked] = useState<string[]>([])
  const [term, setTerm] = useState('')
  const terms = termRange(profile.entryTerm ?? '2022-FA', profile.currentTerm, { includeSummer: true })
  const chosen = picked.filter((id) => attempts.some((a) => a.id === id))
  return (
    <section className="panel" aria-label="No quarter recorded">
      <h2 className="panel-title">No quarter recorded</h2>
      <p className="hint">Click the courses you took together, then choose their quarter. Transfer and exam credit can stay here.</p>
      <div className="chip-row">
        {attempts.map((a) => (
          <button key={a.id} type="button" className={cx('pick-chip mono', chosen.includes(a.id) && 'is-picked')} aria-pressed={chosen.includes(a.id)}
            onClick={() => setPicked(chosen.includes(a.id) ? chosen.filter((x) => x !== a.id) : [...chosen, a.id])}>
            {a.courseId ?? a.custom?.code}{a.credit !== 'ucsd' && <span className="muted small"> {a.credit}</span>}</button>
        ))}
      </div>
      <div className="button-row">
        <select className="select inline-select" aria-label="Quarter" value={term} onChange={(e) => setTerm(e.target.value)}>
          <option value="">Choose a quarter…</option>{terms.map((t) => <option key={t} value={t}>{termLabel(t)}</option>)}
        </select>
        <Button size="s" variant="primary" disabled={!term || chosen.length === 0} onClick={() => {
          update((p) => { for (const id of chosen) updateAttempt(p, id, { termId: term as Attempt['termId'] }) })
          setPicked([])
        }}>Set quarter for {chosen.length} {chosen.length === 1 ? 'course' : 'courses'}</Button>
      </div>
    </section>
  )
}
