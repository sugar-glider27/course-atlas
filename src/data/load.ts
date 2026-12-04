/**
 * Load the published public dataset. The app lives at …/app/ and the data at …/data/v1/, so
 * URLs are resolved relative to the page. This works on localhost and under the GitHub Pages
 * repository prefix alike.
 */
import type { z } from 'zod'
import { CatalogFile, GeFile, MetadataFile, NamesFile, OfferingsFile } from '../models/catalog'
import { ProgramsFileV2 } from '../models/programs'

export function dataUrl(name: string, base: string = window.location.href): string {
  return new URL(`../data/v1/${name}`, base).toString()
}

async function fetchJson<S extends z.ZodTypeAny>(name: string, schema: S): Promise<z.infer<S>> {
  const response = await fetch(dataUrl(name))
  if (!response.ok) throw new Error(`Could not load ${name} (HTTP ${response.status})`)
  const parsed = schema.safeParse(await response.json())
  if (!parsed.success) throw new Error(`${name} does not match the expected format: ${parsed.error.message.slice(0, 300)}`)
  return parsed.data
}

export async function loadPublicData() {
  const [catalog, offerings, ge, metadata, programs, names] = await Promise.all([
    fetchJson('catalog.json', CatalogFile),
    fetchJson('offerings.json', OfferingsFile),
    fetchJson('ge.json', GeFile),
    fetchJson('metadata.json', MetadataFile),
    fetchJson('programs.json', ProgramsFileV2),
    fetchJson('names.json', NamesFile),
  ])
  return { catalog, offerings, ge, metadata, programs, names }
}
export type PublicData = Awaited<ReturnType<typeof loadPublicData>>
