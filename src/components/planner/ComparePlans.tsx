/** Side-by-side comparison of every plan. All plans share the same history. */
import { useMemo, type ReactNode } from 'react'
import { setQuery } from '../../app/router'
import { useData } from '../../data/DataContext'
import { comparePlans, type PlanMetrics } from '../../engine/planning/compare'
import { termLabel } from '../../models/terms'
import { useApp } from '../../state/store'
import { Badge, Button } from '../common/ui'

const SEASON_SHORT: Record<string, string> = { FA: 'Fa', WI: 'Wi', SP: 'Sp', S1: 'Su1', S2: 'Su2', S3: 'Su3' }
/** "2027-WI" → "Wi 27". */
const short = (t: string) => `${SEASON_SHORT[t.slice(5)] ?? t.slice(5)} ${t.slice(2, 4)}`

export function ComparePlans() {
  const { index, metadata, programs } = useData()
  const profile = useApp((s) => s.profile)
  const updatePlan = useApp((s) => s.updatePlan)
  const metrics = useMemo(() => comparePlans({
    profile, byId: index.byId, offeringsByCourse: index.offeringsByCourse, programs: programs.programs, policies: programs.policies, offeringTerms: metadata.coverage.offeringTerms,
  }), [profile, index, programs, metadata])
  const programKeys = [...new Map(metrics.flatMap((m) => m.programs.map((p) => [`${p.programId}|${p.catalogYear}`, p] as const))).values()]

  const row = (label: ReactNode, cell: (m: PlanMetrics) => ReactNode, hint?: string, key?: string) => (
    <tr key={key}>
      <th scope="row">{label}{hint && <span className="hint block">{hint}</span>}</th>
      {metrics.map((m) => <td key={m.planId} className={m.planId === profile.activePlanId ? 'is-active' : undefined}>{cell(m)}</td>)}
    </tr>
  )

  return (
    <div className="compare">
      <p className="hint">Every plan shares your actual history. Requirement counts exclude manual checks. A graduation quarter appears only when a plan covers every requirement and has no definite problems.</p>
      <div className="compare-scroll">
        <table className="compare-table">
          <thead>
            <tr>
              <th scope="col"><span className="sr-only">Metric</span></th>
              {metrics.map((m) => (
                <th key={m.planId} scope="col" className={m.planId === profile.activePlanId ? 'is-active' : undefined}>
                  <div className="compare-head">
                    <span>{m.name}</span>
                    {m.planId === profile.activePlanId ? <Badge tone="accent">Active</Badge> : (
                      <Button size="s" onClick={() => { updatePlan('Switch plan', (p) => { p.activePlanId = m.planId }); setQuery({ compare: null }) }}>Open</Button>
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {row('Projected graduation', (m) => m.graduation.assessable
              ? <strong>{termLabel(m.graduation.term)}</strong>
              : <span className="muted">Not assessable: {m.graduation.reason}</span>)}
            {programKeys.map((pk) => row(
              <>{pk.name} <span className="muted small">({pk.catalogYear})</span></>,
              (m) => {
                const p = m.programs.find((x) => x.programId === pk.programId && x.catalogYear === pk.catalogYear)
                if (!p) return <span className="muted">Not in this plan</span>
                return (
                  <span>
                    {p.hypothetical && <><Badge tone="info">Hypothetical</Badge>{' '}</>}
                    <strong>{p.covered}</strong> of {p.total} covered
                    <span className="muted small block">{p.completed} completed · {p.uncovered} not covered{p.manual ? ` · ${p.manual} manual` : ''}</span>
                  </span>
                )
              },
              undefined, `${pk.programId}|${pk.catalogYear}`,
            ))}
            {row('Planned units', (m) => <><strong>{m.totalUnits}{m.partialUnits ? '+' : ''}</strong> in {m.terms.length} quarters</>)}
            {row('Units by quarter', (m) => (
              <div className="compare-terms">
                {m.unitsByTerm.map((t) => (
                  <span key={t.termId} className={t.overPreference ? 'term-units is-over' : 'term-units'} title={t.overPreference ? `Above your preferred ${m.preferredUnits} units (a personal preference)` : undefined}>
                    {short(t.termId)} <strong>{t.units}{t.partial ? '+' : ''}</strong>
                  </span>
                ))}
              </div>
            ), 'Highlighted: above your preferred load')}
            {row('Problems', (m) => (
              <span>{m.issues.error > 0 ? <Badge tone="danger">{m.issues.error} {m.issues.error === 1 ? 'problem' : 'problems'}</Badge> : <span className="muted">None</span>}
                {m.issues.warning > 0 && <> <Badge tone="warn">{m.issues.warning} to check</Badge></>}</span>
            ))}
            {row('Offering uncertainty', (m) => <span>{m.listed} of {m.scheduled} scheduled courses listed for their quarter{m.unlisted ? <span className="muted small block">{m.unlisted} with no published listing (unknown, not unavailable)</span> : null}</span>)}
            {row('Wishlist courses included', (m) => <>{m.wishlistIncluded} of {m.wishlistTotal}</>)}
            {row('Might take', (m) => <>{m.unscheduled}</>)}
            {row('Placeholders and choices', (m) => m.openSlots.placeholders + m.openSlots.choices === 0 ? <span className="muted">None</span>
              : <>{m.openSlots.placeholders} placeholder{m.openSlots.placeholders === 1 ? '' : 's'} · {m.openSlots.choices} either/or</>, 'Not counted toward requirements until a course is chosen')}
          </tbody>
        </table>
      </div>
    </div>
  )
}
