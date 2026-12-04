/**
 * My Plan: a multi-quarter board. Drag courses between quarters and the Might take list, or use
 * each card's "Move to" menu. Nothing is ever rearranged automatically; problems are explained.
 */
import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, closestCorners, useSensor, useSensors,
  type DragEndEvent, type DragStartEvent,
} from '@dnd-kit/core'
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { AlertTriangle, CalendarPlus, Columns3, CircleAlert, Copy, Download, Info, Pencil, Plus, Redo2, Trash2, Undo2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { openCourse, setQuery, useRoute } from '../app/router'
import { Badge, Button, Empty, Modal, PageHeader } from '../components/common/ui'
import { PlanCard } from '../components/planner/PlanCard'
import { WhatIfPrograms } from '../components/planner/WhatIfPrograms'
import { ComparePlans } from '../components/planner/ComparePlans'
import { AddToQuarter, QuarterColumn } from '../components/planner/QuarterColumn'
import { SlotCard, SlotDialog, type RequirementOption } from '../components/planner/SlotCard'
import { useData } from '../data/DataContext'
import { planToCsv } from '../engine/planning/exportCsv'
import { addPlacement, addSlot, addTerm, clearTerm, defaultTerms, duplicatePlan, fillSlot, movePlacement, moveSlot, nextQuarterToAdd, removePlacement, removeSlot, removeTerm, updateSlot } from '../engine/planning/plan'
import { SEVERITY_ORDER, termSummaries, validatePlan, type PlanIssue } from '../engine/planning/validate'
import { emptyProfile, type Placement, type Plan, type PlanSlot } from '../models/profile'
import { academicYear, compareTerms, nextTerm, parseTerm, termLabel } from '../models/terms'
import { addAttempt } from '../state/profileActions'
import { useDerived } from '../state/derived'
import { useApp } from '../state/store'
import { download } from '../storage/backup'

const TRAY = 'tray'
const containerOf = (termId: string | null) => (termId ? `term:${termId}` : TRAY)
const termOf = (container: string) => (container === TRAY ? null : container.slice(5))

export function Planner() {
  const { index, metadata, programs } = useData()
  const profile = useApp((s) => s.profile)
  const updatePlan = useApp((s) => s.updatePlan)
  const undo = useApp((s) => s.undo)
  const redo = useApp((s) => s.redo)
  const history = useApp((s) => s.planHistory)
  const derived = useDerived()
  const plan = profile.plans.find((p) => p.id === profile.activePlanId) ?? profile.plans[0]
  const [dragging, setDragging] = useState<{ course: Placement } | { slot: PlanSlot } | null>(null)
  const [slotDialog, setSlotDialog] = useState<null | { kind: PlanSlot['kind']; termId: string | null; slot?: PlanSlot }>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [dialog, setDialog] = useState<null | 'rename' | 'new'>(null)
  const preferred = plan.preferredUnits ?? profile.workload.preferredUnits
  const comparing = useRoute().query.get('compare') === '1'

  const issues = useMemo(() => validatePlan({
    profile, plan, byId: index.byId, offeringsByCourse: index.offeringsByCourse, ctx: derived.ctx, offeringTerms: metadata.coverage.offeringTerms,
  }), [profile, plan, index, derived, metadata])
  const issuesByPlacement = useMemo(() => {
    const m = new Map<string, PlanIssue[]>()
    for (const i of issues) {
      const key = i.placementId ?? i.slotId
      if (key) m.set(key, [...(m.get(key) ?? []), i])
    }
    return m
  }, [issues])
  // Requirements a placeholder can point at: every requirement of the plan's programs that isn't met yet.
  const requirementOptions: RequirementOption[] = useMemo(() => derived.programViews().filter((v) => !v.missing).flatMap((v) =>
    v.view.requirements.filter((r) => !['completed', 'not-applicable', 'manual', 'exception'].includes(r.state)).map((r) => ({
      value: `${v.view.program.id}|${v.view.program.catalogYear}|${r.requirement.id}`,
      label: `${v.view.program.name}${v.hypothetical ? ' (hypothetical)' : ''}: ${r.requirement.label}`,
    }))), [derived])
  const requirementLabel = (s: PlanSlot) => {
    if (!s.requirement) return undefined
    const p = programs.programs.find((x) => x.id === s.requirement!.programId && x.catalogYear === s.requirement!.catalogYear)
    const r = p?.requirements.find((x) => x.id === s.requirement!.requirementId)
    return p && r ? `${p.name}: ${r.label}` : `${s.requirement.programId}: ${s.requirement.requirementId}`
  }
  const summaries = new Map(termSummaries(plan, index.byId, preferred).map((s) => [s.termId, s]))
  const hits = derived.requirementHits('completed')

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (target.closest('input, textarea, select, [contenteditable]')) return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo])

  const edit = (label: string, recipe: (draft: Plan) => void) => updatePlan(label, (p) => {
    const draft = p.plans.find((x) => x.id === plan.id)
    if (draft) recipe(draft)
  })
  const add = (courseId: string, termId: string | null): string | null => {
    let problem: string | null = null
    edit(`Add ${courseId}`, (draft) => {
      const r = addPlacement(draft, courseId, termId, index.byId.get(courseId))
      if (!r.ok) problem = r.reason
    })
    return problem
  }
  const moveTargets = [
    ...plan.terms.map((t) => ({ value: containerOf(t), label: termLabel(t) })),
    { value: TRAY, label: 'Might take' },
  ]
  const itemsIn = (termId: string | null) => plan.placements.filter((p) => p.termId === termId)
  const slotsAt = (termId: string | null) => plan.slots.filter((s) => s.termId === termId)

  const onDragStart = (e: DragStartEvent) => {
    const course = plan.placements.find((p) => p.id === e.active.id)
    const slot = plan.slots.find((s) => s.id === e.active.id)
    setDragging(course ? { course } : slot ? { slot } : null)
  }
  const onDragEnd = (e: DragEndEvent) => {
    setDragging(null)
    const { active, over } = e
    if (!over) return
    const overData = over.data.current as { container?: string; type?: string } | undefined
    const target = overData?.type === 'container' ? String(over.id) : overData?.container
    if (!target) return
    const termId = termOf(target)
    const slot = plan.slots.find((s) => s.id === active.id)
    if (slot) {
      // Slots sit after the courses in a quarter; dropping on a slot puts it at that slot's position.
      const slotSiblings = slotsAt(termId).map((s) => s.id)
      const at = overData?.type === 'card' ? slotSiblings.indexOf(String(over.id)) : -1
      if (slot.termId === termId && (at === -1 || slotSiblings.indexOf(slot.id) === at)) return
      edit(`Move ${slot.label || 'choice'}`, (draft) => moveSlot(draft, slot.id, termId, at === -1 ? undefined : at))
      return
    }
    const siblings = itemsIn(termId).map((p) => p.id)
    const overIndex = overData?.type === 'card' ? siblings.indexOf(String(over.id)) : undefined
    const placement = plan.placements.find((p) => p.id === active.id)
    if (!placement) return
    if (placement.termId === termId && (overIndex === undefined || siblings.indexOf(placement.id) === overIndex)) return
    edit(`Move ${placement.courseId}`, (draft) => movePlacement(draft, placement.id, termId, overIndex === -1 ? undefined : overIndex))
  }

  const counts = { error: issues.filter((i) => i.severity === 'error').length, warning: issues.filter((i) => i.severity === 'warning').length, info: issues.filter((i) => i.severity === 'info').length }
  const inProgress = profile.attempts.filter((a) => a.status === 'in-progress')
  const unplannedWishlist = profile.wishlist.filter((w) => !plan.placements.some((p) => p.courseId === w.courseId) && !derived.isDoneOrPlanned(w.courseId))
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))

  // One row per academic year, with each season in its own column.
  const yearOf = (t: string) => academicYear(parseTerm(t)!)
  const columnOf = (t: string) => ['FA', 'WI', 'SP', 'S1', 'S2', 'S3'].indexOf(t.slice(5)) + 1
  const boardTerms = [...new Set([...(inProgress.length ? [profile.currentTerm] : []), ...plan.terms])]
  const years = [...new Set(boardTerms.map(yearOf))].sort((a, b) => a - b)
  const columns = Math.max(3, ...boardTerms.map(columnOf))

  const card = (p: Placement, container: string, overlay = false) => (
    <PlanCard key={p.id} placement={p} course={index.byId.get(p.courseId)} container={container} overlay={overlay}
      issues={issuesByPlacement.get(p.id) ?? []} hits={hits.get(p.courseId) ?? []}
      listed={p.termId ? (index.offeringsByCourse.get(p.courseId) ?? []).some((o) => o.termId === p.termId) : null}
      moveTargets={moveTargets}
      onMove={(t) => edit(`Move ${p.courseId}`, (d) => movePlacement(d, p.id, termOf(t)))}
      onRemove={() => edit(`Remove ${p.courseId}`, (d) => removePlacement(d, p.id))}
      onComplete={() => updatePlan(`Complete ${p.courseId}`, (d) => void addAttempt(d, { courseId: p.courseId, termId: p.termId, status: 'completed', credit: 'ucsd' }))} />
  )
  const slotCard = (s: PlanSlot, container: string, overlay = false) => (
    <SlotCard key={s.id} slot={s} container={container} overlay={overlay} issues={issuesByPlacement.get(s.id) ?? []} hits={hits}
      requirementLabel={requirementLabel(s)} moveTargets={moveTargets}
      listed={(id) => (s.termId ? (index.offeringsByCourse.get(id) ?? []).some((o) => o.termId === s.termId) : null)}
      onMove={(t) => edit(`Move ${s.label || 'choice'}`, (d) => moveSlot(d, s.id, termOf(t)))}
      onRemove={() => edit(`Remove ${s.label || 'choice'}`, (d) => removeSlot(d, s.id))}
      onEdit={() => setSlotDialog({ kind: s.kind, termId: s.termId, slot: s })}
      onFill={(courseId) => {
        let problem: string | null = null
        edit(`Choose ${courseId}`, (d) => { const r = fillSlot(d, s.id, courseId, index.byId.get(courseId)); if (!r.ok) problem = r.reason })
        return problem
      }} />
  )
  const slotButtons = (termId: string | null) => (
    <div className="slot-add">
      <button type="button" className="link-button small" onClick={() => setSlotDialog({ kind: 'placeholder', termId })}>+ Placeholder</button>
      <button type="button" className="link-button small" onClick={() => setSlotDialog({ kind: 'choice', termId })}>+ Either/or</button>
    </div>
  )

  return (
    <div className="page planner-page">
      <PageHeader title="My Plan"
        subtitle={<>Drag courses between quarters, or use a card's <MoreLabel /> menu. Your history is never changed by planning. {profile.graduationTerm ? `Graduation target: ${termLabel(profile.graduationTerm)}.` : ''}</>}
        actions={<>
          <select className="select plan-select" aria-label="Active plan" value={plan.id}
            onChange={(e) => updatePlan('Switch plan', (p) => { p.activePlanId = e.target.value })}>
            {profile.plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <Button size="m" variant="ghost" icon={<Pencil size={15} />} aria-label="Rename plan" title="Rename plan" onClick={() => setDialog('rename')} />
          <Button size="m" variant="ghost" icon={<Copy size={15} />} aria-label="Duplicate plan" title="Duplicate plan" onClick={() => updatePlan('Duplicate plan', (p) => { const copy = duplicatePlan(plan, `${plan.name} (copy)`); p.plans.push(copy); p.activePlanId = copy.id })} />
          <Button size="m" variant="ghost" icon={<Plus size={15} />} aria-label="New empty plan" title="New empty plan" onClick={() => setDialog('new')} />
          {profile.plans.length > 1 && <Button size="m" variant="ghost" icon={<Trash2 size={15} />} aria-label="Delete plan" title="Delete plan"
            onClick={() => { if (window.confirm(`Delete “${plan.name}”? You can undo this during this session.`)) updatePlan('Delete plan', (p) => { p.plans = p.plans.filter((x) => x.id !== plan.id); p.activePlanId = p.plans[0].id }) }} />}
          <Button size="m" variant={comparing ? 'primary' : 'secondary'} icon={<Columns3 size={15} />} aria-pressed={comparing}
            onClick={() => setQuery({ compare: comparing ? null : '1' })}>{comparing ? 'Back to board' : 'Compare plans'}</Button>
          <span className="toolbar-sep" />
          <Button size="m" variant="ghost" icon={<Undo2 size={15} />} disabled={!history.past.length} onClick={undo} aria-label="Undo" title={history.past.length ? `Undo ${history.past[history.past.length - 1].label} (⌘Z)` : 'Nothing to undo'} />
          <Button size="m" variant="ghost" icon={<Redo2 size={15} />} disabled={!history.future.length} onClick={redo} aria-label="Redo" title={history.future.length ? `Redo ${history.future[0].label} (⇧⌘Z)` : 'Nothing to redo'} />
          <Button size="m" icon={<Download size={15} />} onClick={() => download(`courseatlas-${plan.name.replace(/[^\w-]+/g, '-').toLowerCase()}.csv`,
            planToCsv({ plan, profile, byId: index.byId, offeringsByCourse: index.offeringsByCourse, issues, requirementHits: hits }), 'text/csv')}>Export CSV</Button>
        </>} />

      {comparing ? <ComparePlans /> : <>
      <WhatIfPrograms plan={plan} />

      {message && <div className="callout" role="status">{message} <button type="button" className="link-button" onClick={() => setMessage(null)}>Dismiss</button></div>}

      {plan.terms.length === 0 ? (
        <Empty icon={<CalendarPlus size={28} />} title="This plan has no quarters yet">
          <Button variant="primary" onClick={() => edit('Set up quarters', (d) => { for (const t of defaultTerms(profile)) addTerm(d, t) })}>
            Add quarters through {profile.graduationTerm ? termLabel(profile.graduationTerm) : 'the next two years'}
          </Button>
        </Empty>
      ) : (
        <>
          <IssueSummary issues={issues} counts={counts} />
          <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setDragging(null)}>
            <div className="board" role="region" aria-label="Quarter board">
              <div className="board-years">
              {years.map((year) => (
              <div key={year} className="year-row" role="group" aria-label={`${year}–${String(year + 1).slice(2)}`}>
              <div className="year-title">{year}–{String(year + 1).slice(2)}</div>
              <div className="year-grid" style={{ gridTemplateColumns: `repeat(${columns}, minmax(210px, 1fr))` }}>
              {inProgress.length > 0 && yearOf(profile.currentTerm) === year && (
                <section className="quarter is-current is-readonly" style={{ gridColumn: columnOf(profile.currentTerm) }} aria-label={`${termLabel(profile.currentTerm)}, in progress`}>
                  <header className="quarter-header"><div><h2>{termLabel(profile.currentTerm)}</h2><div className="quarter-sub">In progress · from My Courses</div></div></header>
                  <ul className="quarter-list">
                    {inProgress.map((a) => (
                      <li key={a.id} className="plan-card is-history">
                        <div className="plan-card-body">
                          <div className="plan-card-head"><button type="button" className="link-button mono plan-code" onClick={() => a.courseId && openCourse(a.courseId)}>{a.courseId ?? a.custom?.code}</button></div>
                          <div className="plan-title">{a.courseId ? index.byId.get(a.courseId)?.title : a.custom?.title}</div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {plan.terms.filter((t) => yearOf(t) === year).map((t) => {
                const s = summaries.get(t)
                const late = profile.graduationTerm ? compareTerms(t, profile.graduationTerm) > 0 : false
                const items = itemsIn(t)
                const slots = slotsAt(t)
                return (
                  <QuarterColumn key={t} id={containerOf(t)} title={termLabel(t)} column={columnOf(t)} itemIds={[...items.map((p) => p.id), ...slots.map((s) => s.id)]} tone={late ? 'late' : undefined}
                    subtitle={late ? 'After graduation target' : /-S\d$/.test(t) ? 'Summer session' : undefined}
                    units={{ value: s?.units ?? 0, partial: s?.partial ?? false, preferred }}
                    menu={[
                      { label: 'Move everything to Might take', onSelect: () => edit(`Clear ${termLabel(t)}`, (d) => clearTerm(d, t)) },
                      { label: 'Remove this quarter', danger: true, onSelect: () => edit(`Remove ${termLabel(t)}`, (d) => removeTerm(d, t)) },
                    ]}
                    footer={<><AddToQuarter label={`Add a course to ${termLabel(t)}`} onAdd={(id) => add(id, t)} />{slotButtons(t)}</>}>
                    {items.map((p) => card(p, containerOf(t)))}
                    {slots.map((s) => slotCard(s, containerOf(t)))}
                    {items.length === 0 && slots.length === 0 && <li className="quarter-empty">Drop courses here</li>}
                  </QuarterColumn>
                )
              })}
              </div>
              </div>
              ))}
              <div className="add-quarter">
                <Button icon={<CalendarPlus size={15} />} onClick={() => edit('Add quarter', (d) => addTerm(d, nextQuarterToAdd(d, profile.currentTerm)))}>Add {termLabel(nextQuarterToAdd(plan, profile.currentTerm))}</Button>
                <SummerButton plan={plan} currentTerm={profile.currentTerm} onAdd={(t) => edit('Add summer session', (d) => addTerm(d, t))} />
              </div>
              </div>
              <QuarterColumn id={TRAY} title="Might take" tone="tray" subtitle="Courses you're considering. They don't count in your plan until you move them to a quarter." itemIds={[...itemsIn(null).map((p) => p.id), ...slotsAt(null).map((s) => s.id)]}
                footer={<><AddToQuarter label="Add a course you might take" onAdd={(id) => add(id, null)} />{slotButtons(null)}</>}>
                {itemsIn(null).map((p) => card(p, TRAY))}
                {slotsAt(null).map((s) => slotCard(s, TRAY))}
                {itemsIn(null).length === 0 && slotsAt(null).length === 0 && <li className="quarter-empty">Add courses you might take, or drop them here</li>}
                {unplannedWishlist.length > 0 && (
                  <li className="tray-wishlist">
                    <h3>Wishlist, not in this plan</h3>
                    <ul>
                      {unplannedWishlist.map((w) => (
                        <li key={w.courseId}>
                          <button type="button" className="link-button mono" onClick={() => openCourse(w.courseId)}>{w.courseId}</button>
                          {w.rating && <span className="small muted" aria-label={`Rated ${w.rating} of 5`}>{w.rating}★</span>}
                          <button type="button" className="link-button small" onClick={() => { const problem = add(w.courseId, null); if (problem) setMessage(problem) }}>+ Add</button>
                        </li>
                      ))}
                    </ul>
                  </li>
                )}
              </QuarterColumn>
            </div>
            <DragOverlay>{dragging ? <ul className="quarter-list overlay-list">{'course' in dragging
              ? card(dragging.course, containerOf(dragging.course.termId), true)
              : slotCard(dragging.slot, containerOf(dragging.slot.termId), true)}</ul> : null}</DragOverlay>
          </DndContext>
        </>
      )}

      </>}

      <SlotDialog open={slotDialog !== null} kind={slotDialog?.kind ?? 'placeholder'} initial={slotDialog?.slot}
        termLabelText={slotDialog?.termId ? termLabel(slotDialog.termId) : 'Might take'} requirements={requirementOptions}
        onClose={() => setSlotDialog(null)}
        onSave={(input) => {
          const d = slotDialog
          if (!d) return
          if (d.slot) edit(`Edit ${input.label || 'choice'}`, (draft) => updateSlot(draft, d.slot!.id, { ...input, requirement: input.requirement, units: input.units }))
          else edit(`Add ${input.kind === 'placeholder' ? 'placeholder' : 'either/or choice'}`, (draft) => void addSlot(draft, { ...input, termId: d.termId as PlanSlot['termId'] }))
          setSlotDialog(null)
        }} />

      <PlanNameDialog open={dialog !== null} initial={dialog === 'rename' ? plan.name : `Plan ${String.fromCharCode(65 + profile.plans.length)}`}
        title={dialog === 'rename' ? 'Rename plan' : 'New empty plan'} onClose={() => setDialog(null)}
        onSave={(name) => {
          if (dialog === 'rename') updatePlan('Rename plan', (p) => { const d = p.plans.find((x) => x.id === plan.id); if (d) d.name = name })
          else updatePlan('New plan', (p) => {
            const fresh = emptyProfile('personal').plans[0]
            fresh.name = name
            fresh.terms = defaultTerms(p) as Plan['terms']
            p.plans.push(fresh)
            p.activePlanId = fresh.id
          })
          setDialog(null)
        }} />
    </div>
  )
}

function MoreLabel() {
  return <span className="kbd">⋯</span>
}

function SummerButton({ plan, currentTerm, onAdd }: { plan: Plan; currentTerm: string; onAdd: (termId: string) => void }) {
  // Offer the next summer session that falls inside the plan and is not already in it.
  const candidates: string[] = []
  let t = currentTerm
  for (let i = 0; i < 12; i++) {
    t = nextTerm(t, { includeSummer: true })
    if ((t.endsWith('-S1') || t.endsWith('-S2')) && !plan.terms.includes(t as Plan['terms'][number])) candidates.push(t)
  }
  const last = plan.terms[plan.terms.length - 1]
  const options = candidates.filter((c) => !last || compareTerms(c, last) < 0).slice(0, 4)
  if (!options.length) return null
  return (
    <select className="select" value="" aria-label="Add a summer session" onChange={(e) => e.target.value && onAdd(e.target.value)}>
      <option value="">+ Summer session…</option>
      {options.map((o) => <option key={o} value={o}>{termLabel(o)}</option>)}
    </select>
  )
}

function IssueSummary({ issues, counts }: { issues: PlanIssue[]; counts: { error: number; warning: number; info: number } }) {
  if (!issues.length) return <div className="issue-bar is-clear" role="status">No problems found in this plan. Offering data is tentative, so check the Schedule of Classes before enrolling.</div>
  const grouped = new Map<string, PlanIssue[]>()
  for (const i of [...issues].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity])) {
    const key = i.courseId ?? i.termId ?? 'plan'
    grouped.set(key, [...(grouped.get(key) ?? []), i])
  }
  return (
    <details className="issue-bar" open={counts.error > 0}>
      <summary>
        {counts.error > 0 && <Badge tone="danger" icon={<CircleAlert size={13} />}>{counts.error} {counts.error === 1 ? 'problem' : 'problems'}</Badge>}
        {counts.warning > 0 && <Badge tone="warn" icon={<AlertTriangle size={13} />}>{counts.warning} to check</Badge>}
        {counts.info > 0 && <Badge icon={<Info size={13} />}>{counts.info} {counts.info === 1 ? 'note' : 'notes'}</Badge>}
        <span className="muted small">Problems are definite; items to check depend on uncertain data; notes are for information.</span>
      </summary>
      <ul className="issue-list">
        {[...grouped.entries()].map(([key, list]) => (
          <li key={key}>
            {list.map((i, n) => (
              <div key={n} className={`issue sev-${i.severity}`}>
                <span className="issue-sev">{i.severity === 'error' ? 'Problem' : i.severity === 'warning' ? 'Check' : 'Note'}</span>
                <span>{i.courseId ? <button type="button" className="link-button mono" onClick={() => openCourse(i.courseId!)}>{i.courseId}</button> : null} {i.message.replace(new RegExp(`^${i.courseId ?? '¤'} `), '')}</span>
              </div>
            ))}
          </li>
        ))}
      </ul>
    </details>
  )
}

function PlanNameDialog({ open, initial, title, onClose, onSave }: { open: boolean; initial: string; title: string; onClose: () => void; onSave: (name: string) => void }) {
  const [name, setName] = useState(initial)
  useEffect(() => { if (open) setName(initial) }, [open, initial])
  const valid = name.trim().length > 0 && name.trim().length <= 80
  return (
    <Modal open={open} onClose={onClose} title={title}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!valid} onClick={() => onSave(name.trim())}>Save</Button></>}>
      <input className="input" value={name} maxLength={80} autoFocus aria-label="Plan name" onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && valid) onSave(name.trim()) }} />
      <p className="hint">Plans share your actual course history. Changes to one plan never affect another.</p>
    </Modal>
  )
}
