import { useEffect, useMemo, useRef, useState } from 'react'
import { CheckIcon, ChevronLeft, ChevronRight, PlusIcon } from '../../components/icons'
import { useNow } from '../../components/useNow'
import { btn, chip, well } from '../../components/ui'
import {
  isPlanLocked,
  plannedSummary,
  type DayBlock,
  type PlanHabit,
} from '../../life/data/dayPlan'
import { checkinLook, checkinSpot } from '../../life/features/plan/checkinTimeline'
import { useBlocks } from '../../life/services/planQueries'
import { displayColor } from '../../life/shared/lib/palette'
import { shiftISODate } from '../../life/shared/lib/dates'
import { todayISODate } from '../../life/shared/lib/money'
import { BlockSheet, type SheetState } from './BlockSheet'
import {
  blockBox,
  blockKind,
  canStep,
  commitableHabits,
  dateLabel,
  formatRange,
  hourMarks,
  hourStart,
  nowOffset,
  placeableHabits,
  PX_PER_MIN,
  timelineHeight,
} from './planLayout'

const GUTTER = 'left-12'

/** The day's plan as a timeline: today by default, a date switcher, add, and tap a block to edit. */
export function PlanView() {
  const today = todayISODate()
  const [date, setDate] = useState(today)
  const plan = useBlocks(date)
  const now = new Date(useNow(30_000))
  const minute = now.getHours() * 60 + now.getMinutes()
  const [sheet, setSheet] = useState<SheetState | null>(null)
  const scroller = useRef<HTMLDivElement>(null)

  const isToday = date === today
  const editable = plan ? !isPlanLocked(date, today, plan.started) : false
  const windowStart = plan?.window.startHour
  const shown = plan?.date === date

  // Open scrolled to now (today) or to the first block, inside the timeline's own scroll area.
  useEffect(() => {
    if (!plan || !shown || !scroller.current) return
    const first = plan.blocks[0]
    const target = isToday
      ? nowOffset(minute, plan.window)
      : first
        ? blockBox(first, plan.window).top
        : 0
    scroller.current.scrollTop = Math.max(0, (target ?? 0) - 90)
    // Once per date: not on every minute tick or edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, shown, windowStart])

  const unplaced = useMemo(
    () =>
      plan && editable ? [...placeableHabits(plan.onPlan), ...commitableHabits(plan.onPlan)] : [],
    [plan, editable],
  )

  return (
    <section className="flex flex-col gap-3 pt-3" aria-label="Day plan">
      <div className="flex items-center gap-1">
        <button
          className="press grid size-11 shrink-0 place-items-center text-accent"
          aria-label="Previous day"
          onClick={() => setDate(shiftISODate(date, -1))}
        >
          <ChevronLeft />
        </button>
        <div className="min-w-0 flex-1 text-center">
          <button
            className="press min-h-11 px-2 text-[20px] font-bold tracking-[-0.02em] disabled:opacity-100"
            disabled={isToday}
            aria-label={isToday ? 'Today' : `${dateLabel(date, today)}, back to today`}
            onClick={() => setDate(today)}
          >
            {dateLabel(date, today)}
          </button>
          {plan && plan.blocks.length > 0 && (
            <p className="-mt-1 text-[13px] text-muted">
              {plannedSummary(plan.blocks, plan.window)}
            </p>
          )}
        </div>
        <button
          className="press grid size-11 shrink-0 place-items-center text-accent disabled:opacity-30"
          aria-label="Next day"
          disabled={!canStep(date, today, 1)}
          onClick={() => setDate(shiftISODate(date, 1))}
        >
          <ChevronRight />
        </button>
        <button
          className={btn.icon}
          aria-label="Add a block"
          disabled={!editable}
          onClick={() => setSheet({ kind: 'add' })}
        >
          <PlusIcon />
        </button>
      </div>

      {plan && !editable && (
        <p className={`${well} text-[13px] text-muted`}>
          This day has started; its plan is fixed. Tap a block to mark it done.
        </p>
      )}

      {unplaced.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <p className="eyebrow">Not placed yet</p>
          <div className="flex flex-wrap gap-2">
            {unplaced.map((row) => (
              <button
                key={row.habit.id}
                className={chip(false)}
                onClick={() => setSheet({ kind: 'add', habitId: row.habit.id })}
              >
                {row.habit.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {!plan ? (
        <div className="h-64 motion-safe:animate-pulse rounded-2xl bg-surface-2" aria-hidden />
      ) : (
        <div
          ref={scroller}
          className="max-h-[68svh] overflow-y-auto rounded-2xl border border-line bg-surface"
        >
          <div className="relative" style={{ height: timelineHeight(plan.window) }}>
            {hourMarks(plan.window).map((hour) => (
              <button
                key={hour}
                disabled={!editable}
                aria-label={`Add a block at ${hourStart(hour)}`}
                onClick={() => setSheet({ kind: 'add', start: hourStart(hour) })}
                className="absolute inset-x-0 border-t border-line/70 text-left active:bg-surface-2 disabled:active:bg-transparent"
                style={{
                  top: (hour - plan.window.startHour) * 60 * PX_PER_MIN,
                  height: 60 * PX_PER_MIN,
                }}
              >
                <span className="mono absolute top-1 left-2 text-[11px] text-ghost">
                  {hourStart(hour)}
                </span>
              </button>
            ))}
            {plan.blocks.map((block) => (
              <TimelineBlock
                key={block.id ?? `${block.habitId}-${block.checkinId}`}
                block={block}
                plan={plan}
                today={today}
                editable={editable}
                onOpen={() => setSheet({ kind: 'edit', block })}
              />
            ))}
            {isToday && nowOffset(minute, plan.window) != null && (
              <div
                className="pointer-events-none absolute inset-x-0 z-10 flex items-center"
                style={{ top: nowOffset(minute, plan.window)! }}
                aria-hidden
              >
                <span className="ml-10 size-2 rounded-full bg-accent" />
                <span className="h-px flex-1 bg-accent" />
              </div>
            )}
          </div>
        </div>
      )}

      {plan && plan.blocks.length === 0 && editable && (
        <p className="text-center text-[13px] text-muted">
          Nothing planned. Tap an hour, or the plus, to add a block.
        </p>
      )}

      {plan && (
        <BlockSheet
          state={sheet}
          plan={plan}
          today={today}
          editable={editable}
          fromMinute={isToday ? minute : undefined}
          onClose={() => setSheet(null)}
        />
      )}
    </section>
  )
}

function habitOf(block: DayBlock, onPlan: PlanHabit[]): PlanHabit | undefined {
  return block.habitId ? onPlan.find((row) => row.habit.id === block.habitId) : undefined
}

function TimelineBlock({
  block,
  plan,
  today,
  editable,
  onOpen,
}: {
  block: DayBlock
  plan: NonNullable<ReturnType<typeof useBlocks>>
  today: string
  editable: boolean
  onOpen: () => void
}) {
  const kind = blockKind(block)
  const row = habitOf(block, plan.onPlan)
  const spot = checkinSpot(block, plan.onPlan)
  const look = spot ? checkinLook(spot.item, plan.date < today) : undefined
  const done =
    kind === 'block' ? Boolean(block.done) : look === 'done' || (kind === 'habit' && row?.done)
  const missed = look === 'missed'
  const { top, height } = blockBox(block, plan.window)
  const name = row
    ? spot
      ? `${row.habit.name} · ${spot.item.checkin.label}`
      : row.habit.name
    : block.title
  const tall = block.minutes >= 30
  // Only placeholders can be marked done, and only once the day has started or passed.
  const opens = editable || (kind === 'block' && plan.date <= today)
  const color = row ? displayColor(row.habit.color) : 'var(--accent)'
  const label = `${name}, ${formatRange(block)}${done ? ', done' : ''}${missed ? ', missed' : ''}`

  return (
    <button
      disabled={!opens}
      aria-label={label}
      onClick={onOpen}
      className={`press hit absolute right-1.5 ${GUTTER} z-[1] flex min-w-0 overflow-hidden rounded-lg border border-line border-l-[5px] px-2.5 text-left disabled:active:scale-100 ${tall ? 'flex-col justify-center' : 'items-center gap-2'} ${done ? 'bg-[color-mix(in_srgb,var(--pr-fill)_28%,var(--surface))]' : 'bg-surface-2'} ${missed ? 'opacity-60' : ''}`}
      style={{ top: top + 1, height: height - 2, borderLeftColor: color }}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        {done && <CheckIcon className="shrink-0 text-pr" />}
        <span
          className={`truncate text-[15px] font-semibold ${kind === 'block' && block.done ? 'line-through' : ''}`}
        >
          {name}
        </span>
      </span>
      <span className="mono shrink-0 truncate text-[11px] text-muted">
        {tall ? formatRange(block) : block.start}
      </span>
    </button>
  )
}
