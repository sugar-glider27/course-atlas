import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { MoreHorizontal } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useData } from '../../data/DataContext'
import { cx } from '../common/ui'

export function QuarterColumn({ id, title, subtitle, itemIds, children, footer, menu, tone, units, column }: {
  id: string
  title: string
  subtitle?: ReactNode
  itemIds: string[]
  children: ReactNode
  footer?: ReactNode
  menu?: { label: string; onSelect: () => void; danger?: boolean }[]
  tone?: 'current' | 'tray' | 'late'
  units?: { value: number; partial: boolean; preferred: number }
  /** Column in the year row (Fall is 1). */
  column?: number
}) {
  const { setNodeRef, isOver } = useDroppable({ id, data: { type: 'container', container: id } })
  const [open, setOpen] = useState(false)
  return (
    <section className={cx('quarter', tone && `is-${tone}`, isOver && 'is-over')} style={column ? { gridColumn: column } : undefined} aria-label={title}>
      <header className="quarter-header">
        <div>
          <h2>{title}</h2>
          {subtitle && <div className="quarter-sub">{subtitle}</div>}
        </div>
        {units && (
          <span className={cx('quarter-units', units.value > units.preferred && 'is-over-pref')} title={units.value > units.preferred ? `Above your preferred ${units.preferred} units (a personal preference, not a university limit)` : `Preferred: ${units.preferred} units`}>
            {units.value}{units.partial ? '+' : ''} <span className="muted">/ {units.preferred}u</span>
          </span>
        )}
        {menu && menu.length > 0 && (
          <div className="quarter-menu">
            <button type="button" className="icon-button" aria-label={`${title} options`} aria-expanded={open} onClick={() => setOpen(!open)}><MoreHorizontal size={15} /></button>
            {open && (
              <div className="card-menu right" role="menu">
                {menu.map((m) => <button key={m.label} type="button" role="menuitem" className={cx('menu-item', m.danger && 'danger')} onClick={() => { m.onSelect(); setOpen(false) }}>{m.label}</button>)}
              </div>
            )}
          </div>
        )}
      </header>
      <SortableContext id={id} items={itemIds} strategy={verticalListSortingStrategy}>
        <ul ref={setNodeRef} className="quarter-list">{children}</ul>
      </SortableContext>
      {footer}
    </section>
  )
}

/** Inline course search for adding a course to one quarter. */
export function AddToQuarter({ onAdd, label }: { onAdd: (courseId: string) => string | null; label: string }) {
  const { index } = useData()
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const results = q.trim().length >= 2 ? index.searchAll(q).slice(0, 6) : []
  const pick = (id: string) => {
    const problem = onAdd(id)
    setError(problem)
    if (!problem) setQ('')
  }
  return (
    <div className="add-to-quarter">
      <input className="input" type="search" value={q} placeholder="+ Add a course" aria-label={label} onChange={(e) => { setQ(e.target.value); setError(null) }}
        onKeyDown={(e) => { if (e.key === 'Enter' && results[0]) pick(results[0].id); if (e.key === 'Escape') setQ('') }} />
      {results.length > 0 && (
        <ul className="typeahead" role="listbox">
          {results.map((c) => <li key={c.id}><button type="button" role="option" aria-selected={false} onClick={() => pick(c.id)}><span className="mono">{c.id}</span> <span className="muted">{c.title}</span></button></li>)}
        </ul>
      )}
      {error && <p className="small tone-text-danger" role="alert">{error}</p>}
    </div>
  )
}
