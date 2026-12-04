import { Star } from 'lucide-react'
import { rateCourse } from '../../state/profileActions'
import { useApp } from '../../state/store'

/** How much you want to take a course, 1–5. Rating a course also saves it to the wishlist. */
export function StarRating({ courseId }: { courseId: string }) {
  const rating = useApp((s) => s.profile.wishlist.find((w) => w.courseId === courseId)?.rating ?? 0)
  const update = useApp((s) => s.update)
  return (
    <div className="stars" role="group" aria-label={`How much you want to take ${courseId}: ${rating ? `${rating} of 5` : 'not rated'}`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" className={n <= rating ? 'star is-on' : 'star'} aria-pressed={n === rating}
          aria-label={n === rating ? `Clear the rating of ${courseId}` : `Rate ${courseId} ${n} of 5`} title={n === rating ? 'Clear rating' : `${n} of 5`}
          onClick={() => update((p) => rateCourse(p, courseId, n === rating ? null : n))}><Star size={17} fill={n <= rating ? 'currentColor' : 'none'} aria-hidden="true" /></button>
      ))}
    </div>
  )
}
