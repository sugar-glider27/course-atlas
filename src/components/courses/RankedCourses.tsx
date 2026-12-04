/**
 * The wishlist as one ordered list: most wanted first. Drag a course, or type its new position.
 * The order is the order of `profile.wishlist`.
 */
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { openCourse } from '../../app/router'
import { useData } from '../../data/DataContext'
import { moveWishlist, toggleWishlist } from '../../state/profileActions'
import { useApp } from '../../state/store'
import { cx, DeptMark } from '../common/ui'

export function RankedCourses({ ids, detail, highlight }: { ids: string[]; detail?: (id: string) => ReactNode; highlight?: (id: string) => boolean }) {
  const update = useApp((s) => s.update)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  // Positions are among the courses shown, so ones already taken don't get in the way.
  const move = (id: string, position: number) => update((p) => moveWishlist(p, id, ids[Math.min(Math.max(position, 0), ids.length - 1)]))
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter}
      onDragEnd={({ active, over }) => { if (over && over.id !== active.id) move(String(active.id), ids.indexOf(String(over.id))) }}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ol className="rank-list">
          {ids.map((id, i) => <Row key={id} id={id} position={i + 1} detail={detail?.(id)} highlighted={highlight?.(id) ?? false} onMove={(n) => move(id, n - 1)} />)}
        </ol>
      </SortableContext>
    </DndContext>
  )
}

function Row({ id, position, detail, highlighted, onMove }: { id: string; position: number; detail: ReactNode; highlighted: boolean; onMove: (position: number) => void }) {
  const { index } = useData()
  const update = useApp((s) => s.update)
  const s = useSortable({ id })
  return (
    <li ref={s.setNodeRef} style={{ transform: CSS.Translate.toString(s.transform), transition: s.transition }} className={cx('rank-row', highlighted && 'is-highlighted', s.isDragging && 'is-dragging')}>
      <button type="button" className="rank-handle" aria-label={`Drag ${id}. Use space to pick up, arrows to move, space to drop.`} {...s.attributes} {...s.listeners}><GripVertical size={15} /></button>
      <input key={position} className="rank-number" inputMode="numeric" defaultValue={position} aria-label={`Position of ${id}`} title="Type a new position"
        onFocus={(e) => e.target.select()} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
        onBlur={(e) => { const n = Number.parseInt(e.target.value, 10); if (n >= 1 && n !== position) onMove(n); else e.target.value = String(position) }} />
      <button type="button" className="rank-course" onClick={() => openCourse(id)}>
        <DeptMark department={id.split(' ')[0]} /><span className="mono course-code">{id}</span><span className="rank-title">{index.byId.get(id)?.title}</span>
      </button>
      {detail && <span className="rank-detail">{detail}</span>}
      <button type="button" className="icon-button" aria-label={`Remove ${id} from your list`} title="Remove from your list" onClick={() => update((p) => void toggleWishlist(p, id))}><X size={14} /></button>
    </li>
  )
}
