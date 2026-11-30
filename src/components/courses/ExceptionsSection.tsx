/**
 * Personal exceptions: approved waivers, substitutions, equivalencies and petitions. Approved
 * records change eligibility and requirement results; hoped-for records are kept for planning
 * but never count as official.
 */
import { Plus, ShieldCheck, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { normalizeCourseId } from '../../models/courseId'
import { EXCEPTION_KINDS, newId, type ExceptionRecord } from '../../models/profile'
import { useData } from '../../data/DataContext'
import { useDerived } from '../../state/derived'
import { useApp } from '../../state/store'
import { Badge, Button, Field, Modal } from '../common/ui'

export const KIND_LABEL: Record<ExceptionRecord['kind'], { label: string; help: string; course: string | null; target: string | null; requirement: boolean }> = {
  'prerequisite-waiver': { label: 'Prerequisite waiver', help: 'You may enroll in a course without meeting its listed prerequisites.', course: null, target: 'Course whose prerequisites are waived', requirement: false },
  substitution: { label: 'Course substitution', help: 'A course you took counts in place of another course.', course: 'Course you took', target: 'Course it replaces', requirement: false },
  equivalency: { label: 'Course equivalency', help: 'A course (often transfer credit) is equivalent to a UC San Diego course.', course: 'Equivalent course', target: 'UC San Diego course', requirement: false },
  'elective-petition': { label: 'Elective petition', help: 'A course not on a list counts toward a specific requirement.', course: 'Course', target: null, requirement: true },
  'requirement-waiver': { label: 'Requirement waiver', help: 'A requirement is waived or satisfied another way.', course: null, target: null, requirement: true },
}

export function ExceptionsSection() {
  const profile = useApp((s) => s.profile)
  const update = useApp((s) => s.update)
  const [open, setOpen] = useState(false)
  return (
    <section className="exceptions">
      <div className="section-title-row">
        <h2 className="group-title"><ShieldCheck size={16} aria-hidden="true" /> Exceptions and petitions</h2>
        <Button icon={<Plus size={16} />} onClick={() => setOpen(true)}>Record an exception</Button>
      </div>
      <p className="hint">Approved exceptions change eligibility and requirement results. Hoped-for ones are kept for planning but never count as official.</p>
      {profile.exceptions.length === 0 ? <p className="muted">None recorded.</p> : (
        <ul className="history-list">
          {profile.exceptions.map((e) => (
            <li key={e.id} className="history-row">
              <div className="history-main" style={{ cursor: 'default' }}>
                <Badge tone={e.status === 'approved' ? 'ok' : 'warn'}>{e.status === 'approved' ? 'Approved' : 'Hoped for, not official'}</Badge>
                <span className="history-title"><strong>{KIND_LABEL[e.kind].label}</strong>{' '}
                  {[e.courseId, e.targetCourseId && `→ ${e.targetCourseId}`, e.requirementId && `(${e.requirementId.replace('/', ': ')})`].filter(Boolean).join(' ')}
                  {e.description && <span className="muted"> · {e.description}</span>}</span>
              </div>
              <span className="row-actions">
                <Button variant="ghost" size="s" aria-label={`Mark as ${e.status === 'approved' ? 'hoped for' : 'approved'}`} onClick={() => update((p) => { const x = p.exceptions.find((y) => y.id === e.id); if (x) x.status = x.status === 'approved' ? 'hoped' : 'approved' })}>
                  {e.status === 'approved' ? 'Mark hoped' : 'Mark approved'}
                </Button>
                <Button variant="ghost" size="s" icon={<Trash2 size={15} />} aria-label="Remove exception"
                  onClick={() => { if (window.confirm('Remove this exception record?')) update((p) => { p.exceptions = p.exceptions.filter((y) => y.id !== e.id) }) }} />
              </span>
            </li>
          ))}
        </ul>
      )}
      <ExceptionDialog open={open} onClose={() => setOpen(false)} />
    </section>
  )
}

function ExceptionDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { index } = useData()
  const derived = useDerived()
  const update = useApp((s) => s.update)
  const [kind, setKind] = useState<ExceptionRecord['kind']>('prerequisite-waiver')
  const [status, setStatus] = useState<ExceptionRecord['status']>('approved')
  const [course, setCourse] = useState('')
  const [target, setTarget] = useState('')
  const [requirement, setRequirement] = useState('')
  const [description, setDescription] = useState('')
  const meta = KIND_LABEL[kind]
  const courseId = normalizeCourseId(course)
  const targetId = normalizeCourseId(target)
  const requirements = derived.programViews().filter((v) => !v.missing)
    .flatMap((v) => v.view.program.requirements.filter((r) => r.rule.type !== 'aggregate').map((r) => ({ value: `${v.programId}/${r.id}`, label: `${v.view.program.name}: ${r.label}` })))
  const problems = [
    meta.course && !courseId ? `Enter a course code for “${meta.course}”.` : null,
    meta.target && !targetId ? `Enter a course code for “${meta.target}”.` : null,
    meta.requirement && !requirement ? 'Choose the requirement.' : null,
  ].filter(Boolean) as string[]
  const unknown = [courseId, targetId].filter((id) => id && !index.byId.has(id))
  const close = () => { setCourse(''); setTarget(''); setRequirement(''); setDescription(''); onClose() }
  return (
    <Modal open={open} onClose={close} title="Record an exception" wide
      footer={<><Button variant="ghost" onClick={close}>Cancel</Button>
        <Button variant="primary" disabled={problems.length > 0} onClick={() => {
          update((p) => void p.exceptions.push({
            id: newId('exc'), kind, status, description: description.trim(), recordedAt: new Date().toISOString(),
            ...(meta.course && courseId ? { courseId } : {}), ...(meta.target && targetId ? { targetCourseId: targetId } : {}),
            ...(meta.requirement ? { requirementId: requirement } : {}),
          }))
          close()
        }}>Save</Button></>}>
      <div className="form-grid two">
        <Field label="Kind" hint={meta.help}>
          <select className="select" value={kind} onChange={(e) => setKind(e.target.value as ExceptionRecord['kind'])}>
            {EXCEPTION_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k].label}</option>)}
          </select>
        </Field>
        <Field label="Status" hint="Only approved exceptions count.">
          <select className="select" value={status} onChange={(e) => setStatus(e.target.value as ExceptionRecord['status'])}>
            <option value="approved">Approved (official)</option><option value="hoped">Hoped for (not official)</option>
          </select>
        </Field>
        {meta.course && <Field label={meta.course}><input className="input mono" value={course} onChange={(e) => setCourse(e.target.value)} placeholder="e.g. MATH 20C" /></Field>}
        {meta.target && <Field label={meta.target}><input className="input mono" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="e.g. MATH 31BH" /></Field>}
        {meta.requirement && (
          <Field label="Requirement" hint="From your selected programs.">
            <select className="select" value={requirement} onChange={(e) => setRequirement(e.target.value)}>
              <option value="">Choose…</option>
              {requirements.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </Field>
        )}
        <Field label="Notes" hint="For example who approved it and when. Stored only in this browser.">
          <input className="input" value={description} maxLength={2000} onChange={(e) => setDescription(e.target.value)} />
        </Field>
      </div>
      {unknown.length > 0 && <p className="small tone-text-warn">{unknown.join(', ')} {unknown.length === 1 ? 'is' : 'are'} not in the published dataset. The record is kept, but it may not match anything.</p>}
      {problems.length > 0 && <p className="small muted">{problems.join(' ')}</p>}
    </Modal>
  )
}
