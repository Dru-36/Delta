import { useState } from 'react'
import { PageHeader } from '../../components/PageHeader'
import { RANK_THRESHOLDS, STEPS_ALL_WEEK } from '../../life/features/game/config'
import { belts } from '../../life/features/game/career'
import { storyShelf, type LibraryStory } from '../../life/features/game/inspire'
import { useStepsByDate, useTrophyRoom } from '../../life/services/game'
import { shiftISODate } from '../../life/shared/lib/dates'
import { todayISODate } from '../../life/shared/lib/money'
import { CHASE_WORDS } from '../../themes/chase/copy'
import { manhattan } from '../../themes/chase/maths'
import { useLibrary } from '../../themes/library'
import { useCopy } from '../../themes/look'
import { BatRaised } from './chaseArt'
import { StorySheet } from './StorySheet'

const STEP_DAYS = 30
/** Pixels of bar for a day at the target; the chart is 150 px tall. */
const BAR_AT_TARGET = 100
const BAR_MAX = 140

/**
 * The Chase's trophy room on Record, "Honours board": the last 30 days of steps against the target,
 * the run's milestones (the fifty and the hundred raise the bat), the career ladder, the library's
 * stories unlocked by the run and every badge. All worked out from what happened; nothing is stored.
 */
export function ChaseTrophyRoom() {
  const today = todayISODate()
  const game = useCopy().game
  const { stories } = useLibrary()
  const room = useTrophyRoom(today)
  const dates = Array.from({ length: STEP_DAYS }, (_, i) =>
    shiftISODate(today, i - (STEP_DAYS - 1)),
  )
  const steps = useStepsByDate(dates)
  const [reading, setReading] = useState<LibraryStory | null>(null)
  if (!room || !steps) return null
  const chart = manhattan(steps, dates, today, STEPS_ALL_WEEK)
  const shelf = storyShelf(stories, room.best, room.everLost)
  const earned = room.badges.filter((b) => b.earned).length
  const rain = room.season.days.filter((d) => d.cell === 'rest').length

  return (
    <div className="flex flex-col gap-3.5">
      <PageHeader title={game.trophyTitle} subtitle={game.trophyEyebrow} backTo="/record" />

      <section aria-label="Steps" className="ch-card">
        <div className="flex items-center justify-between gap-2">
          <p className="ch-k">{CHASE_WORDS.stepsHeading}</p>
          <p className="text-[13px] text-[var(--chalk-soft)]">
            {CHASE_WORDS.stepsCount(chart.hit, chart.counted)}
          </p>
        </div>
        <div
          aria-hidden="true"
          className="relative flex h-[150px] items-end gap-[3px] border-b border-[var(--rail-2)]"
        >
          <div
            className="absolute inset-x-0 border-t-2 border-dashed border-[var(--need)]"
            style={{ bottom: BAR_AT_TARGET }}
          />
          <p
            className="ch-need absolute right-0 text-[11px] font-semibold"
            style={{ bottom: BAR_AT_TARGET + 4 }}
          >
            {CHASE_WORDS.stepsTarget(STEPS_ALL_WEEK / 1000)}
          </p>
          {chart.bars.map((b) => {
            const h =
              b.kind === 'rain' || b.steps === null
                ? BAR_AT_TARGET
                : Math.min(BAR_MAX, Math.round((b.steps / STEPS_ALL_WEEK) * BAR_AT_TARGET))
            return (
              <div key={b.date} className="flex h-full flex-1 flex-col items-center justify-end">
                <span
                  className="mb-[3px] size-1.5 rounded-full"
                  style={{ background: b.kind === 'miss' ? '#93a69b' : 'transparent' }}
                />
                <div
                  className="w-full rounded-t-[2px] box-border"
                  style={{
                    height: h,
                    background:
                      b.kind === 'hit'
                        ? 'var(--chalk)'
                        : b.kind === 'miss'
                          ? '#55695f'
                          : 'transparent',
                    border:
                      b.kind === 'rain'
                        ? '1px dashed #55695f'
                        : b.kind === 'today'
                          ? '2px solid var(--chalk)'
                          : 0,
                    opacity: b.kind === 'rain' ? 0.7 : 1,
                  }}
                />
              </div>
            )
          })}
        </div>
        <p className="text-[11px] text-[var(--chalk-soft)]">{CHASE_WORDS.stepsLegend}</p>
        <p className="sr-only">
          {CHASE_WORDS.stepsCount(chart.hit, chart.counted)} in the last {STEP_DAYS} days.
        </p>
      </section>

      <section aria-label="Belts" className="ch-card">
        <div className="flex items-center justify-between gap-2">
          <p className="ch-k">{game.beltsHeading}</p>
          <p className="text-[13px] font-semibold text-[var(--chalk-soft)]">
            {game.bestRun(room.best)}
          </p>
        </div>
        <ul className="grid grid-cols-6 gap-1.5 text-center">
          {belts(room.best).map((b) => {
            const big = b.at >= 50
            return (
              <li
                key={b.at}
                aria-label={`${game.beltName(b.at)}: ${b.earned ? 'earned' : 'not yet'}`}
                className={`box-border flex flex-col items-center rounded-lg py-2 ${
                  b.earned
                    ? 'bg-[var(--chalk)] text-[var(--board)]'
                    : big
                      ? 'border border-dashed border-[var(--chalk)] text-[var(--chalk)]'
                      : 'border border-dashed border-[var(--rail-2)] text-[#93a69b]'
                }`}
              >
                <span aria-hidden="true" className="contents">
                  {big && b.earned ? (
                    <BatRaised className="h-[26px] w-auto" />
                  ) : (
                    <span className="ch-t text-[26px]">{b.at}</span>
                  )}
                  <span className="text-[11px] font-semibold">
                    {CHASE_WORDS.milestoneLabel(b.at)}
                  </span>
                </span>
              </li>
            )
          })}
        </ul>
      </section>

      <section aria-label="Career ladder" className="ch-card">
        <div className="flex items-center justify-between gap-2">
          <p className="ch-k">{game.careerHeading(room.wins)}</p>
          <p className="ch-t text-[22px]">{game.ranks[room.rank.index]}</p>
        </div>
        <ol className="flex gap-1">
          {game.ranks.map((name, i) => {
            const at = RANK_THRESHOLDS[i] ?? 0
            const current = i === room.rank.index
            const reached = i <= room.rank.index
            return (
              <li
                key={name}
                aria-current={current ? 'step' : undefined}
                aria-label={`${name}, ${at}${reached ? ', reached' : i === room.rank.index + 1 ? `, ${at - room.wins} to go` : ''}`}
                className="flex-1 text-center"
              >
                <div
                  aria-hidden="true"
                  className={`h-1.5 rounded-[3px] ${reached ? 'bg-[var(--chalk)]' : 'bg-[var(--ground)]'}`}
                />
                <p
                  aria-hidden="true"
                  className={`mt-[5px] text-[11px] font-bold ${current ? 'text-[var(--need-text)]' : ''}`}
                >
                  {name}
                </p>
                <p aria-hidden="true" className="text-[11px] text-[var(--chalk-soft)]">
                  {at}
                </p>
              </li>
            )
          })}
        </ol>
        <p className="text-[13px] text-[var(--chalk-dim)]">
          {CHASE_WORDS.ladderMonth(room.season.won, room.season.lost, rain)}
        </p>
      </section>

      {shelf.length > 0 && (
        <section aria-label="Stories" className="ch-card !gap-0">
          <div className="flex items-center justify-between gap-2 pb-1.5">
            <p className="ch-k">{game.storiesHeading}</p>
            <p className="shrink-0 text-[13px] text-[var(--chalk-soft)]">
              {shelf.filter((s) => s.unlocked).length} of {shelf.length}
            </p>
          </div>
          <ul>
            {shelf.map(({ story, unlocked }) => {
              const mark = story.unlockAtRun <= 0 ? '↺' : String(story.unlockAtRun)
              const body = (
                <>
                  <span
                    aria-hidden="true"
                    className={`ch-t grid size-10 shrink-0 place-items-center rounded-lg pt-[3px] text-[20px] ${unlocked ? 'bg-[var(--chalk)] text-[var(--board)]' : 'bg-[var(--ground)]'}`}
                  >
                    {mark}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-bold">{story.title}</span>
                    <span className="block truncate text-[13px] text-[var(--chalk-soft)]">
                      {story.source}
                    </span>
                  </span>
                  <span className="shrink-0 text-[11px] font-bold whitespace-nowrap text-[var(--chalk-soft)]">
                    {unlocked
                      ? game.storyRead
                      : story.unlockAtRun <= 0
                        ? game.storyComebackLocked
                        : game.storyLocked(story.unlockAtRun)}
                  </span>
                </>
              )
              return (
                <li key={story.id} className="ch-rule">
                  {unlocked ? (
                    <button
                      type="button"
                      onClick={() => setReading(story)}
                      className="press flex min-h-[50px] w-full items-center gap-3 py-1 text-left"
                    >
                      {body}
                    </button>
                  ) : (
                    <div className="flex min-h-[50px] items-center gap-3 py-1 opacity-40">
                      {body}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <section aria-label="Badges" className="ch-card">
        <p className="ch-k">{game.badgesHeading(earned, room.badges.length)}</p>
        <ul className="grid grid-cols-2 gap-2">
          {room.badges.map((b) => {
            const words = game.badges[b.id]
            const detail = b.goalName ?? (b.count > 1 ? `${b.count} times` : null)
            return (
              <li
                key={b.id}
                className={`ch-well border p-2 ${b.earned ? 'border-[var(--chalk)]' : 'border-[var(--rail)] opacity-45'}`}
              >
                <p className="text-[13px] font-bold">
                  {words.name}
                  <span className="sr-only">{b.earned ? ', earned' : ', not yet'}</span>
                </p>
                <p className="text-[11px] text-[var(--chalk-soft)]">{words.how}</p>
                {b.earned && detail && <p className="ch-need text-[11px] font-bold">{detail}</p>}
              </li>
            )
          })}
        </ul>
      </section>
      <StorySheet story={reading} onClose={() => setReading(null)} />
    </div>
  )
}
