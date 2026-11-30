/** Zod schemas for the published public dataset (public/data/v1). Mirrors scripts/build_data.py. */
import { z } from 'zod'

export const VerificationStatus = z.enum(['verified', 'auto-parsed', 'needs-review', 'unknown'])
export type VerificationStatus = z.infer<typeof VerificationStatus>

export type Prereq =
  | { type: 'none' }
  | { type: 'course'; courseId: string; minimumGrade?: string; concurrentAllowed?: boolean }
  | { type: 'all'; children: Prereq[] }
  | { type: 'any'; children: Prereq[] }
  | { type: 'standing'; minimum: string }
  | { type: 'permission'; description: string }
  | { type: 'exam'; description: string }
  | { type: 'program'; programIds: string[] }
  | { type: 'unknown'; rawText: string }

export const Prereq: z.ZodType<Prereq> = z.lazy(() =>
  z.discriminatedUnion('type', [
    z.object({ type: z.literal('none') }),
    z.object({
      type: z.literal('course'), courseId: z.string(),
      minimumGrade: z.string().optional(), concurrentAllowed: z.boolean().optional(),
    }),
    z.object({ type: z.literal('all'), children: z.array(Prereq).min(1) }),
    z.object({ type: z.literal('any'), children: z.array(Prereq).min(1) }),
    z.object({ type: z.literal('standing'), minimum: z.string() }),
    z.object({ type: z.literal('permission'), description: z.string() }),
    z.object({ type: z.literal('exam'), description: z.string() }),
    z.object({ type: z.literal('program'), programIds: z.array(z.string()) }),
    z.object({ type: z.literal('unknown'), rawText: z.string() }),
  ]),
)

export const Units = z.union([
  z.number(),
  z.object({ min: z.number(), max: z.number(), options: z.array(z.number()).optional() }),
])
export type Units = z.infer<typeof Units>

export const SourceReference = z.object({
  url: z.string().url(),
  sourceType: z.string(),
  catalogYear: z.string().optional(),
  retrievedAt: z.string().optional(),
  verifiedAt: z.string().optional(),
  notes: z.string().optional(),
})
export type SourceReference = z.infer<typeof SourceReference>

export const Course = z.object({
  id: z.string(),
  department: z.string(),
  number: z.string(),
  title: z.string().nullable(),
  units: Units.nullable(),
  level: z.enum(['lower', 'upper', 'graduate', 'other']),
  catalogStatus: z.enum(['listed', 'not-in-catalog']),
  prerequisites: Prereq,
  prerequisiteVerification: VerificationStatus,
  prerequisiteNotes: z.array(z.string()),
  prerequisiteText: z.string().nullable(),
  crossListedIds: z.array(z.string()),
  sequenceIds: z.array(z.string()),
  remoteVariantOf: z.string().nullable().optional(),
  restrictionText: z.array(z.string()),
  creditExclusionText: z.array(z.string()),
  reviewedCreditExclusions: z.array(z.string()).optional(),
  repeatableText: z.array(z.string()),
  summary: z.string().nullable().optional(),
  tags: z.array(z.string()),
  /** Rule-based topic hints (data/catalog/topic-rules.json), not official classifications. */
  topics: z.array(z.string()),
  tier: z.enum(['core', 'referenced']),
  referencedBy: z.array(z.string()).optional(),
  sources: z.array(SourceReference),
})
export type Course = z.infer<typeof Course>

export const CatalogFile = z.object({ schemaVersion: z.literal(1), catalogYear: z.string(), courses: z.array(Course) })

export const OfferingStatus = z.enum(['scheduled', 'tentative', 'typical-pattern', 'not-offered', 'historical'])
export type OfferingStatus = z.infer<typeof OfferingStatus> | 'unknown'

export const Offering = z.object({
  courseId: z.string(),
  termId: z.string().regex(/^\d{4}-(FA|WI|SP|S1|S2|S3)$/),
  status: OfferingStatus,
  instructors: z.array(z.string()).optional(),
  topic: z.string().optional(),
  sourceId: z.string(),
})
export type Offering = z.infer<typeof Offering>

export const OfferingsFile = z.object({
  schemaVersion: z.literal(1),
  sources: z.record(z.string(), SourceReference.extend({ url: z.string() })),
  offerings: z.array(Offering),
})

export const GeCourse = z.object({
  id: z.string(), listedAs: z.string(), title: z.string(), group: z.string().nullable(),
  annotations: z.array(z.string()), bundleWith: z.array(z.string()).optional(),
})
export const GeFile = z.object({
  schemaVersion: z.literal(1), college: z.string(), pathway: z.string(), source: SourceReference,
  sections: z.array(z.object({
    heading: z.string(), courses: z.array(GeCourse),
    notes: z.array(z.object({ group: z.string().nullable(), text: z.string() })),
  })),
})
export type GeFile = z.infer<typeof GeFile>

export const MetadataFile = z.object({
  schemaVersion: z.literal(1),
  builtAt: z.string(),
  catalogYear: z.string(),
  coverage: z.object({
    coreDepartments: z.array(z.string()),
    coreDescription: z.string(),
    referencedDescription: z.string(),
    courses: z.number(),
    coreCourses: z.number(),
    referencedCourses: z.number(),
    notInCatalog: z.array(z.string()),
    prerequisiteVerification: z.record(z.string(), z.number()),
    unresolvedPrerequisiteReferences: z.number(),
    offeringTerms: z.array(z.string()),
    offeringNotes: z.string(),
    programs: z.array(z.object({
      id: z.string(), name: z.string(), type: z.string(), catalogYear: z.string(), coverage: z.string(), summary: z.string(),
    })),
    programNotes: z.string(),
  }).passthrough(),
})
export type MetadataFile = z.infer<typeof MetadataFile>

/** Hand-encoded program rules (data/programs/programs.json). Partial; see each program's coverage. */
export const ProgramRequirement = z.object({
  id: z.string(),
  label: z.string(),
  group: z.string(),
  courseIds: z.array(z.string()),
  sourceIds: z.array(z.string()),
  count: z.number().optional(),
  units: z.number().optional(),
  aggregate: z.enum(['all', 'upper']).optional(),
  alternatives: z.array(z.array(z.string())).optional(),
  manual: z.string().optional(),
  admission: z.enum(['first-year', 'transfer']).optional(),
  minimumGrade: z.string().optional(),
  letterGradeOnly: z.boolean().optional(),
})
export type ProgramRequirement = z.infer<typeof ProgramRequirement>

export const Program = z.object({
  id: z.string(), name: z.string(), type: z.enum(['major', 'minor', 'college', 'university']), catalogYear: z.string(),
  coverage: z.enum(['partial', 'full']), summary: z.string(), sourceIds: z.array(z.string()), requirements: z.array(ProgramRequirement),
})
export type Program = z.infer<typeof Program>

export const ProgramsFile = z.object({
  schemaVersion: z.literal(1),
  catalogYear: z.string(),
  sources: z.record(z.string(), z.object({ title: z.string(), url: z.string(), sourceType: z.string(), retrievedAt: z.string() }).passthrough()),
  policies: z.record(z.string(), z.unknown()),
  programs: z.array(Program),
})
