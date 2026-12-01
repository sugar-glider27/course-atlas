/**
 * Export a plan as CSV for Excel or Google Sheets. Cells that a spreadsheet could interpret as a
 * formula (starting with = + - @, a tab or a carriage return) are prefixed with an apostrophe.
 */
import type { Course, Offering } from '../../models/catalog'
import type { Plan, Profile } from '../../models/profile'
import { unitsLabel } from '../../data/indexes'
import { slotUnits } from './validate'
import { compareTerms, termLabel } from '../../models/terms'
import type { RequirementHit } from '../requirements/hits'
import type { PlanIssue } from './validate'

export function csvCell(value: string | number | null | undefined): string {
  let text = value === null || value === undefined ? '' : String(value)
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function planToCsv(args: {
  plan: Plan; profile: Profile; byId: Map<string, Course>; offeringsByCourse: Map<string, Offering[]>
  issues: PlanIssue[]; requirementHits: Map<string, RequirementHit[]>
}): string {
  const { plan, profile, byId, offeringsByCourse, issues, requirementHits } = args
  const header = ['quarter', 'term_id', 'course_code', 'title', 'units', 'requirements', 'prerequisite_warnings', 'offering_status', 'notes', 'kind']
  const rows = plan.placements
    .slice()
    .sort((a, b) => (a.termId === null ? 1 : b.termId === null ? -1 : compareTerms(a.termId, b.termId)))
    .map((p) => {
      const course = byId.get(p.courseId)
      const listed = p.termId ? (offeringsByCourse.get(p.courseId) ?? []).find((o) => o.termId === p.termId) : undefined
      const prereq = issues.filter((i) => i.placementId === p.id && i.kind.startsWith('prerequisite')).map((i) => i.message)
      const reqs = (requirementHits.get(p.courseId) ?? []).map((h) => `${h.programName}: ${h.label} (preliminary)`)
      return [
        p.termId ? termLabel(p.termId) : 'Unscheduled', p.termId ?? '', p.courseId, course?.title ?? '', course ? unitsLabel(course.units) : '',
        reqs.join('; '), prereq.join(' '), p.termId ? (listed ? 'tentative listing' : 'no published listing') : '',
        [p.note, profile.notes[p.courseId]].filter(Boolean).join(' | '), 'course',
      ]
    })
  // Placeholders and either/or choices: listed for planning, never as requirement credit.
  const slotRows = plan.slots
    .slice()
    .sort((a, b) => (a.termId === null ? 1 : b.termId === null ? -1 : compareTerms(a.termId, b.termId)))
    .map((s) => {
      const u = slotUnits(s, byId)
      return [
        s.termId ? termLabel(s.termId) : 'Unscheduled', s.termId ?? '', s.kind === 'choice' ? (s.options ?? []).join(' or ') : '',
        s.kind === 'choice' ? (s.label || 'Either/or choice') : s.label, `${u.value}${u.exact ? '' : '+'}`,
        s.kind === 'placeholder' && s.requirement ? `${s.requirement.programId}: ${s.requirement.requirementId} (placeholder, not counted)` : '',
        issues.filter((i) => i.slotId === s.id).map((i) => i.message).join(' '), '', s.note ?? '', s.kind,
      ]
    })
  return [header, ...rows, ...slotRows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n'
}
