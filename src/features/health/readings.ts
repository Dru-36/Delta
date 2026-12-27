import { dialLabel } from '../../components/dialMath'
import type { IconName } from '../../components/Icon'
import type { HealthScores } from '../../domain/health'

export interface Reading {
  key: 'sleep' | 'recovery' | 'strain'
  label: string
  icon: IconName
  /** "89", "3/7" while recovery builds its baseline, or null with no reading. */
  text: string | null
  unit: '%' | ''
  /** The whole reading in words, for screen readers. */
  aria: string
}

/**
 * The three health readings as text, for the looks that draw them without rings (the scoreboard's plates,
 * the body, the full-screen numbers). The same figures and spoken labels as the dials (HealthDials.tsx).
 */
export function readings(s: HealthScores | null): Reading[] {
  const sleep = s?.sleep.performance ? String(Math.round(s.sleep.performance.score)) : null
  const r = s?.recovery
  const calibrating =
    r?.status === 'calibrating' && (r.nights < r.needed || r.reason === 'stale-baseline')
      ? { nights: Math.min(r.nights, r.needed), needed: r.needed }
      : undefined
  const scored = r?.status === 'scored' ? r : null
  const recovery = scored ? String(Math.round(scored.score)) : null
  const strain = s?.strain.value != null ? s.strain.value.toFixed(1) : null
  return [
    {
      key: 'sleep',
      label: 'Sleep',
      icon: 'sleep',
      text: sleep,
      unit: sleep ? '%' : '',
      aria: dialLabel('Sleep', { value: sleep, percent: true }),
    },
    {
      key: 'recovery',
      label: 'Recovery',
      icon: 'recovery',
      text: recovery ?? (calibrating ? `${calibrating.nights}/${calibrating.needed}` : null),
      unit: recovery ? '%' : '',
      aria: dialLabel('Recovery', {
        value: recovery,
        percent: true,
        band: scored?.band,
        calibrating,
      }),
    },
    {
      key: 'strain',
      label: 'Strain',
      icon: 'strain',
      text: strain,
      unit: '',
      aria: dialLabel('Strain', {
        value: strain,
        max: 21,
        target: strain ? s!.strain.target : null,
      }),
    },
  ]
}
