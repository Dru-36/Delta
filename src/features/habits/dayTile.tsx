import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { REVIEW_WINDOW_HOURS } from '../../life/data/dayRules'
import { finishRowView } from '../review/reviewView'
import type { ReviewState } from '../review/useReviewState'

/** Where the Review button stands: not yet, in its window, past it, or not for this day. */
export type ReviewButtonState = 'none' | 'soon' | 'open'

/**
 * The tile's Review button. Only a pending day has one: disabled and naming the hour before the
 * window, live during it (while the day still needs the owner), gone once the window has closed. It
 * always reads just "Review"; the hour goes in the tile's sub line.
 */
export function reviewButtonState(
  review: ReviewState | undefined,
  pending: boolean,
  hour: number = new Date().getHours(),
): ReviewButtonState {
  if (!review || !pending) return 'none'
  if (hour < review.startHour) return 'soon'
  if (review.windowOpen) return review.showReview ? 'open' : 'none'
  return 'none'
}

/** The one-line warning on the tile: an open day that closes tonight. Null when none does. */
export function closesTonightLine(review: ReviewState | undefined): string | null {
  const row = review?.openDays.find((d) => d.closesTonight)
  if (!row) return null
  return `${finishRowView(row).title} closes tonight`
}

/** "20:00" for an hour, wrapping past midnight. */
export const hh = (h: number) => `${String(h % 24).padStart(2, '0')}:00`

/** The review window's phase for a sub line: before it opens, or while it is open. */
export function reviewPhase(
  review: ReviewState | undefined,
): { open: boolean; opens: string; till: string } | null {
  if (!review) return null
  return {
    open: review.windowOpen,
    opens: hh(review.startHour),
    till: hh(review.startHour + REVIEW_WINDOW_HOURS),
  }
}

/** The Review button in a look's own classes. `on` is the live style, `off` the disabled or "Closed" one. */
export function ReviewAction({
  state,
  review,
  className,
  off,
}: {
  state: ReviewButtonState
  review: ReviewState | undefined
  className: string
  off: string
}) {
  if (state === 'none' || !review) return null
  const base = 'press grid min-h-10 shrink-0 place-items-center whitespace-nowrap px-3.5'
  if (state === 'open')
    return (
      <Link to="/review" aria-label={review.button} className={`${base} ${className}`}>
        Review
      </Link>
    )
  return (
    <button type="button" disabled className={`${base} ${className} ${off}`}>
      Review
    </button>
  )
}

/**
 * The compact tile's frame: a full-size button that opens the habits sheet sits under the content,
 * and the Review button sits above it, so a tap anywhere else on the tile opens the sheet.
 */
export function TileFrame({
  onOpen,
  action,
  chevron,
  children,
}: {
  onOpen: () => void
  action: ReactNode
  chevron?: string
  children: ReactNode
}) {
  return (
    <div className="relative flex items-center gap-3">
      <button
        type="button"
        aria-label="Open today's habits"
        onClick={onOpen}
        className="absolute inset-0 z-0 rounded-[inherit] focus-visible:outline-2 focus-visible:outline-offset-2"
      />
      <div className="pointer-events-none relative z-[1] flex min-w-0 flex-1 items-center gap-3">
        {children}
      </div>
      {action && <div className="relative z-[1] shrink-0">{action}</div>}
      <span
        aria-hidden="true"
        className={`pointer-events-none relative z-[1] text-[20px] ${chevron ?? ''}`}
      >
        ›
      </span>
    </div>
  )
}
