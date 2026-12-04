import { Bookmark } from 'lucide-react'
import { useState } from 'react'
import { href } from '../app/router'
import { CourseCard } from '../components/courses/CourseCard'
import { StarRating } from '../components/courses/StarRating'
import { PreferenceSelect } from '../components/courses/preferences'
import { Empty, PageHeader, Segmented } from '../components/common/ui'
import { useData } from '../data/DataContext'
import { nextTerm, termLabel } from '../models/terms'
import { setTopicPreference } from '../state/profileActions'
import { useApp } from '../state/store'

/** Topic vocabulary for interests. Course tagging by topic is added with recommendations. */
export const TOPICS = [
  'probability', 'statistics', 'machine learning', 'artificial intelligence', 'optimization', 'numerical analysis', 'algorithms',
  'theoretical mathematics', 'computer systems', 'programming', 'economics', 'finance', 'business', 'biology', 'natural sciences',
  'cognitive science', 'psychology', 'languages', 'history', 'literature', 'politics', 'arts', 'music', 'philosophy',
]

export function Wishlist() {
  const { index } = useData()
  const profile = useApp((s) => s.profile)
  const update = useApp((s) => s.update)
  const [view, setView] = useState<'all' | 'next'>('all')
  const next = nextTerm(profile.currentTerm)
  const items = [...profile.wishlist].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
    .map((w) => index.byId.get(w.courseId))
    .filter((c): c is NonNullable<typeof c> => Boolean(c))
    .filter((c) => view === 'all' || (index.offeringsByCourse.get(c.id) ?? []).some((o) => o.termId === next))
  const departments = ['MATH', 'DSC', 'CSE', 'MGT', 'ECON', 'COGS', 'BILD', 'PHYS', 'CHEM', 'MUS', 'PHIL', 'POLI', 'PSYC', 'HIST', 'LTEN', 'VIS'].filter((d) => index.departments.includes(d))

  return (
    <div className="page">
      <PageHeader title="Wishlist & interests" subtitle="Courses you want to take stay here even when they are unavailable or you are not yet eligible. Interests shape recommendations; they never hide required courses." />
      <section>
        <div className="section-title-row">
          <h2 className="group-title">Saved courses <span className="muted">({profile.wishlist.length})</span></h2>
          <Segmented label="Wishlist view" value={view} onChange={setView} options={[{ value: 'all', label: 'All' }, { value: 'next', label: `Listed for ${termLabel(next)}` }]} />
        </div>
        {items.length === 0 ? (
          <Empty icon={<Bookmark size={26} />} title={view === 'all' ? 'Your wishlist is empty' : `No saved course is listed for ${termLabel(next)}`}>
            {view === 'all' ? <>Use the bookmark on any course in the <a href={href('/explorer')}>Course Explorer</a>.</> : 'Unlisted does not mean unavailable: department schedules are tentative and incomplete.'}
          </Empty>
        ) : <div className="card-grid">{items.map((c) => <CourseCard key={c.id} course={c} footer={<StarRating courseId={c.id} />} />)}</div>}
      </section>

      <section className="interests">
        <h2 className="group-title">Topics</h2>
        <p className="hint">How interested are you in each subject? “Maybe later” ranks courses lower rather than removing them.</p>
        <div className="pref-grid">
          {TOPICS.map((t) => (
            <label key={t} className="pref-item"><span>{t}</span>
              <PreferenceSelect label={`Interest in ${t}`} value={profile.preferences.topics[t] ?? 'neutral'} onChange={(v) => update((p) => setTopicPreference(p, 'topics', t, v))} />
            </label>
          ))}
        </div>
        <h2 className="group-title">Departments</h2>
        <div className="pref-grid">
          {departments.map((d) => (
            <label key={d} className="pref-item"><span className="mono">{d}</span>
              <PreferenceSelect label={`Interest in ${d} courses`} value={profile.preferences.departments[d] ?? 'neutral'} onChange={(v) => update((p) => setTopicPreference(p, 'departments', d, v))} />
            </label>
          ))}
        </div>
      </section>
    </div>
  )
}
