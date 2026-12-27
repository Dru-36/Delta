import { useState } from 'react'
import { card } from '../../components/ui'
import { PageHeader } from '../../components/PageHeader'
import { RANK_THRESHOLDS } from '../../life/features/game/config'
import { belts } from '../../life/features/game/career'
import { mondayIndex } from '../../life/features/game/dates'
import { storyShelf, type LibraryStory } from '../../life/features/game/inspire'
import { useTrophyRoom } from '../../life/services/game'
import { monthName } from '../../life/shared/lib/dates'
import { todayISODate } from '../../life/shared/lib/money'
import { useLibrary } from '../../themes/library'
import { useCopy, useLook } from '../../themes/look'
import { ChaseTrophyRoom } from './ChaseTrophy'
import { StorySheet } from './StorySheet'

const SEASON_CELL: Record<string, string> = {
  won: 'bg-[var(--ink)]',
  lost: 'bg-[var(--red)]',
  rest: 'bg-[var(--surface-2)]',
  open: 'border border-[var(--dash)]',
  today: 'border-2 border-[var(--ink)]',
  future: 'border border-[var(--dash)] opacity-50',
}

const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

/** The trophy room on Record, drawn by the current look (never reached from Lab's Record). */
export function TrophyRoom() {
  return useLook() === 'chase' ? <ChaseTrophyRoom /> : <RoadworkTrophyRoom />
}

/**
 * Roadwork's trophy room on Record ("The dojo wall"): the career ladder, belts for run
 * milestones, the month's season, the library's stories unlocked by the run, and every badge with how
 * it is earned. All worked out from what happened; nothing here is stored.
 */
function RoadworkTrophyRoom() {
  const today = todayISODate()
  const game = useCopy().game
  const { stories } = useLibrary()
  const room = useTrophyRoom(today)
  const [reading, setReading] = useState<LibraryStory | null>(null)
  if (!room) return null
  const shelf = storyShelf(stories, room.best, room.everLost)
  const earned = room.badges.filter((b) => b.earned).length
  const month = monthName(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1)
  const lead = room.season.days[0] ? mondayIndex(room.season.days[0].date) : 0

  return (
    <div className="flex flex-col gap-3.5">
      <PageHeader title={game.trophyTitle} subtitle={game.trophyEyebrow} backTo="/record" />

      <section aria-label="Career ladder" className={`${card} flex flex-col gap-1`}>
        <p className="eyebrow pb-1">{game.careerHeading(room.wins)}</p>
        <ol>
          {game.ranks.map((name, i) => {
            const at = RANK_THRESHOLDS[i] ?? 0
            const current = i === room.rank.index
            const reached = i < room.rank.index
            const label =
              current || reached
                ? `${at} ✓`
                : i === room.rank.index + 1
                  ? `${at} · ${at - room.wins} to go`
                  : String(at)
            return (
              <li
                key={name}
                aria-current={current ? 'step' : undefined}
                className={`rw-dash-top flex min-h-[34px] items-center justify-between gap-2 ${current ? 'font-semibold text-[var(--red)]' : reached ? 'text-muted' : ''}`}
              >
                <span className="text-[15px]">{name}</span>
                <span className="text-[13px] font-bold">{label}</span>
              </li>
            )
          })}
        </ol>
      </section>

      <section aria-label="Belts" className={`${card} flex flex-col gap-2.5`}>
        <div className="flex items-center justify-between gap-2">
          <p className="eyebrow">{game.beltsHeading}</p>
          <p className="text-[13px] font-bold">{game.bestRun(room.best)}</p>
        </div>
        <ul className="grid grid-cols-6 gap-1.5">
          {belts(room.best).map((b) => (
            <li
              key={b.at}
              className="text-center"
              aria-label={`${game.beltName(b.at)}: ${b.earned ? 'earned' : 'not yet'}`}
            >
              <div
                aria-hidden="true"
                className={`grid h-9 place-items-center rounded-[3px] ${b.earned ? 'bg-[var(--ink)]' : 'border border-[var(--dash)]'}`}
              >
                {b.earned && <span className="h-full w-1.5 bg-[var(--red)]" />}
              </div>
              <p aria-hidden="true" className="rw-display mt-1 text-[13px]">
                {b.at}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Season" className={`${card} flex flex-col gap-2.5`}>
        <div className="flex items-center justify-between gap-2">
          <p className="eyebrow">{game.seasonHeading(month)}</p>
          <p className="rw-display text-[18px]">
            {room.season.won}–{room.season.lost}
          </p>
        </div>
        <div className="grid grid-cols-7 gap-1" aria-hidden="true">
          {LETTERS.map((l, i) => (
            <span key={i} className="text-center text-[11px] font-semibold text-muted">
              {l}
            </span>
          ))}
          {Array.from({ length: lead }, (_, i) => (
            <span key={`lead-${i}`} />
          ))}
          {room.season.days.map((d) => (
            <span key={d.date} className={`h-6 rounded-[2px] ${SEASON_CELL[d.cell]}`} />
          ))}
        </div>
        <p className="sr-only">
          {room.season.days
            .filter((d) => d.cell !== 'future')
            .map((d) => `${Number(d.date.slice(8))}: ${game.seasonCell[d.cell]}`)
            .join(', ')}
        </p>
        <p className="text-[13px]">{game.seasonLegend}</p>
      </section>

      {shelf.length > 0 && (
        <section aria-label="Stories" className={`${card} flex flex-col`}>
          <div className="flex items-center justify-between gap-2 pb-1.5">
            <p className="eyebrow">{game.storiesHeading}</p>
            <p className="shrink-0 text-[13px] font-bold">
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
                    className={`rw-display grid size-[38px] shrink-0 place-items-center rounded-[3px] text-[15px] ${unlocked ? 'bg-[var(--ink)] text-white' : 'border border-[var(--dash)]'}`}
                  >
                    {mark}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold">{story.title}</span>
                    <span className="block truncate text-[13px] text-muted">{story.source}</span>
                  </span>
                  <span className="shrink-0 text-[11px] font-semibold whitespace-nowrap">
                    {unlocked
                      ? game.storyRead
                      : story.unlockAtRun <= 0
                        ? game.storyComebackLocked
                        : game.storyLocked(story.unlockAtRun)}
                  </span>
                </>
              )
              return (
                <li key={story.id} className="rw-dash-top">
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

      <section aria-label="Badges" className={`${card} flex flex-col gap-2.5`}>
        <p className="eyebrow">{game.badgesHeading(earned, room.badges.length)}</p>
        <ul className="grid grid-cols-2 gap-2">
          {room.badges.map((b) => {
            const words = game.badges[b.id]
            const detail = b.goalName ?? (b.count > 1 ? `${b.count} times` : null)
            return (
              <li
                key={b.id}
                className={`rounded border p-2.5 ${b.earned ? 'border-[var(--ink)]' : 'border-[var(--dash)] opacity-50'}`}
              >
                <p className="text-[13px] font-semibold">
                  {words.name}
                  <span className="sr-only">{b.earned ? ', earned' : ', not yet'}</span>
                </p>
                <p className="text-[13px] leading-snug text-muted">{words.how}</p>
                {b.earned && detail && (
                  <p className="text-[11px] font-bold text-[var(--red)]">{detail}</p>
                )}
              </li>
            )
          })}
        </ul>
      </section>
      <StorySheet story={reading} onClose={() => setReading(null)} />
    </div>
  )
}
