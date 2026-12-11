/**
 * Browser persistence for personal data. All keys are namespaced "courseatlas:v1:", because
 * GitHub Pages projects on the same host share one origin. The "v1" names the storage layout, not the
 * profile schema: the profile document carries its own schemaVersion and is migrated on load.
 *
 * Guarantees:
 * - Corrupt or invalid stored data is copied aside (never deleted) before a fresh profile is used.
 * - Data written by a newer app version is left untouched, and saving is blocked so it can't be overwritten.
 * - Replacing a profile first stores a backup (the last three are kept).
 * - The personal profile and the synthetic demo profile live in separate keys.
 */
import { emptyProfile, migrate, Profile } from '../models/profile'

export const PREFIX = 'courseatlas:v1:'
export type ProfileKind = 'personal' | 'demo'
const KEY = {
  active: `${PREFIX}active`,
  profile: (kind: ProfileKind) => `${PREFIX}profile:${kind}`,
  backups: `${PREFIX}backups`,
  quarantine: (stamp: string) => `${PREFIX}unreadable:${stamp}`,
}
const MAX_BACKUPS = 3

export interface LoadIssue {
  kind: 'unreadable' | 'newer-version'
  message: string
  quarantineKey?: string
  /** When true, saving must stay off so the original data is not overwritten. */
  blockSave: boolean
}

export interface Backup { savedAt: string; reason: string; profile: Profile }

export class ProfileStorage {
  constructor(private readonly store: Storage) {}

  activeKind(): ProfileKind {
    return this.store.getItem(KEY.active) === 'demo' ? 'demo' : 'personal'
  }

  /** True before the student has chosen how to start (no active profile recorded and no saved personal profile). */
  isFirstVisit(): boolean {
    return this.store.getItem(KEY.active) === null && !this.has('personal')
  }

  setActiveKind(kind: ProfileKind): void {
    this.store.setItem(KEY.active, kind)
  }

  has(kind: ProfileKind): boolean {
    return this.store.getItem(KEY.profile(kind)) !== null
  }

  load(kind: ProfileKind, fallback: () => Profile = () => emptyProfile(kind)): { profile: Profile; issue?: LoadIssue; fresh: boolean } {
    const raw = this.store.getItem(KEY.profile(kind))
    if (raw === null) return { profile: fallback(), fresh: true }
    let parsedJson: unknown
    try {
      parsedJson = JSON.parse(raw)
    } catch {
      return { profile: fallback(), fresh: true, issue: this.quarantine(raw, 'The saved profile could not be read (it is not valid JSON).') }
    }
    const migrated = migrate(parsedJson)
    if (migrated === null) {
      return {
        profile: fallback(), fresh: true,
        issue: { kind: 'newer-version', blockSave: true, message: 'This profile was saved by a newer version of CourseAtlas. It has been left untouched, and changes made now will not be saved over it. Reload the latest version of the app.' },
      }
    }
    const result = Profile.safeParse(migrated.profile)
    if (!result.success) {
      return { profile: fallback(), fresh: true, issue: this.quarantine(raw, `The saved profile did not match the expected format: ${result.error.issues[0]?.message ?? 'unknown problem'}.`) }
    }
    return { profile: result.data, fresh: false }
  }

  /** Throws when the browser refuses to store data (for example, storage is full or disabled). */
  save(profile: Profile): void {
    this.store.setItem(KEY.profile(profile.kind), JSON.stringify(profile))
  }

  remove(kind: ProfileKind): void {
    this.store.removeItem(KEY.profile(kind))
  }

  backups(): Backup[] {
    try {
      const list = JSON.parse(this.store.getItem(KEY.backups) ?? '[]') as Backup[]
      if (!Array.isArray(list)) return []
      // Backups saved by an older schema are migrated, not dropped.
      return list.flatMap((b) => {
        const parsed = Profile.safeParse(migrate(b.profile)?.profile)
        return parsed.success ? [{ ...b, profile: parsed.data }] : []
      })
    } catch {
      return []
    }
  }

  backup(profile: Profile, reason: string, now = new Date()): void {
    const list = [{ savedAt: now.toISOString(), reason, profile }, ...this.backups()].slice(0, MAX_BACKUPS)
    this.store.setItem(KEY.backups, JSON.stringify(list))
  }

  private quarantine(raw: string, message: string): LoadIssue {
    const key = KEY.quarantine(new Date().toISOString())
    try {
      this.store.setItem(key, raw)
      return { kind: 'unreadable', blockSave: false, message: `${message} A copy was kept in browser storage under “${key}”.`, quarantineKey: key }
    } catch {
      return { kind: 'unreadable', blockSave: true, message: `${message} It could not be copied aside, so it has been left in place and changes will not be saved until you export a backup and reset.` }
    }
  }
}
