/**
 * Application state: the active profile (personal or demo) and its save status.
 * Every change autosaves after a short debounce. A failed save is reported loudly and is never
 * silently ignored.
 */
import { create } from 'zustand'
import { emptyProfile, type Profile } from '../models/profile'
import { ProfileStorage, type Backup, type LoadIssue, type ProfileKind } from '../storage/profileStorage'
import { createDemoProfile } from './demoProfile'

export type SaveState =
  | { status: 'saved'; at: string | null }
  | { status: 'pending' }
  | { status: 'error'; message: string }
  | { status: 'blocked'; message: string }

interface AppState {
  kind: ProfileKind
  profile: Profile
  fresh: boolean
  issue: LoadIssue | null
  save: SaveState
  /** Apply a change to a draft copy of the profile, then autosave. */
  update: (recipe: (draft: Profile) => void) => void
  switchTo: (kind: ProfileKind) => void
  /** Replace the active profile (import, reset). Stores a backup of the current one first. */
  replace: (profile: Profile, reason: string) => void
  backups: () => Backup[]
  flush: () => void
  dismissIssue: () => void
}

const storage = new ProfileStorage(safeLocalStorage())
const SAVE_DELAY = 250
let timer: ReturnType<typeof setTimeout> | null = null

function safeLocalStorage(): Storage {
  try {
    const s = window.localStorage
    s.getItem('courseatlas:v1:probe')
    return s
  } catch {
    // Storage disabled (for example, some private-browsing modes): keep data in memory and say so.
    const memory = new Map<string, string>()
    return {
      get length() { return memory.size },
      clear: () => memory.clear(),
      getItem: (k) => memory.get(k) ?? null,
      key: (i) => [...memory.keys()][i] ?? null,
      removeItem: (k) => void memory.delete(k),
      setItem: (k, v) => void memory.set(k, v),
    }
  }
}

function initial(): Pick<AppState, 'kind' | 'profile' | 'fresh' | 'issue' | 'save'> {
  const kind = storage.activeKind()
  const loaded = storage.load(kind, kind === 'demo' ? createDemoProfile : () => emptyProfile('personal'))
  return {
    kind, profile: loaded.profile, fresh: loaded.fresh, issue: loaded.issue ?? null,
    save: loaded.issue?.blockSave ? { status: 'blocked', message: loaded.issue.message } : { status: 'saved', at: loaded.fresh ? null : loaded.profile.updatedAt },
  }
}

export const useApp = create<AppState>((set, get) => {
  const persist = () => {
    timer = null
    const { profile, save } = get()
    if (save.status === 'blocked') return
    try {
      storage.save(profile)
      set({ save: { status: 'saved', at: new Date().toISOString() }, fresh: false })
    } catch (error) {
      set({ save: { status: 'error', message: error instanceof Error && /quota/i.test(error.name + error.message)
        ? 'Browser storage is full, so your latest changes are not saved. Export a backup now.'
        : 'Your latest changes could not be saved in this browser. Export a backup now to keep them.' } })
    }
  }
  const schedule = () => {
    if (get().save.status === 'blocked') return
    if (timer) clearTimeout(timer)
    set({ save: { status: 'pending' } })
    timer = setTimeout(persist, SAVE_DELAY)
  }
  return {
    ...initial(),
    update: (recipe) => {
      const draft = structuredClone(get().profile)
      recipe(draft)
      draft.updatedAt = new Date().toISOString()
      set({ profile: draft })
      schedule()
    },
    switchTo: (kind) => {
      if (kind === get().kind) return
      get().flush()
      storage.setActiveKind(kind)
      const loaded = storage.load(kind, kind === 'demo' ? createDemoProfile : () => emptyProfile('personal'))
      set({ kind, profile: loaded.profile, fresh: loaded.fresh, issue: loaded.issue ?? null,
        save: loaded.issue?.blockSave ? { status: 'blocked', message: loaded.issue.message } : { status: 'saved', at: loaded.profile.updatedAt } })
      if (loaded.fresh && !loaded.issue?.blockSave) schedule()
    },
    replace: (profile, reason) => {
      const { profile: current, fresh, save } = get()
      if (save.status === 'blocked') return
      if (!fresh) storage.backup(current, reason)
      set({ profile: { ...profile, kind: get().kind, updatedAt: new Date().toISOString() } })
      schedule()
    },
    backups: () => storage.backups(),
    flush: () => {
      if (timer) {
        clearTimeout(timer)
        persist()
      }
    },
    dismissIssue: () => set({ issue: null }),
  }
})

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => useApp.getState().flush())
  // Ask the browser to keep this origin's storage (helps with Safari's eviction of unused data).
  void navigator.storage?.persist?.().catch(() => undefined)
}

/** Convenience hook for the active profile. */
export const useProfile = () => useApp((s) => s.profile)
