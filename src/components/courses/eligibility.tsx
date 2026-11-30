import { CheckCircle2, CircleDashed, CircleHelp, CalendarClock, XCircle, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { openCourse } from '../../app/router'
import { STATE_LABEL, summarize, type Eligibility, type EligibilityState, type EvalNode } from '../../engine/prerequisites/evaluate'
import { termLabel } from '../../models/terms'
import { Badge, type Tone } from '../common/ui'

const ICON = 13
const STATE_META: Record<EligibilityState, { tone: Tone; icon: ReactNode }> = {
  'eligible-now': { tone: 'ok', icon: <CheckCircle2 size={ICON} /> },
  expected: { tone: 'accent', icon: <CircleDashed size={ICON} /> },
  'per-plan': { tone: 'info', icon: <CalendarClock size={ICON} /> },
  'not-eligible': { tone: 'neutral', icon: <XCircle size={ICON} /> },
  'needs-verification': { tone: 'warn', icon: <CircleHelp size={ICON} /> },
}

export function EligibilityBadge({ eligibility, withTerm }: { eligibility: Eligibility; withTerm?: boolean }) {
  const meta = STATE_META[eligibility.state]
  return (
    <Badge tone={meta.tone} icon={meta.icon} title={eligibility.dataCaveat ? 'Based on prerequisite data that needs review' : undefined}>
      {eligibility.waived ? 'Prerequisites waived' : STATE_LABEL[eligibility.state]}{withTerm ? ` · ${termLabel(eligibility.targetTerm)}` : ''}{eligibility.dataCaveat ? ' *' : ''}
    </Badge>
  )
}

export function TermPicker({ value, terms, onChange, label = 'Quarter' }: { value: string; terms: string[]; onChange: (t: string) => void; label?: string }) {
  return (
    <select className="select term-picker" value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
      {terms.map((t) => <option key={t} value={t}>{termLabel(t)}</option>)}
    </select>
  )
}

/** Summary lists plus the full evaluated tree. */
export function EligibilityExplanation({ eligibility, known }: { eligibility: Eligibility; known: (id: string) => boolean }) {
  const s = summarize(eligibility.tree)
  const rows: [string, EvalNode[]][] = [['Completed', s.completed], ['In progress', s.inProgress], ['Planned', s.planned], ['Missing', s.missing], ['Needs verification', s.uncertain]]
  return (
    <div className="eligibility">
      {eligibility.waived && <p>An approved prerequisite waiver applies to this course.</p>}
      {eligibility.dataCaveat && (
        <p className="tone-text-warn small"><TriangleAlert size={13} aria-hidden="true" /> The catalog prerequisite wording for this course was ambiguous or not fully understood, so this result needs review.</p>
      )}
      {!eligibility.waived && (
        <>
          <dl className="elig-summary">
            {rows.filter(([, list]) => list.length).map(([label, list]) => (
              <div key={label}><dt>{label}</dt><dd>{list.map((n, i) => <LeafLabel key={i} node={n} known={known} />)}</dd></div>
            ))}
          </dl>
          <details className="disclosure">
            <summary>Show the full condition tree</summary>
            <ul className="prereq-tree"><EvalTree node={eligibility.tree} known={known} /></ul>
          </details>
        </>
      )}
    </div>
  )
}

function LeafLabel({ node, known }: { node: EvalNode; known: (id: string) => boolean }) {
  const e = node.expr
  const name = e.type === 'course'
    ? (known(e.courseId) ? <button type="button" className="link-button mono" onClick={() => openCourse(e.courseId)}>{e.courseId}</button> : <span className="mono">{e.courseId}</span>)
    : <span>{e.type === 'permission' ? 'Permission' : e.type === 'exam' ? 'Exam route' : e.type === 'standing' ? 'Class standing' : 'Unclear condition'}</span>
  return <span className="leaf-label" title={node.note}>{name}<span className="muted"> {shortNote(node)}</span></span>
}

function shortNote(node: EvalNode): string {
  if (node.expr.type === 'course') return node.truth === 'met' ? '' : node.note.startsWith('Not taken') ? '' : `(${node.note})`
  return `(${node.note})`
}

const TRUTH_ICON = { met: <CheckCircle2 size={ICON} className="tone-text-ok" />, unmet: <XCircle size={ICON} className="muted" />, uncertain: <CircleHelp size={ICON} className="tone-text-warn" /> }

function EvalTree({ node, known }: { node: EvalNode; known: (id: string) => boolean }) {
  if (node.children) {
    return (
      <li className="prereq-group">
        <span className="prereq-op">{TRUTH_ICON[node.truth]} {node.expr.type === 'all' ? 'All of' : 'One of'}</span>
        <ul>{node.children.map((c, i) => <EvalTree key={i} node={c} known={known} />)}</ul>
      </li>
    )
  }
  const e = node.expr
  return (
    <li className="prereq-leaf">
      {TRUTH_ICON[node.truth]}
      {e.type === 'course' && (known(e.courseId)
        ? <button type="button" className="link-button mono" onClick={() => openCourse(e.courseId)}>{e.courseId}</button>
        : <span className="mono">{e.courseId}</span>)}
      <span className={e.type === 'course' ? 'muted' : undefined}>{e.type === 'course' ? `· ${node.note}` : node.note}</span>
    </li>
  )
}
