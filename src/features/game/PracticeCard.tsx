import { useState } from 'react'
import { Link } from 'react-router'
import { Sheet } from '../../components/Sheet'
import {
  closesTonightLine,
  reviewButtonState,
  reviewPhase,
  ReviewAction,
  TileFrame,
} from '../habits/dayTile'
import { OnHoldLine } from '../habits/DayHabits'
import { HabitIcon } from '../habits/HabitIcon'
import { finishRowView } from '../review/reviewView'
import { reviewLine, sourceText, toGoText } from '../habits/habitView'
import { Strokes } from './dojoArt'
import { PauseSheet, useMatchDay } from './matchDay'

/** "Steps, Protein and Read". */
const listOf = (names: string[]) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`

/**
 * Roadwork's day tile: a brush stroke for each habit, inked when it is done, with what is left and when
 * the evening's reflection opens. Tapping it opens the sheet with every habit, the days to finish, and
 * pausing or resuming today.
 */
export function PracticeCard() {
  const match = useMatchDay()
  const [sheet, setSheet] = useState(false)
  if (!match) return null
  const { today, game, habits, day, rounds, reviewHour, view, left, paused, review, onHold } = match
  if (habits.length === 0) {
    return (
      <Link
        to="/habits"
        className="press flex min-h-11 items-center justify-between gap-3 border-y border-[var(--dash)] py-2 text-[15px]"
      >
        <span className="font-bold">{game.noHabits.text}</span>
        <span className="font-semibold text-[var(--red)]">{game.noHabits.link}</span>
      </Link>
    )
  }

  const headline =
    day.state === 'won'
      ? game.won
      : day.state === 'lost'
        ? game.lostHead
        : day.state === 'pending'
          ? game.roundsLeft(left)
          : view.headline
  const pending = day.state === 'pending'
  const phase = reviewPhase(review)
  const sub = pending
    ? `${phase?.open ? `Reflection till ${phase.till}` : game.bellAt(reviewHour)}${match.holdText}`
    : view.sub
  const warning = closesTonightLine(review)
  const open = rounds.filter((r) => !r.done).map((r) => r.status.habit.name)

  return (
    <>
      <section
        aria-label={game.dayName}
        className="flex flex-col gap-3 border-y border-[var(--dash)] py-5"
      >
        <TileFrame
          onOpen={() => setSheet(true)}
          action={
            <ReviewAction
              state={reviewButtonState(review, pending)}
              review={review}
              className="min-h-11 rounded border-[1.5px] border-[var(--red)] bg-[var(--red)] text-[15px] font-bold text-white"
              off="!border-[var(--dash)] !bg-transparent !text-[var(--ink-soft)]"
            />
          }
        >
          <Strokes done={rounds.map((r) => r.done)} paused={onHold.length} />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <p className="rw-display text-[21px] leading-[1.2]">{headline}</p>
            {pending && open.length > 0 && (
              <p className="line-clamp-2 text-[13px] text-[var(--ink-soft)]">{listOf(open)}</p>
            )}
            <p className="text-[13px] text-[var(--ink-soft)]">{sub}</p>
            <span className="sr-only">
              {day.habitsDone} of {day.habitsDue} done
            </span>
          </div>
        </TileFrame>
        {warning && <p className="text-[13px] font-bold text-[var(--red)]">{warning}</p>}
      </section>
      <Sheet open={sheet} onClose={() => setSheet(false)} title={game.dayName}>
        <div className="flex flex-col gap-3 px-5 pt-1 pb-5">
          <p className="text-[13px] font-semibold text-[var(--ink-soft)]">
            {headline} · {review?.windowOpen && pending ? review.sub : sub}
          </p>
          {rounds.length > 0 && (
            <ul className="flex flex-col">
              {rounds.map((r) => {
                const detail = r.done
                  ? sourceText(r.status.habit, r.status.setBy)
                  : (review?.autoLines[r.status.habit.id as string]?.text ?? toGoText(r.status))
                const auto = review?.autoLines[r.status.habit.id as string]
                return (
                  <li
                    key={r.n}
                    className="rw-dash-top flex min-h-11 flex-col justify-center gap-0.5 py-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <HabitIcon habit={r.status.habit} size={32} />
                      <p className="min-w-0 flex-1 truncate text-[15px] font-semibold">
                        {r.status.habit.name}
                      </p>
                      {r.done ? (
                        <span className="rw-display shrink-0 text-[17px] leading-none">
                          {game.roundDone}
                        </span>
                      ) : (
                        <span className="shrink-0 text-[13px] whitespace-nowrap">
                          {game.roundOpen}
                        </span>
                      )}
                    </div>
                    {detail && (
                      <p className="truncate pl-10 text-[13px] text-[var(--ink-soft)]">{detail}</p>
                    )}
                    {!r.done && auto?.sub && (
                      <p className="pl-10 text-[13px] text-[var(--ink-soft)]">{auto.sub}</p>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
          <OnHoldLine habits={onHold} />
          {review && review.openDays.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="rw-k">Finish open days · {review.openDays.length}</p>
              {review.openDays.map((row) => {
                const v = finishRowView(row)
                return (
                  <Link
                    key={row.date}
                    to={row.isToday ? '/review' : `/review/${row.date}`}
                    className="press flex min-h-[52px] items-center justify-between gap-3 rounded border border-[var(--dash)] px-3"
                  >
                    <span className="flex flex-col">
                      <span className="text-[15px] font-semibold">{v.title}</span>
                      <span
                        className={`text-[13px] font-bold ${v.tone === 'plain' ? 'text-[var(--ink-soft)]' : 'text-[var(--red)]'}`}
                      >
                        {v.line}
                      </span>
                    </span>
                    <span className="text-[15px] font-semibold">Finish →</span>
                  </Link>
                )
              })}
            </div>
          )}
          {review?.overnight && (
            <div className="flex flex-col gap-1.5" role="group" aria-label="Settled overnight">
              <p className="rw-k">Settled overnight</p>
              <div className="flex items-center justify-between gap-3 text-[15px]">
                <span>
                  {review.overnight.label}
                  {review.overnight.detail ? ` · ${review.overnight.detail}` : ''}
                </span>
                <span className="rw-display text-[20px] text-[var(--red)]">
                  {review.overnight.verdict === 'won' ? 'Won' : 'Lost'}
                </span>
              </div>
            </div>
          )}
          <div className="rw-dash-top flex min-h-11 items-center justify-between gap-3 pt-1 text-[13px]">
            <span className="text-[var(--ink-soft)]">
              {view.open ? reviewLine(reviewHour) : 'Open Habits to log or review'}
            </span>
            {paused ? (
              <button
                type="button"
                className="press min-h-11 font-bold underline underline-offset-[3px]"
                onClick={() => {
                  setSheet(false)
                  match.resume()
                }}
              >
                Resume today
              </button>
            ) : pending ? (
              <button
                type="button"
                className="press min-h-11 font-bold underline underline-offset-[3px]"
                onClick={() => {
                  setSheet(false)
                  match.setPausing(true)
                }}
              >
                Pause today
              </button>
            ) : (
              <Link
                to="/habits"
                className="press grid min-h-11 place-items-center font-bold underline underline-offset-[3px]"
              >
                Habits
              </Link>
            )}
          </div>
        </div>
      </Sheet>
      <PauseSheet open={match.pausing} onClose={() => match.setPausing(false)} today={today} />
    </>
  )
}
