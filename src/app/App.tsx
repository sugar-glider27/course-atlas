import { useEffect, type ReactNode } from 'react'
import { AlertTriangle, Loader2 } from 'lucide-react'
import { DataProvider } from '../data/DataContext'
import { CourseDetailPanel } from '../components/courses/CourseDetailPanel'
import { useApp } from '../state/store'
import { cx } from '../components/common/ui'
import { navigate, useRoute } from './router'
import { Sidebar } from './Sidebar'
import { Quarters } from '../pages/Quarters'
import { Home } from '../pages/Home'
import { Explorer } from '../pages/Explorer'
import { MyCourses } from '../pages/MyCourses'
import { Wishlist } from '../pages/Wishlist'
import { Settings } from '../pages/Settings'
import { DataCoverage } from '../pages/DataCoverage'
import { Discover } from '../pages/Discover'
import { Planner } from '../pages/Planner'
import { Requirements } from '../pages/Requirements'
import { Minors } from '../pages/Minors'
import { Welcome } from '../components/Welcome'

const PAGES: Record<string, () => ReactNode> = {
  '/': () => <Home />,
  '/discover': () => <Discover />,
  '/plan': () => <Planner />,
  '/requirements': () => <Requirements />,
  '/minors': () => <Minors />,
  '/quarters': () => <Quarters />,
  '/explorer': () => <Explorer />,
  '/courses': () => <MyCourses />,
  '/wishlist': () => <Wishlist />,
  '/settings': () => <Settings />,
  '/data': () => <DataCoverage />,
}

export function App() {
  useTheme()
  useShortcuts()
  return (
    <DataProvider fallback={(state) => <Splash state={state} />}>
      <Shell />
    </DataProvider>
  )
}

function Shell() {
  const route = useRoute()
  const collapsed = useApp((s) => s.profile.settings.sidebarCollapsed)
  const courseId = route.query.get('course')
  const page = PAGES[route.path] ?? (() => <NotFound />)
  // A new page starts at the top; opening or closing the detail panel keeps the scroll position.
  useEffect(() => { document.getElementById('main')?.scrollTo({ top: 0 }) }, [route.path])
  return (
    <div className={cx('shell', collapsed && 'is-collapsed', courseId && 'has-panel')}>
      <Sidebar />
      <main className="workspace" id="main">
        <Banners />
        <div className="workspace-inner">{page()}</div>
      </main>
      {courseId && <CourseDetailPanel courseId={courseId} />}
      <Welcome />
    </div>
  )
}

function Banners() {
  const issue = useApp((s) => s.issue)
  const save = useApp((s) => s.save)
  const dismiss = useApp((s) => s.dismissIssue)
  return (
    <>
      {save.status === 'error' && (
        <div className="banner tone-danger" role="alert">
          <AlertTriangle size={16} aria-hidden="true" /><span>{save.message}</span>
          <button type="button" className="link-button" onClick={() => navigate('/settings')}>Open backup options</button>
        </div>
      )}
      {issue && (
        <div className="banner tone-warn" role="alert">
          <AlertTriangle size={16} aria-hidden="true" /><span>{issue.message}</span>
          {!issue.blockSave && <button type="button" className="link-button" onClick={dismiss}>Dismiss</button>}
        </div>
      )}
    </>
  )
}

function Splash({ state }: { state: { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready' } }) {
  return (
    <div className="splash">
      <img src={new URL('../atlas.svg', window.location.href).toString()} alt="" width={48} height={48} />
      {state.status === 'error' ? (
        <>
          <p className="splash-title">CourseAtlas could not load its course data.</p>
          <p className="muted">{state.message}</p>
          <button type="button" className="btn btn-primary btn-m" onClick={() => window.location.reload()}>Try again</button>
        </>
      ) : (
        <p className="muted"><Loader2 size={16} className="spin" aria-hidden="true" /> Loading the UC San Diego course data…</p>
      )}
    </div>
  )
}

function NotFound() {
  return <div className="empty"><p className="empty-title">This page doesn't exist.</p><button type="button" className="link-button" onClick={() => navigate('/')}>Go home</button></div>
}

function useTheme() {
  const theme = useApp((s) => s.profile.settings.theme)
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const resolved = theme === 'system' ? (media.matches ? 'dark' : 'light') : theme
      document.documentElement.dataset.theme = resolved
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'dark' ? '#1c1d20' : '#efeee9')
    }
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [theme])
}

function useShortcuts() {
  const update = useApp((s) => s.update)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey
      if (mod && e.key === '\\') {
        e.preventDefault()
        update((p) => { p.settings.sidebarCollapsed = !p.settings.sidebarCollapsed })
      } else if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        navigate('/explorer', { course: new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('course') })
        requestAnimationFrame(() => document.getElementById('explorer-search')?.focus())
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [update])
}
