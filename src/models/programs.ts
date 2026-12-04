/** Program requirement schema (version 2). Mirrors data/programs/<year>/*.json and scripts/build_data.py. */
import { z } from 'zod'

export const CourseSet = z.object({
  courses: z.array(z.string()).optional(),
  ranges: z.array(z.object({ dept: z.string(), min: z.number(), max: z.number() })).optional(),
  exclude: z.array(z.string()).optional(),
  any: z.boolean().optional(),
  level: z.enum(['lower', 'upper']).optional(),
  geSection: z.string().optional(),
  includeRemote: z.boolean().optional(),
  bundlesNeedReview: z.array(z.string()).optional(),
  /** At most `max` courses from each sub-list may count (e.g. "one of BISP 193, 195, 196, 197 or 199"). */
  limits: z.array(z.object({ courses: z.array(z.string()).min(1), max: z.number().int().nonnegative() })).optional(),
})
export type CourseSet = z.infer<typeof CourseSet>

export const OptionPart = z.union([
  z.object({ all: z.array(z.string()) }),
  z.object({ count: z.number().int().positive(), from: z.array(z.string()) }),
])
export type OptionPart = z.infer<typeof OptionPart>

export const SequenceOption = z.object({
  label: z.string(),
  area: z.string().optional(),
  /** Courses used by this option may also count elsewhere in the program (e.g. an honors substitution). */
  shared: z.boolean().optional(),
  parts: z.array(OptionPart).min(1),
})
export type SequenceOption = z.infer<typeof SequenceOption>

export const Rule = z.discriminatedUnion('type', [
  z.object({ type: z.literal('choose'), count: z.number().int().positive(), from: CourseSet }),
  z.object({ type: z.literal('units'), units: z.number().positive(), from: CourseSet }),
  z.object({ type: z.literal('sequences'), choose: z.number().int().positive(), distinctAreas: z.boolean().optional(), options: z.array(SequenceOption).min(1) }),
  z.object({ type: z.literal('aggregate'), count: z.number().int().positive().optional(), units: z.number().positive().optional(), from: CourseSet }),
  z.object({ type: z.literal('manual'), instructions: z.string() }),
])
export type Rule = z.infer<typeof Rule>

export const Requirement = z.object({
  id: z.string(),
  group: z.string(),
  label: z.string(),
  /** The requirement's wording from the source. */
  text: z.string(),
  rule: Rule,
  admission: z.enum(['first-year', 'transfer']).optional(),
  minimumGrade: z.string().optional(),
  letterGrade: z.boolean().optional(),
  sourceIds: z.array(z.string()).optional(),
  notes: z.array(z.string()).optional(),
  verification: z.enum(['verified', 'needs-review']).optional(),
})
export type Requirement = z.infer<typeof Requirement>

export const ProgramV2 = z.object({
  schemaVersion: z.literal(2),
  id: z.string(),
  name: z.string(),
  type: z.enum(['major', 'minor', 'college', 'university']),
  degree: z.string().optional(),
  code: z.string().optional(),
  catalogYear: z.string(),
  coverage: z.enum(['partial', 'full']),
  summary: z.string(),
  /** Upper-division units the major takes in all, as the catalog states. Limits sharing in a double major. */
  upperDivisionUnits: z.number().optional(),
  sources: z.record(z.string(), z.object({ title: z.string(), url: z.string(), sourceType: z.string(), retrievedAt: z.string().optional(), catalogYear: z.string().optional() })),
  defaults: z.object({ minimumGrade: z.string().optional(), letterGrade: z.boolean().optional(), sourceIds: z.array(z.string()).optional() }).optional(),
  overlap: z.object({ withOtherPrograms: z.enum(['allowed', 'restricted']), text: z.string(), sourceIds: z.array(z.string()) }).optional(),
  notes: z.array(z.string()).optional(),
  requirements: z.array(Requirement),
})
export type ProgramV2 = z.infer<typeof ProgramV2>

const PolicySources = z.array(z.string())
export const OverlapPolicies = z.object({
  schemaVersion: z.literal(1),
  sources: z.record(z.string(), z.object({ title: z.string(), url: z.string(), sourceType: z.string() }).passthrough()),
  doubleMajor: z.object({ uniqueUpperUnits: z.number(), text: z.string(), sourceIds: PolicySources }),
  majorMinor: z.object({
    maxSharedUpperCourses: z.number(), maxSharedUpperUnits: z.number(),
    /** "all-majors": one limit across every major the student has; "per-major": a separate limit for each. */
    scope: z.enum(['all-majors', 'per-major']),
    text: z.string(), sourceIds: PolicySources, notes: z.string().optional(),
  }),
  incompatible: z.array(z.object({ programs: z.tuple([z.string(), z.string()]), catalogYears: z.array(z.string()), text: z.string(), sourceIds: PolicySources })),
})
export type OverlapPolicies = z.infer<typeof OverlapPolicies>

export const ProgramsFileV2 = z.object({ schemaVersion: z.literal(2), programs: z.array(ProgramV2), policies: OverlapPolicies })
