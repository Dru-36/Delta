import { useEffect, useState } from 'react'
import { db } from '../db/db'

/** How long the local database may take to open before the banner explains why it hasn't. */
export const OPEN_GRACE_MS = 6000

/**
 * Shown when Delta's local database can't open: usually an older copy of Delta in another tab or
 * window (often one the browser has frozen in the background) still holds it, so a new version
 * can't upgrade it. Every screen would otherwise sit empty with no reason given. Goes away by
 * itself once the database opens.
 */
export function DbBlockedBanner() {
  const [stuck, setStuck] = useState(false)

  useEffect(() => {
    let opened = db.isOpen()
    if (opened) return
    const onBlocked = () => setStuck(true)
    db.on('blocked', onBlocked)
    const timer = setTimeout(() => {
      if (!opened) setStuck(true)
    }, OPEN_GRACE_MS)
    db.open().then(
      () => {
        opened = true
        setStuck(false)
      },
      () => setStuck(true),
    )
    return () => {
      clearTimeout(timer)
      db.on('blocked').unsubscribe(onBlocked)
    }
  }, [])

  if (!stuck) return null
  return (
    <div className="absolute inset-x-0 top-0 z-50 px-4 pt-[max(env(safe-area-inset-top),0.75rem)]">
      <div
        role="alert"
        className="flex flex-col gap-2 rounded-2xl border border-warn bg-surface px-4 py-3 shadow-[var(--shadow-float)]"
      >
        <p className="text-[15px] font-semibold text-warn">Delta can’t open your data here</p>
        <p className="text-[13px] text-muted">
          Another Delta tab or window is holding it. Close the others, or quit the browser and open
          Delta again. Nothing is lost: your data is safe in your account.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="press min-h-11 self-start rounded-xl bg-surface-2 px-4 text-[15px] font-semibold whitespace-nowrap"
        >
          Reload
        </button>
      </div>
    </div>
  )
}
