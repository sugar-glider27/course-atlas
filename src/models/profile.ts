/**
 * The personal academic profile: the browser-only source of truth for one student.
 *
 * Separate concepts stay in separate fields (PROJECT_SPEC §10):
 * - academic history: `attempts` (completed, in progress, failed, withdrawn)
 * - planning: `plans[].placements` (a course placed in a future term, or unscheduled) and `plans[].slots`
 *   (a placeholder such as "upper-division MATH elective", or an either/or choice between courses)
 * - optional enrollment status: on a placement (enrolled, waitlisted)
 * - personal preference: `preferences` and `wishlist`
 * Derived results (eligibility, requirement progress) are never stored here.
 */
import { z } from 'zod'

/** Version 2 added `plans[].slots`; version 3 added `chosenOptions`; version 4 had wishlist
 *  ratings, which version 5 replaced with the order of the wishlist itself. Version 6 added
 *  `countsToward`. See migrate(). */
export const PROFILE_SCHEMA_VERSION = 6

const termId = z.string().regex(/^\d{4}-(FA|WI|SP|S1|S2|S3)$/, 'Use a term like 2026-FA')
const courseId = z.string().regex(/^[A-Z]{2,7} \d{1,3}[A-Z]{0,3}$/)

export const ATTEMPT_STATUSES = ['completed', 'in-progress', 'failed', 'withdrawn'] as const
export const GRADES = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'D-', 'F', 'P', 'NP', 'S', 'U', 'I', 'W'] as const
export const CREDIT_KINDS = ['ucsd', 'transfer', 'exam'] as const
export const PREFERENCE_LEVELS = ['strong', 'interested', 'neutral', 'low', 'avoid'] as const

export const Attempt = z.object({
  id: z.string(),
  /** Catalog course, or null for a custom course not in the dataset. */
  courseId: courseId.nullable(),
  custom: z.object({ code: z.string().max(40), title: z.string().max(200), units: z.number().min(0).max(40) }).optional(),
  termId: termId.nullable(),
  status: z.enum(ATTEMPT_STATUSES),
  grade: z.enum(GRADES).optional(),
  /** Units actually earned or attempted when they differ from the catalog (variable-unit courses). */
  units: z.number().min(0).max(40).optional(),
  credit: z.enum(CREDIT_KINDS),
  /** For transfer or exam credit: what it is (e.g. "AP Calculus BC, score 5"). */
  source: z.string().max(200).optional(),
  notes: z.string().max(2000).optional(),
})
export type Attempt = z.infer<typeof Attempt>

export const EXCEPTION_KINDS = ['prerequisite-waiver', 'substitution', 'equivalency', 'elective-petition', 'requirement-waiver'] as const
export const ExceptionRecord = z.object({
  id: z.string(),
  kind: z.enum(EXCEPTION_KINDS),
  /** "approved" is official. "hoped" is a petition the student hopes to receive, and never counts as official. */
  status: z.enum(['approved', 'hoped']),
  courseId: courseId.optional(),
  /** The course the exception applies to: the waived course, or the course being substituted for. */
  targetCourseId: courseId.optional(),
  requirementId: z.string().optional(),
  description: z.string().max(2000),
  recordedAt: z.string(),
})
export type ExceptionRecord = z.infer<typeof ExceptionRecord>

export const PreferenceLevel = z.enum(PREFERENCE_LEVELS)
export type PreferenceLevel = z.infer<typeof PreferenceLevel>

export const ProgramSelection = z.object({
  programId: z.string(),
  catalogYear: z.string().regex(/^\d{4}-\d{2}$/),
})
export type ProgramSelection = z.infer<typeof ProgramSelection>

export const Placement = z.object({
  id: z.string(),
  courseId: courseId,
  /** null = unscheduled (in the plan's tray). */
  termId: termId.nullable(),
  enrollment: z.enum(['enrolled', 'waitlisted', 'not-enrolled']).optional(),
  note: z.string().max(1000).optional(),
})
export type Placement = z.infer<typeof Placement>

/**
 * A plan slot that is not (yet) a specific course.
 * - placeholder: "Seventh Alternatives: Arts" or "upper-division MATH elective", optionally linked to a
 *   requirement. It counts toward units but never toward a requirement.
 * - choice: "MATH 189 or CSE 21". Each option is checked, and none counts toward a requirement until one is picked.
 */
export const SLOT_KINDS = ['placeholder', 'choice'] as const
export const PlanSlot = z.object({
  id: z.string(),
  kind: z.enum(SLOT_KINDS),
  /** null = unscheduled (in the plan's tray). */
  termId: termId.nullable(),
  label: z.string().max(80),
  /** Placeholder units. Choices take their units from the options. */
  units: z.number().min(0).max(12).optional(),
  requirement: z.object({ programId: z.string(), catalogYear: z.string(), requirementId: z.string() }).optional(),
  options: z.array(courseId).max(6).optional(),
  note: z.string().max(1000).optional(),
}).superRefine((s, ctx) => {
  if (s.kind === 'placeholder' && !s.label.trim()) ctx.addIssue({ code: 'custom', message: 'A placeholder needs a label.' })
  if (s.kind === 'choice' && (s.options?.length ?? 0) < 2) ctx.addIssue({ code: 'custom', message: 'An either/or choice needs at least two courses.' })
})
export type PlanSlot = z.infer<typeof PlanSlot>

export const Plan = z.object({
  id: z.string(),
  name: z.string().min(1).max(80),
  createdAt: z.string(),
  terms: z.array(termId),
  placements: z.array(Placement),
  slots: z.array(PlanSlot),
  hypotheticalPrograms: z.array(ProgramSelection),
  pinnedAllocations: z.array(z.object({ courseId: courseId, programId: z.string(), requirementId: z.string() })),
  graduationTerm: termId.nullable().optional(),
  preferredUnits: z.number().min(0).max(40).nullable().optional(),
})
export type Plan = z.infer<typeof Plan>

export const Profile = z.object({
  schemaVersion: z.literal(PROFILE_SCHEMA_VERSION),
  kind: z.enum(['personal', 'demo']),
  createdAt: z.string(),
  updatedAt: z.string(),
  university: z.literal('ucsd'),
  college: z.enum(['seventh']).nullable(),
  admission: z.enum(['first-year', 'transfer']).nullable(),
  entryTerm: termId.nullable(),
  currentTerm: termId,
  graduationTerm: termId.nullable(),
  /** Officially declared programs. Hypothetical programs live on plans. */
  programs: z.array(ProgramSelection),
  attempts: z.array(Attempt),
  exceptions: z.array(ExceptionRecord),
  preferences: z.object({
    courses: z.record(courseId, PreferenceLevel),
    departments: z.record(z.string(), PreferenceLevel),
    topics: z.record(z.string(), PreferenceLevel),
  }),
  /** In order: the course the student wants most comes first. */
  wishlist: z.array(z.object({ courseId: courseId, addedAt: z.string(), targetTermId: termId.nullable().optional() })),
  notes: z.record(courseId, z.string().max(4000)),
  workload: z.object({ preferredUnits: z.number().min(0).max(40) }),
  plans: z.array(Plan).min(1),
  activePlanId: z.string(),
  settings: z.object({
    theme: z.enum(['system', 'light', 'dark']),
    sidebarCollapsed: z.boolean(),
    lastBackupAt: z.string().nullable(),
  }),
  /** Courses the student wants to count toward particular majors (program IDs). Others are divided automatically. */
  countsToward: z.record(courseId, z.array(z.string()).min(1)),
  /** Sequences the student picked where a requirement offers several. They narrow suggestions, never credit. */
  chosenOptions: z.array(z.object({ programId: z.string(), requirementId: z.string(), options: z.array(z.string()) })),
  onboarding: z.object({ completedAt: z.string().nullable(), dismissed: z.boolean() }),
})
export type Profile = z.infer<typeof Profile>

export function newId(prefix: string): string {
  const random = globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  return `${prefix}_${random}`
}

/** UCSD quarters: Fall from mid-September, Winter from January, Spring from late March, Summer from late June. */
export function termForDate(d: Date): string {
  const y = d.getFullYear()
  const m = d.getMonth() + 1
  const day = d.getDate()
  if (m === 1 || m === 2 || (m === 3 && day < 25)) return `${y}-WI`
  if (m < 6 || (m === 6 && day < 20)) return `${y}-SP`
  if (m < 9 || (m === 9 && day < 20)) return `${y}-S1`
  return `${y}-FA`
}

export function emptyProfile(kind: 'personal' | 'demo' = 'personal', now = new Date()): Profile {
  const stamp = now.toISOString()
  const current = termForDate(now)
  const planId = newId('plan')
  return {
    schemaVersion: PROFILE_SCHEMA_VERSION, kind, createdAt: stamp, updatedAt: stamp, university: 'ucsd',
    college: null, admission: null, entryTerm: null,
    currentTerm: (current.endsWith('-S1') ? `${now.getFullYear()}-FA` : current) as Profile['currentTerm'],
    graduationTerm: null, programs: [], attempts: [], exceptions: [],
    preferences: { courses: {}, departments: {}, topics: {} }, wishlist: [], notes: {},
    workload: { preferredUnits: 16 },
    plans: [{ id: planId, name: 'Main plan', createdAt: stamp, terms: [], placements: [], slots: [], hypotheticalPrograms: [], pinnedAllocations: [] }],
    activePlanId: planId,
    settings: { theme: 'system', sidebarCollapsed: false, lastBackupAt: null },
    countsToward: {}, chosenOptions: [],
    onboarding: { completedAt: null, dismissed: false },
  }
}

/**
 * Bring stored or imported data up to the current schema. Each future version adds one step here.
 * Returns null for data from a *newer* app version, which must not be downgraded silently.
 */
export function migrate(raw: unknown): { profile: unknown; migratedFrom?: number } | null {
  if (!raw || typeof raw !== 'object') return { profile: raw }
  const version = (raw as { schemaVersion?: unknown }).schemaVersion
  if (typeof version === 'number' && version > PROFILE_SCHEMA_VERSION) return null
  let profile = raw as Record<string, unknown>
  // 1 → 2: plans gained `slots` (placeholders and either/or choices). Existing plans get none.
  if (version === 1) {
    const plans = profile.plans
    profile = {
      ...profile, schemaVersion: 2,
      plans: Array.isArray(plans) ? plans.map((p) => (p && typeof p === 'object' && !('slots' in p) ? { ...p, slots: [] } : p)) : plans,
    }
  }
  // 2 → 3: no sequences chosen yet.
  if (profile.schemaVersion === 2) profile = { ...profile, schemaVersion: 3, chosenOptions: [] }
  // 3 or 4 → 5: the wishlist is ordered, most wanted first. Version 4 ratings give the starting order.
  if (profile.schemaVersion === 3 || profile.schemaVersion === 4) {
    const list = profile.wishlist as { rating?: number }[] | undefined
    profile = {
      ...profile, schemaVersion: 5,
      wishlist: Array.isArray(list) ? [...list].sort((a, b) => (b?.rating ?? 0) - (a?.rating ?? 0)).map((w) => (w && typeof w === 'object' ? { ...w, rating: undefined } : w)) : list,
    }
  }
  // 5 → 6: courses are divided between majors automatically.
  if (profile.schemaVersion === 5) profile = { ...profile, schemaVersion: 6, countsToward: {} }
  return version === PROFILE_SCHEMA_VERSION ? { profile } : { profile, migratedFrom: typeof version === 'number' ? version : undefined }
}
