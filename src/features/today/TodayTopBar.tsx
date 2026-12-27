import { Link } from 'react-router'
import { SyncIndicator } from '../../app/SyncIndicator'
import { ChevronLeft, ChevronRight, PersonIcon } from '../../components/icons'
import { formatDate } from '../workout/format'
import { addDays, parseLocalDate, toLocalDate, type LocalDate } from '../../domain/dates'
import { useCopy, useLook } from '../../themes/look'
import { isGameLook } from '../../themes/types'

// A plain chevron, 28 px wide with a 44 px tap area: the bordered squares it replaces pushed the next-day arrow
// over the date in the wider looks.
const arrow =
  "press relative grid h-11 w-7 shrink-0 place-items-center rounded-lg text-fg disabled:opacity-35 after:absolute after:inset-y-0 after:-inset-x-2 after:content-['']"

/**
 * The date with its day pager, one chip and Settings. The page's h1 is the long date, for screen readers.
 * Once habits are tracked the won-day run chip takes the place of the workout streak chip (the
 * streak still shows in Train); without habits the streak chip stays.
 */
export function TodayTopBar({
  date,
  onDate,
  streak,
  run,
}: {
  date: LocalDate
  onDate: (d: LocalDate) => void
  streak: { current: number; longest: number } | undefined
  /** The won-day run, given only when habits are tracked; it then replaces the streak chip. */
  run?: { run: number; best: number }
}) {
  const isToday = date === toLocalDate()
  const look = useLook()
  const gameLook = isGameLook(look)
  const game = useCopy().game
  const longDate = formatDate(parseLocalDate(date), { long: true })
  const weekday = parseLocalDate(date).toLocaleDateString('en-GB', { weekday: 'long' })
  const dayMonth = parseLocalDate(date).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
  })
  // The run beside it is a line of words in the game looks: the month goes short so everything fits.
  const shortDayMonth = parseLocalDate(date).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
  })
  return (
    <header className="today-bar flex items-center justify-between gap-2">
      <h1 className="sr-only">{longDate}</h1>
      <div className="-ml-1.5 flex min-w-0 items-center gap-1.5">
        <button
          type="button"
          className={arrow}
          aria-label="Previous day"
          onClick={() => onDate(addDays(date, -1))}
        >
          <ChevronLeft className="size-5" />
        </button>
        <div aria-hidden="true" className="min-w-0">
          <p className="eyebrow whitespace-nowrap">
            {isToday ? (
              <>
                Today ·{' '}
                {!gameLook ? (
                  <>
                    <span className="min-[380px]:hidden">{weekday.slice(0, 3)}</span>
                    <span className="hidden min-[380px]:inline">{weekday}</span>
                  </>
                ) : (
                  weekday.slice(0, 3)
                )}
              </>
            ) : (
              weekday
            )}
          </p>
          <p
            className={`serif mt-0.5 leading-[1.05] font-medium whitespace-nowrap text-[clamp(22px,6.4vw,30px)]`}
          >
            {gameLook ? shortDayMonth : dayMonth}
          </p>
        </div>
        <button
          type="button"
          className={arrow}
          aria-label="Next day"
          disabled={isToday}
          onClick={() => onDate(addDays(date, 1))}
        >
          <ChevronRight className="size-5" />
        </button>
      </div>
      <div className="flex shrink-0 items-center gap-2.5">
        {!run && streak && streak.current > 0 && (
          <span
            role="img"
            aria-label={`${streak.current}-day streak${streak.longest > streak.current ? `, best ${streak.longest}` : ''}`}
            className="figure flex h-11 items-center gap-2 rounded-xl border border-line bg-surface px-3.5 text-[22px]"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 100 100"
              aria-hidden="true"
              className="text-accent"
            >
              <path d="M50 12 90 84H10Z" fill="currentColor" />
            </svg>
            {streak.current}
          </span>
        )}
        {run && gameLook && (
          <Link
            to="/record/trophies"
            aria-label={`${game.runSaid(run.run)}, best ${run.best}`}
            className="press flex h-11 flex-col items-end justify-center px-1 leading-[1.15]"
          >
            {look === 'chase' ? (
              <>
                <span className="serif text-[19px] whitespace-nowrap">{game.runSaid(run.run)}</span>
                <span className="text-[13px] font-medium text-muted">best {run.best}</span>
              </>
            ) : (
              <>
                <span className="text-[13px] font-medium text-muted">{game.runName}</span>
                <span className="serif text-[19px] whitespace-nowrap">
                  {game.runValue(run.run)}
                  <span className="font-sans text-[13px] font-medium text-muted">
                    {' '}
                    best {run.best}
                  </span>
                </span>
              </>
            )}
          </Link>
        )}
        {run && !gameLook && (
          <Link
            to="/habits"
            aria-label={`Won-day run ${run.run}, best ${run.best}`}
            className="press flex h-11 flex-col items-end justify-center rounded-xl bg-[var(--pr-fill)] px-3 leading-[1.1] text-[var(--pr-fg)]"
          >
            <span className="text-[15px] font-bold">Run {run.run}</span>
            <span className="text-[11px] font-semibold">best {run.best}</span>
          </Link>
        )}
        <div className="relative">
          <Link
            to="/settings"
            aria-label="Settings"
            className="press grid size-11 place-items-center rounded-xl border border-line bg-surface text-fg"
          >
            <PersonIcon />
          </Link>
          <span className="absolute -top-0.5 -right-0.5 grid place-items-center rounded-full bg-surface p-[3px]">
            <SyncIndicator compact />
          </span>
        </div>
      </div>
    </header>
  )
}
