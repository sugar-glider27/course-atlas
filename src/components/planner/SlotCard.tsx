/**
 * Plan slots that are not (yet) a specific course: placeholders ("upper-division MATH elective") and
 * either/or choices ("MATH 189 or CSE 21"). They count toward a quarter's units but never toward a
 * requirement. Each option of a choice shows its own checks and the requirements it could satisfy.
 */
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { CircleAlert, CircleDashed, CircleHelp, GripVertical, MoreHorizontal, Split, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { href, openCourse } from '../../app/router'
import { unitsLabel } from '../../data/indexes'
import { useData } from '../../data/DataContext'
import { slotUnits, type PlanIssue } from '../../engine/planning/validate'
import type { RequirementHit } from '../../engine/requirements/hits'
import type { PlanSlot } from '../../models/profile'
import type { SlotInput } from '../../engine/planning/plan'
import { Button, cx, DeptMark, Field, Modal } from '../common/ui'
import { AddToQuarter } from './QuarterColumn'

export interface RequirementOption { value: string; label: string }
export const requirementKey = (r: NonNullable<PlanSlot['requirement']>) => `${r.programId}|${r.catalogYear}|${r.requirementId}`

export interface SlotCardProps {
  slot: PlanSlot
  container: string
  issues: PlanIssue[]
  hits: Map<string, RequirementHit[]>
  /** Label of the linked requirement, e.g. "Data Science: Electives". */
  requirementLabel?: string
  listed: (courseId: string) => boolean | null
  moveTargets: { value: string; label: string }[]
  onMove: (target: string) => void
  onRemove: () => void
  onEdit: () => void
  /** Replace the slot with a course in the same quarter. Returns a problem message, or null when done. */
  onFill: (courseId: string) => string | null
  overlay?: boolean
}

function optionFlag(list: PlanIssue[]): { text: string; tone: 'warn' | 'muted' } | null {
  const w = list.find((i) => i.severity === 'warning')
  if (w) return { text: /already/.test(w.message) ? (/elsewhere/.test(w.message) ? 'Already in this plan' : 'Already taken') : /prerequisites/.test(w.message) ? 'Prerequisites not met' : 'Check', tone: 'warn' }
  if (list.some((i) => /verification/.test(i.message))) return { text: 'Verify prerequisites', tone: 'warn' }
  return null
}

export function SlotCard(props: SlotCardProps) {
  const { slot, container, issues, hits, overlay } = props
  const { index } = useData()
  const sortable = useSortable({ id: slot.id, data: { container, type: 'card', kind: 'slot' }, disabled: overlay })
  const [menu, setMenu] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const units = slotUnits(slot, index.byId)
  const style = overlay ? undefined : { transform: CSS.Translate.toString(sortable.transform), transition: sortable.transition }
  const name = slot.kind === 'choice' ? (slot.label || (slot.options ?? []).join(' or ')) : slot.label
  const fill = (id: string) => { const p = props.onFill(id); setProblem(p); return p }

  return (
    <li ref={overlay ? undefined : sortable.setNodeRef} style={style}
      className={cx('plan-card slot-card', `is-${slot.kind}`, sortable.isDragging && 'is-dragging', overlay && 'is-overlay')}>
      <button type="button" className="drag-handle" aria-label={`Drag ${name}. Use space to pick up, arrows to move, space to drop.`} {...sortable.attributes} {...sortable.listeners}>
        <GripVertical size={14} />
      </button>
      <div className="plan-card-body">
        <div className="plan-card-head">
          {slot.kind === 'placeholder' ? <CircleDashed size={13} aria-hidden="true" className="muted" /> : <Split size={13} aria-hidden="true" className="muted" />}
          <span className="slot-kind">{slot.kind === 'placeholder' ? 'Placeholder' : 'Either/or'}</span>
          <span className="plan-units">{units.value}{units.exact ? '' : '+'}u</span>
        </div>

        {slot.kind === 'placeholder' ? (
          <>
            <div className="plan-title">{slot.label}</div>
            {props.requirementLabel && <div className="slot-req" title="Shown on the requirement, but not counted until you choose a course.">For {props.requirementLabel} · not counted</div>}
            <div className="slot-actions">
              <button type="button" className="link-button small" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>Choose a course</button>
              {slot.requirement && <a className="small" href={href('/explorer', { req: requirementKey(slot.requirement), mine: 'not-taken', ...(slot.termId ? { term: slot.termId } : {}) })}>Find courses</a>}
            </div>
          </>
        ) : (
          <>
            {slot.label && <div className="plan-title">{slot.label}</div>}
            <ul className="slot-options">
              {(slot.options ?? []).map((id) => {
                const course = index.byId.get(id)
                const mine = issues.filter((i) => i.courseId === id)
                const flag = optionFlag(mine)
                const listed = props.listed(id)
                const could = (hits.get(id) ?? []).filter((h) => !h.aggregate)
                return (
                  <li key={id} title={mine.map((i) => i.message).join('\n') || undefined}>
                    <div className="slot-option-head">
                      <DeptMark department={id.split(' ')[0]} />
                      <button type="button" className="link-button mono plan-code" onClick={() => openCourse(id)}>{id}</button>
                      <span className="plan-units">{course ? unitsLabel(course.units) : '?'}u</span>
                      {!overlay && <button type="button" className="link-button small slot-pick" onClick={() => fill(id)} aria-label={`Pick ${id} for this quarter`}>Pick</button>}
                    </div>
                    <div className="slot-option-title">{course?.title ?? 'Not in the catalog'}</div>
                    {could.length > 0 && <div className="slot-req" title={could.map((h) => `${h.programName}: ${h.label}`).join('\n')}>Could count: {could[0].programName.split(' ')[0]}: {could[0].label}{could.length > 1 ? ` +${could.length - 1}` : ''}</div>}
                    <div className="plan-flags">
                      {flag && <span className={cx('flag', flag.tone === 'warn' ? 'tone-text-warn' : 'muted')}>{flag.text === 'Verify prerequisites' ? <CircleHelp size={12} aria-hidden="true" /> : <CircleAlert size={12} aria-hidden="true" />}{flag.text}</span>}
                      {listed === true && <span className="flag muted">Tentatively listed</span>}
                      {listed === false && <span className="flag muted">No listing published</span>}
                    </div>
                    {mine.length > 0 && <span className="sr-only">{mine.map((i) => i.message).join(' ')}</span>}
                  </li>
                )
              })}
            </ul>
          </>
        )}
        {choosing && !overlay && <AddToQuarter label={`Choose a course for ${slot.label}`} onAdd={fill} />}
        {problem && !choosing && <p className="small tone-text-danger" role="alert">{problem}</p>}
      </div>
      <div className="plan-card-actions">
        <button type="button" className="icon-button" aria-label={`More actions for ${name}`} aria-expanded={menu} onClick={() => setMenu(!menu)}><MoreHorizontal size={15} /></button>
      </div>
      {menu && !overlay && (
        <div className="card-menu" role="menu" onKeyDown={(e) => { if (e.key === 'Escape') setMenu(false) }}>
          <label className="field-label" htmlFor={`move-${slot.id}`}>Move to</label>
          <select id={`move-${slot.id}`} className="select" value={container} autoFocus onChange={(e) => { props.onMove(e.target.value); setMenu(false) }}>
            {props.moveTargets.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
          <button type="button" role="menuitem" className="menu-item" onClick={() => { props.onEdit(); setMenu(false) }}>Edit</button>
          <button type="button" role="menuitem" className="menu-item danger" onClick={() => { props.onRemove(); setMenu(false) }}><X size={13} /> Remove from plan</button>
        </div>
      )}
    </li>
  )
}

/** Create or edit a placeholder or an either/or choice. */
export function SlotDialog({ open, kind, initial, termLabelText, requirements, onClose, onSave }: {
  open: boolean
  kind: PlanSlot['kind']
  initial?: PlanSlot
  termLabelText: string
  requirements: RequirementOption[]
  onClose: () => void
  onSave: (input: Omit<SlotInput, 'termId'>) => void
}) {
  const { index } = useData()
  const [label, setLabel] = useState('')
  const [units, setUnits] = useState('4')
  const [req, setReq] = useState('')
  const [options, setOptions] = useState<string[]>([])
  const [note, setNote] = useState('')
  useEffect(() => {
    if (!open) return
    setLabel(initial?.label ?? '')
    setUnits(String(initial?.units ?? 4))
    setReq(initial?.requirement ? requirementKey(initial.requirement) : '')
    setOptions(initial?.options ?? [])
    setNote(initial?.note ?? '')
  }, [open, initial])

  const unitsNumber = Number(units)
  const valid = kind === 'placeholder'
    ? label.trim().length > 0 && label.trim().length <= 80 && Number.isFinite(unitsNumber) && unitsNumber >= 0 && unitsNumber <= 12
    : options.length >= 2 && options.length <= 6 && label.trim().length <= 80
  const save = () => {
    if (!valid) return
    const [programId, catalogYear, requirementId] = req ? req.split('|') : []
    onSave({
      kind, label: label.trim(),
      ...(kind === 'placeholder' ? { units: unitsNumber, ...(req ? { requirement: { programId, catalogYear, requirementId } } : {}) } : { options }),
      ...(note.trim() ? { note: note.trim() } : {}),
    })
  }
  const title = `${initial ? 'Edit' : 'Add'} ${kind === 'placeholder' ? 'a placeholder' : 'an either/or choice'} · ${termLabelText}`

  return (
    <Modal open={open} onClose={onClose} title={title}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!valid} onClick={save}>Save</Button></>}>
      <div className="form-stack">
        {kind === 'placeholder' ? (
          <>
            <Field label="Label" hint="What the course is for, e.g. “Seventh Alternatives: Arts” or “Upper-division MATH elective”.">
              <input className="input" value={label} maxLength={80} autoFocus onChange={(e) => setLabel(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') save() }} />
            </Field>
            <Field label="Units">
              <input className="input narrow" type="number" min={0} max={12} step={1} value={units} onChange={(e) => setUnits(e.target.value)} />
            </Field>
            <Field label="Requirement (optional)" hint="Shown on that requirement as planned, but not counted until you choose a course.">
              <select className="select" value={req} onChange={(e) => setReq(e.target.value)}>
                <option value="">None</option>
                {requirements.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
            </Field>
          </>
        ) : (
          <>
            <div className="field" role="group" aria-labelledby="slot-options-label">
              <span className="field-label" id="slot-options-label">Courses</span>
              <ul className="slot-option-list">
                {options.map((id) => (
                  <li key={id}><span className="mono">{id}</span> <span className="muted small">{index.byId.get(id)?.title ?? ''}</span>
                    <button type="button" className="icon-button" aria-label={`Remove ${id}`} onClick={() => setOptions(options.filter((o) => o !== id))}><X size={13} /></button></li>
                ))}
              </ul>
              {options.length < 6 && <AddToQuarter label="Add a course to choose between" onAdd={(id) => {
                if (options.includes(id)) return `${id} is already an option.`
                setOptions([...options, id])
                return null
              }} />}
              <span className="field-hint">Two to six courses you're deciding between. Each is checked on its own, and none counts toward a requirement until you pick one.</span>
            </div>
            <Field label="Label (optional)" hint="For example “Statistics elective”.">
              <input className="input" value={label} maxLength={80} onChange={(e) => setLabel(e.target.value)} />
            </Field>
          </>
        )}
        <Field label="Note (optional)">
          <textarea className="input" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </Modal>
  )
}
