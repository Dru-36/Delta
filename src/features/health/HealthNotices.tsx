import { Link } from 'react-router'
import { IconTile } from '../../components/Icon'
import { ChevronRight } from '../../components/icons'
import { card } from '../../components/ui'
import { addDays, toLocalDate, type LocalDate } from '../../domain/dates'
import { staleSince } from './format'
import { HealthSyncLine } from './HealthSyncLine'
import { useHealth, useHealthConnected } from './useHealth'

export function ConnectFitbit() {
  return (
    <Link
      to="/settings"
      aria-label="Connect Fitbit for sleep and recovery"
      className={`${card} press flex items-center gap-3 !py-3`}
    >
      <IconTile name="recovery" size={36} />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold">Connect Fitbit</span>
        <span className="block text-[13px] text-muted">For sleep, recovery and strain</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted" />
    </Link>
  )
}

/** What Today says about the Fitbit data itself: not connected, the last update failed, or it has stopped coming in. */
export function HealthNotices({ date }: { date: LocalDate }) {
  const connected = useHealthConnected()
  const h = useHealth(date)
  const today = toLocalDate()
  if (h.loading || date > today) return null
  if (!h.hasRows && connected !== true) return connected === undefined ? null : <ConnectFitbit />
  if (date !== today) return null
  // Rows stop arriving when Google is disconnected or the sync fails; say so rather than show "–" as if final.
  // Yesterday alone isn't stale: just after midnight today's row waits for the next hourly fetch.
  const newest = h.days.at(-1)?.date
  const stale = newest && newest < addDays(today, -1) ? staleSince(newest, today) : null
  return (
    <>
      <HealthSyncLine onlyWhenNeeded />
      {stale && (
        <Link
          to="/settings"
          className="press inline-flex min-h-11 items-center text-[15px] font-medium text-muted underline decoration-line underline-offset-4"
        >
          Fitbit data last came in {stale}. Check Google Health in Settings.
        </Link>
      )}
    </>
  )
}
