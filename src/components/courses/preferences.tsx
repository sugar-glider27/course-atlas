import { Clock, EyeOff, Heart, Sparkles, Minus } from 'lucide-react'
import type { PreferenceLevel } from '../../models/profile'
import type { ReactElement } from 'react'
import { Badge, type Tone } from '../common/ui'

export const PREFERENCE_META: Record<PreferenceLevel, { label: string; tone: Tone; icon: ReactElement }> = {
  strong: { label: 'Strong interest', tone: 'accent', icon: <Sparkles size={13} /> },
  interested: { label: 'Interested', tone: 'accent', icon: <Heart size={13} /> },
  neutral: { label: 'Neutral', tone: 'neutral', icon: <Minus size={13} /> },
  low: { label: 'Maybe later', tone: 'neutral', icon: <Clock size={13} /> },
  avoid: { label: 'Not interested', tone: 'warn', icon: <EyeOff size={13} /> },
}

export function PreferenceBadge({ level }: { level: PreferenceLevel }) {
  const meta = PREFERENCE_META[level]
  return <Badge tone={meta.tone} icon={meta.icon}>{meta.label}</Badge>
}

export function PreferenceSelect({ value, onChange, label }: { value: PreferenceLevel; onChange: (v: PreferenceLevel) => void; label: string }) {
  return (
    <select className="select" aria-label={label} value={value} onChange={(e) => onChange(e.target.value as PreferenceLevel)}>
      {(Object.keys(PREFERENCE_META) as PreferenceLevel[]).map((level) => <option key={level} value={level}>{PREFERENCE_META[level].label}</option>)}
    </select>
  )
}
