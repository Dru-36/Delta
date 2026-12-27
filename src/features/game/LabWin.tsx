import { useEffect, useRef } from 'react'
import { MarkAssemble } from '../../components/MarkAssemble'
import { btn } from '../../components/ui'
import { winMoment } from '../../life/features/game/moment'
import { useCareer } from '../../life/services/game'
import { LAB_WORDS } from '../../themes/lab/copy'
import { useCopy } from '../../themes/look'

/**
 * Lab's win moment: the two faces of the Delta mark come together, then "Day won" and the run. It
 * waits a beat before it covers the screen, so the last tick is seen to land. Same trigger and numbers
 * as every look's win moment (WinMomentHost).
 */
export function LabWin({ today, onClose }: { today: string; onClose: () => void }) {
  const game = useCopy().game
  const career = useCareer(today)
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    button.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, career])
  if (!career) return null
  const m = winMoment({ run: career.run, best: career.best, wins: career.wins })
  const sub = m.newBelt
    ? game.newBelt(m.newBelt)
    : m.toTieBest > 0
      ? game.tieBest(m.toTieBest)
      : game.bestYet
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="win-title"
      className="lab-win fixed inset-0 z-[60] grid place-items-center overflow-y-auto px-9 py-10 text-center"
    >
      <div className="flex w-full max-w-[300px] flex-col items-center">
        <MarkAssemble className="size-[148px]" />
        <h2
          id="win-title"
          className="figure lab-win-rise mt-4 text-[60px] text-[var(--pr)] uppercase"
        >
          {game.dayWon}
        </h2>
        <p className="lab-win-rise mt-3 text-[17px] [--d:1000ms]">
          <b className="tabular font-semibold">{LAB_WORDS.inARow(m.run)}</b>
        </p>
        <p className="lab-win-rise mt-1 text-[15px] text-muted [--d:1060ms]">{sub}</p>
        <button
          ref={button}
          type="button"
          onClick={onClose}
          className={`${btn.primary} lab-win-rise mt-7 w-full max-w-[200px] [--d:1120ms]`}
        >
          {game.dismiss}
        </button>
      </div>
    </div>
  )
}
