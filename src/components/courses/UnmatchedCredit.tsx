/**
 * Custom credit named exactly like a UC San Diego course ("MATH 20A") is not matched to requirements,
 * because another school's code can look the same. This offers to count it as the UCSD course.
 */
import { useData } from '../../data/DataContext'
import { normalizeCourseId } from '../../models/courseId'
import { countAsCourse } from '../../state/profileActions'
import { useApp } from '../../state/store'
import { Button } from '../common/ui'

export function UnmatchedCredit() {
  const { index } = useData()
  const attempts = useApp((s) => s.profile.attempts)
  const update = useApp((s) => s.update)
  const matches = attempts.flatMap((a) => {
    const id = !a.courseId && a.custom ? normalizeCourseId(a.custom.code) : null
    return id && index.byId.has(id) && !attempts.some((x) => x.courseId === id) ? [{ attemptId: a.id, courseId: id }] : []
  })
  if (matches.length === 0) return null
  const names = matches.map((m) => m.courseId).join(', ')
  return (
    <div className="callout callout-action" role="status">
      <span><strong>{names}</strong> {matches.length === 1 ? 'is' : 'are'} recorded as custom credit, so {matches.length === 1 ? "it doesn't" : "they don't"} count toward requirements.</span>
      <Button size="s" variant="primary" onClick={() => update((p) => { for (const m of matches) countAsCourse(p, m.attemptId, m.courseId) })}>Count as the UC San Diego {matches.length === 1 ? 'course' : 'courses'}</Button>
    </div>
  )
}
