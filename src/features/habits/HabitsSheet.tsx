import { useState } from 'react'
import { Link } from 'react-router'
import { ActionList, Sheet } from '../../components/Sheet'
import { PAUSE_KINDS, PAUSE_LABEL } from '../../life/data/dayRules'
import { pauseDay, unpauseDay } from '../../life/services/days'
import { finishRowView } from '../review/reviewView'
import { OnHoldLine } from './DayHabits'
import { attempt } from './HabitControls'
import { HabitIcon } from './HabitIcon'
import { reviewLine, toGoText } from './habitView'
import type { DayTile } from './useDayTile'

/** Shown in place of the day tile when there are no habits yet. */
export function NoHabits() {
  return (
    <Link
      to="/habits"
      className="press flex min-h-11 items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 text-[15px]"
    >
      <span className="text-muted">Track habits to win days</span>
      <span className="font-semibold text-accent">Habits →</span>
    </Link>
  )
}

/**
 * The sheet a day tile opens: the open habits with their progress, the days to finish, what settled
 * overnight, when the review opens, and Pause or Resume today (with its own sheet of reasons).
 */
export function HabitsSheet({
  tile,
  open,
  onClose,
}: {
  tile: DayTile
  open: boolean
  onClose: () => void
}) {
  const [pausing, setPausing] = useState(false)
  const { today, view, open: todo, paused, pending, headline, sub, review, reviewHour } = tile
  return (
    <>
      <Sheet open={open} onClose={onClose} title="Today's habits">
        <div className="flex flex-col gap-3.5 px-5 pt-1 pb-5">
          <p className="text-[13px] text-muted">
            {headline} · {review?.windowOpen && pending ? review.sub : sub}
          </p>
          {view.open && todo.length > 0 && (
            <ul className="flex flex-col gap-2.5 border-t border-line pt-3">
              {todo.map((s) => {
                // Auto habits show their live data: "Workout ✓ · 6,240 / 7,500".
                const auto = review?.autoLines[s.habit.id as string]
                return (
                  <li key={s.habit.id} className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-3">
                      <HabitIcon habit={s.habit} size={32} />
                      <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">
                        {s.habit.name}
                      </span>
                      <span className="mono shrink-0 text-[13px] text-muted">
                        {auto?.text ?? toGoText(s)}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-surface-2" aria-hidden="true">
                      <div
                        className="h-1.5 rounded-full bg-accent"
                        style={{ width: `${Math.round((auto?.ratio ?? s.progress) * 100)}%` }}
                      />
                    </div>
                    {auto?.sub && <span className="text-[13px] text-muted">{auto.sub}</span>}
                  </li>
                )
              })}
            </ul>
          )}
          <OnHoldLine habits={tile.onHold} />
          {review && review.openDays.length > 0 && (
            <div className="flex flex-col gap-2 border-t border-line pt-3">
              <p className="text-[11px] font-bold tracking-[0.08em] text-muted uppercase">
                Finish open days · {review.openDays.length}
              </p>
              {review.openDays.map((row) => {
                const v = finishRowView(row)
                const warn = v.tone === 'warn'
                return (
                  <Link
                    key={row.date}
                    to={row.isToday ? '/review' : `/review/${row.date}`}
                    className={`press flex min-h-[52px] items-center justify-between gap-3 rounded-xl border px-3.5 ${warn ? 'border-warn' : 'border-line'}`}
                  >
                    <span className="flex flex-col">
                      <span className="text-[15px] font-bold">{v.title}</span>
                      <span
                        className={`text-[13px] ${v.tone === 'plain' ? 'text-muted' : 'text-warn'}`}
                      >
                        {v.line}
                      </span>
                    </span>
                    <span className={`text-[15px] font-bold ${warn ? 'text-warn' : ''}`}>
                      Finish →
                    </span>
                  </Link>
                )
              })}
            </div>
          )}
          {review?.overnight && (
            <div
              className="flex flex-col gap-2 border-t border-line pt-3"
              role="group"
              aria-label="Settled overnight"
            >
              <p className="text-[11px] font-bold tracking-[0.08em] text-muted uppercase">
                Settled overnight
              </p>
              <div className="flex items-center justify-between gap-3 text-[15px]">
                <span>
                  {review.overnight.label}
                  {review.overnight.detail ? ` · ${review.overnight.detail}` : ''}
                </span>
                <span
                  className={`serif text-[18px] font-extrabold uppercase ${review.overnight.verdict === 'won' ? 'text-accent' : 'text-danger'}`}
                >
                  {review.overnight.verdict === 'won' ? 'Won' : 'Lost'}
                </span>
              </div>
            </div>
          )}
          <div className="flex min-h-11 items-center justify-between gap-3 border-t border-line pt-1 text-[13px]">
            <span className="text-muted">
              {view.open ? reviewLine(reviewHour) : 'Open Habits to log or review'}
            </span>
            {paused ? (
              <button
                type="button"
                className="press min-h-11 font-semibold underline underline-offset-[3px]"
                onClick={() => {
                  onClose()
                  void attempt(() => unpauseDay(today))
                }}
              >
                Resume today
              </button>
            ) : pending ? (
              <button
                type="button"
                className="press min-h-11 font-semibold underline underline-offset-[3px]"
                onClick={() => {
                  onClose()
                  setPausing(true)
                }}
              >
                Pause today
              </button>
            ) : (
              <Link
                to="/habits"
                className="press grid min-h-11 place-items-center font-semibold underline underline-offset-[3px]"
              >
                Habits
              </Link>
            )}
          </div>
        </div>
      </Sheet>
      <Sheet open={pausing} onClose={() => setPausing(false)} title="Pause today">
        <p className="px-5 pb-1 text-[13px] text-muted">
          Not scored, and your run carries on. Habits not yet done today are set aside.
        </p>
        <ActionList
          actions={PAUSE_KINDS.map((kind) => ({
            label: PAUSE_LABEL[kind],
            onClick: () => {
              setPausing(false)
              void attempt(() => pauseDay(today, kind))
            },
          }))}
        />
      </Sheet>
    </>
  )
}
