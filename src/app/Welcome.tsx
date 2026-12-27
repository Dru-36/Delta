import { useEffect, useRef, useState } from 'react'
import { MarkAssemble } from '../components/MarkAssemble'
import { useDay, useWonRun } from '../life/services/queries'
import { todayISODate } from '../life/shared/lib/money'
import { useCopy } from '../themes/look'
import '../features/habits/focus.css'
import '../features/review/review.css'
import { launchDay } from './launchDay'

/** The opening, in ms: when the logo gives way to the day, when the day leaves, and the two exits. */
export const LAUNCH = { logo: 660, day: 1300, lift: 380, fade: 240, skip: 160 }

// Browser tests drive the app under webdriver; they see the launch only when they ask for it with ?welcome.
const skipped = () =>
  location.pathname !== '/' ||
  matchMedia('(prefers-reduced-motion: reduce)').matches ||
  (navigator.webdriver && !location.search.includes('welcome'))

/**
 * On a cold open at Today: the Delta mark comes together over its name, then the day (a greeting, the run
 * and what is left), then the sheet lifts off a Today that has been loading underneath. A tap skips it. A
 * link to any other screen opens straight there. Never seen again while the app stays open.
 */
export function Welcome() {
  const [on, setOn] = useState(() => !skipped())
  return on ? <Launch onDone={() => setOn(false)} /> : null
}

type Phase = 'logo' | 'day' | 'lift' | 'fade' | 'skip'

function Launch({ onDone }: { onDone: () => void }) {
  const today = todayISODate()
  const run = useWonRun(today)
  const day = useDay(today)
  const copy = useCopy()
  const [phase, setPhase] = useState<Phase>('logo')
  const view =
    run && day
      ? launchDay({
          hour: new Date().getHours(),
          run: run.run,
          best: run.best,
          state: day.state,
          due: day.habitsDue,
          done: day.habitsDone,
          copy: copy.launch,
        })
      : null
  // The timers read the latest values without starting again when the day's data lands.
  const latest = useRef({ ready: false, onDone })
  useEffect(() => {
    latest.current = { ready: view !== null, onDone }
  })
  useEffect(() => {
    const id = setTimeout(() => {
      if (phase === 'logo') setPhase(latest.current.ready ? 'day' : 'fade')
      else if (phase === 'day') setPhase('lift')
      else latest.current.onDone()
    }, LAUNCH[phase])
    return () => clearTimeout(id)
  }, [phase])

  const showsDay = view !== null && (phase === 'day' || phase === 'lift')
  const exit =
    phase === 'lift' ? 'launch-lift' : phase === 'fade' || phase === 'skip' ? 'launch-fade' : ''
  return (
    <div
      aria-hidden="true"
      data-testid="launch"
      data-phase={phase}
      // A click, not a press: the sheet is still there to catch it, so the tap never lands on Today.
      onClick={() => phase !== 'lift' && setPhase('skip')}
      className={`launch fixed inset-0 z-50 overflow-hidden bg-bg text-center ${showsDay ? 'launch-day' : ''} ${exit}`}
    >
      <div className="absolute inset-0 grid place-items-center pb-[8svh]">
        <div className="flex flex-col items-center">
          <div className="launch-mark">
            <MarkAssemble className="size-28" />
          </div>
          <div className="launch-title">
            <p className="launch-name serif mt-4 text-[40px] leading-none tracking-[0.04em] uppercase">
              Delta
            </p>
            <p className="launch-name mt-2 text-[15px] text-muted">Better than last time.</p>
          </div>
        </div>
      </div>
      {showsDay && (
        <div className="absolute inset-x-0 top-[31svh] flex flex-col items-center px-6">
          <p className="rv-title launch-row [--d:120ms]">{view.greeting}</p>
          <p
            data-testid="launch-figure"
            className="hb-big hb-pb launch-figure mt-[4svh] [--d:160ms]"
          >
            {view.figure}
            {view.isRun && copy.screen.habits.streakMark}
          </p>
          <p className="launch-row mt-[2.5svh] text-[17px] font-semibold [--d:210ms]">
            {view.unit}
          </p>
          {view.best && (
            <p className="launch-row mt-1 text-[15px] text-muted [--d:240ms]">{view.best}</p>
          )}
          {view.today && (
            <p className="launch-row mt-[3.5svh] text-[17px] font-semibold [--d:280ms]">
              {view.today}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
