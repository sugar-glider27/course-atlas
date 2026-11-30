/**
 * A small hash router. Routes look like "#/explorer?dept=MATH&course=MATH%20173A". Hash URLs
 * survive reloads on GitHub Pages (no server rewrites) and stay inside the installed app's scope.
 */
import { useSyncExternalStore } from 'react'

export interface Route { path: string; query: URLSearchParams; hash: string }

let cachedHash: string | null = null
let cachedRoute: Route = { path: '/', query: new URLSearchParams(), hash: '' }

function read(): Route {
  const hash = window.location.hash
  if (hash !== cachedHash) {
    cachedHash = hash
    const raw = hash.replace(/^#/, '') || '/'
    const [path, query = ''] = raw.split('?')
    cachedRoute = { path: path || '/', query: new URLSearchParams(query), hash }
  }
  return cachedRoute
}

function subscribe(callback: () => void) {
  window.addEventListener('hashchange', callback)
  return () => window.removeEventListener('hashchange', callback)
}

export function useRoute(): Route {
  return useSyncExternalStore(subscribe, read, read)
}

export type QueryInput = Record<string, string | null | undefined> | URLSearchParams

export function href(path: string, query?: QueryInput): string {
  const params = query instanceof URLSearchParams ? new URLSearchParams(query) : new URLSearchParams()
  if (query && !(query instanceof URLSearchParams)) {
    for (const [k, v] of Object.entries(query)) if (v !== null && v !== undefined && v !== '') params.set(k, v)
  }
  const qs = params.toString()
  return `#${path}${qs ? `?${qs}` : ''}`
}

export function navigate(path: string, query?: QueryInput, { replace = false } = {}): void {
  const target = href(path, query)
  if (replace) window.history.replaceState(null, '', target)
  else window.history.pushState(null, '', target)
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

/** Change some query parameters on the current route. null or '' removes a parameter. */
export function setQuery(changes: Record<string, string | null | undefined>, { replace = true } = {}): void {
  const { path, query } = read()
  const next = new URLSearchParams(query)
  for (const [k, v] of Object.entries(changes)) {
    if (v === null || v === undefined || v === '') next.delete(k)
    else next.set(k, v)
  }
  navigate(path, next, { replace })
}

/** Open the course detail panel over the current page. */
export function openCourse(courseId: string): void {
  setQuery({ course: courseId }, { replace: false })
}
