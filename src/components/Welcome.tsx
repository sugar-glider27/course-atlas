/**
 * First visit: ask whether to explore the demo student, import a backup, or start with an empty profile.
 * Any choice is remembered, so the dialog appears only once.
 */
import { FileUp, GraduationCap, UserRound } from 'lucide-react'
import { useState } from 'react'
import { navigate } from '../app/router'
import { useData } from '../data/DataContext'
import { ImportDialog, parseBackupFor } from '../pages/Settings'
import { useApp } from '../state/store'
import type { ParsedBackup } from '../storage/backup'
import { Modal } from './common/ui'

export function Welcome() {
  const { index, metadata } = useData()
  const firstVisit = useApp((s) => s.firstVisit)
  const finish = useApp((s) => s.finishWelcome)
  const [importing, setImporting] = useState<ParsedBackup | null>(null)
  return (
    <>
      <Modal open={firstVisit} onClose={() => finish('personal')} title="Welcome to CourseAtlas">
        <p>Plan your UC San Diego courses, check prerequisites and track requirements. Everything stays in this browser. How would you like to start?</p>
        <div className="welcome-choices">
          <button type="button" className="welcome-choice" onClick={() => { finish('demo'); navigate('/') }}>
            <GraduationCap size={20} aria-hidden="true" />
            <span><strong>Explore a demo student</strong><span>A fictional Applied Mathematics and Data Science student with courses, a plan and a wishlist.</span></span>
          </button>
          <label className="welcome-choice">
            <FileUp size={20} aria-hidden="true" />
            <span><strong>Upload my data</strong><span>A backup file you exported from CourseAtlas earlier.</span></span>
            <input type="file" accept=".json,application/json" className="sr-only" aria-label="Upload my data" onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              finish('personal')
              setImporting(parseBackupFor(await file.text(), index.byId, metadata.coverage.programs))
            }} />
          </label>
          <button type="button" className="welcome-choice" onClick={() => { finish('personal'); navigate('/courses') }}>
            <UserRound size={20} aria-hidden="true" />
            <span><strong>Start with my own courses</strong><span>Begin with an empty profile and add the courses you've taken.</span></span>
          </button>
        </div>
        <p className="hint">You can switch between your profile and the demo at any time in Profile & Settings.</p>
      </Modal>
      <ImportDialog parsed={importing} onClose={() => setImporting(null)} />
    </>
  )
}
