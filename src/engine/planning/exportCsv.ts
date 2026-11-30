/**
 * Export a plan as CSV for Excel or Google Sheets. Cells that a spreadsheet could interpret as a
 * formula (starting with = + - @, a tab or a carriage return) are prefixed with an apostrophe.
 */
import type { Course, Offering } from '../../models/catalog'
import type { Plan, Profile } from '../../models/profile'
import { unitsLabel } from '../../data/indexes'
import { compareTerms, termLabel } from '../../models/terms'
import type { RequirementHit } from '../requirements/preliminary'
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
  const header = ['quarter', 'term_id', 'course_code', 'title', 'units', 'requirements', 'prerequisite_warnings', 'offering_status', 'notes']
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
        [p.note, profile.notes[p.courseId]].filter(Boolean).join(' | '),
      ]
    })
  return [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n'
}
