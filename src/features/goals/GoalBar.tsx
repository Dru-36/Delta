import type { PaceStatus } from '../../life/features/goals/goalPace'

/** Progress bar with a tick at where the goal should be today. */
export function GoalBar({
  percent,
  expected,
  status,
}: {
  percent: number
  expected: number | null
  status: PaceStatus
}) {
  const tick = status === 'behind' ? 'bg-danger' : 'bg-accent'
  return (
    <div
      role="img"
      aria-label={`${Math.round(percent)} percent done${expected != null ? `, expected ${Math.round(expected)}` : ''}`}
      className="relative h-1.5 rounded-[3px] bg-surface-2"
    >
      <div
        className="h-1.5 rounded-[3px] bg-fg"
        style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
      />
      {expected != null && (
        <span
          className={`absolute -top-[3px] h-3 w-0.5 ${tick}`}
          style={{ left: `calc(${Math.min(100, Math.max(0, expected))}% - 1px)` }}
        />
      )}
    </div>
  )
}

export const paceColor = (status: PaceStatus) =>
  status === 'behind' ? 'text-danger' : status === 'no_deadline' ? 'text-muted' : 'text-[var(--pr)]'
