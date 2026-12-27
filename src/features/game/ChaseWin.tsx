import { useEffect, useRef, type CSSProperties } from 'react'
import { winMoment } from '../../life/features/game/moment'
import { useCareer, useRounds } from '../../life/services/game'
import { CHASE_WORDS } from '../../themes/chase/copy'
import { leftText, spareMinutes } from '../../themes/chase/maths'
import { useCopy } from '../../themes/look'
import { BatRaised } from './chaseArt'
import { Plates } from './Plates'
import { lastWonRound } from './winShared'

/**
 * The Chase's win moment: the old board in the afternoon sun, and the last plate going up. Need reads 0.
 * A fifty or a hundred raises the bat. Same trigger and numbers as every look's win moment
 * (WinMomentHost).
 */
export function ChaseWin({ today, onClose }: { today: string; onClose: () => void }) {
  const game = useCopy().game
  const career = useCareer(today)
  const rounds = useRounds(today)
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    button.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, career])
  if (!career || !rounds) return null
  const m = winMoment({ run: career.run, best: career.best, wins: career.wins })
  const last = lastWonRound(rounds, today)
  const spare = last?.loggedAt ? spareMinutes(last.loggedAt) : null
  const done = rounds.filter((r) => r.done).length
  const headline = m.newBelt
    ? game.newBelt(m.newBelt)
    : m.newRank !== null
      ? `New rank: ${game.ranks[m.newRank]}`
      : null
  const sub = m.toTieBest > 0 ? game.tieBest(m.toTieBest) : game.bestYet
  const raised = m.newBelt === 50 || m.newBelt === 100
  const rows: [string, number, boolean][] = [
    [CHASE_WORDS.target, rounds.length, false],
    [CHASE_WORDS.done, done, false],
    [CHASE_WORDS.need, 0, true],
    [game.runName, m.run, false],
  ]

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="win-title"
      className="ch-win fixed inset-0 z-[60] mx-auto max-w-[480px] overflow-x-clip overflow-y-auto"
    >
      <div className="flex min-h-full flex-col justify-between">
        <div className="px-4 pt-[max(env(safe-area-inset-top),32px)] pb-8">
          <div className="ch-hero">
            <span aria-hidden="true" className="ch-roof" />
            <div className="ch-board !px-5 text-[var(--chalk)]">
              <p className="ch-t mb-1 text-center text-[29px] tracking-[0.06em]">
                {CHASE_WORDS.sign}
              </p>
              <dl>
                {rows.map(([name, value, red], i) => (
                  <div key={name} className="ch-row">
                    <dt className="ch-t text-[27px]">{name}</dt>
                    <dd
                      className={i >= 2 ? 'ch-hang' : ''}
                      style={{ '--d': i === 2 ? '240ms' : '520ms' } as CSSProperties}
                    >
                      <span className="sr-only">{value}</span>
                      <Plates text={String(value)} red={red} />
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </div>
        <div className="flex flex-col items-center gap-2 bg-[var(--board)] px-6 pt-6 pb-[calc(28px+env(safe-area-inset-bottom))] text-center text-[var(--chalk)]">
          {raised && <BatRaised className="h-[84px] w-auto" />}
          <h2 id="win-title" className="ch-t ch-walk text-[clamp(48px,15vw,60px)]">
            {game.won}
          </h2>
          <p className="ch-walk text-[17px] [--d:820ms]">
            {CHASE_WORDS.winTarget(rounds.length, spare !== null ? leftText(spare) : null)}
          </p>
          {headline && <p className="ch-walk text-[17px] font-bold [--d:860ms]">{headline}</p>}
          <p className="ch-walk text-[15px] text-[var(--chalk-soft)] [--d:900ms]">
            {CHASE_WORDS.nextStop(m.nextBelt)} {sub}
          </p>
          <button
            ref={button}
            type="button"
            onClick={onClose}
            className="ink-btn press ch-walk mt-3 min-h-12 w-full [--d:940ms]"
          >
            {game.dismiss}
          </button>
        </div>
      </div>
    </div>
  )
}
