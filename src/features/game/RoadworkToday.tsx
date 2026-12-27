/**
 * Roadwork's own panels on Today: the belt with its stripes, the comeback after a lost day, the way (a
 * quote from the library with what is left to do), this week's practice and the rank. Quotes and stories come only from the look's library (src/themes/library.ts); with
 * an empty library their slots render nothing.
 */
import { useState } from 'react'
import { Link } from 'react-router'
import { comebackStory, toLandText } from '../../life/features/game/inspire'
import type { LibraryStory } from '../../life/features/game/inspire'
import { useCareer, useWeeklyChallenge } from '../../life/services/game'
import { useDay } from '../../life/services/queries'
import { formatShortDate } from '../../life/shared/lib/dates'
import { todayISODate } from '../../life/shared/lib/money'
import { useCopy } from '../../themes/look'
import { useLibrary } from '../../themes/library'
import { Belt, Seal } from './dojoArt'
import { StorySheet } from './StorySheet'
import { useCorner } from './useCorner'

/** The top of Today: the belt, brown until the first rank is earned, a red stripe for each day of the run. */
export function BeltHero() {
  const game = useCopy().game
  const career = useCareer(todayISODate())
  if (!career) return null
  return (
    <div className="rw-hero">
      <Belt brown={career.rank.index === 0} run={career.run} />
      {game.motto && <Seal meaning={game.motto.meaning} />}
    </div>
  )
}

/** After a lost day (yesterday, or one still in grace): the loss, the comeback story and the badge on offer. */
export function ComebackCard() {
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
    <section aria-label="Comeback" className="rw-panel flex flex-col gap-2">
      <p className="rw-k !text-[var(--red)]">{formatShortDate(loss.date)}</p>
      <p className="rw-display text-[22px] leading-tight">{game.lostHead}</p>
      {story && (
        <button
          type="button"
          onClick={() => setReading(story)}
          className="press flex min-h-11 flex-col items-start gap-0.5 rounded border border-[var(--dash)] p-3 text-left"
        >
          <span className="text-[13px] font-semibold text-[var(--red)]">{game.storyUnlocked}</span>
          <span className="text-[15px] font-black">{story.title}</span>
          <span className="line-clamp-2 text-[13px]">{story.summary}</span>
        </button>
      )}
      <p className="text-[13px] font-bold">{game.comebackPrompt}</p>
      <StorySheet story={reading} onClose={() => setReading(null)} />
    </section>
  )
}

/** The way: the day's quote (it can be saved) and what is left to do today. */
export function TheWay() {
  const game = useCopy().game
  const corner = useCorner()
  if (!corner) return null
  const { quote, open, behind, isSaved, toggleSaved: toggle } = corner
  return (
    <section
      aria-label={game.inspireHeading}
      className="-mx-4 my-1 flex flex-col gap-3 bg-[var(--ink)] px-8 py-7 text-white"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="rw-k !text-[#c9c9cf]">
          {game.inspireHeading}
          {behind ? ` · ${game.inspireFor(open.length)}` : ''}
        </p>
        <button
          type="button"
          aria-pressed={isSaved}
          aria-label={isSaved ? 'Saved quote' : 'Save quote'}
          onClick={toggle}
          className="press hit -my-2 min-h-11 shrink-0 px-1 text-[13px] font-semibold whitespace-nowrap text-white underline decoration-[#77777f] underline-offset-4"
        >
          {isSaved ? game.saved : game.save}
        </button>
      </div>
      <blockquote className="hang-quote rw-display !font-semibold text-[24px] leading-[1.4]">
        <span className="hang-mark">“</span>
        {quote.text}”
      </blockquote>
      <p className="text-[13px] leading-[1.4] text-[#c9c9cf]">
        <b className="block text-[15px] font-semibold text-white">{quote.speaker}</b>
        {quote.source}
      </p>
      {behind && (
        <p className="border-t border-[#3a3a42] pt-3 text-[13px] leading-[1.45]">
          {game.toLand(toLandText(open))}
        </p>
      )}
    </section>
  )
}

const PRACTICE_CELL: Record<string, string> = {
  done: 'bg-[var(--red)]',
  missed: 'bg-[#a5a5ab]',
  open: 'border border-[var(--ink)]',
  off: 'bg-[var(--surface-2)] opacity-50',
  future: 'bg-[var(--surface-2)]',
}

/** This week's practice: the weekly challenge, day by day. */
export function WeekPractice() {
  const today = todayISODate()
  const game = useCopy().game
  const c = useWeeklyChallenge(today)
  if (!c) return null
  return (
    <section aria-label={game.challengeHeading} className="rw-panel flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="rw-k">{game.challengeHeading}</p>
        <p className="rw-k">{game.daysLeft(c.daysLeft)}</p>
      </div>
      <p className="rw-display text-[20px] leading-tight">
        {game.challengeText(c.habitName, c.target, c.planned)}
      </p>
      <div className="flex gap-1.5" aria-hidden="true">
        {c.days.map((d, i) => (
          <span key={i} className={`h-5 flex-1 rounded-full ${PRACTICE_CELL[d]}`} />
        ))}
      </div>
      <p className="text-[13px] text-[var(--ink-soft)]">
        {game.challengeProgress(c.landed, c.target)},{' '}
        <span className="font-semibold text-[var(--ink)]">
          {c.won ? game.challengeWon : game.challengeReward}
        </span>
      </p>
    </section>
  )
}

/** The rank, a belt: the step reached and the won days to the next. */
export function RankCard() {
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
      className="rw-panel press flex items-center gap-3.5"
    >
      <div className="shrink-0">
        <p className="rw-k">{game.rankHeading}</p>
        <p className="rw-display text-[21px]">{game.ranks[rank.index]}</p>
      </div>
      <div className="min-w-0 flex-1">
        <div className="rw-bar" aria-hidden="true">
          <i style={{ width: `${Math.round(rank.progress * 100)}%` }} />
        </div>
        <p className="mt-1.5 text-[13px] text-[var(--ink-soft)]">
          {game.winsAt(wins, next, rank.nextAt)}
        </p>
      </div>
    </Link>
  )
}
