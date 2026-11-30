import { CalendarCheck, CalendarClock, CalendarX2, CheckCircle2, CircleDashed, CircleHelp, CircleSlash, History, ShieldCheck, TriangleAlert } from 'lucide-react'
import type { Course, Offering, Prereq } from '../../models/catalog'
import { compareTerms, termLabel } from '../../models/terms'
import type { HistoryStatus } from '../../state/profileActions'
import { Badge } from '../common/ui'
import { openCourse } from '../../app/router'

const ICON = 13

export function upcomingOfferings(offerings: Offering[] | undefined, fromTerm: string): Offering[] {
  return (offerings ?? []).filter((o) => o.status !== 'historical' && o.status !== 'not-offered' && compareTerms(o.termId, fromTerm) >= 0)
}

export function OfferingBadge({ offerings, fromTerm, term }: { offerings: Offering[] | undefined; fromTerm: string; term?: string }) {
  if (term) {
    const listed = (offerings ?? []).find((o) => o.termId === term)
    if (!listed) return <Badge icon={<CircleHelp size={ICON} />} title="No department listing for this quarter. The course may or may not be offered.">Unknown for {termLabel(term)}</Badge>
    if (listed.status === 'not-offered') return <Badge tone="danger" icon={<CalendarX2 size={ICON} />}>Not offered {termLabel(term)}</Badge>
    return <Badge tone="info" icon={<CalendarClock size={ICON} />} title="Listed in a tentative department schedule">Tentative {termLabel(term)}</Badge>
  }
  const upcoming = upcomingOfferings(offerings, fromTerm)
  if (upcoming.length) {
    const terms = [...new Set(upcoming.map((o) => termLabel(o.termId)))]
    return <Badge tone="info" icon={<CalendarCheck size={ICON} />} title="Tentative department listings">Listed {terms.slice(0, 2).join(', ')}{terms.length > 2 ? ` +${terms.length - 2}` : ''}</Badge>
  }
  return <Badge icon={<CircleHelp size={ICON} />} title="No published upcoming offering. That does not mean the course will not be offered.">No published offering</Badge>
}

export function VerificationBadge({ course }: { course: Course }) {
  switch (course.prerequisiteVerification) {
    case 'verified':
      return <Badge tone="ok" icon={<ShieldCheck size={ICON} />}>Prerequisites verified</Badge>
    case 'auto-parsed':
      return <Badge icon={<CheckCircle2 size={ICON} />} title="Read automatically from the catalog sentence. The grouping was explicit.">Parsed from catalog</Badge>
    case 'needs-review':
      return <Badge tone="warn" icon={<TriangleAlert size={ICON} />} title="Parts of the catalog sentence were ambiguous or not understood">Prerequisites need review</Badge>
    default:
      return <Badge tone="warn" icon={<CircleHelp size={ICON} />}>Prerequisites unknown</Badge>
  }
}

export function HistoryBadge({ status }: { status: HistoryStatus }) {
  if (!status) return null
  const map = {
    completed: { tone: 'ok' as const, icon: <CheckCircle2 size={ICON} />, label: 'Completed' },
    'in-progress': { tone: 'accent' as const, icon: <CircleDashed size={ICON} />, label: 'In progress' },
    failed: { tone: 'danger' as const, icon: <CircleSlash size={ICON} />, label: 'Not passed' },
    withdrawn: { tone: 'neutral' as const, icon: <History size={ICON} />, label: 'Withdrawn' },
  }[status]
  return <Badge tone={map.tone} icon={map.icon}>{map.label}</Badge>
}

const LEVEL_LABEL: Record<Course['level'], string> = { lower: 'Lower division', upper: 'Upper division', graduate: 'Graduate', other: 'Professional' }
export function levelLabel(level: Course['level']): string {
  return LEVEL_LABEL[level]
}

/**
 * The prerequisite expression as a nested checklist. "All of" and "One of" groups are spelled
 * out, so (A or B) and (C or D) can never read as "all four".
 */
export function PrereqTree({ expr, known, statusOf }: {
  expr: Prereq
  known: (courseId: string) => boolean
  statusOf?: (courseId: string) => HistoryStatus
}) {
  if (expr.type === 'none') return <p className="muted">No prerequisites listed.</p>
  return <ul className="prereq-tree"><PrereqNode expr={expr} known={known} statusOf={statusOf} /></ul>
}

function PrereqNode({ expr, known, statusOf }: { expr: Prereq; known: (id: string) => boolean; statusOf?: (id: string) => HistoryStatus }) {
  switch (expr.type) {
    case 'all':
    case 'any':
      return (
        <li className="prereq-group">
          <span className="prereq-op">{expr.type === 'all' ? 'All of' : 'One of'}</span>
          <ul>{expr.children.map((c, i) => <PrereqNode key={i} expr={c} known={known} statusOf={statusOf} />)}</ul>
        </li>
      )
    case 'course': {
      const status = statusOf?.(expr.courseId) ?? null
      return (
        <li className="prereq-leaf">
          {known(expr.courseId)
            ? <button type="button" className="link-button mono" onClick={() => openCourse(expr.courseId)}>{expr.courseId}</button>
            : <span className="mono" title="This course is outside the published dataset">{expr.courseId} <span className="muted">(not in dataset)</span></span>}
          {expr.minimumGrade && <span className="muted"> · grade {expr.minimumGrade.replace('-', '–')} or better</span>}
          {expr.concurrentAllowed && <span className="muted"> · may be concurrent</span>}
          {status && <> <HistoryBadge status={status} /></>}
        </li>
      )
    }
    case 'standing':
      return <li className="prereq-leaf">{capitalize(expr.minimum.replace('-', ' '))} standing</li>
    case 'permission':
      return <li className="prereq-leaf"><span className="muted">Permission:</span> {expr.description}</li>
    case 'exam':
      return <li className="prereq-leaf"><span className="muted">Exam route:</span> {expr.description} <span className="muted">(checked by hand)</span></li>
    case 'program':
      return <li className="prereq-leaf">Program: {expr.programIds.join(', ')}</li>
    case 'unknown':
      return <li className="prereq-leaf prereq-unknown"><CircleHelp size={ICON} aria-hidden="true" /> <span>Not understood: “{expr.rawText}”</span></li>
    default:
      return <li className="prereq-leaf">No prerequisites</li>
  }
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}
