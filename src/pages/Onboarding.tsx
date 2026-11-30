/**
 * First-run setup for the personal profile. Every step can be skipped, and the demo is one click
 * away. Only academic information is asked for: no names, student IDs or credentials.
 */
import { useState } from 'react'
import { Button, Field, Modal } from '../components/common/ui'
import { PreferenceSelect } from '../components/courses/preferences'
import { useData } from '../data/DataContext'
import { termLabel, termRange } from '../models/terms'
import type { Profile } from '../models/profile'
import { addAttempt, setTopicPreference } from '../state/profileActions'
import { useApp } from '../state/store'
import { parseCourseList } from '../storage/historyCsv'
import { TOPICS } from './Wishlist'

const STEPS = ['Welcome', 'College', 'Programs', 'Quarters', 'Courses', 'Interests'] as const

export function Onboarding() {
  const kind = useApp((s) => s.kind)
  const profile = useApp((s) => s.profile)
  const update = useApp((s) => s.update)
  const switchTo = useApp((s) => s.switchTo)
  const { metadata, index } = useData()
  const [step, setStep] = useState(0)
  const [completedText, setCompletedText] = useState('')
  const [currentText, setCurrentText] = useState('')
  const open = kind === 'personal' && !profile.onboarding.completedAt && !profile.onboarding.dismissed
  const terms = termRange('2020-FA', '2032-SP')
  const finish = () => update((p) => {
    const add = (text: string, status: 'completed' | 'in-progress') => {
      for (const id of parseCourseList(text).codes) {
        if (index.byId.has(id) && !p.attempts.some((a) => a.courseId === id)) {
          addAttempt(p, { courseId: id, termId: status === 'in-progress' ? p.currentTerm : null, status, credit: 'ucsd' })
        }
      }
    }
    add(completedText, 'completed')
    add(currentText, 'in-progress')
    p.onboarding.completedAt = new Date().toISOString()
  })
  const skipAll = () => update((p) => { p.onboarding.dismissed = true })
  const selectable = metadata.coverage.programs.filter((p) => p.type === 'major' || p.type === 'minor')
  const recognized = (text: string) => parseCourseList(text).codes.filter((id) => index.byId.has(id)).length

  return (
    <Modal open={open} onClose={skipAll} title={`Set up CourseAtlas · ${STEPS[step]}`} wide
      footer={<>
        <span className="step-dots" aria-label={`Step ${step + 1} of ${STEPS.length}`}>{STEPS.map((s, i) => <span key={s} className={i === step ? 'dot is-active' : 'dot'} />)}</span>
        <Button variant="ghost" onClick={skipAll}>Skip setup</Button>
        {step > 0 && <Button onClick={() => setStep(step - 1)}>Back</Button>}
        {step < STEPS.length - 1 ? <Button variant="primary" onClick={() => setStep(step + 1)}>{step === 0 ? 'Get started' : 'Next'}</Button>
          : <Button variant="primary" onClick={finish}>Finish</Button>}
      </>}>
      {step === 0 && (
        <div className="onboarding-intro">
          <p><strong>CourseAtlas helps you see everything you could learn before you graduate</strong>, not just what you must take.</p>
          <p>Your information stays in this browser. There is no account, and nothing is sent anywhere. Each step is optional, and you can change everything later in Profile & Settings.</p>
          <p>Just looking around? <button type="button" className="link-button" onClick={() => switchTo('demo')}>Explore the demo profile instead</button>. It's a fictional student, kept separate from your own profile.</p>
        </div>
      )}
      {step === 1 && (
        <div className="form-grid two">
          <Field label="College"><select className="select" value={profile.college ?? ''} onChange={(e) => update((p) => { p.college = (e.target.value || null) as Profile['college'] })}>
            <option value="">Not set</option><option value="seventh">Seventh College</option></select></Field>
          <Field label="Admission"><select className="select" value={profile.admission ?? ''} onChange={(e) => update((p) => { p.admission = (e.target.value || null) as Profile['admission'] })}>
            <option value="">Not set</option><option value="first-year">First-year</option><option value="transfer">Transfer</option></select></Field>
          <p className="hint span-2">Only Seventh College GE requirements are supported so far.</p>
        </div>
      )}
      {step === 2 && (
        <div>
          <p className="hint">Choose your declared majors and minors. You can explore other programs later without declaring them.</p>
          <ul className="plain-list">
            {selectable.map((p) => {
              const selected = profile.programs.some((x) => x.programId === p.id)
              return <li key={p.id}><label><input type="checkbox" checked={selected} onChange={() => update((d) => {
                d.programs = selected ? d.programs.filter((x) => x.programId !== p.id) : [...d.programs, { programId: p.id, catalogYear: p.catalogYear }]
              })} /> {p.name} <span className="muted">({p.type}, partial rules, {p.catalogYear} catalog)</span></label></li>
            })}
          </ul>
        </div>
      )}
      {step === 3 && (
        <div className="form-grid two">
          <Field label="Entered UC San Diego"><select className="select" value={profile.entryTerm ?? ''} onChange={(e) => update((p) => { p.entryTerm = (e.target.value || null) as Profile['entryTerm'] })}>
            <option value="">Not set</option>{terms.map((t) => <option key={t} value={t}>{termLabel(t)}</option>)}</select></Field>
          <Field label="Current quarter"><select className="select" value={profile.currentTerm} onChange={(e) => update((p) => { p.currentTerm = e.target.value as Profile['currentTerm'] })}>
            {terms.map((t) => <option key={t} value={t}>{termLabel(t)}</option>)}</select></Field>
          <Field label="Expected graduation"><select className="select" value={profile.graduationTerm ?? ''} onChange={(e) => update((p) => { p.graduationTerm = (e.target.value || null) as Profile['graduationTerm'] })}>
            <option value="">Not set</option>{terms.map((t) => <option key={t} value={t}>{termLabel(t)}</option>)}</select></Field>
        </div>
      )}
      {step === 4 && (
        <div className="two-col">
          <Field label="Completed courses" hint={`${recognized(completedText)} recognized. Add quarters and grades later in My Courses.`}>
            <textarea className="textarea mono" rows={8} value={completedText} onChange={(e) => setCompletedText(e.target.value)} placeholder={'MATH 20A\nMATH 20B\nDSC 10'} />
          </Field>
          <Field label={`In progress (${termLabel(profile.currentTerm)})`} hint={`${recognized(currentText)} recognized.`}>
            <textarea className="textarea mono" rows={8} value={currentText} onChange={(e) => setCurrentText(e.target.value)} placeholder={'MATH 180A\nDSC 100'} />
          </Field>
        </div>
      )}
      {step === 5 && (
        <div className="pref-grid">
          {TOPICS.slice(0, 16).map((t) => (
            <label key={t} className="pref-item"><span>{t}</span>
              <PreferenceSelect label={`Interest in ${t}`} value={profile.preferences.topics[t] ?? 'neutral'} onChange={(v) => update((p) => setTopicPreference(p, 'topics', t, v))} />
            </label>
          ))}
        </div>
      )}
    </Modal>
  )
}
