import { Bookmark, BookmarkCheck } from 'lucide-react'
import type { ReactNode } from 'react'
import { openCourse } from '../../app/router'
import { unitsLabel } from '../../data/indexes'
import { useData } from '../../data/DataContext'
import type { Course } from '../../models/catalog'
import { historyStatus, isWishlisted, toggleWishlist } from '../../state/profileActions'
import { useApp } from '../../state/store'
import { Badge, cx, DeptMark } from '../common/ui'
import { HistoryBadge, levelLabel, OfferingBadge } from './badges'
import { PreferenceBadge } from './preferences'

export function CourseCard({ course, term, extra, dense, highlight, footer }: { course: Course; term?: string; extra?: ReactNode; dense?: boolean; highlight?: boolean; footer?: ReactNode }) {
  const { index } = useData()
  const profile = useApp((s) => s.profile)
  const update = useApp((s) => s.update)
  const saved = isWishlisted(profile, course.id)
  const status = historyStatus(profile, course.id, index.byId)
  const preference = profile.preferences.courses[course.id]
  return (
    <article className={cx('course-card', dense && 'is-dense', highlight && 'is-highlighted')}>
      <button type="button" className="course-card-main" onClick={() => openCourse(course.id)} aria-label={`${course.id}: ${course.title ?? 'untitled'}. Open details`}>
        <div className="course-card-head">
          <DeptMark department={course.department} />
          <span className="course-code mono">{course.id}</span>
          <span className="course-meta">{unitsLabel(course.units)} units · {levelLabel(course.level)}</span>
        </div>
        <div className="course-title">{course.title ?? <span className="muted">Not in the 2026-27 catalog</span>}</div>
        {!dense && (
          <div className="course-badges">
            <HistoryBadge status={status} />
            <OfferingBadge offerings={index.offeringsByCourse.get(course.id)} fromTerm={profile.currentTerm} term={term} />
            {preference && <PreferenceBadge level={preference} />}
            {course.catalogStatus === 'not-in-catalog' && <Badge tone="warn">{course.title ? 'Not in the catalog yet' : 'Provisional entry'}</Badge>}
          </div>
        )}
        {extra}
      </button>
      <button type="button" className={cx('icon-toggle', saved && 'is-on')} aria-pressed={saved}
        aria-label={saved ? `Remove ${course.id} from wishlist` : `Save ${course.id} to wishlist`}
        title={saved ? 'On your wishlist' : 'Save to wishlist'}
        onClick={() => update((p) => void toggleWishlist(p, course.id))}>
        {saved ? <BookmarkCheck size={17} /> : <Bookmark size={17} />}
      </button>
      {footer && <div className="course-card-footer">{footer}</div>}
    </article>
  )
}
