import { Link } from 'react-router'
import { Bone, useShowSkeleton } from '../../components/Skeleton'
import { ChevronRight } from '../../components/icons'
import { addDays, toLocalDate, type LocalDate } from '../../domain/dates'
import type { HealthScores } from '../../domain/health'
import { dialSubs, healthPath } from './format'
import { RecoveryDial, SleepDial, StrainDial } from './HealthDials'
import { ConnectFitbit, HealthNotices } from './HealthNotices'
import { InsightCard } from './InsightCard'
import { HealthPlates } from '../game/Scoreboard'
import { useCopy, useLook } from '../../themes/look'
import { useHealth, useHealthConnected } from './useHealth'

/** True when the day has anything to say beyond "–". */
function hasAnything(s: HealthScores): boolean {
  return (
    s.sleep.performance != null ||
    s.strain.value != null ||
    s.recovery.status === 'scored' ||
    s.recovery.nights > 0 ||
    s.healthMonitor.measured > 0
  )
}

function Skeleton() {
  return (
    <div className="grid grid-cols-3 gap-2" aria-busy="true" aria-label="Loading health scores">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex flex-col items-center">
          <Bone className="block aspect-square w-full rounded-full" />
          <span className="flex min-h-11 items-center">
            <Bone className="w-16" />
          </span>
        </div>
      ))}
    </div>
  )
}

/** Sleep, Recovery and Strain dials for the chosen day, and the small Health Monitor link under them. */
export function TodayHealth({ date }: { date: LocalDate }) {
  const connected = useHealthConnected()
  const h = useHealth(date)
  const slow = useShowSkeleton(h.loading)
  const today = toLocalDate()
  const look = useLook()
  const heading = useCopy().screen.healthHeading
  // A day that hasn't happened has no night and no strain; WeekStrip's message covers it.
  if (date > today) return null
  if (h.loading) return slow ? <Skeleton /> : null
  if (!h.hasRows && connected !== true) {
    // Local-only or not connected. While the connection is still being asked about, show nothing, so the prompt never flashes.
    return connected === undefined ? null : <ConnectFitbit />
  }
  const s = h.scores!
  const m = s.healthMonitor
  const isToday = date === today
  const subs = dialSubs(s, isToday)
  const ok = m.measured > 0 && m.inRange === m.measured
  return (
    <section aria-label="Sleep, recovery and strain" className="flex flex-col gap-3">
      {heading && <h2 className="serif text-[22px] leading-none font-medium">{heading}</h2>}
      {look === 'chase' ? (
        <HealthPlates scores={s} date={date} isToday={isToday} />
      ) : (
        <div className="grid grid-cols-3 gap-2">
          <SleepDial scores={s} date={date} link sub={subs.sleep} order={0} />
          <RecoveryDial scores={s} date={date} link sub={subs.recovery} order={1} />
          <StrainDial scores={s} date={date} link sub={subs.strain} order={2} />
        </div>
      )}
      <HealthNotices date={date} />
      <Link
        to={healthPath('monitor', date)}
        className="press -my-1 flex min-h-11 items-center justify-center self-center"
      >
        <span className="inline-flex min-h-8 items-center gap-2 rounded-full border border-line bg-surface px-3 text-[13px] text-muted">
          <span
            aria-hidden="true"
            className={`size-2 shrink-0 rounded-full ${m.measured === 0 ? 'bg-ghost' : ok ? 'bg-beat' : 'bg-recovery-yellow'}`}
          />
          <span className="tabular">
            <span className="font-semibold text-fg">Health Monitor</span>
            {' · '}
            {m.measured > 0 ? `${m.inRange} of ${m.measured} in range` : 'Building your ranges'}
          </span>
          <ChevronRight className="size-4 shrink-0" />
        </span>
      </Link>
    </section>
  )
}

/**
 * The day's tip (Steady. Aim for 10–14 strain…). Advice is for the day ahead, so it shows on today
 * only, and not while Fitbit data is stale. Sits after Activity on Today.
 */
export function TodayInsight({ date }: { date: LocalDate }) {
  const h = useHealth(date)
  const today = toLocalDate()
  if (date !== today || h.loading || !h.hasRows || !h.scores) return null
  const newest = h.days.at(-1)?.date
  const stale = newest && newest < addDays(today, -1)
  if (stale || !hasAnything(h.scores)) return null
  return <InsightCard key={date} date={date} scores={h.scores} />
}
