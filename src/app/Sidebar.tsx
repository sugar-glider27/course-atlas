import {
  Bookmark, CalendarRange, CheckCircle2, CircleAlert, Compass, Database, GraduationCap, House, Layers, ListChecks, Loader2,
  PanelLeftClose, PanelLeftOpen, Search, Settings as SettingsIcon, Table2, UserRound,
} from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { useApp } from '../state/store'
import { cx } from '../components/common/ui'
import { href, useRoute } from './router'

interface Item { path: string; label: string; icon: ReactNode; soon?: boolean }
const ICON = 17
const MAIN: Item[] = [
  { path: '/', label: 'Home', icon: <House size={ICON} /> },
  { path: '/discover', label: 'Discover', icon: <Compass size={ICON} /> },
  { path: '/plan', label: 'My Plan', icon: <CalendarRange size={ICON} /> },
  { path: '/requirements', label: 'Requirements', icon: <ListChecks size={ICON} /> },
  { path: '/minors', label: 'Minors', icon: <Layers size={ICON} /> },
  { path: '/explorer', label: 'Course Explorer', icon: <Search size={ICON} /> },
  { path: '/courses', label: 'My Courses', icon: <GraduationCap size={ICON} /> },
  { path: '/quarters', label: 'Quarters', icon: <Table2 size={ICON} /> },
  { path: '/wishlist', label: 'Wishlist', icon: <Bookmark size={ICON} /> },
]
const FOOTER: Item[] = [
  { path: '/data', label: 'About the data', icon: <Database size={ICON} /> },
  { path: '/settings', label: 'Profile & Settings', icon: <SettingsIcon size={ICON} /> },
]

export function Sidebar() {
  const route = useRoute()
  const collapsed = useApp((s) => s.profile.settings.sidebarCollapsed)
  const kind = useApp((s) => s.kind)
  const wishlistCount = useApp((s) => s.profile.wishlist.length)
  const update = useApp((s) => s.update)
  const course = route.query.get('course')
  // On narrow screens the sidebar is a scrolling strip: keep the current page's icon in view.
  useEffect(() => { document.querySelector('.nav-link.is-active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }, [route.path])
  const link = (item: Item) => {
    const active = route.path === item.path
    return (
      <li key={item.path}>
        <a href={href(item.path, { course })} className={cx('nav-link', active && 'is-active')} aria-current={active ? 'page' : undefined}
          title={collapsed ? item.label : undefined}>
          <span className="nav-icon">{item.icon}</span>
          <span className="nav-label">{item.label}</span>
          {item.soon && <span className="nav-soon" title="In development">soon</span>}
          {item.path === '/wishlist' && wishlistCount > 0 && <span className="nav-count">{wishlistCount}</span>}
        </a>
      </li>
    )
  }
  return (
    <nav className="sidebar" aria-label="Main">
      <div className="sidebar-top">
        <a className="brand" href={href('/')} aria-label="CourseAtlas home">
          <img src={new URL('../atlas.svg', window.location.href).toString()} alt="" width={26} height={26} />
          <span className="brand-name">CourseAtlas</span>
        </a>
        <button type="button" className="sidebar-toggle" onClick={() => update((p) => { p.settings.sidebarCollapsed = !p.settings.sidebarCollapsed })}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={`${collapsed ? 'Expand' : 'Collapse'} sidebar (⌘\\)`}>
          {collapsed ? <PanelLeftOpen size={ICON} /> : <PanelLeftClose size={ICON} />}
        </button>
      </div>
      {kind === 'demo' && (
        <a className="profile-chip is-demo" href={href('/settings')} title="You are exploring the synthetic demonstration profile">
          <UserRound size={15} /><span className="nav-label">Demo profile</span>
        </a>
      )}
      <ul className="nav-list">{MAIN.map(link)}</ul>
      <div className="sidebar-spacer" />
      <ul className="nav-list">{FOOTER.map(link)}</ul>
      <SaveIndicator />
    </nav>
  )
}

function SaveIndicator() {
  const save = useApp((s) => s.save)
  const kind = useApp((s) => s.kind)
  let icon: ReactNode
  let text: string
  switch (save.status) {
    case 'pending': icon = <Loader2 size={14} className="spin" />; text = 'Saving…'; break
    case 'error': icon = <CircleAlert size={14} />; text = 'Not saved'; break
    case 'blocked': icon = <CircleAlert size={14} />; text = 'Saving paused'; break
    default: icon = <CheckCircle2 size={14} />; text = save.at ? 'Saved in this browser' : 'Nothing to save yet'
  }
  return (
    <div className={cx('save-indicator', (save.status === 'error' || save.status === 'blocked') && 'is-problem')} role="status" aria-live="polite"
      title={kind === 'demo' ? 'Changes to the demo profile are saved separately from your own profile' : 'Your data stays in this browser on this device'}>
      {icon}<span className="nav-label">{text}{kind === 'demo' ? ' (demo)' : ''}</span>
    </div>
  )
}
