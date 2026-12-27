/**
 * The Chase's panels on Today: the day's board (a run chase on painted plates: target, done, need), the
 * comeback after a lost day, the dressing room (a quote from the library and what is left to land),
 * this week's powerplay and the career rank. The same data and actions as Roadwork's and Lab's
 * cards; only the words and the drawing differ. Quotes and stories come from the look's library
 * (src/themes/library.ts); with an empty library their slots render nothing.
 */
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Icon } from '../../components/Icon'
import { Sheet } from '../../components/Sheet'
import { comebackStory, toLandText } from '../../life/features/game/inspire'
import type { LibraryStory } from '../../life/features/game/inspire'
import { useCareer, useWeeklyChallenge } from '../../life/services/game'
import { useDay } from '../../life/services/queries'
import { formatShortDate } from '../../life/shared/lib/dates'
import { todayISODate } from '../../life/shared/lib/money'
import { CHASE_WORDS } from '../../themes/chase/copy'
import { leftText, minutesToStumps, requiredEvery } from '../../themes/chase/maths'
import { useLibrary } from '../../themes/library'
import { useCopy } from '../../themes/look'
import { closesTonightLine, reviewButtonState, reviewPhase, ReviewAction } from '../habits/dayTile'
import { reviewLine, sourceText, toGoText } from '../habits/habitView'
import { OnHoldLine } from '../habits/DayHabits'
import { HabitIcon } from '../habits/HabitIcon'
import { habitIcon } from '../habits/habitIcons'
import { finishRowView } from '../review/reviewView'
import { PauseSheet, useMatchDay } from './matchDay'
import { Plates } from './Plates'
import { StorySheet } from './StorySheet'
import { useCorner } from './useCorner'

/** The current time, refreshed each minute, so the time left in the day stays true. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(id)
  }, [])
  return now
}

const quiet = 'press min-h-11 text-[13px] font-semibold underline underline-offset-[3px]'

/**
 * The day as a match: the habits due are the target, the ones done are on the board, the rest are
 * needed, with the time left and the rate they have to come at. The tile is the small scoreboard and
 * the Review button; tapping it opens the habits sheet. Same actions as the verdict band.
 */
export function ChaseBoard() {
  const match = useMatchDay()
  const now = useNow()
  const [sheet, setSheet] = useState(false)
  if (!match) return null
  const { today, game, habits, day, rounds, reviewHour, view, left, paused, review, onHold } = match
  if (habits.length === 0) {
    return (
      <Link
        to="/habits"
        className="ch-card press flex min-h-11 !flex-row items-center justify-between gap-3 !py-2 text-[15px]"
      >
        <span className="font-semibold">{game.noHabits.text}</span>
        <span className="ch-need font-bold">{game.noHabits.link}</span>
      </Link>
    )
  }
  const minutes = minutesToStumps(now, reviewHour)
  const pending = day.state === 'pending'
  const headline =
    day.state === 'won'
      ? game.won
      : day.state === 'lost'
        ? game.lostBy(left)
        : paused
          ? CHASE_WORDS.paused
          : null
  const every = requiredEvery(left, minutes)
  const warning = closesTonightLine(review)
  const open = rounds.filter((r) => !r.done).map((r) => r.status.habit.name)
  const sub = (
    <>
      {pending ? (
        <>
          {CHASE_WORDS.matchLine(left, leftText(minutes), null)}
          {every && (
            <>
              {' · '}
              <span className="ch-need">req. {every}</span>
            </>
          )}
        </>
      ) : (
        <span className={day.state === 'lost' ? 'ch-short' : day.state === 'won' ? 'ch-need' : ''}>
          {headline ?? view.headline}
        </span>
      )}
    </>
  )
  const phase = reviewPhase(review)
  const tileSub = !pending
    ? sub
    : `${
        phase?.open
          ? `Review till ${phase.till}`
          : `${game.bellAt(reviewHour)}, ${leftText(minutes)} left`
      }${match.holdText}`

  return (
    <>
      <section aria-label={game.dayName} className="ch-board !p-0">
        <div className="relative flex flex-col gap-3.5 p-4">
          <button
            type="button"
            aria-label="Open today's habits"
            onClick={() => setSheet(true)}
            className="absolute inset-0 z-0 focus-visible:outline-2 focus-visible:outline-offset-2"
          />
          <dl className="pointer-events-none relative z-[1] grid grid-cols-3 text-center">
            {(
              [
                [CHASE_WORDS.target, day.habitsDue, false],
                [CHASE_WORDS.done, day.habitsDone, false],
                [CHASE_WORDS.need, Math.max(0, left), true],
              ] as const
            ).map(([name, value, red]) => (
              <div key={name} className="flex flex-col items-center gap-1.5">
                <dt className="ch-t text-[20px]">{name}</dt>
                <dd>
                  <span className="sr-only">{value}</span>
                  <Plates text={String(value)} red={red} big={value < 10} />
                </dd>
              </div>
            ))}
          </dl>
          <div
            role="img"
            aria-label={
              (open.length > 0 ? `To do: ${open.join(', ')}` : `All ${day.habitsDue} habits done`) +
              (onHold.length > 0 ? `. Paused: ${onHold.map((s) => s.habit.name).join(', ')}` : '')
            }
            className="pointer-events-none relative z-[1] grid grid-cols-[repeat(auto-fit,minmax(48px,1fr))] gap-1.5"
          >
            {rounds.map((r) => (
              <span key={r.n} className="ch-chip" data-done={r.done}>
                <Icon name={habitIcon(r.status.habit)} size={22} />
              </span>
            ))}
            {onHold.map((s) => (
              <span key={s.habit.id} className="ch-chip" data-paused>
                <Icon name={habitIcon(s.habit)} size={22} />
              </span>
            ))}
          </div>
          <div className="pointer-events-none relative z-[1] flex items-center justify-between gap-3">
            <p className="min-w-0 flex-1 text-[13px] leading-snug font-semibold">{tileSub}</p>
            <div className="pointer-events-auto">
              <ReviewAction
                state={reviewButtonState(review, pending)}
                review={review}
                className="ch-t min-h-11 rounded-[4px] bg-[var(--need)] text-[18px] text-white"
                off="!bg-transparent !text-[var(--chalk-soft)] border-[1.5px] border-[var(--rail)]"
              />
            </div>
            <span aria-hidden="true" className="text-[22px] text-[var(--chalk-soft)]">
              ›
            </span>
          </div>
          {warning && <p className="ch-short text-[13px]">{warning}</p>}
        </div>
      </section>
      <Sheet open={sheet} onClose={() => setSheet(false)} title={game.dayName}>
        <div className="flex flex-col gap-3 px-5 pt-1 pb-5">
          <p className="text-[15px] font-semibold">
            {review?.windowOpen && pending ? review.sub : sub}
          </p>
          {rounds.length > 0 && (
            <div>
              <p className="ch-k mb-1.5">{CHASE_WORDS.thisOver}</p>
              <div aria-hidden="true" className="flex flex-wrap gap-2">
                {rounds.map((r) => (
                  <span key={r.n} className="ch-ball" data-done={r.done}>
                    {r.done ? r.n : '•'}
                  </span>
                ))}
              </div>
            </div>
          )}
          {rounds.length > 0 && (
            <ul className="flex flex-col">
              {rounds.map((r) => {
                const auto = review?.autoLines[r.status.habit.id as string]
                const detail = r.done
                  ? sourceText(r.status.habit, r.status.setBy)
                  : (auto?.text ?? toGoText(r.status))
                return (
                  <li
                    key={r.n}
                    className="ch-rule flex min-h-[46px] items-center justify-between gap-2 py-1"
                  >
                    <HabitIcon habit={r.status.habit} size={32} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold">{r.status.habit.name}</p>
                      {detail && (
                        <p className="truncate text-[13px] text-[var(--chalk-soft)]">{detail}</p>
                      )}
                      {!r.done && auto?.sub && (
                        <p className="text-[13px] text-[var(--chalk-soft)]">{auto.sub}</p>
                      )}
                    </div>
                    <span
                      className={`ch-t shrink-0 text-[18px] whitespace-nowrap ${r.done ? '' : 'ch-need'}`}
                    >
                      {r.done ? game.roundDone : game.roundOpen}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
          <OnHoldLine habits={onHold} />
          {review && review.openDays.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="ch-k">Finish open days · {review.openDays.length}</p>
              {review.openDays.map((row) => {
                const v = finishRowView(row)
                return (
                  <Link
                    key={row.date}
                    to={row.isToday ? '/review' : `/review/${row.date}`}
                    className="press flex min-h-[52px] items-center justify-between gap-3 rounded-[4px] border border-[var(--rail-2)] px-3"
                  >
                    <span className="flex flex-col">
                      <span className="text-[15px] font-semibold">{v.title}</span>
                      <span
                        className={`text-[13px] ${v.tone === 'plain' ? 'text-[var(--chalk-soft)]' : 'ch-short'}`}
                      >
                        {v.line}
                      </span>
                    </span>
                    <span className="ch-t text-[18px]">Finish →</span>
                  </Link>
                )
              })}
            </div>
          )}
          {review?.overnight && (
            <div className="flex flex-col gap-1.5" role="group" aria-label="Settled overnight">
              <p className="ch-k">Settled overnight</p>
              <div className="flex items-center justify-between gap-3 text-[15px]">
                <span>
                  {review.overnight.label}
                  {review.overnight.detail ? ` · ${review.overnight.detail}` : ''}
                </span>
                <span
                  className={`ch-t text-[20px] ${review.overnight.verdict === 'won' ? 'ch-need' : 'ch-short'}`}
                >
                  {review.overnight.verdict === 'won' ? 'Won' : 'Lost'}
                </span>
              </div>
            </div>
          )}
          <div className="ch-rule flex min-h-11 items-center justify-between gap-3 pt-1 text-[13px]">
            <span className="text-[var(--chalk-soft)]">
              {view.open
                ? new Date().getHours() < reviewHour
                  ? CHASE_WORDS.reviewOpensAt(reviewHour)
                  : reviewLine(reviewHour)
                : CHASE_WORDS.openHint}
            </span>
            {paused ? (
              <button
                type="button"
                className={quiet}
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
                className={quiet}
                onClick={() => {
                  setSheet(false)
                  match.setPausing(true)
                }}
              >
                Pause today
              </button>
            ) : (
              <Link to="/habits" className={`${quiet} grid place-items-center`}>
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

/** After a lost day (yesterday, or one still in grace): the loss, the comeback story and the badge on offer. */
export function ChaseComeback() {
  const today = todayISODate()
  const game = useCopy().game
  const career = useCareer(today)
  const day = useDay(today)
  const { stories } = useLibrary()
  const [reading, setReading] = useState<LibraryStory | null>(null)
  const loss = career?.recentLoss
  if (!loss || !day || day.state === 'won') return null
  const story = comebackStory(stories)
  return (
    <section aria-label="Comeback" className="ch-card">
      <p className="ch-k ch-short">{formatShortDate(loss.date)}</p>
      <p className="ch-t text-[26px]">{game.lostHead}</p>
      {story && (
        <button
          type="button"
          onClick={() => setReading(story)}
          className="press ch-well flex min-h-11 flex-col items-start gap-0.5 border border-[var(--rail)] p-2.5 text-left"
        >
          <span className="ch-k ch-need">{game.storyUnlocked}</span>
          <span className="text-[15px] font-semibold">{story.title}</span>
          <span className="line-clamp-2 text-[13px] text-[var(--chalk-dim)]">{story.summary}</span>
        </button>
      )}
      <p className="text-[13px] font-semibold">{game.comebackPrompt}</p>
      <StorySheet story={reading} onClose={() => setReading(null)} />
    </section>
  )
}

/** The dressing room: the day's quote (★ to save it) and what is left to land today. */
export function DressingRoom() {
  const game = useCopy().game
  const corner = useCorner()
  const now = useNow()
  if (!corner) return null
  const { quote, open, behind, reviewHour, isSaved, toggleSaved } = corner
  return (
    <section
      aria-label={game.inspireHeading}
      className="-mx-4 my-1 flex flex-col gap-3 bg-[var(--chalk)] px-8 py-6 text-[var(--board)] [--rail:#cfccbd]"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="ch-k !text-[#4a5a51]">
          {game.inspireHeading}
          {behind ? ` · ${game.inspireFor(open.length)}` : ''}
        </p>
        <button
          type="button"
          aria-pressed={isSaved}
          aria-label={isSaved ? 'Saved quote' : 'Save quote'}
          onClick={toggleSaved}
          className="press hit -my-2 min-h-11 shrink-0 px-1 text-[13px] font-semibold whitespace-nowrap underline underline-offset-4"
        >
          {isSaved ? game.saved : game.save}
        </button>
      </div>
      <blockquote className="hang-quote ch-t text-[27px] leading-[1.12] normal-case">
        <span className="hang-mark">“</span>
        {quote.text}”
      </blockquote>
      <p className="text-[13px] leading-[1.4] text-[#4a5a51]">
        <b className="block text-[15px] font-semibold text-[var(--board)]">{quote.speaker}</b>
        {quote.source}
      </p>
      {behind && (
        <p className="ch-rule pt-2 text-[13px] leading-[1.45]">
          {open.length} needed off {leftText(minutesToStumps(now, reviewHour))}.{' '}
          <b>{game.toLand(toLandText(open))}</b>
        </p>
      )}
    </section>
  )
}

const POWERPLAY_CELL: Record<string, string> = {
  done: 'bg-[var(--chalk)] text-[var(--board)]',
  missed: 'border border-[var(--rail-2)] text-[#93a69b]',
  open: 'border border-[var(--rail-2)]',
  off: 'border border-dashed border-[var(--rail)] opacity-50',
  future: 'border border-[var(--rail-2)] opacity-60',
}
const POWERPLAY_MARK: Record<string, string> = { done: '✓', missed: '✕' }

/** This week's powerplay: the weekly challenge, day by day. */
export function Powerplay() {
  const today = todayISODate()
  const game = useCopy().game
  const c = useWeeklyChallenge(today)
  if (!c) return null
  const more = Math.max(0, c.target - c.landed)
  return (
    <section aria-label={game.challengeHeading} className="ch-card">
      <div className="flex items-center justify-between gap-2">
        <p className="ch-k">{game.challengeHeading}</p>
        <p className="ch-k">{game.daysLeft(c.daysLeft)}</p>
      </div>
      <p className="ch-t text-[22px]">{game.challengeText(c.habitName, c.target, c.planned)}</p>
      <div className="flex gap-1.5" aria-hidden="true">
        {c.days.map((d, i) => (
          <span
            key={i}
            className={`ch-t grid h-[26px] flex-1 place-items-center rounded-[2px] text-[16px] ${POWERPLAY_CELL[d]}`}
          >
            {POWERPLAY_MARK[d] ?? ''}
          </span>
        ))}
      </div>
      <p className="text-[13px] text-[var(--chalk-dim)]">
        {game.challengeProgress(c.landed, c.target)} ·{' '}
        <b className="ch-need">{c.won ? game.challengeWon : CHASE_WORDS.powerplayMore(more)}</b>
      </p>
    </section>
  )
}

/** The career rank: the step reached and the wins to the next. */
export function ChaseRank() {
  const today = todayISODate()
  const game = useCopy().game
  const career = useCareer(today)
  if (!career) return null
  const { rank, wins } = career
  const next = rank.nextAt !== null ? (game.ranks[rank.index + 1] ?? null) : null
  return (
    <Link
      to="/record/trophies"
      aria-label={`${game.rankHeading}: ${game.ranks[rank.index]}. ${game.winsAt(wins, next, rank.nextAt)}`}
      className="ch-card press !flex-row items-center"
    >
      <div className="shrink-0">
        <p className="ch-k">{game.rankHeading}</p>
        <p className="ch-t text-[22px]">{game.ranks[rank.index]}</p>
      </div>
      <div className="ml-3.5 min-w-0 flex-1">
        <div className="ch-bar" aria-hidden="true">
          <i style={{ width: `${Math.round(rank.progress * 100)}%` }} />
        </div>
        <p className="mt-1 text-[13px] text-[var(--chalk-soft)]">
          {game.winsAt(wins, next, rank.nextAt)}
        </p>
      </div>
    </Link>
  )
}
