import { ExternalLink } from 'lucide-react'
import { Badge, PageHeader } from '../components/common/ui'
import { useData } from '../data/DataContext'
import { termLabel } from '../models/terms'

/** What the published dataset contains, and what it does not. */
export function DataCoverage() {
  const { metadata, ge } = useData()
  const c = metadata.coverage
  const v = c.prerequisiteVerification
  const sources = (c as unknown as { offeringSources?: Record<string, { url: string; retrievedAt?: string }> }).offeringSources ?? {}
  return (
    <div className="page narrow">
      <PageHeader title="About the data" subtitle="CourseAtlas is an unofficial planning aid. Check important decisions with official UC San Diego resources and your advisors." />
      <section className="settings-section">
        <h2>Courses</h2>
        <p>{c.coreDescription} {c.referencedDescription}</p>
        <dl className="kv">
          <div><dt>Published courses</dt><dd>{c.courses.toLocaleString()}</dd></div>
          <div><dt>MATH, DSC and CSE</dt><dd>{c.coreCourses}</dd></div>
          <div><dt>Other departments (referenced)</dt><dd>{c.referencedCourses}</dd></div>
          <div><dt>Catalog year</dt><dd>{metadata.catalogYear} catalog of record</dd></div>
          <div><dt>Dataset built</dt><dd>{metadata.builtAt}</dd></div>
        </dl>
        <h3>Prerequisite information</h3>
        <ul className="plain-list">
          <li><Badge tone="ok">Verified</Badge> {v.verified ?? 0} confirmed by a person against the catalog</li>
          <li><Badge>Parsed from catalog</Badge> {v['auto-parsed'] ?? 0} read automatically, with explicit grouping</li>
          <li><Badge tone="warn">Needs review</Badge> {v['needs-review'] ?? 0} with ambiguous wording, exam routes or unrecognized text</li>
          <li><Badge tone="warn">Unknown</Badge> {v.unknown ?? 0} courses with no catalog entry</li>
        </ul>
        <p className="hint">Unknown or unreviewed conditions are never treated as satisfied.</p>
        {c.notInCatalog.length > 0 && (
          <details className="disclosure"><summary>Courses listed by departments or programs but missing from the catalog ({c.notInCatalog.length})</summary>
            <p className="mono small">{c.notInCatalog.join(', ')}</p></details>
        )}
      </section>
      <section className="settings-section">
        <h2>Offerings</h2>
        <p>{c.offeringNotes}</p>
        <p>Quarters with published listings: {c.offeringTerms.map(termLabel).join(', ')}.</p>
        <ul className="plain-list">
          {Object.entries(sources).map(([k, s]) => <li key={k}><a className="source-link" href={s.url} target="_blank" rel="noreferrer"><ExternalLink size={13} /> {k}</a>{s.retrievedAt ? <span className="muted">, retrieved {s.retrievedAt}</span> : null}</li>)}
        </ul>
      </section>
      <section className="settings-section">
        <h2>Programs</h2>
        <p>{c.programNotes}</p>
        <ul className="plain-list">
          {c.programs.map((p) => <li key={p.id}><strong>{p.name}</strong> <Badge>{p.type}</Badge> <Badge tone={p.coverage === 'full' ? 'ok' : 'warn'}>{p.coverage} · {p.catalogYear}</Badge><br /><span className="muted">{p.summary}</span></li>)}
        </ul>
      </section>
      <section className="settings-section">
        <h2>General education</h2>
        <p>Seventh College first-year approved lists, collected from the college website. Rules written as prose on that page (for example “any upper-division language course”) are not yet applied automatically.</p>
        <a className="source-link" href={ge.source.url} target="_blank" rel="noreferrer"><ExternalLink size={13} /> Seventh College degree requirements</a>
      </section>
    </div>
  )
}
