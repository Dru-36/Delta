import { useState } from 'react'
import { PageHeader } from '../../components/PageHeader'
import { card, input, well } from '../../components/ui'
import { parseAmount } from '../../domain/amount'
import type { Profile } from '../../db/types'
import { saveProfile } from '../body/ops'
import { useProfile } from '../body/queries'

type Key = 'goal_kcal' | 'goal_protein_g' | 'goal_carb_g' | 'goal_fat_g'

const FIELDS: { key: Key; name: string; unit: string; min: number; max: number }[] = [
  { key: 'goal_kcal', name: 'Calories', unit: 'kcal', min: 800, max: 6000 },
  { key: 'goal_protein_g', name: 'Protein', unit: 'g', min: 0, max: 500 },
  { key: 'goal_carb_g', name: 'Carbs', unit: 'g', min: 0, max: 1000 },
  { key: 'goal_fat_g', name: 'Fat', unit: 'g', min: 0, max: 400 },
]

function GoalRow({ f, profile }: { f: (typeof FIELDS)[number]; profile: Profile | undefined | null }) {
  const [draft, setDraft] = useState<string | null>(null)
  const [error, setError] = useState(false)
  const saved = profile?.[f.key] ?? null
  const text = draft ?? (saved != null ? saved.toLocaleString('en-GB') : '')
  const commit = () => {
    if (draft === null) return
    const n = parseAmount(draft.replace(/[,\s]/g, ''))
    if (draft.trim() === '') {
      setError(false)
      setDraft(null)
      if (saved != null) void saveProfile({ [f.key]: null })
    } else if (n !== null && n >= f.min && n <= f.max) {
      const v = Math.round(n)
      setError(false)
      setDraft(null)
      if (v !== saved) void saveProfile({ [f.key]: v })
    } else setError(true)
  }
  const id = `goal-${f.key}`
  return (
    <div className="flex flex-col gap-1 py-2">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <label htmlFor={id} className="text-[16px] font-semibold">
          {f.name}
        </label>
        <span className="flex items-center gap-2">
          <input
            id={id}
            className={`${input} tabular w-[88px] text-right font-semibold`}
            inputMode="numeric"
            aria-label={`${f.name} goal`}
            aria-invalid={error}
            value={text}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
          />
          <span className="w-7 text-[13px] text-muted">{f.unit}</span>
        </span>
      </div>
      {error && (
        <p className="text-right text-[13px] text-danger" role="alert">
          Enter {f.min.toLocaleString('en-GB')} to {f.max.toLocaleString('en-GB')} {f.unit}.
        </p>
      )}
    </div>
  )
}

/** Settings › Daily goals: the figures Today's Food card measures the Fitbit food log against. */
export function DailyGoalsScreen() {
  const profile = useProfile()
  return (
    <div className="flex flex-col gap-[18px]">
      <PageHeader title="Daily goals" backTo="/settings" />
      <p className="text-[15px] leading-snug text-muted">Today’s Food card measures your Fitbit food log against these.</p>
      {profile !== undefined && (
        <section className={`${card} divide-y divide-line py-1`} aria-label="Daily goals">
          {FIELDS.map((f) => (
            <GoalRow key={f.key} f={f} profile={profile} />
          ))}
        </section>
      )}
      <section className={well}>
        <p className="text-[15px] leading-normal">
          <b>Weekly check.</b> If your weight trend loses less than 0.4 kg a week for two weeks, try 100–150 kcal less; more than 0.8 kg, add 150.
        </p>
      </section>
      <p className="text-[13px] text-muted">Set these from your plan; the Food card shows intake only when they’re empty.</p>
    </div>
  )
}
