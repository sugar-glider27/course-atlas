/** Choose declared majors and minors, each with the catalog year it follows. */
import { useData } from '../../data/DataContext'
import { academicYear, parseTerm } from '../../models/terms'
import type { Profile, ProgramSelection } from '../../models/profile'
import { Badge } from '../common/ui'

export function catalogYearFor(entryTerm: string | null): string | null {
  const t = entryTerm ? parseTerm(entryTerm) : null
  if (!t) return null
  const y = academicYear(t)
  return `${y}-${String((y + 1) % 100).padStart(2, '0')}`
}

export function ProgramPicker({ profile, onChange }: { profile: Profile; onChange: (programs: ProgramSelection[]) => void }) {
  const { metadata } = useData()
  const all = metadata.coverage.programs.filter((p) => p.type === 'major' || p.type === 'minor')
  const ids = [...new Set(all.map((p) => p.id))]
  const preferredYear = catalogYearFor(profile.entryTerm)
  return (
    <ul className="plain-list program-picker">
      {ids.map((id) => {
        const versions = all.filter((p) => p.id === id).sort((a, b) => b.catalogYear.localeCompare(a.catalogYear))
        const selected = profile.programs.find((x) => x.programId === id)
        const defaultYear = versions.find((v) => v.catalogYear === preferredYear)?.catalogYear ?? versions[0].catalogYear
        const current = versions.find((v) => v.catalogYear === (selected?.catalogYear ?? defaultYear)) ?? versions[0]
        return (
          <li key={id} className="program-row">
            <label>
              <input type="checkbox" checked={Boolean(selected)} onChange={() => onChange(selected
                ? profile.programs.filter((x) => x.programId !== id)
                : [...profile.programs, { programId: id, catalogYear: defaultYear }])} />{' '}
              {current.name}
            </label>
            <Badge>{current.type}</Badge>
            <select className="select inline-select" aria-label={`Catalog year for ${current.name}`} value={selected?.catalogYear ?? defaultYear} disabled={!selected}
              onChange={(e) => onChange(profile.programs.map((x) => (x.programId === id ? { ...x, catalogYear: e.target.value } : x)))}>
              {versions.map((v) => <option key={v.catalogYear} value={v.catalogYear}>{v.catalogYear} catalog</option>)}
            </select>
            <span className="hint">{current.summary}</span>
          </li>
        )
      })}
    </ul>
  )
}
