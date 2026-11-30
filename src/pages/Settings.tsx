import { Download, RotateCcw, Trash2, Upload, UserRound } from 'lucide-react'
import { useState } from 'react'
import { Badge, Button, Field, Modal, PageHeader, Segmented } from '../components/common/ui'
import { useData } from '../data/DataContext'
import { emptyProfile, type Profile } from '../models/profile'
import { isTermId, termLabel, termRange } from '../models/terms'
import { createDemoProfile } from '../state/demoProfile'
import { useApp } from '../state/store'
import { backupFileName, download, exportBackup, parseBackup, type ParsedBackup } from '../storage/backup'

export function Settings() {
  const { index, metadata } = useData()
  const profile = useApp((s) => s.profile)
  const kind = useApp((s) => s.kind)
  const update = useApp((s) => s.update)
  const switchTo = useApp((s) => s.switchTo)
  const replace = useApp((s) => s.replace)
  const backups = useApp((s) => s.backups)()
  const standalone = typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches
  const [importing, setImporting] = useState<ParsedBackup | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)

  const exportNow = () => {
    download(backupFileName(profile), exportBackup(profile))
    update((p) => { p.settings.lastBackupAt = new Date().toISOString() })
  }

  return (
    <div className="page narrow">
      <PageHeader title="Profile & Settings" subtitle="Everything here is stored in this browser only. CourseAtlas has no accounts and sends your data nowhere." />

      <section className="settings-section">
        <h2>Which profile</h2>
        <div className="profile-switch">
          <button type="button" className={kind === 'personal' ? 'profile-option is-active' : 'profile-option'} onClick={() => switchTo('personal')} aria-pressed={kind === 'personal'}>
            <UserRound size={18} /><span><strong>My profile</strong><span className="muted">Your own history and plans</span></span>
          </button>
          <button type="button" className={kind === 'demo' ? 'profile-option is-active' : 'profile-option'} onClick={() => switchTo('demo')} aria-pressed={kind === 'demo'}>
            <UserRound size={18} /><span><strong>Demo profile</strong><span className="muted">A fictional student for exploring the app</span></span>
          </button>
        </div>
        <p className="hint">The two profiles are stored separately. Switching never changes or overwrites either one.</p>
        {kind === 'demo' && <Button icon={<RotateCcw size={16} />} onClick={() => { if (window.confirm('Reset the demo profile to its original state?')) replace(createDemoProfile(), 'Reset demo profile') }}>Reset the demo</Button>}
      </section>

      <AcademicProfile />

      <section className="settings-section">
        <h2>Appearance</h2>
        <Segmented label="Theme" value={profile.settings.theme} onChange={(theme) => update((p) => { p.settings.theme = theme })}
          options={[{ value: 'system', label: 'Match system' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
      </section>

      <section className="settings-section">
        <h2>Backup and restore</h2>
        <p>Browser storage belongs to this browser on this device. Clearing website data removes it.{standalone
          ? ' You are using the installed app, which keeps its own storage, separate from Safari tabs.'
          : ' If you add CourseAtlas to the Dock in Safari, the installed app keeps its own storage, separate from this tab. Move your data with a backup.'}</p>
        <p className="hint">Last exported backup: {profile.settings.lastBackupAt ? new Date(profile.settings.lastBackupAt).toLocaleString() : 'never'}</p>
        <div className="button-row">
          <Button variant="primary" icon={<Download size={16} />} onClick={exportNow}>Export backup</Button>
          <label className="btn btn-secondary btn-m file-button">
            <Upload size={16} /><span>Import backup…</span>
            <input type="file" accept=".json,application/json" className="sr-only" onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) setImporting(parseFile(await file.text()))
            }} />
          </label>
        </div>
        {backups.length > 0 && (
          <details className="disclosure">
            <summary>Automatic backups ({backups.length})</summary>
            <p className="hint">Made automatically before an import or reset replaced a profile. The last three are kept.</p>
            <ul className="plain-list">
              {backups.map((b) => (
                <li key={b.savedAt} className="backup-row">
                  <span>{new Date(b.savedAt).toLocaleString()} · {b.reason} · {b.profile.kind === 'demo' ? 'demo' : 'personal'} profile, {b.profile.attempts.length} courses</span>
                  <Button size="s" onClick={() => { if (window.confirm('Restore this backup? Your current profile will be backed up first.')) replace(b.profile, 'Restore automatic backup') }}>Restore</Button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section className="settings-section danger-zone">
        <h2>Reset</h2>
        <p>Erase the {kind === 'demo' ? 'demo' : 'personal'} profile in this browser. A backup is kept automatically, but export one first if you want a copy outside the browser.</p>
        <Button variant="danger" icon={<Trash2 size={16} />} onClick={() => setConfirmReset(true)}>Clear {kind === 'demo' ? 'demo' : 'my'} data…</Button>
      </section>

      <ImportDialog parsed={importing} onClose={() => setImporting(null)} />
      <ResetDialog open={confirmReset} onClose={() => setConfirmReset(false)} />
    </div>
  )

  function parseFile(text: string): ParsedBackup {
    return parseBackup(text, (id) => index.byId.has(id), (id) => metadata.coverage.programs.some((p) => p.id === id))
  }
}

function AcademicProfile() {
  const { metadata } = useData()
  const profile = useApp((s) => s.profile)
  const update = useApp((s) => s.update)
  const terms = termRange('2020-FA', '2032-SP')
  const selectable = metadata.coverage.programs.filter((p) => p.type === 'major' || p.type === 'minor')
  return (
    <section className="settings-section">
      <h2>Academic profile</h2>
      <div className="form-grid two">
        <Field label="College"><select className="select" value={profile.college ?? ''} onChange={(e) => update((p) => { p.college = (e.target.value || null) as Profile['college'] })}>
          <option value="">Not set</option><option value="seventh">Seventh College</option></select></Field>
        <Field label="Admission"><select className="select" value={profile.admission ?? ''} onChange={(e) => update((p) => { p.admission = (e.target.value || null) as Profile['admission'] })}>
          <option value="">Not set</option><option value="first-year">First-year</option><option value="transfer">Transfer</option></select></Field>
        <Field label="Entered UC San Diego"><TermSelect value={profile.entryTerm} terms={terms} onChange={(t) => update((p) => { p.entryTerm = t })} /></Field>
        <Field label="Current quarter"><TermSelect value={profile.currentTerm} terms={terms} required onChange={(t) => update((p) => { if (t) p.currentTerm = t })} /></Field>
        <Field label="Expected graduation"><TermSelect value={profile.graduationTerm} terms={terms} onChange={(t) => update((p) => { p.graduationTerm = t })} /></Field>
        <Field label="Preferred units per quarter" hint="A personal workload preference, not a university limit.">
          <input className="input" type="number" min={0} max={40} value={profile.workload.preferredUnits}
            onChange={(e) => update((p) => { p.workload.preferredUnits = Math.max(0, Math.min(40, Number(e.target.value) || 0)) })} /></Field>
      </div>
      <h3>Declared programs</h3>
      <p className="hint">Officially declared majors and minors. To explore a minor without declaring it, use a hypothetical program in a plan (coming with the planner).</p>
      <ul className="plain-list">
        {selectable.map((p) => {
          const selected = profile.programs.some((x) => x.programId === p.id)
          return (
            <li key={p.id} className="program-row">
              <label><input type="checkbox" checked={selected} onChange={() => update((d) => {
                d.programs = selected ? d.programs.filter((x) => x.programId !== p.id) : [...d.programs, { programId: p.id, catalogYear: p.catalogYear }]
              })} /> {p.name}</label>
              <Badge>{p.type}</Badge><Badge tone="warn" title={p.summary}>Partial rules · {p.catalogYear}</Badge>
            </li>
          )
        })}
      </ul>
      <p className="hint">Only 2026-27 rules are encoded so far. Rules for the 2024-25 catalog, which may apply to students who entered in 2024, are being added.</p>
    </section>
  )
}

function TermSelect({ value, terms, onChange, required }: { value: string | null; terms: string[]; onChange: (t: Profile['currentTerm'] | null) => void; required?: boolean }) {
  return (
    <select className="select" value={value ?? ''} onChange={(e) => onChange(isTermId(e.target.value) ? (e.target.value as Profile['currentTerm']) : null)}>
      {!required && <option value="">Not set</option>}
      {terms.map((t) => <option key={t} value={t}>{termLabel(t)}</option>)}
    </select>
  )
}

function ImportDialog({ parsed, onClose }: { parsed: ParsedBackup | null; onClose: () => void }) {
  const replace = useApp((s) => s.replace)
  const kind = useApp((s) => s.kind)
  return (
    <Modal open={parsed !== null} onClose={onClose} title="Import a backup"
      footer={parsed?.ok ? <>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button variant="primary" onClick={() => { replace(parsed.profile, 'Import backup'); onClose() }}>Replace the {kind === 'demo' ? 'demo' : 'current'} profile</Button>
      </> : <Button onClick={onClose}>Close</Button>}>
      {parsed && !parsed.ok && <p className="tone-text-danger" role="alert">{parsed.error} Nothing was changed.</p>}
      {parsed?.ok && (
        <>
          <p>Check what this backup contains. Your current profile will be backed up automatically before it is replaced.</p>
          <dl className="kv">
            <div><dt>Exported</dt><dd>{parsed.preview.exportedAt ? new Date(parsed.preview.exportedAt).toLocaleString() : 'Unknown'}</dd></div>
            <div><dt>Completed courses</dt><dd>{parsed.preview.completed}</dd></div>
            <div><dt>In progress</dt><dd>{parsed.preview.inProgress}</dd></div>
            <div><dt>Programs</dt><dd>{parsed.preview.programs.join(', ') || 'None'}</dd></div>
            <div><dt>Saved plans</dt><dd>{parsed.preview.plans}</dd></div>
            <div><dt>Wishlist</dt><dd>{parsed.preview.wishlist}</dd></div>
            <div><dt>Exceptions</dt><dd>{parsed.preview.exceptions}</dd></div>
          </dl>
          {parsed.preview.unknownCourses.length > 0 && <p className="tone-text-warn">Not in the current dataset (kept, but shown as unknown): {parsed.preview.unknownCourses.join(', ')}</p>}
          {parsed.preview.unknownPrograms.length > 0 && <p className="tone-text-warn">Unknown programs: {parsed.preview.unknownPrograms.join(', ')}</p>}
          {parsed.preview.warnings.map((w) => <p key={w} className="hint">{w}</p>)}
        </>
      )}
    </Modal>
  )
}

function ResetDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const replace = useApp((s) => s.replace)
  const kind = useApp((s) => s.kind)
  const [text, setText] = useState('')
  const close = () => { setText(''); onClose() }
  return (
    <Modal open={open} onClose={close} title={`Clear the ${kind === 'demo' ? 'demo' : 'personal'} profile?`}
      footer={<>
        <Button variant="ghost" onClick={close}>Cancel</Button>
        <Button variant="danger" disabled={text !== 'clear'} onClick={() => { replace(kind === 'demo' ? createDemoProfile() : emptyProfile('personal'), 'Clear profile'); close() }}>Clear profile</Button>
      </>}>
      <p>This erases courses, plans, wishlist, notes and settings for this profile in this browser. An automatic backup is kept, and you can restore it from Backup and restore.</p>
      <Field label='Type "clear" to confirm'><input className="input" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" /></Field>
    </Modal>
  )
}
