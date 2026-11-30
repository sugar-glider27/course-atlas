import { ListChecks } from 'lucide-react'
import { href } from '../app/router'
import { Empty, PageHeader } from '../components/common/ui'

const COPY = {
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
