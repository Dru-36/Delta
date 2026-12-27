import { Link } from 'react-router'
import { Icon } from '../../components/Icon'
import { formatWholeINR } from '../../life/shared/lib/money'
import { useCopy } from '../../themes/look'
import { categoryIcon } from './categoryIcon'
import type { CategoryRing, MonthRing } from './moneyView'
import { signedINR } from './moneyView'
import './money.css'
import '../habits/focus.css'

/** A ring of radius r: an empty track and an arc filled to `fill` (0–1), starting at the top. */
function Arc({
  size,
  r,
  stroke,
  fill,
  over,
}: {
  size: number
  r: number
  stroke: number
  fill: number
  over: boolean
}) {
  const c = 2 * Math.PI * r
  const mid = size / 2
  return (
    <>
      <circle cx={mid} cy={mid} r={r} fill="none" strokeWidth={stroke} className="mn-track" />
      {fill > 0 && (
        <circle
          cx={mid}
          cy={mid}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c * fill} ${c}`}
          className={over ? 'mn-arc-over' : 'mn-arc'}
        />
      )}
    </>
  )
}

/** The month as one ring with today's tick, the amount left (or over) in the middle. */
export function MonthRingView({ ring }: { ring: MonthRing }) {
  const words = useCopy().screen.moneyRing
  const size = 230
  const r = 100
  const mid = size / 2
  const figure = ring.over ? `${formatWholeINR(ring.overBy)} over` : formatWholeINR(ring.left)
  return (
    <div className="relative mx-auto size-[230px] max-w-full">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="size-full -rotate-90"
        role="img"
        aria-label={`${Math.round(ring.fill * 100)}% of the month's plan spent. Today is marked on the ring.`}
      >
        <Arc size={size} r={r} stroke={14} fill={ring.fill} over={ring.over} />
        <line
          x1={mid + r - 12}
          y1={mid}
          x2={mid + r + 12}
          y2={mid}
          strokeWidth={3}
          className="mn-tick"
          transform={`rotate(${ring.tick} ${mid} ${mid})`}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center px-8 text-center">
        <div className="w-full min-w-0">
          <p className="eyebrow">{ring.over ? words.over : words.left}</p>
          <p
            className={`mn-fig mt-2 truncate ${figure.length > 7 ? 'mn-fig-long' : ''} ${ring.over ? 'text-warn' : ''}`}
          >
            {figure}
          </p>
          <p className="tabular mt-2 text-[13px] text-muted">
            {formatWholeINR(ring.perDay)} a day · {ring.daysLeft}{' '}
            {ring.daysLeft === 1 ? 'day' : 'days'}
          </p>
        </div>
      </div>
    </div>
  )
}

/** Income and saved, the two figures the old card carried, in one muted line. */
export function MonthLine({ ring }: { ring: MonthRing }) {
  return (
    <p className="tabular text-center text-[13px] text-muted">
      Income {formatWholeINR(ring.income)} ·{' '}
      {ring.saved < 0 ? (
        // Said in words, not only in the warn colour.
        <span className="text-warn">Spent {formatWholeINR(-ring.saved)} more than came in</span>
      ) : (
        <>Saved {signedINR(ring.saved)}</>
      )}
    </p>
  )
}

/** One category as a 78 px ring with its icon, then its name, percent and what is left or over. */
export function CategoryRingLink({ ring }: { ring: CategoryRing }) {
  return (
    <Link
      to={`budgets/${ring.id}`}
      aria-label={`${ring.name}, ${ring.pct}% spent, ${ring.text}`}
      className="press flex min-w-0 flex-col items-center gap-1.5 rounded-[14px] py-1"
    >
      <span className="relative block size-[78px]">
        <svg viewBox="0 0 80 80" className="size-full -rotate-90" aria-hidden="true">
          <Arc size={80} r={34} stroke={8} fill={ring.fill} over={ring.over} />
        </svg>
        <span
          className={`absolute inset-0 grid place-items-center ${ring.over ? 'text-warn' : 'text-fg'}`}
        >
          <Icon name={categoryIcon(ring.name)} size={26} />
        </span>
      </span>
      <span className="flex max-w-full items-baseline justify-center gap-1 text-[13px]">
        <span className="min-w-0 truncate font-semibold">{ring.name}</span>
        <span className="tabular shrink-0 text-muted">{ring.pct}%</span>
      </span>
      <span
        className={`tabular w-full truncate text-center text-[13px] ${ring.over ? 'font-semibold text-warn' : 'text-muted'}`}
      >
        {ring.text}
      </span>
    </Link>
  )
}
