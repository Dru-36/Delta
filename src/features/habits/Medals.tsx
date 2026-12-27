import type { ReactNode } from 'react'
import { Icon } from '../../components/Icon'
import type { Look } from '../../themes/types'
import { useCopy, useLook } from '../../themes/look'
import { medals, type Medal } from './habitFocus'

/** The medal's blank in each look: a two-tone hexagon with a fine rim, a disc, a square, a seal, a tin plate. */
const BLANK: Record<Look, ReactNode> = {
  lab: (
    <>
      <path className="medal-a" d="M50 4 10.2 27v46L50 96Z" />
      <path className="medal-b" d="M50 4 89.8 27v46L50 96Z" />
      <path className="medal-edge" d="M50 4 89.8 27v46L50 96 10.2 73V27Z" />
      <path className="medal-rim" d="M50 10 84.6 30v40L50 90 15.4 70V30Z" />
    </>
  ),
  body: <circle className="medal-a medal-edge" cx="50" cy="50" r="44" />,
  number: <path className="medal-a medal-edge" d="M8 8h84v84H8Z" />,
  roadwork: <rect className="medal-a medal-edge" x="8" y="8" width="84" height="84" rx="10" />,
  chase: (
    <>
      <path className="medal-a medal-edge" d="M9 6h82v88H9Z" />
      <circle className="medal-pin" cx="50" cy="15" r="4" />
    </>
  ),
}

function MedalArt({ medal, look }: { medal: Medal; look: Look }) {
  return (
    <span
      aria-hidden="true"
      className={`medal grid w-full max-w-16 place-items-center ${medal.earned ? 'medal-on' : ''}`}
    >
      <svg viewBox="0 0 100 100" className="col-start-1 row-start-1 size-full">
        {BLANK[look]}
      </svg>
      <Icon name={`medal-${medal.at}`} size={22} className="relative col-start-1 row-start-1" />
    </span>
  )
}

/**
 * The streak medals (7, 21, 30, 66 and 100 days) on a habit's page. The best streak earns one, so a
 * broken run never takes it back; the current streak says how far the next ones are. Worked out from
 * the habit's history each time, never saved.
 */
export function Medals({ streak, best }: { streak: number; best: number }) {
  const look = useLook()
  const names = useCopy().screen.habits.medals
  return (
    <ul aria-label="Medals" className="grid grid-cols-5 gap-1">
      {medals(streak, best).map((m) => (
        <li key={m.at} className="flex flex-col items-center text-center">
          <span className="sr-only">
            {names[m.at]}, {m.at} days: {m.earned ? 'earned' : `${m.toGo} to go`}
          </span>
          <MedalArt medal={m} look={look} />
          <b
            aria-hidden="true"
            className={`hb-mid mt-2 text-[22px] ${m.earned ? '' : 'text-muted'}`}
          >
            {m.at}
          </b>
          <span aria-hidden="true" className="tabular text-[13px] whitespace-nowrap text-muted">
            {m.earned ? 'Earned' : `${m.toGo} to go`}
          </span>
        </li>
      ))}
    </ul>
  )
}
