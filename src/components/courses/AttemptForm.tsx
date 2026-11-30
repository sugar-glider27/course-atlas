import { useState } from 'react'
import { ATTEMPT_STATUSES, CREDIT_KINDS, GRADES, type Attempt } from '../../models/profile'
import { isTermId, termLabel } from '../../models/terms'
import type { AttemptInput } from '../../state/profileActions'
import { Button, Field } from '../common/ui'

export const STATUS_LABEL: Record<Attempt['status'], string> = {
  completed: 'Completed', 'in-progress': 'In progress', failed: 'Not passed (failed)', withdrawn: 'Withdrawn',
}
export const CREDIT_LABEL: Record<Attempt['credit'], string> = { ucsd: 'UC San Diego course', transfer: 'Transfer credit', exam: 'Exam credit (AP, IB, …)' }

/** Edit one academic attempt. Grades and units are optional; the term may be left blank. */
export function AttemptForm({ initial, onSubmit, onCancel, submitLabel = 'Save', courseLabel, suggestedTerms }: {
  initial: AttemptInput
  onSubmit: (value: AttemptInput) => void
  onCancel?: () => void
  submitLabel?: string
  courseLabel?: string
  suggestedTerms: string[]
}) {
  const [status, setStatus] = useState(initial.status)
  const [term, setTerm] = useState(initial.termId ?? '')
  const [grade, setGrade] = useState(initial.grade ?? '')
  const [units, setUnits] = useState(initial.units?.toString() ?? '')
  const [credit, setCredit] = useState(initial.credit)
  const [source, setSource] = useState(initial.source ?? '')
  const termValid = term === '' || isTermId(term)
  const unitsValid = units === '' || (Number(units) >= 0 && Number(units) <= 40)
  return (
    <form className="form-grid" onSubmit={(e) => {
      e.preventDefault()
      if (!termValid || !unitsValid) return
      onSubmit({
        ...initial, status, credit,
        termId: (term || null) as AttemptInput['termId'],
        grade: (grade || undefined) as AttemptInput['grade'],
        units: units === '' ? undefined : Number(units),
        source: source.trim() || undefined,
      })
    }}>
      {courseLabel && <p className="form-course mono">{courseLabel}</p>}
      <Field label="Status">
        <select className="select" value={status} onChange={(e) => setStatus(e.target.value as Attempt['status'])}>
          {ATTEMPT_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
      </Field>
      <Field label="Quarter" hint={termValid ? 'Optional. Format 2025-FA, 2026-WI, 2026-S1…' : 'Use a term like 2025-FA'}>
        <input className={termValid ? 'input' : 'input is-invalid'} list="attempt-terms" value={term} placeholder="e.g. 2025-FA"
          onChange={(e) => setTerm(e.target.value.toUpperCase().trim())} aria-invalid={!termValid} />
        <datalist id="attempt-terms">{suggestedTerms.map((t) => <option key={t} value={t}>{termLabel(t)}</option>)}</datalist>
      </Field>
      <Field label="Grade" hint="Optional. Used for minimum-grade prerequisites.">
        <select className="select" value={grade} onChange={(e) => setGrade(e.target.value)}>
          <option value="">Not recorded</option>
          {GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
        </select>
      </Field>
      <Field label="Units" hint={unitsValid ? 'Optional. Leave blank to use the catalog units.' : 'Enter 0–40'}>
        <input className={unitsValid ? 'input' : 'input is-invalid'} inputMode="decimal" value={units} onChange={(e) => setUnits(e.target.value)} aria-invalid={!unitsValid} />
      </Field>
      <Field label="Credit type">
        <select className="select" value={credit} onChange={(e) => setCredit(e.target.value as Attempt['credit'])}>
          {CREDIT_KINDS.map((c) => <option key={c} value={c}>{CREDIT_LABEL[c]}</option>)}
        </select>
      </Field>
      {credit !== 'ucsd' && (
        <Field label="Source" hint="For example “AP Calculus BC, score 5” or the transfer course name">
          <input className="input" value={source} onChange={(e) => setSource(e.target.value)} maxLength={200} />
        </Field>
      )}
      <div className="form-actions">
        {onCancel && <Button variant="ghost" onClick={onCancel}>Cancel</Button>}
        <button type="submit" className="btn btn-primary btn-m" disabled={!termValid || !unitsValid}>{submitLabel}</button>
      </div>
    </form>
  )
}
