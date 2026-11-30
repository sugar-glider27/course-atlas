/**
 * Versioned JSON backups of the personal profile. The format follows PROJECT_SPEC §25:
 *   { "format": "courseatlas-backup", "schemaVersion": 1, "exportedAt": "...", "profile": {...}, "plans": [...] }
 * Public university data is never included. Imported files are untrusted: they are parsed as JSON,
 * validated against the profile schema and previewed before anything changes. Text from them is
 * only ever rendered as text.
 */
import { migrate, Profile, PROFILE_SCHEMA_VERSION } from '../models/profile'

export const BACKUP_FORMAT = 'courseatlas-backup'
export const MAX_BACKUP_BYTES = 5_000_000

export function exportBackup(profile: Profile, now = new Date()): string {
  const { plans, ...rest } = profile
  return JSON.stringify({ format: BACKUP_FORMAT, schemaVersion: PROFILE_SCHEMA_VERSION, exportedAt: now.toISOString(), profile: rest, plans }, null, 2)
}

export function backupFileName(profile: Profile, now = new Date()): string {
  return `courseatlas-${profile.kind === 'demo' ? 'demo-' : ''}backup-${now.toISOString().slice(0, 10)}.json`
}

export interface BackupPreview {
  completed: number
  inProgress: number
  programs: string[]
  plans: number
  wishlist: number
  exceptions: number
  unknownCourses: string[]
  unknownPrograms: string[]
  warnings: string[]
  exportedAt: string | null
}

export type ParsedBackup = { ok: true; profile: Profile; preview: BackupPreview } | { ok: false; error: string }

export function parseBackup(text: string, knownCourse: (id: string) => boolean, knownProgram: (id: string) => boolean): ParsedBackup {
  if (text.length > MAX_BACKUP_BYTES) return { ok: false, error: 'This file is too large to be a CourseAtlas backup.' }
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, error: 'This file is not valid JSON.' }
  }
  if (!data || typeof data !== 'object' || (data as { format?: unknown }).format !== BACKUP_FORMAT) {
    return { ok: false, error: 'This file is not a CourseAtlas backup (the "format" field is missing).' }
  }
  const raw = data as { schemaVersion?: unknown; exportedAt?: unknown; profile?: unknown; plans?: unknown }
  if (typeof raw.schemaVersion !== 'number') return { ok: false, error: 'The backup has no schema version.' }
  if (!raw.profile || typeof raw.profile !== 'object') return { ok: false, error: 'The backup has no profile.' }
  const combined = { ...(raw.profile as object), plans: raw.plans, schemaVersion: raw.schemaVersion }
  const migrated = migrate(combined)
  if (migrated === null) return { ok: false, error: 'This backup was made by a newer version of CourseAtlas. Update the app before importing it.' }
  const result = Profile.safeParse(migrated.profile)
  if (!result.success) {
    const issue = result.error.issues[0]
    return { ok: false, error: `The backup does not match the expected format (${issue?.path.join('.') || 'root'}: ${issue?.message ?? 'invalid'}).` }
  }
  const profile = result.data
  const courseIds = new Set<string>([
    ...profile.attempts.flatMap((a) => (a.courseId ? [a.courseId] : [])),
    ...profile.wishlist.map((w) => w.courseId),
    ...profile.plans.flatMap((p) => p.placements.map((x) => x.courseId)),
  ])
  const programIds = new Set([...profile.programs, ...profile.plans.flatMap((p) => p.hypotheticalPrograms)].map((x) => x.programId))
  const warnings: string[] = []
  if (!profile.plans.some((p) => p.id === profile.activePlanId)) warnings.push('The active plan was missing, so the first plan will be used.')
  if (profile.kind === 'demo') warnings.push('This is a backup of the demonstration profile.')
  return {
    ok: true,
    profile: profile.plans.some((p) => p.id === profile.activePlanId) ? profile : { ...profile, activePlanId: profile.plans[0].id },
    preview: {
      completed: profile.attempts.filter((a) => a.status === 'completed').length,
      inProgress: profile.attempts.filter((a) => a.status === 'in-progress').length,
      programs: profile.programs.map((p) => `${p.programId} (${p.catalogYear})`),
      plans: profile.plans.length,
      wishlist: profile.wishlist.length,
      exceptions: profile.exceptions.length,
      unknownCourses: [...courseIds].filter((id) => !knownCourse(id)).sort(),
      unknownPrograms: [...programIds].filter((id) => !knownProgram(id)).sort(),
      warnings,
      exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : null,
    },
  }
}

/** Trigger a browser download of text content. */
export function download(name: string, text: string, type = 'application/json'): void {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
