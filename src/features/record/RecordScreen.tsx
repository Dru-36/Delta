import { useMemo, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Sheet } from '../../components/Sheet'
import { showToast } from '../../components/toast'
import { UnderlineTabs, type UnderlineTab } from '../../components/UnderlineTabs'
import { btn, card } from '../../components/ui'
import { toLocalDate } from '../../domain/dates'
import { PAUSE_LABEL } from '../../life/data/dayRules'
import { BUCKET_LABEL, REASON_LABEL, UNSAID_LABEL } from '../../life/data/missBuckets'
import { missLabel } from '../../life/data/missReasons'
import {
  ADJUSTMENTS,
  saveWeekReview,
  useRecord,
  type Adjustment,
  type RecordView,
} from '../../life/services/record'
import { type RangeKind, type Tile, type Tone } from '../../life/services/recordScore'
import { exportJson } from '../settings/exportData'
import { useCopy, useGameLook } from '../../themes/look'
import {
  firstRecordedDay,
  headline,
  metricSeries,
  periodRanges,
  pixelGrid,
  rangeCaption,
  runs,
  sinceLabel,
  sparkline,
  STRIP_WEEKS,
  type Period,
  type PixelState,
} from './recordView'
import '../habits/focus.css'
import './record.css'

const TABS = [
  { id: 'week', label: 'Week', to: '/record' },
  { id: 'month', label: 'Month', to: '/record?range=month' },
  { id: 'year', label: 'Year', to: '/record?range=year' },
  { id: 'all', label: 'All time', to: '/record?range=all' },
] as const satisfies readonly UnderlineTab<RangeKind>[]

const isRange = (v: string | null): v is RangeKind =>
  v === 'week' || v === 'month' || v === 'year' || v === 'all'

const SHOWN_DAYS = 30

const toneClass: Record<Tone, string> = { good: 'rc-good', bad: 'rc-bad', plain: 'text-muted' }

/** A change of nothing ("0", "0 min", "₹0") says nothing; leave it out. */
const shownDelta = (delta: string | null) =>
  delta && !/^[^1-9]*0(\D*)$/.test(delta) ? delta : null

/**
 * What a change is measured against, in words, so a red figure never carries the meaning alone:
 * "−23 min vs last week". Weight compares readings inside the range ("+0.4 kg this week").
 */
const deltaContext = (key: Tile['key'], period: 'week' | 'month' | 'year') =>
  key === 'weight' ? `this ${period}` : `vs last ${period}`

const shortDay = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })

function Chevron() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
      className="shrink-0 text-muted"
    >
      <path d="M9 6l6 6-6 6" />
    </svg>
  )
}

const rowClass =
  'press flex min-h-[52px] w-full items-center gap-2.5 border-t border-line py-2 text-left'

function LinkRow({
  to,
  name,
  sub,
  from,
}: {
  to: string
  name: string
  sub: string
  from?: string
}) {
  return (
    <Link to={to} state={from ? { from } : undefined} viewTransition className={rowClass}>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold">{name}</span>
        <span className="block text-[13px] text-muted">{sub}</span>
      </span>
      <Chevron />
    </Link>
  )
}

function WeekReviewCard({ view }: { view: RecordView['review'] }) {
  const [open, setOpen] = useState(false)
  const [choice, setChoice] = useState<Adjustment | null>(view.done?.adjustment ?? null)
  const [saving, setSaving] = useState(false)
  const label = `Week of ${shortDay(view.from)}`
  const cause = view.topReason ? BUCKET_LABEL[view.topReason as keyof typeof BUCKET_LABEL] : null
  const summary =
    view.scored === 0
      ? 'No days were scored that week.'
      : `${view.won} of ${view.scored} days won, ${view.workouts} workout${view.workouts === 1 ? '' : 's'}.${cause ? ` What got in the way most: ${cause.toLowerCase()}.` : ''}`

  async function save() {
    if (!choice) return
    setSaving(true)
    try {
      await saveWeekReview(view.key, choice)
      setOpen(false)
      showToast('Week review saved')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section aria-label="Weekly review" className={`${card} flex flex-col gap-2.5`}>
      <p className="eyebrow">Weekly review {view.done ? '· done' : '· ready'}</p>
      <p className="text-[15px] leading-snug">
        <span className="font-semibold">{label}.</span> {summary}
      </p>
      {view.done?.adjustment && (
        <p className="text-[13px] text-muted">
          You chose: {ADJUSTMENTS.find((a) => a.value === view.done?.adjustment)?.label}.
        </p>
      )}
      <button type="button" className={`${btn.primary} self-start`} onClick={() => setOpen(true)}>
        {view.done ? 'Change the review' : 'Write the review'}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Weekly review">
        <div className="flex flex-col gap-3 px-5 pb-5">
          <p className="text-[13px] text-muted">
            {label}. {summary} What will you change for the week ahead?
          </p>
          <div role="radiogroup" aria-label="Adjustment" className="flex flex-col gap-2">
            {ADJUSTMENTS.map((a) => (
              <button
                key={a.value}
                type="button"
                role="radio"
                aria-checked={choice === a.value}
                onClick={() => setChoice(a.value)}
                className={`press min-h-12 rounded-xl border px-4 py-2 text-left ${choice === a.value ? 'border-accent bg-accent text-accent-fg' : 'border-line bg-surface text-fg'}`}
              >
                <span className="block text-[15px] font-semibold">{a.label}</span>
                <span className={`block text-[13px] ${choice === a.value ? '' : 'text-muted'}`}>
                  {a.hint}
                </span>
              </button>
            ))}
          </div>
          <button type="button" className={btn.primary} disabled={!choice || saving} onClick={save}>
            Save review
          </button>
          {choice && choice !== 'skip' && (
            <Link
              to={choice === 'add' ? '/habits/new' : '/habits'}
              className={`${btn.ghost} grid place-items-center`}
            >
              {choice === 'add' ? 'Add the habit now' : 'Open Habits to make the change'}
            </Link>
          )}
        </div>
      </Sheet>
    </section>
  )
}

function WhyLost({ breakdown, kind }: { breakdown: RecordView['breakdown']; kind: RangeKind }) {
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const top = Math.max(
    breakdown.buckets[0]?.count ?? 0,
    breakdown.olderCount,
    breakdown.unsaidCount,
    1,
  )
  const first = breakdown.buckets[0]?.bucket ?? (breakdown.olderCount ? 'older' : undefined)
  const isOpen = (key: string) => open[key] ?? key === first
  const when = kind === 'all' ? 'so far' : `this ${kind}`
  const row = (key: string, name: string, count: number, children: ReactNode) => (
    <li key={key} className="border-t border-line">
      <button
        type="button"
        aria-expanded={isOpen(key)}
        onClick={() => setOpen((c) => ({ ...c, [key]: !isOpen(key) }))}
        className="press flex min-h-11 w-full items-center gap-3 text-left"
      >
        <span className="w-24 shrink-0 truncate text-[15px]">{name}</span>
        <span className="h-1.5 min-w-0 flex-1 rounded-full bg-surface-2" aria-hidden="true">
          <span
            className="block h-1.5 rounded-full bg-muted/60"
            style={{ width: `${(count / top) * 100}%` }}
          />
        </span>
        <span className="tabular w-6 text-right text-[13px] text-muted">{count}</span>
      </button>
      {isOpen(key) && <ul className="pb-2 pl-3">{children}</ul>}
    </li>
  )
  const detail = (key: string, label: string, count: number) => (
    <li key={key} className="flex justify-between py-0.5 text-[13px] text-muted">
      <span>{label}</span>
      <span className="tabular">{count}</span>
    </li>
  )
  return (
    <section aria-label="Why days were lost" className="flex flex-col">
      <h2 className="eyebrow pb-2">Why days were lost</h2>
      {breakdown.total === 0 ? (
        <p className="border-t border-line py-3 text-[13px] text-muted">No misses logged {when}.</p>
      ) : (
        <>
          <ul className="flex flex-col">
            {breakdown.buckets.map((b) =>
              row(
                b.bucket,
                BUCKET_LABEL[b.bucket],
                b.count,
                b.reasons.map((r) => detail(r.reason, REASON_LABEL[r.reason], r.count)),
              ),
            )}
            {breakdown.unsaidCount > 0 &&
              row('unsaid', UNSAID_LABEL, breakdown.unsaidCount, [
                detail('unsaid', 'Closed without a reason', breakdown.unsaidCount),
              ])}
            {breakdown.olderCount > 0 &&
              row(
                'older',
                'Older',
                breakdown.olderCount,
                breakdown.older.map((o) => detail(o.label, o.label, o.count)),
              )}
          </ul>
          <p className="pt-2 text-[13px] text-muted">
            Each miss counts once, under what started it.
          </p>
        </>
      )}
    </section>
  )
}

function DaysAndReviews({ view }: { view: RecordView }) {
  const [all, setAll] = useState(false)
  const shown = all ? view.days : view.days.slice(0, SHOWN_DAYS)
  return (
    <section
      id="days-and-reviews"
      aria-label="Days and reviews"
      className={`${card} flex flex-col gap-2`}
    >
      <p className="eyebrow">Days and reviews</p>
      {view.reviews.length > 0 && (
        <ul className="flex flex-col">
          {view.reviews.slice(0, 8).map((r) => (
            <li
              key={r.id ?? r.periodKey}
              className="flex min-h-11 items-center justify-between gap-2 border-t border-line text-[15px] first:border-t-0"
            >
              <span>
                {r.kind === 'month' ? 'Month' : 'Week'} of {shortDay(r.periodKey)}
              </span>
              <span className="text-muted">
                {ADJUSTMENTS.find((a) => a.value === r.adjustment)?.label ?? 'Reviewed'}
              </span>
            </li>
          ))}
        </ul>
      )}
      {shown.length === 0 ? (
        <p className="text-[13px] text-muted">No scored days in this range.</p>
      ) : (
        <ul className="flex flex-col">
          {shown.map((day) => {
            const reasons = [...new Set(day.misses.map((m) => missLabel(m)))]
            const state = day.paused
              ? `Paused · ${PAUSE_LABEL[day.paused]}`
              : day.verdict === 'won'
                ? 'Won'
                : 'Lost'
            return (
              <li
                key={day.date}
                className="flex min-h-11 flex-col justify-center border-t border-line py-1.5"
              >
                <span className="flex items-baseline justify-between gap-2 text-[15px]">
                  <span>{shortDay(day.date)}</span>
                  <span
                    className={`font-semibold ${day.verdict === 'lost' && !day.paused ? 'text-danger' : day.verdict === 'won' && !day.paused ? 'text-pr' : 'text-muted'}`}
                  >
                    {state}
                  </span>
                </span>
                {day.verdict === 'lost' &&
                  !day.paused &&
                  (day.verdictReason || reasons.length > 0) && (
                    <span className="text-[13px] text-muted">
                      {reasons.length > 0 ? reasons.join(', ') : day.verdictReason}
                    </span>
                  )}
              </li>
            )
          })}
        </ul>
      )}
      {!all && view.days.length > SHOWN_DAYS && (
        <button type="button" className={btn.ghost} onClick={() => setAll(true)}>
          Show all {view.days.length} days
        </button>
      )}
    </section>
  )
}

const SPARK_W = 64
const SPARK_H = 24

function Sparkline({ values, label }: { values: Array<number | null>; label: string }) {
  const spark = sparkline(values, SPARK_W, SPARK_H)
  if (!spark) return <span className="w-16 shrink-0" aria-hidden="true" />
  return (
    <svg
      width={SPARK_W}
      height={SPARK_H}
      viewBox={`0 0 ${SPARK_W} ${SPARK_H}`}
      className="shrink-0"
      role="img"
      aria-label={label}
    >
      <polyline className="rc-spark" points={spark.points} />
      {spark.last && (
        <circle className="rc-spark-dot" cx={spark.last.x} cy={spark.last.y} r="2.5" />
      )}
    </svg>
  )
}

/** Week and Month: won days large, then one row per area with its change and six periods of it. */
function ReportCard({ view, kind, today }: { view: RecordView; kind: Period; today: string }) {
  const head = headline(view.data.days, kind, today)
  const series = useMemo(
    () => metricSeries(view.data, periodRanges(kind, today)),
    [view.data, kind, today],
  )
  const rows = view.tiles.filter((t) => t.key !== 'won')
  return (
    <section aria-label="Report card" className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <p className="text-[13px] text-muted">{rangeCaption(kind, today)}</p>
        <div data-testid="record-headline">
          {head.scored === 0 ? (
            <>
              <p className="rc-fig text-muted">0</p>
              <p className="mt-2 text-[15px] text-muted">No days scored yet this {kind}</p>
            </>
          ) : (
            <>
              <p className="flex items-baseline gap-2">
                <span className="rc-fig">{head.won}</span>
                <span className="text-[17px] text-muted">of {head.scored}</span>
              </p>
              <p className="mt-2 text-[15px]">
                days won
                {head.qualifier && (
                  <span className={head.qualifier.tone === 'good' ? 'rc-good' : 'text-muted'}>
                    {' '}
                    · {head.qualifier.text}
                  </span>
                )}
              </p>
            </>
          )}
        </div>
      </div>
      <ul aria-label="Areas" className="flex flex-col">
        {rows.map((t) => (
          <MetricRow
            key={t.key}
            tile={t}
            values={series[t.key]}
            period={kind}
            spanLabel={`Last 6 ${kind}s`}
          />
        ))}
      </ul>
    </section>
  )
}

function MetricRow({
  tile,
  values,
  period,
  spanLabel,
}: {
  tile: Tile
  values: Array<number | null>
  period: Period
  spanLabel: string
}) {
  return (
    <li
      aria-label={tile.label}
      className="flex min-h-16 items-center gap-3 border-t border-line py-2.5 last:border-b"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] text-muted">{tile.label}</span>
        <span className="flex flex-wrap items-baseline gap-x-2">
          <span className="rc-val">{tile.value}</span>
          {shownDelta(tile.delta) && (
            <span className="text-[13px]">
              <span className={`tabular font-semibold ${toneClass[tile.tone]}`}>
                {shownDelta(tile.delta)}
              </span>{' '}
              <span className="text-muted">{deltaContext(tile.key, period)}</span>
            </span>
          )}
        </span>
      </span>
      <Sparkline values={values} label={`${tile.label}, ${spanLabel.toLowerCase()}`} />
    </li>
  )
}

const cellClass: Record<PixelState, string> = {
  won: 'rc-cell-won',
  lost: 'rc-cell-lost',
  rest: 'rc-cell-rest',
  none: 'rc-cell-rest',
  future: 'rc-cell-future',
}

const DAY_LABELS = ['M', '', 'W', '', 'F', '', 'S']

/** Year and All time: won days large, the best and current runs, every day a square, four figures. */
function YearInPixels({
  view,
  kind,
  today,
}: {
  view: RecordView
  kind: 'year' | 'all'
  today: string
}) {
  const days = view.data.days
  const first = firstRecordedDay(days)
  const year = today.slice(0, 4)
  const from = kind === 'year' ? `${year}-01-01` : first
  const to = kind === 'year' ? `${year}-12-31` : today
  const grid = useMemo(
    () => (from ? pixelGrid(days, from, to, today) : null),
    [days, from, to, today],
  )
  const run = runs(days, { from: from ?? today, to: today }, today)
  const s = grid?.summary
  const stats = view.tiles.filter((t) => ['workouts', 'sleep', 'steps', 'weight'].includes(t.key))
  const eyebrow = kind === 'year' ? year : first ? sinceLabel(first) : 'All time'
  return (
    <section aria-label="Year in pixels" className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <p className="eyebrow">{eyebrow}</p>
        <div className="flex items-end justify-between gap-3" data-testid="record-headline">
          <div className="min-w-0">
            <p className="rc-fig">{s?.won ?? 0}</p>
            <p className="mt-2 text-[15px]">
              days won
              {s?.pct !== null && s?.pct !== undefined && (
                <span className="text-muted"> · {s.pct}%</span>
              )}
            </p>
          </div>
          <div className="shrink-0 text-right text-[13px] leading-relaxed">
            <p>
              <span className="text-muted">best run </span>
              <b className="tabular font-semibold">{run.best}</b>
            </p>
            <p>
              <span className="text-muted">now </span>
              <b className={`tabular font-semibold ${run.now > 0 ? 'rc-good' : ''}`}>{run.now}</b>
              <span className="text-muted"> in a row</span>
            </p>
          </div>
        </div>
      </div>

      {grid && s ? (
        <div className="flex flex-col gap-3">
          <div
            role="img"
            aria-label={`${eyebrow}: ${s.won} days won, ${s.lost} lost, ${s.rest} paused or nothing due`}
            className="flex flex-col gap-4"
          >
            {grid.years.map((y) => (
              <div key={y.year} className="flex flex-col gap-2">
                {kind === 'all' && grid.years.length > 1 && (
                  <p className="text-[13px] font-semibold text-muted" aria-hidden="true">
                    {y.year}
                  </p>
                )}
                {y.strips.map((strip, i) => (
                  <div
                    key={i}
                    aria-hidden="true"
                    className="grid gap-[3px] text-[11px] text-muted"
                    style={{
                      gridTemplateColumns: `12px repeat(${STRIP_WEEKS}, minmax(0, 1fr))`,
                      gridTemplateRows: '14px repeat(7, auto)',
                    }}
                  >
                    {strip.months.map((m, c) =>
                      m ? (
                        <span
                          key={`m${c}`}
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
                          className="self-center text-[9px] leading-none"
                          style={{ gridColumn: 1, gridRow: r + 2 }}
                        >
                          {d}
                        </span>
                      ) : null,
                    )}
                    {strip.cols.map((col, c) =>
                      col.map((cell, r) =>
                        cell ? (
                          <i
                            key={cell.date}
                            className={`hb-cell ${cellClass[cell.state]} ${cell.today ? 'hb-cell-today' : ''}`}
                            style={{ gridColumn: c + 2, gridRow: r + 2 }}
                          />
                        ) : null,
                      ),
                    )}
                  </div>
                ))}
              </div>
            ))}
          </div>
          <div aria-hidden="true" className="flex items-center gap-1.5 text-[11px] text-muted">
            <i className="hb-cell rc-cell-won size-2.5" /> won
            <span className="px-1">·</span>
            <i className="hb-cell rc-cell-lost size-2.5" /> lost
            <span className="px-1">·</span>
            <i className="hb-cell rc-cell-rest size-2.5" /> paused
          </div>
        </div>
      ) : (
        <p className="text-[13px] text-muted">Nothing recorded yet. Won and lost days show here.</p>
      )}

      <div className="grid grid-cols-2 gap-2">
        {stats.map((t) => (
          <div key={t.key} className="hb-tile flex min-w-0 flex-col gap-1 px-4 py-3">
            <span className="truncate text-[13px] text-muted">{t.label}</span>
            <b className="rc-val truncate font-normal">{t.value}</b>
            <span className="min-h-[18px] text-[13px]">
              {shownDelta(t.delta) && (
                <>
                  <span className={`tabular font-semibold ${toneClass[t.tone]}`}>
                    {shownDelta(t.delta)}
                  </span>{' '}
                  <span className="text-muted">{deltaContext(t.key, 'year')}</span>
                </>
              )}
            </span>
          </div>
        ))}
      </div>
    </section>
  )
}

/** The Record tab: a report card for the week or month, the year in pixels, the review, the ways deeper. */
export function RecordScreen() {
  const today = toLocalDate()
  const [params] = useSearchParams()
  const asked = params.get('range')
  const kind: RangeKind = isRange(asked) ? asked : 'week'
  const view = useRecord(kind, today)
  const [showDays, setShowDays] = useState(false)
  // The trophy room is part of a game look; Lab's Record has none.
  const gameLook = useGameLook()
  const trophies = useCopy().game.trophyRow
  return (
    <div className="flex flex-col gap-6">
      <UnderlineTabs tabs={TABS} active={kind} label="Record" title="Record" />
      {view &&
        (kind === 'week' || kind === 'month' ? (
          <ReportCard view={view} kind={kind} today={today} />
        ) : (
          <YearInPixels view={view} kind={kind} today={today} />
        ))}
      {view && (
        <>
          <WeekReviewCard key={view.review.done?.completedAt ?? 'open'} view={view.review} />
          <WhyLost breakdown={view.breakdown} kind={kind} />
          {showDays && <DaysAndReviews view={view} />}
        </>
      )}
      <section aria-label="Go deeper" className={`${card} flex flex-col !pb-1`}>
        <p className="eyebrow pb-1.5">Go deeper</p>
        {gameLook && <LinkRow to="/record/trophies" name={trophies.name} sub={trophies.sub} />}
        <LinkRow to="/workout/history" name="Workout history" sub="By week, per gym" />
        <LinkRow to="/progress" name="Records" sub="Progress, best lifts and trends" />
        <LinkRow
          to="/body/weight"
          name="Body"
          sub="Weight, body fat, measurements"
          from="/progress"
        />
        <LinkRow to="/money" name="Money report" sub="Month by month, by category" />
        <button
          type="button"
          className={rowClass}
          aria-expanded={showDays}
          onClick={() => setShowDays((s) => !s)}
        >
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold">Days and reviews</span>
            <span className="block text-[13px] text-muted">
              Every won and lost day, with reasons
            </span>
          </span>
          <Chevron />
        </button>
        <button type="button" className={rowClass} onClick={() => void exportJson()}>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold">Export everything</span>
            <span className="block text-[13px] text-muted">One file, all areas</span>
          </span>
          <Chevron />
        </button>
      </section>
    </div>
  )
}
