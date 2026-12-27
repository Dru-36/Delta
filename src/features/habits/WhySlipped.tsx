import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { nightOutDates } from '../../life/features/finance/nightOut'
import type { Habit, HabitLog } from '../../life/features/habits/types'
import { loadFacts } from '../../life/services/autoFacts'
import { allCategories, listTransactionsInRange } from '../../life/services/moneyData'
import { useDays } from '../../life/services/queries'
import { shiftISODate } from '../../life/shared/lib/dates'
import { missInsight, monthRange, type SaidSlice } from './missInsight'

const SLICE_CLASS = ['ws-s1', 'ws-s2', 'ws-s3', 'ws-s4', 'ws-s5']

const sliceClass = (s: SaidSlice, i: number) =>
  s.key === 'unsaid' || s.key === 'older' ? 'ws-quiet' : (SLICE_CLASS[i] ?? 'ws-s5')

function eachDate(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to; d = shiftISODate(d, 1)) out.push(d)
  return out
}

/** "Why it slipped": this month's (or last month's) misses read against sleep, weekdays and nights out. */
export function WhySlipped({
  habit,
  logs,
  today,
}: {
  habit: Habit
  logs: HabitLog[]
  today: string
}) {
  const thisMonth = { ...monthRange(today), to: today }
  const lastMonth = monthRange(shiftISODate(thisMonth.from, -1))
  const days = useDays(lastMonth.from, today)
  const context = useLiveQuery(async () => {
    const eve = shiftISODate(lastMonth.from, -1)
    const [{ facts }, txs, categories] = await Promise.all([
      loadFacts(eachDate(lastMonth.from, today)),
      listTransactionsInRange(eve, `${today}~`),
      allCategories(),
    ])
    return {
      sleep: new Map([...facts].map(([d, f]) => [d, f.asleepMinutes])),
      nightOuts: nightOutDates(txs, categories, eve, today),
    }
  }, [lastMonth.from, today])
  const [choice, setChoice] = useState<'this' | 'last' | null>(null)
  if (!days || !context) return null

  const done = new Set(logs.filter((l) => l.habitId === habit.id && l.completed).map((l) => l.date))
  const read = (range: { from: string; to: string }) =>
    missInsight({
      habitId: habit.id!,
      days,
      from: range.from,
      to: range.to,
      sleep: context.sleep,
      nightOuts: context.nightOuts,
      doneDates: done,
    })
  const now = read(thisMonth)
  const before = read(lastMonth)
  if (now.misses === 0 && before.misses === 0) return null
  const which = choice ?? (now.misses > 0 ? 'this' : 'last')
  const view = which === 'this' ? now : before
  const total = view.said.reduce((s, x) => s + x.count, 0)

  return (
    <section aria-label="Why it slipped" className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between gap-3">
        <p className="eyebrow">Why it slipped</p>
        {now.misses > 0 && before.misses > 0 ? (
          <div role="group" aria-label="Month" className="flex gap-1 text-[13px]">
            {(['this', 'last'] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={which === m}
                className={`ws-tab min-h-11 px-2 ${which === m ? 'is-on' : ''}`}
                onClick={() => setChoice(m)}
              >
                {m === 'this' ? 'This month' : 'Last month'}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-[13px] text-muted">{which === 'this' ? 'This month' : 'Last month'}</p>
        )}
      </div>

      {view.misses === 0 ? (
        <p className="text-[15px] text-muted">Not missed this month so far.</p>
      ) : (
        <>
          {view.lead ? (
            <p className="ws-lead">
              {view.lead.pre}
              <b>{view.lead.strong}</b>.
            </p>
          ) : (
            <p className="text-[15px] text-muted">
              {view.misses === 1 ? 'Missed once' : `Missed ${view.misses} times`}
              {view.misses >= 2 ? ', with no clear pattern yet.' : '.'}
            </p>
          )}

          {view.patterns.length > 0 && (
            <ul className="flex flex-col">
              {view.patterns.map((p) => (
                <li key={p.id} className="ws-row flex items-baseline gap-4 py-3">
                  <b className="ws-fig w-[84px] shrink-0">{p.figure}</b>
                  <span className="text-[15px] leading-snug">{p.text}</span>
                </li>
              ))}
            </ul>
          )}

          {total > 0 && (
            <div className="flex flex-col gap-2">
              <p className="eyebrow">What you said</p>
              <div className="ws-bar flex h-2 overflow-hidden" aria-hidden="true">
                {view.said.map((s, i) => (
                  <span
                    key={s.key}
                    className={sliceClass(s, i)}
                    style={{ width: `${(s.count / total) * 100}%` }}
                  />
                ))}
              </div>
              <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted">
                {view.said.map((s, i) => (
                  <li key={s.key} className="flex items-center gap-1.5">
                    <i className={`ws-swatch ${sliceClass(s, i)}`} aria-hidden="true" />
                    {s.label} {s.count}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {view.tryNext && (
            <div className="ws-try flex flex-col gap-1 py-3">
              <p className="eyebrow">Try next month</p>
              <p className="text-[15px]">{view.tryNext}</p>
            </div>
          )}
        </>
      )}
    </section>
  )
}
