import { useRef, useState } from 'react'
import { MoreIcon } from '../../components/icons'
import { RollUp } from '../../components/RollUp'
import { holdWords, type DayOff } from '../../life/data/dayOff'
import type { Habit, TodayHabitStatus } from '../../life/features/habits/types'
import { useCopy } from '../../themes/look'
import type { AutoLine } from '../review/useReviewState'
import { AutoTick, Tick } from './HabitControls'
import { HabitIcon } from './HabitIcon'
import { activeCard, FOCUS_DAYS, streakFigure, streakFooter, type HabitStats } from './habitFocus'
import { toGoText } from './habitView'

const GAP = 12

export interface FocusItem {
  habit: Habit
  status: TodayHabitStatus | undefined
  stats: HabitStats
  auto: AutoLine | undefined
}

/** One card a habit, swiped sideways; dots under the row follow the card in view. */
export function FocusCards({
  items,
  today,
  off,
  onOpen,
  onMenu,
}: {
  items: FocusItem[]
  today: string
  /** Today's day off, for when a paused habit picks up. */
  off: DayOff | undefined
  onOpen: (habit: Habit) => void
  onMenu: (habit: Habit, status: TodayHabitStatus | undefined) => void
}) {
  const row = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)
  const onScroll = () => {
    const el = row.current
    const first = el?.firstElementChild as HTMLElement | null
    if (!el || !first) return
    setActive(activeCard(el.scrollLeft, first.offsetWidth, GAP, items.length))
  }
  if (items.length === 0) return null
  return (
    <section aria-label="Habit cards" className="flex flex-col gap-3">
      <div
        ref={row}
        onScroll={onScroll}
        className="hb-row -mx-4 flex scroll-px-4 gap-3 overflow-x-auto px-4 pt-1 pb-2"
      >
        {items.map((item) => (
          <FocusCard
            key={item.habit.id}
            item={item}
            today={today}
            off={off}
            onOpen={onOpen}
            onMenu={onMenu}
          />
        ))}
      </div>
      {items.length > 1 && (
        <div className="flex justify-center gap-1.5" aria-hidden="true">
          {items.map((item, i) => (
            <i
              key={item.habit.id}
              className={`h-1.5 rounded-full motion-safe:transition-[width] motion-safe:duration-200 ${i === active ? 'w-[18px] bg-fg' : 'w-1.5 bg-[var(--hb-miss)]'}`}
            />
          ))}
        </div>
      )}
    </section>
  )
}

/** The progress line under the name: an auto habit's sources, or an amount against its target. */
function progressOf(item: FocusItem): { text: string; ratio: number } | null {
  const { habit, status, auto } = item
  if (habit.auto) return auto ? { text: auto.text, ratio: auto.ratio } : null
  if (!status || habit.type === 'boolean') return null
  return { text: toGoText(status), ratio: status.completed ? 1 : status.progress }
}

function FocusCard({
  item,
  today,
  off,
  onOpen,
  onMenu,
}: {
  item: FocusItem
  today: string
  off: DayOff | undefined
  onOpen: (habit: Habit) => void
  onMenu: (habit: Habit, status: TodayHabitStatus | undefined) => void
}) {
  const copy = useCopy().screen.habits
  const { habit, status, stats } = item
  const figure = streakFigure(stats.streak, copy.streakMark)
  const hold =
    status?.excused && !status.completed
      ? holdWords(status.excused, off, stats.streak, today)
      : null
  const progress = hold ? null : progressOf(item)
  const footer = streakFooter(copy.streakUnit, stats.streak, stats.isBest)
  return (
    <article
      className={`hb-card relative flex h-[330px] w-[84%] shrink-0 snap-start flex-col p-5 ${hold ? 'hb-card-paused' : ''}`}
    >
      {/* The whole card opens the habit's page; the tick and menu sit above it. */}
      <button
        type="button"
        aria-label={`${habit.name}: ${figure} ${copy.streakUnit}${hold ? `, ${hold.title.toLowerCase()}` : ''}. Open details`}
        onClick={() => onOpen(habit)}
        className="absolute inset-0 rounded-[inherit] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      />
      <div className="pointer-events-none relative flex items-start justify-between gap-2">
        <HabitIcon habit={habit} className={hold ? 'icon-tile-paused' : ''} />
        <div className="flex min-h-9 min-w-0 flex-1 items-center">
          <h3 className="line-clamp-2 text-[18px] leading-tight font-semibold break-words">
            {habit.name}
          </h3>
        </div>
        <div className="pointer-events-auto -mt-2 -mr-2 flex shrink-0 items-center">
          <button
            type="button"
            aria-label={`${habit.name} options`}
            className="press grid size-11 place-items-center rounded-xl text-muted"
            onClick={() => onMenu(habit, status)}
          >
            <MoreIcon />
          </button>
          {hold ? null : habit.auto ? (
            <AutoTick done={Boolean(status?.completed)} />
          ) : status ? (
            <Tick status={status} date={today} variant="card" />
          ) : null}
        </div>
      </div>
      <p className="pointer-events-none relative mt-2 text-[13px] text-muted">
        {stats.last30} of {FOCUS_DAYS} days · best {stats.best}
      </p>
      {progress && (
        <div className="pointer-events-none relative mt-2 text-[13px] text-muted">
          <p className="truncate">{progress.text}</p>
          <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-[var(--hb-miss)]">
            <i
              className="block h-full bg-[var(--hb-won)]"
              style={{ width: `${Math.round(Math.min(1, Math.max(0, progress.ratio)) * 100)}%` }}
            />
          </div>
        </div>
      )}
      {!status && !habit.auto && (
        <p className="pointer-events-none relative mt-2 text-[13px] text-muted">Not due today</p>
      )}
      <p
        aria-hidden="true"
        className={`hb-big pointer-events-none relative mt-auto ${stats.isBest ? 'hb-pb' : ''}`}
      >
        <RollUp value={stats.streak} text={figure} />
      </p>
      <div className="pointer-events-none relative mt-2 flex items-end justify-between gap-2">
        {hold ? (
          <p className="tabular min-w-0">
            <span className="block text-[15px] font-semibold">{hold.title}</span>
            <span className="block text-[13px] text-muted">{hold.sub}</span>
          </p>
        ) : (
          <p className="text-[13px] text-muted">
            {stats.isBest ? (
              <>
                {copy.streakUnit} · <b className="hb-pb font-semibold">personal best</b>
              </>
            ) : (
              footer
            )}
          </p>
        )}
        <Ring value={stats.ring} label={`${stats.last30} of ${FOCUS_DAYS} days done`} />
      </div>
    </article>
  )
}

/** The last 30 days as a 60 px ring. */
function Ring({ value, label }: { value: number; label: string }) {
  const r = 44
  const c = 2 * Math.PI * r
  return (
    <svg
      viewBox="0 0 100 100"
      className="size-[60px] shrink-0 -rotate-90"
      role="img"
      aria-label={label}
    >
      <circle cx="50" cy="50" r={r} fill="none" stroke="var(--hb-miss)" strokeWidth="8" />
      {value > 0 && (
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke="var(--hb-won)"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={`${c * Math.min(1, value)} ${c}`}
        />
      )}
    </svg>
  )
}
