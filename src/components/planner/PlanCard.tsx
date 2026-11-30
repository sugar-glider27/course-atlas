import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { CircleAlert, CircleHelp, GripVertical, Info, MoreHorizontal, X } from 'lucide-react'
import { useState } from 'react'
import { openCourse } from '../../app/router'
import { unitsLabel } from '../../data/indexes'
import type { PlanIssue } from '../../engine/planning/validate'
import type { RequirementHit } from '../../engine/requirements/preliminary'
import type { Course } from '../../models/catalog'
import type { Placement } from '../../models/profile'
import { termLabel } from '../../models/terms'
import { cx, DeptMark } from '../common/ui'

export interface PlanCardProps {
  placement: Placement
  course: Course | undefined
  container: string
  issues: PlanIssue[]
  hits: RequirementHit[]
  listed: boolean | null
  moveTargets: { value: string; label: string }[]
  onMove: (target: string) => void
  onRemove: () => void
  onComplete: () => void
  overlay?: boolean
}

export function PlanCard(props: PlanCardProps) {
  const { placement, course, container, issues, hits, listed, overlay } = props
  const sortable = useSortable({ id: placement.id, data: { container, type: 'card' }, disabled: overlay })
  const [menu, setMenu] = useState(false)
  const errors = issues.filter((i) => i.severity === 'error')
  const warnings = issues.filter((i) => i.severity === 'warning')
  const notes = issues.filter((i) => i.severity === 'info' && i.kind !== 'workload')
  const style = overlay ? undefined : { transform: CSS.Translate.toString(sortable.transform), transition: sortable.transition }
  const summary = [...errors, ...warnings].map((i) => i.message).join('\n')

  return (
    <li ref={overlay ? undefined : sortable.setNodeRef} style={style}
      className={cx('plan-card', sortable.isDragging && 'is-dragging', overlay && 'is-overlay', errors.length > 0 && 'has-error', !errors.length && warnings.length > 0 && 'has-warning')}>
      <button type="button" className="drag-handle" aria-label={`Drag ${placement.courseId}. Use space to pick up, arrows to move, space to drop.`} {...sortable.attributes} {...sortable.listeners}>
        <GripVertical size={14} />
      </button>
      <div className="plan-card-body">
        <div className="plan-card-head">
          <DeptMark department={placement.courseId.split(' ')[0]} />
          <button type="button" className="link-button mono plan-code" onClick={() => openCourse(placement.courseId)}>{placement.courseId}</button>
          <span className="plan-units">{course ? unitsLabel(course.units) : '?'}u</span>
        </div>
        <div className="plan-title" title={course?.title ?? undefined}>{course?.title ?? 'Not in the catalog'}</div>
        {hits.length > 0 && <div className="plan-req" title={hits.map((h) => `${h.programName}: ${h.label}`).join('\n')}>{hits[0].programName.split(' ')[0]}: {hits[0].label}{hits.length > 1 ? ` +${hits.length - 1}` : ''}</div>}
        {(errors.length > 0 || warnings.length > 0 || notes.length > 0 || listed !== null) && (
          <div className="plan-flags" title={summary || undefined}>
            {errors.length > 0 && <span className="flag tone-text-danger"><CircleAlert size={12} aria-hidden="true" />{errors[0].kind === 'prerequisite-order' ? 'Before its prerequisite' : errors[0].kind === 'duplicate-credit' ? 'Duplicate credit' : errors[0].kind === 'already-taken' ? 'Already taken' : errors[0].kind === 'duplicate' ? 'Planned twice' : 'Prerequisites not met'}</span>}
            {!errors.length && warnings.some((w) => w.kind === 'prerequisite-order') && <span className="flag tone-text-warn"><CircleAlert size={12} aria-hidden="true" />Before its prerequisite</span>}
            {!errors.length && warnings.some((w) => w.kind === 'prerequisite-uncertain') && <span className="flag tone-text-warn"><CircleHelp size={12} aria-hidden="true" />Verify prerequisites</span>}
            {warnings.some((w) => w.kind === 'offering') && <span className="flag tone-text-warn"><Info size={12} aria-hidden="true" />Not listed this quarter</span>}
            {listed === true && <span className="flag muted">Tentatively listed</span>}
            {listed === false && !warnings.some((w) => w.kind === 'offering') && <span className="flag muted">No listing published</span>}
          </div>
        )}
        {(errors.length > 0 || warnings.length > 0) && <span className="sr-only">{summary}</span>}
      </div>
      <div className="plan-card-actions">
        <button type="button" className="icon-button" aria-label={`More actions for ${placement.courseId}`} aria-expanded={menu} onClick={() => setMenu(!menu)}><MoreHorizontal size={15} /></button>
      </div>
      {menu && !overlay && (
        <div className="card-menu" role="menu" onKeyDown={(e) => { if (e.key === 'Escape') setMenu(false) }}>
          <label className="field-label" htmlFor={`move-${placement.id}`}>Move to</label>
          <select id={`move-${placement.id}`} className="select" value={container} autoFocus onChange={(e) => { props.onMove(e.target.value); setMenu(false) }}>
            {props.moveTargets.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
          <button type="button" role="menuitem" className="menu-item" onClick={() => { openCourse(placement.courseId); setMenu(false) }}>Course details</button>
          {placement.termId && <button type="button" role="menuitem" className="menu-item" onClick={() => { props.onComplete(); setMenu(false) }}>Mark completed ({termLabel(placement.termId)})</button>}
          <button type="button" role="menuitem" className="menu-item danger" onClick={() => { props.onRemove(); setMenu(false) }}><X size={13} /> Remove from plan</button>
        </div>
      )}
    </li>
  )
}
