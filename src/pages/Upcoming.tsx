import { CalendarRange, Compass, ListChecks } from 'lucide-react'
import { href } from '../app/router'
import { Empty, PageHeader } from '../components/common/ui'

const COPY = {
  discover: {
    title: 'Discover', icon: <Compass size={28} />, milestone: 'the prerequisite engine milestone',
    body: 'Pick a quarter and see three overlapping lists: courses relevant to your remaining requirements, courses you want to take, and courses you can take, each with the reasons it appears.',
  },
  plan: {
    title: 'My Plan', icon: <CalendarRange size={28} />, milestone: 'the planner milestone',
    body: 'A drag-and-drop board of future quarters with unit totals, prerequisite-order warnings and offering status, plus alternative plans.',
  },
  requirements: {
    title: 'Requirements', icon: <ListChecks size={28} />, milestone: 'the requirement engine milestone',
    body: 'Applied Mathematics, Data Science, Seventh College and minor requirements evaluated against completed, in-progress and planned courses, including double-major overlap rules.',
  },
}

/** Honest placeholder for pages that are not built yet. No sample data is shown. */
export function Upcoming({ page }: { page: keyof typeof COPY }) {
  const c = COPY[page]
  return (
    <div className="page">
      <PageHeader title={c.title} />
      <Empty icon={c.icon} title={`${c.title} arrives with ${c.milestone}`}>
        <p>{c.body}</p>
        <p>Meanwhile, the <a href={href('/explorer')}>Course Explorer</a> and <a href={href('/courses')}>My Courses</a> work with real data.</p>
      </Empty>
    </div>
  )
}
