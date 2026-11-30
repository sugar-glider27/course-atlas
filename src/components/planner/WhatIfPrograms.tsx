/**
 * "What if I add…?" Hypothetical programs belong to one plan. They are evaluated (Requirements,
 * overlap checks, Discover) but are always labeled hypothetical and never change declared programs.
 */
import { FlaskConical, X } from 'lucide-react'
import { useState } from 'react'
import { href } from '../../app/router'
import { useData } from '../../data/DataContext'
import type { Plan } from '../../models/profile'
import { useApp } from '../../state/store'
import { Badge, Button } from '../common/ui'

export function WhatIfPrograms({ plan }: { plan: Plan }) {
  const { metadata } = useData()
  const profile = useApp((s) => s.profile)
  const updatePlan = useApp((s) => s.updatePlan)
  const candidates = metadata.coverage.programs.filter((p) => (p.type === 'major' || p.type === 'minor')
    && !profile.programs.some((d) => d.programId === p.id) && !plan.hypotheticalPrograms.some((h) => h.programId === p.id))
  const [choice, setChoice] = useState('')
  const nameOf = (id: string, year: string) => metadata.coverage.programs.find((p) => p.id === id && p.catalogYear === year)?.name ?? id
  const edit = (label: string, recipe: (d: Plan) => void) => updatePlan(label, (p) => { const d = p.plans.find((x) => x.id === plan.id); if (d) recipe(d) })
  return (
    <div className="whatif" role="group" aria-label="Hypothetical programs">
      <FlaskConical size={15} aria-hidden="true" />
      <span className="whatif-label">What if:</span>
      {plan.hypotheticalPrograms.map((h) => (
        <span key={h.programId} className="whatif-chip">
          <Badge tone="info">{nameOf(h.programId, h.catalogYear)} · {h.catalogYear} · hypothetical</Badge>
          <button type="button" className="icon-button" aria-label={`Stop exploring ${nameOf(h.programId, h.catalogYear)}`}
            onClick={() => edit('Remove hypothetical program', (d) => { d.hypotheticalPrograms = d.hypotheticalPrograms.filter((x) => x.programId !== h.programId) })}><X size={13} /></button>
        </span>
      ))}
      {candidates.length > 0 && (
        <>
          <select className="select inline-select" value={choice} aria-label="Program to explore" onChange={(e) => setChoice(e.target.value)}>
            <option value="">Explore a major or minor…</option>
            {candidates.map((p) => <option key={`${p.id}|${p.catalogYear}`} value={`${p.id}|${p.catalogYear}`}>{p.name} ({p.type}, {p.catalogYear}{p.catalogYear === '2026-27' ? ', needs review' : ''})</option>)}
          </select>
          <Button size="s" disabled={!choice} onClick={() => {
            const [programId, catalogYear] = choice.split('|')
            edit('Explore hypothetical program', (d) => { d.hypotheticalPrograms = [...d.hypotheticalPrograms.filter((x) => x.programId !== programId), { programId, catalogYear }] })
            setChoice('')
          }}>Add to this plan</Button>
        </>
      )}
      {plan.hypotheticalPrograms.length > 0 && <a className="small" href={href('/requirements')}>See requirements and overlap</a>}
    </div>
  )
}
