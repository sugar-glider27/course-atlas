import { ClipboardList, FileUp, GraduationCap, Pencil, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { openCourse } from '../app/router'
import { AttemptForm, CREDIT_LABEL, STATUS_LABEL } from '../components/courses/AttemptForm'
import { HistoryBadge } from '../components/courses/badges'
import { Badge, Button, DeptMark, Empty, Field, Modal, PageHeader } from '../components/common/ui'
import { useData } from '../data/DataContext'
import { unitsLabel } from '../data/indexes'
import { attemptUnits, computeUnitTotals } from '../engine/units'
import type { Attempt } from '../models/profile'
import { compareTerms, termLabel, termRange } from '../models/terms'
import { addAttempt, countAsCourse, removeAttempt, updateAttempt, type AttemptInput } from '../state/profileActions'
import { useApp } from '../state/store'
import { parseCourseList, parseHistoryCsv, type CsvRowResult } from '../storage/historyCsv'
import { UnmatchedCredit } from '../components/courses/UnmatchedCredit'
import { normalizeCourseId } from '../models/courseId'
import { ExceptionsSection } from '../components/courses/ExceptionsSection'

export function MyCourses() {
  const { index } = useData()
  const profile = useApp((s) => s.profile)
  const update = useApp((s) => s.update)
  const [dialog, setDialog] = useState<null | 'bulk' | 'csv' | 'custom' | { add: string } | { edit: Attempt }>(null)
  const totals = useMemo(() => computeUnitTotals(profile, index.byId), [profile, index])
  const suggestedTerms = termRange(profile.entryTerm ?? '2022-FA', profile.currentTerm).reverse()

  const groups = useMemo(() => {
    const byTerm = new Map<string, Attempt[]>()
    for (const a of profile.attempts) {
      const key = a.termId ?? 'none'
      byTerm.set(key, [...(byTerm.get(key) ?? []), a])
    }
    return [...byTerm.entries()].sort(([a], [b]) => (a === 'none' ? 1 : b === 'none' ? -1 : compareTerms(b, a)))
  }, [profile.attempts])

  return (
    <div className="page">
      <PageHeader title="My Courses"
        subtitle="Your academic history: completed, in-progress, failed and withdrawn courses, plus transfer and exam credit. It is stored only in this browser."
        actions={<>
          <Button icon={<ClipboardList size={16} />} onClick={() => setDialog('bulk')}>Paste a list</Button>
          <Button icon={<FileUp size={16} />} onClick={() => setDialog('csv')}>Import CSV</Button>
          <Button icon={<Plus size={16} />} onClick={() => setDialog('custom')}>Custom or exam credit</Button>
        </>} />

      <UnmatchedCredit />
      <QuickAdd onPick={(id) => setDialog({ add: id })} />

      <section className="stat-row" aria-label="Unit totals">
        <Stat label="Units earned" value={totals.earned} partial={totals.partial} />
        <Stat label="In progress" value={totals.inProgress} partial={totals.partial} />
        <Stat label="Units attempted" value={totals.attempted} hint="Includes failed and withdrawn attempts" />
        {(totals.exam > 0 || totals.transfer > 0) && <Stat label="Exam and transfer" value={totals.exam + totals.transfer} />}
      </section>
      {totals.notes.length > 0 && <ul className="notes">{[...new Set(totals.notes)].map((n) => <li key={n}>{n}</li>)}</ul>}

      {profile.attempts.length === 0 ? (
        <Empty icon={<GraduationCap size={28} />} title="No courses recorded yet">
          Search above, paste a list of course codes, or import a CSV. Nothing leaves this browser.
        </Empty>
      ) : groups.map(([term, attempts]) => (
        <section key={term} className="history-group">
          <h2 className="group-title">{term === 'none' ? 'No quarter recorded' : termLabel(term)}
            {term === profile.currentTerm && <Badge tone="accent">Current quarter</Badge>}</h2>
          <ul className="history-list">
            {attempts.map((a) => {
              const course = a.courseId ? index.byId.get(a.courseId) : undefined
              const u = attemptUnits(a, course)
              return (
                <li key={a.id} className="history-row">
                  {a.courseId ? (
                    <button type="button" className="history-main" onClick={() => openCourse(a.courseId!)}>
                      <DeptMark department={a.courseId.split(' ')[0]} />
                      <span className="mono course-code">{a.courseId}</span>
                      <span className="history-title">{course?.title ?? <span className="muted">Not in the published dataset</span>}</span>
                    </button>
                  ) : (
                    <div className="history-main">
                      <DeptMark department="OTHER" />
                      <span className="course-code">{a.custom?.code ?? 'Custom course'}</span>
                      <span className="history-title">{a.custom?.title}{a.source ? <span className="muted"> · {a.source}</span> : null}</span>
                    </div>
                  )}
                  <span className="history-units">{a.units ?? (course && !a.custom ? unitsLabel(course.units) : u.value)} u</span>
                  <HistoryBadge status={a.status} />
                  <span className="history-grade">{a.grade ?? <span className="muted">—</span>}</span>
                  {a.credit !== 'ucsd' && <Badge>{CREDIT_LABEL[a.credit]}</Badge>}
                  <span className="row-actions">
                    <Button variant="ghost" size="s" icon={<Pencil size={15} />} aria-label={`Edit ${a.courseId ?? a.custom?.code}`} onClick={() => setDialog({ edit: a })} />
                    <Button variant="ghost" size="s" icon={<Trash2 size={15} />} aria-label={`Remove ${a.courseId ?? a.custom?.code}`}
                      onClick={() => { if (window.confirm(`Remove ${a.courseId ?? a.custom?.code} (${STATUS_LABEL[a.status].toLowerCase()}) from your history?`)) update((p) => removeAttempt(p, a.id)) }} />
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
      ))}

      <ExceptionsSection />

      <Modal open={dialog !== null && typeof dialog === 'object' && 'add' in dialog} onClose={() => setDialog(null)} title="Record a course">
        {dialog && typeof dialog === 'object' && 'add' in dialog && (
          <AttemptForm courseLabel={`${dialog.add} · ${index.byId.get(dialog.add)?.title ?? ''}`} suggestedTerms={suggestedTerms} submitLabel="Add"
            initial={{ courseId: dialog.add, termId: null, status: 'completed', credit: 'ucsd' }} onCancel={() => setDialog(null)}
            onSubmit={(v) => { update((p) => void addAttempt(p, v)); setDialog(null) }} />
        )}
      </Modal>
      <Modal open={dialog !== null && typeof dialog === 'object' && 'edit' in dialog} onClose={() => setDialog(null)} title="Edit course record">
        {dialog && typeof dialog === 'object' && 'edit' in dialog && (
          <AttemptForm courseLabel={dialog.edit.courseId ?? dialog.edit.custom?.code} suggestedTerms={suggestedTerms} initial={stripId(dialog.edit)}
            onCancel={() => setDialog(null)} onSubmit={(v) => { const id = dialog.edit.id; update((p) => updateAttempt(p, id, v)); setDialog(null) }} />
        )}
      </Modal>
      <BulkDialog open={dialog === 'bulk'} onClose={() => setDialog(null)} suggestedTerms={suggestedTerms} />
      <CsvDialog open={dialog === 'csv'} onClose={() => setDialog(null)} />
      <CustomDialog open={dialog === 'custom'} onClose={() => setDialog(null)} suggestedTerms={suggestedTerms} />
    </div>
  )
}

function stripId(a: Attempt): AttemptInput {
  const { id: _id, ...rest } = a
  return rest
}

function Stat({ label, value, partial, hint }: { label: string; value: number; partial?: boolean; hint?: string }) {
  return (
    <div className="stat" title={hint}>
      <span className="stat-value">{value}{partial ? '+' : ''}</span>
      <span className="stat-label">{label}{partial ? ' (at least)' : ''}</span>
    </div>
  )
}

function QuickAdd({ onPick }: { onPick: (courseId: string) => void }) {
  const { index } = useData()
  const [q, setQ] = useState('')
  const results = q.trim().length >= 2 ? index.searchAll(q).slice(0, 8) : []
  return (
    <div className="quick-add">
      <input className="input" type="search" placeholder="Add a course: type a code or title, e.g. MATH 180A" value={q}
        onChange={(e) => setQ(e.target.value)} aria-label="Find a course to add" autoComplete="off"
        onKeyDown={(e) => { if (e.key === 'Enter' && results[0]) { onPick(results[0].id); setQ('') } }} />
      {results.length > 0 && (
        <ul className="typeahead" role="listbox">
          {results.map((c) => (
            <li key={c.id}>
              <button type="button" role="option" aria-selected={false} onClick={() => { onPick(c.id); setQ('') }}>
                <span className="mono">{c.id}</span> <span className="muted">{c.title}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function BulkDialog({ open, onClose, suggestedTerms }: { open: boolean; onClose: () => void; suggestedTerms: string[] }) {
  const { index } = useData()
  const update = useApp((s) => s.update)
  const [text, setText] = useState('')
  const [status, setStatus] = useState<Attempt['status']>('completed')
  const [term, setTerm] = useState('')
  const parsed = parseCourseList(text)
  const found = parsed.codes.filter((c) => index.byId.has(c))
  const missing = parsed.codes.filter((c) => !index.byId.has(c))
  const close = () => { setText(''); onClose() }
  return (
    <Modal open={open} onClose={close} title="Paste a list of courses" wide
      footer={<>
        <Button variant="ghost" onClick={close}>Cancel</Button>
        <Button variant="primary" disabled={found.length === 0} onClick={() => {
          update((p) => { for (const id of found) {
            // A course already recorded without a quarter gets this one instead of being added twice.
            const existing = term ? p.attempts.find((a) => a.courseId === id && !a.termId && a.status === status) : undefined
            if (existing) existing.termId = term as Attempt['termId']
            else addAttempt(p, { courseId: id, termId: (term || null) as Attempt['termId'], status, credit: 'ucsd' })
          } })
          close()
        }}>Add {found.length} {found.length === 1 ? 'course' : 'courses'}</Button>
      </>}>
      <div className="two-col">
        <Field label="Course codes" hint="One per line, or separated by commas. Formats like MATH-140A and math140a work too.">
          <textarea className="textarea mono" rows={9} value={text} onChange={(e) => setText(e.target.value)} placeholder={'MATH 140A\nMATH 140B\nDSC 100\nCSE 12'} />
        </Field>
        <div>
          <Field label="Status for all"><select className="select" value={status} onChange={(e) => setStatus(e.target.value as Attempt['status'])}>
            {(['completed', 'in-progress'] as const).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select></Field>
          <Field label="Quarter for all" hint="Optional. You can edit each course later.">
            <select className="select" value={term} onChange={(e) => setTerm(e.target.value)}>
              <option value="">Not recorded</option>{suggestedTerms.map((t) => <option key={t} value={t}>{termLabel(t)}</option>)}
            </select>
          </Field>
          <div className="review-box" aria-live="polite">
            {found.length > 0 && <p><strong>{found.length} recognized:</strong> {found.map((id) => <span key={id} className="mono chip">{id}</span>)}</p>}
            {missing.length > 0 && <p className="tone-text-warn"><strong>Not in the dataset ({missing.length}):</strong> {missing.join(', ')}. Add these as custom courses if needed.</p>}
            {parsed.invalid.length > 0 && <p className="tone-text-warn"><strong>Not course codes:</strong> {parsed.invalid.join(', ')}</p>}
          </div>
        </div>
      </div>
    </Modal>
  )
}

function CsvDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { index } = useData()
  const update = useApp((s) => s.update)
  const [result, setResult] = useState<{ rows: CsvRowResult[]; headerError?: string; name: string } | null>(null)
  const valid = result?.rows.filter((r) => r.attempt && !r.unknownCourse) ?? []
  const close = () => { setResult(null); onClose() }
  return (
    <Modal open={open} onClose={close} title="Import academic history from CSV" wide
      footer={<>
        <Button variant="ghost" onClick={close}>Cancel</Button>
        <Button variant="primary" disabled={valid.length === 0} onClick={() => {
          update((p) => { for (const r of valid) addAttempt(p, r.attempt!) })
          close()
        }}>Import {valid.length} valid {valid.length === 1 ? 'row' : 'rows'}</Button>
      </>}>
      <p>Use a header row with <code>course_code,term,status,units,grade</code>. Status is <code>completed</code>, <code>in_progress</code>, <code>failed</code> or <code>withdrawn</code>; term, units and grade may be blank.</p>
      <pre className="code-sample">{'course_code,term,status,units,grade\nMATH 140A,2025-FA,completed,4,A\nDSC 100,2026-S1,completed,4,A-\nMATH 173A,2026-FA,in_progress,4,'}</pre>
      <input type="file" accept=".csv,text/csv" aria-label="Choose a CSV file" onChange={async (e) => {
        const file = e.target.files?.[0]
        if (!file) return
        if (file.size > 1_000_000) { setResult({ rows: [], headerError: 'That file is larger than 1 MB, which is too large for a course history.', name: file.name }); return }
        setResult({ ...parseHistoryCsv(await file.text(), (id) => index.byId.has(id)), name: file.name })
      }} />
      {result?.headerError && <p className="tone-text-danger" role="alert">{result.headerError}</p>}
      {result && !result.headerError && (
        <table className="mini-table preview-table">
          <thead><tr><th>Line</th><th>Course</th><th>Result</th></tr></thead>
          <tbody>{result.rows.map((r) => (
            <tr key={r.line}>
              <td>{r.line}</td>
              <td className="mono">{r.attempt?.courseId ?? r.raw}</td>
              <td>{r.error ? <span className="tone-text-danger">{r.error}</span>
                : r.unknownCourse ? <span className="tone-text-warn">Not in the dataset, so it will be skipped. Add it as a custom course.</span>
                : <span>{STATUS_LABEL[r.attempt!.status]}{r.attempt!.termId ? `, ${termLabel(r.attempt!.termId)}` : ''}{r.attempt!.grade ? ` · ${r.attempt!.grade}` : ''}</span>}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
    </Modal>
  )
}

function CustomDialog({ open, onClose, suggestedTerms }: { open: boolean; onClose: () => void; suggestedTerms: string[] }) {
  const { index } = useData()
  const update = useApp((s) => s.update)
  const [code, setCode] = useState('')
  const [title, setTitle] = useState('')
  const [units, setUnits] = useState('4')
  const [countsAs, setCountsAs] = useState<string | null>(null)
  // Suggest the UCSD course when the code matches one; the student can clear or change it.
  const typed = countsAs ?? normalizeCourseId(code) ?? ''
  const match = normalizeCourseId(typed)
  const courseId = match && index.byId.has(match) ? match : null
  const close = () => { setCountsAs(null); setCode(''); setTitle(''); setUnits('4'); onClose() }
  const ok = code.trim() !== '' && (courseId !== null || countsAs === null || countsAs.trim() === '') && Number(units) >= 0 && Number(units) <= 40
  return (
    <Modal open={open} onClose={close} title="Add custom, transfer or exam credit">
      <p className="hint">Use this for AP or IB credit, transfer courses, or a UCSD course missing from the dataset. To count toward requirements, it needs the UC San Diego course it gives credit for.</p>
      <div className="form-grid">
        <Field label="Name or code"><input className="input" value={code} onChange={(e) => setCode(e.target.value)} maxLength={40} placeholder="AP Calculus BC" /></Field>
        <Field label="Description"><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="Score 5" /></Field>
        <Field label="Units"><input className="input" inputMode="decimal" value={units} onChange={(e) => setUnits(e.target.value)} /></Field>
        <Field label="Counts as (UCSD course)" hint={courseId ? `Counts toward requirements as ${courseId}.` : typed.trim() && countsAs !== null ? 'Not a UC San Diego course code in the dataset.' : 'Leave blank if it only counts toward units.'}>
          <input className="input" value={courseId && countsAs === null ? courseId : countsAs ?? ''} onChange={(e) => setCountsAs(e.target.value)} placeholder="MATH 20A" /></Field>
      </div>
      {ok && (
        <AttemptForm suggestedTerms={suggestedTerms} submitLabel="Add credit" initial={{ courseId: null, termId: null, status: 'completed', credit: 'exam' }}
          onCancel={close} onSubmit={(v) => {
            update((p) => {
              const id = addAttempt(p, { ...v, custom: { code: code.trim(), title: title.trim(), units: Number(units) } })
              if (courseId) countAsCourse(p, id, courseId)
            })
            close()
          }} />
      )}
    </Modal>
  )
}
