import { Sheet } from '../../components/Sheet'
import { RollUp } from '../../components/RollUp'
import { btn } from '../../components/ui'
import type { Habit, HabitLog, TodayHabitStatus } from '../../life/features/habits/types'
import { toggleBooleanLog } from '../../life/services/habits'
import { useCopy } from '../../themes/look'
import { attempt } from './HabitControls'
import {
  habitStats,
  heatmap,
  HEAT_WEEKS,
  milestoneView,
  runBars,
  streakFigure,
  type HeatState,
} from './habitFocus'
import { HabitIcon } from './HabitIcon'
import { Medals } from './Medals'
import { frequencyText, targetText } from './habitView'
import { WhySlipped } from './WhySlipped'

const DAY_LABELS = ['M', '', 'W', '', 'F', '', 'S']

const cellClass: Record<HeatState, string> = {
  done: 'hb-cell-done',
  missed: 'hb-cell-missed',
  paused: 'hb-cell-paused',
  off: 'hb-cell-off',
  open: 'hb-cell-open',
  future: '',
}

const STATE_WORD: Record<HeatState, string> = {
  done: 'done',
  missed: 'missed',
  paused: 'paused',
  off: 'not due',
  open: 'open',
  future: 'to come',
}

/** "Every day · ticks itself", "Every day · 60 min", "Mon, Wed, Fri". */
export function howLine(habit: Habit): string {
  return [frequencyText(habit.frequency), habit.auto ? 'ticks itself' : targetText(habit)]
    .filter(Boolean)
    .join(' · ')
}

/** A habit's page in a sheet: its streak, the last 16 weeks, every run so far and the next milestone. */
export function HabitDetail({
  habit,
  logs,
  status,
  today,
  onClose,
}: {
  habit: Habit | undefined
  logs: HabitLog[]
  status: TodayHabitStatus | undefined
  today: string
  onClose: () => void
}) {
  return (
    <Sheet open={habit !== undefined} onClose={onClose} title={habit?.name} bare>
      {habit && <DetailBody habit={habit} logs={logs} status={status} today={today} />}
    </Sheet>
  )
}

function DetailBody({
  habit,
  logs,
  status,
  today,
}: {
  habit: Habit
  logs: HabitLog[]
  status: TodayHabitStatus | undefined
  today: string
}) {
  const copy = useCopy().screen.habits
  const stats = habitStats(habit, logs, today)
  const heat = heatmap(habit, logs, today)
  const bars = runBars(stats.runs, stats.streak)
  const miles = milestoneView(stats.streak, stats.best)
  const figure = streakFigure(stats.streak, copy.streakMark)
  const canMark =
    !habit.auto &&
    habit.type === 'boolean' &&
    status?.due === true &&
    !status.completed &&
    !status.excused
  const decided = heat.weeks.flat().filter((c) => c.state === 'done' || c.state === 'missed')
  const doneDays = decided.filter((c) => c.state === 'done').length

  return (
    <div className="flex flex-col gap-6 px-5 pb-6">
      <div className="flex flex-col gap-1">
        <p className="eyebrow">{howLine(habit)}</p>
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0 pb-1">
            <HabitIcon habit={habit} size={40} className="mt-1 mb-2" />
            <h2 className="text-[22px] leading-tight font-semibold break-words">{habit.name}</h2>
            <p className="text-[13px] text-muted">
              {copy.streakUnit}
              {stats.isBest && <b className="hb-pb font-semibold"> · personal best</b>}
            </p>
          </div>
          <p
            className={`hb-big hb-big-detail shrink-0 ${stats.isBest ? 'hb-pb' : ''}`}
            aria-label={`Streak ${stats.streak}`}
          >
            <RollUp value={stats.streak} text={figure} />
          </p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Stat value={String(stats.best)} label="best run" />
        <Stat value={`${stats.last30}/30`} label="last 30 days" />
        <Stat value={heat.pct === null ? '–' : `${heat.pct}%`} label={`${HEAT_WEEKS} weeks`} />
      </div>

      <section aria-label={`Last ${HEAT_WEEKS} weeks`} className="flex flex-col gap-2">
        <p className="eyebrow">Last {HEAT_WEEKS} weeks</p>
        <div
          role="img"
          aria-label={`Last ${HEAT_WEEKS} weeks: ${doneDays} of ${decided.length} due days done`}
          className="grid gap-[3px] text-[10px] text-muted"
          style={{
            gridTemplateColumns: `14px repeat(${HEAT_WEEKS}, minmax(0, 1fr))`,
            gridTemplateRows: '14px repeat(7, auto)',
          }}
        >
          {heat.months.map((m, c) =>
            m ? (
              <span
                key={`m${c}`}
                aria-hidden="true"
                className="leading-none whitespace-nowrap"
                style={{ gridColumn: c + 2, gridRow: 1 }}
              >
                {m}
              </span>
            ) : null,
          )}
          {DAY_LABELS.map((d, r) =>
            d ? (
              <span
                key={`d${r}`}
                aria-hidden="true"
                className="self-center text-[9px] leading-none"
                style={{ gridColumn: 1, gridRow: r + 2 }}
              >
                {d}
              </span>
            ) : null,
          )}
          {heat.weeks.map((week, c) =>
            week.map((cell, r) => (
              <i
                key={cell.date}
                title={`${cell.date}: ${STATE_WORD[cell.state]}`}
                className={`hb-cell ${cellClass[cell.state]} ${cell.today ? 'hb-cell-today' : ''}`}
                style={{ gridColumn: c + 2, gridRow: r + 2 }}
              />
            )),
          )}
        </div>
        <div
          aria-hidden="true"
          className="flex items-center justify-end gap-1 text-[11px] text-muted"
        >
          {heat.weeks.flat().some((c) => c.state === 'paused') && (
            <>
              <i className="hb-cell hb-cell-paused size-2.5" /> Paused ·{' '}
            </>
          )}
          Missed <i className="hb-cell hb-cell-missed size-2.5" />
          <i className="hb-cell hb-cell-done size-2.5" /> Done ·{' '}
          <i className="hb-cell hb-cell-today size-2.5" /> today
        </div>
      </section>

      <WhySlipped habit={habit} logs={logs} today={today} />

      <section aria-label="Every streak you've had" className="flex flex-col gap-2">
        <p className="eyebrow">Every streak you've had</p>
        {bars.length === 0 ? (
          <p className="text-[13px] text-muted">No runs yet. The first tick starts one.</p>
        ) : (
          <>
            <ol
              className="flex h-[110px] items-end justify-end gap-1 border-b border-line pt-4"
              aria-label={`Runs, oldest first: ${bars.map((b) => b.length).join(', ')}`}
            >
              {bars.map((b, i) => (
                <li
                  key={i}
                  aria-hidden="true"
                  className={`hb-bar relative min-w-0 max-w-9 flex-1 ${b.current ? 'hb-bar-current' : b.best ? 'hb-bar-best' : ''}`}
                  style={{ height: `${Math.max(6, b.pct)}%` }}
                >
                  <span className="absolute inset-x-0 -top-4 text-center text-[11px] leading-none text-muted">
                    {b.length}
                  </span>
                </li>
              ))}
            </ol>
            <div className="flex justify-between text-[13px] text-muted" aria-hidden="true">
              <span>oldest</span>
              <span>now</span>
            </div>
          </>
        )}
      </section>

      <section aria-label="Milestones" className="flex flex-col gap-3">
        <p className="eyebrow">Medals</p>
        <Medals streak={stats.streak} best={stats.best} />
        {/* Where this run is on the way: a dot under each medal. */}
        <div className="relative grid grid-cols-5 gap-1">
          <span
            aria-hidden="true"
            className="absolute top-1 right-[10%] left-[10%] h-0.5 rounded-full bg-[var(--hb-miss)]"
          />
          <span
            aria-hidden="true"
            className="absolute top-1 left-[10%] h-0.5 rounded-full bg-[var(--hb-won)]"
            style={{ width: `${miles.fill * 80}%` }}
          />
          {miles.marks.map((m) => (
            <span
              key={m.at}
              role="img"
              aria-label={`${m.at} days: ${m.reached ? 'reached' : m.next ? 'next' : 'not yet'}`}
              className={`hb-mile relative size-2.5 justify-self-center rounded-full ${m.reached ? 'hb-mile-on' : m.next ? 'hb-mile-next' : ''}`}
            />
          ))}
        </div>
        <p className="text-[13px] text-muted">{miles.line}</p>
      </section>

      {canMark && (
        <button
          type="button"
          className={`${btn.primary} w-full`}
          onClick={() => void attempt(() => toggleBooleanLog(habit.id!, today, 'user'))}
        >
          Mark done today
        </button>
      )}
    </div>
  )
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="hb-tile flex flex-col gap-1 px-3 py-3">
      <b className="hb-mid text-[26px]">{value}</b>
      <span className="text-[13px] text-muted">{label}</span>
    </div>
  )
}
