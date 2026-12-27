import { useEffect, useRef, useState } from 'react'
import { winMoment, shouldShowWin } from '../../life/features/game/moment'
import { useCareer } from '../../life/services/game'
import { useDay } from '../../life/services/queries'
import { todayISODate } from '../../life/shared/lib/money'
import { useCopy, useLook } from '../../themes/look'
import { isGameLook } from '../../themes/types'
import { ChaseWin } from './ChaseWin'
import { Enso } from './dojoArt'
import { LabWin } from './LabWin'

const KEY = 'delta:win-shown'

function shownFor(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

function markShown(date: string) {
  try {
    localStorage.setItem(KEY, date)
  } catch {
    // Private mode: it may show again after a reload.
  }
}

/**
 * The win moment, once a day: when every habit due today is done, a full-screen celebration in the
 * look's own art (the mark coming together, Roadwork's brush circle, the Chase's last plate) with the run.
 * "Shown for" is kept on the device so a reload never repeats it. Mounted once in the shell, so it fires
 * wherever the last habit is ticked.
 */
export function WinMomentHost() {
  const look = useLook()
  const today = todayISODate()
  const day = useDay(today)
  // The date it last showed on this device, read once; then kept here and written back below.
  const [seen, setSeen] = useState(shownFor)
  const [open, setOpen] = useState(false)
  if (shouldShowWin(day?.state, today, seen)) {
    setSeen(today)
    setOpen(true)
  }
  useEffect(() => {
    if (seen) markShown(seen)
  }, [seen])
  if (!open) return null
  const close = () => setOpen(false)
  if (!isGameLook(look)) return <LabWin today={today} onClose={close} />
  return look === 'chase' ? (
    <ChaseWin today={today} onClose={close} />
  ) : (
    <DojoWin today={today} onClose={close} />
  )
}

/** Roadwork's win moment: one brush circle, drawn in a breath, with the run inside it. */
function DojoWin({ today, onClose }: { today: string; onClose: () => void }) {
  const game = useCopy().game
  const career = useCareer(today)
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    button.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, career])
  if (!career) return null
  const m = winMoment({ run: career.run, best: career.best, wins: career.wins })
  const next = m.newBelt
    ? game.newBelt(m.newBelt)
    : m.newRank !== null
      ? `New rank: ${game.ranks[m.newRank]}.`
      : m.toTieBest > 0
        ? game.tieBest(m.toTieBest)
        : game.bestYet

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="win-title"
      className="fixed inset-0 z-[60] mx-auto max-w-[480px] overflow-x-clip overflow-y-auto bg-[var(--paper)] text-[var(--ink)]"
    >
      <div className="flex min-h-full flex-col items-center justify-center gap-7 px-6 pt-8 pb-[calc(28px+env(safe-area-inset-bottom))] text-center">
        <div className="relative grid aspect-square w-full max-w-[320px] place-items-center">
          <Enso />
          <b className="rw-display rw-rise text-[104px] leading-none" aria-hidden="true">
            {m.run}
          </b>
        </div>
        <div className="flex w-full max-w-[300px] flex-col items-center gap-2">
          <h2 id="win-title" className="rw-display rw-rise text-[56px] leading-[1.05] [--d:620ms]">
            {game.won}
          </h2>
          <p className="rw-rise text-[17px] font-medium [--d:680ms]">
            {game.dayWon} {game.runValue(m.run)} undefeated.
          </p>
          <p className="rw-rise text-[15px] text-[var(--ink-soft)] [--d:720ms]">{next}</p>
          <button
            ref={button}
            type="button"
            onClick={onClose}
            className="ink-btn press rw-rise mt-4 min-h-12 w-full !bg-[var(--red)] text-[17px] font-bold text-white [--d:760ms]"
          >
            {game.dismiss}
          </button>
        </div>
      </div>
    </div>
  )
}
