import { clockText } from '../../life/services/phoneTimes'
import type { PhoneLimits, PhoneView } from './phoneView'

const C = 150
const R = 122
const BAND = 24
const DAY = 24 * 60

function point(minutes: number, radius: number): [number, number] {
  const angle = (minutes / DAY) * 2 * Math.PI - Math.PI / 2
  return [C + radius * Math.cos(angle), C + radius * Math.sin(angle)]
}

function arc(from: number, to: number): string {
  const [x, y] = point(from, R)
  const [x2, y2] = point(to, R)
  return `M${x.toFixed(2)} ${y.toFixed(2)}A${R} ${R} 0 ${to - from > DAY / 2 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`
}

/** The day on a 24-hour ring, midnight on top: each use, the night, the set times and the unlocks. */
export function PhoneClock({ view, limit }: { view: PhoneView; limit: PhoneLimits }) {
  // A live day shows the night it woke from; a finished one, the night it ended with.
  const last = view.rows.at(-1)?.down ?? null
  const night: [number, number] | null =
    view.first === null
      ? null
      : view.live
        ? [Math.max(0, (last ?? 0) - DAY), view.first]
        : view.down !== null
          ? [view.down, DAY + view.first]
          : null
  return (
    <svg
      viewBox="0 0 300 300"
      role="img"
      aria-label={`${view.unlocks ?? 'No'} unlocks`}
      className="mx-auto block w-full max-w-[300px]"
    >
      <circle cx={C} cy={C} r={R} fill="none" stroke="var(--surface-2)" strokeWidth={BAND} />
      {night && night[1] > night[0] && (
        <path d={arc(...night)} fill="none" stroke="var(--sage)" strokeWidth={BAND} />
      )}
      {view.sessions.map(([start, end], i) => (
        <path
          key={i}
          d={arc(start, Math.max(end ?? start, start + 3))}
          fill="none"
          stroke="var(--fg)"
          strokeWidth={BAND}
        />
      ))}
      {[limit.up, limit.down].map((m) => {
        const [x, y] = point(m, R - 17)
        const [x2, y2] = point(m, R + 17)
        const line = { x1: x, y1: y, x2, y2 }
        return (
          <g key={m}>
            <line {...line} stroke="var(--surface)" strokeWidth={6} />
            <line {...line} stroke="var(--accent)" strokeWidth={2.5} />
          </g>
        )
      })}
      {[0, 360, 720, 1080].map((m) => {
        const [x, y] = point(m, 94)
        return (
          <text
            key={m}
            x={x}
            y={y + 4}
            textAnchor="middle"
            className="tabular"
            fontSize={12}
            fontWeight={500}
            fill="var(--muted)"
          >
            {clockText(m).slice(0, 2)}
          </text>
        )
      })}
      <text x={C} y={160} textAnchor="middle" className="figure" fontSize={76} fill="var(--fg)">
        {view.unlocks ?? '–'}
      </text>
      <text x={C} y={182} textAnchor="middle" fontSize={15} fill="var(--muted)">
        {view.unlocks === 1 ? 'unlock' : 'unlocks'}
      </text>
    </svg>
  )
}
