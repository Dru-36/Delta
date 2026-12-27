import { useState } from 'react'
import { DayHabits } from './DayHabits'
import { HabitsSheet, NoHabits } from './HabitsSheet'
import { reviewButtonState, ReviewAction, TileFrame } from './dayTile'
import type { BandTone } from './habitView'
import { useDayTile } from './useDayTile'

// The tile is always the Lab Night panel, in both themes: its whites are Lab Night's ink (#eef2ee), so every
// shade on it keeps Lab's green-grey hue.
const TONE: Record<BandTone, { panel: string; head: string; bar: string }> = {
  win: { panel: 'bg-[#0f1411]', head: 'text-[#c6ff3d]', bar: 'bg-[#c6ff3d]' },
  warn: { panel: 'bg-[#1c1512]', head: 'text-[#ffb58a]', bar: 'bg-[#ffb58a]' },
  rest: { panel: 'bg-[#2a332d]', head: 'text-[#eef2ee]', bar: 'bg-[#eef2ee]' },
}

const R = 40
const C = 2 * Math.PI * R

function Ring({ done, due, tone }: { done: number; due: number; tone: BandTone }) {
  const share = due > 0 ? Math.min(1, done / due) : 0
  return (
    <svg
      width="52"
      height="52"
      viewBox="0 0 96 96"
      role="img"
      aria-label={`${done} of ${due} habits done`}
      className="shrink-0"
    >
      <circle
        cx="48"
        cy="48"
        r={R}
        fill="none"
        stroke="#2a332d"
        strokeOpacity={tone === 'rest' ? 0.9 : 1}
        strokeWidth="10"
      />
      <circle
        cx="48"
        cy="48"
        r={R}
        fill="none"
        className={
          tone === 'win'
            ? 'stroke-[#c6ff3d]'
            : tone === 'warn'
              ? 'stroke-[#ffb58a]'
              : 'stroke-[#eef2ee]'
        }
        strokeWidth="10"
        strokeLinecap="round"
        strokeDasharray={`${share * C} ${C}`}
        transform="rotate(-90 48 48)"
      />
      <text
        x="48"
        y="55"
        textAnchor="middle"
        className="mono"
        fontSize="26"
        fontWeight="700"
        fill="#eef2ee"
      >
        {done}/{due}
      </text>
    </svg>
  )
}

/**
 * Today's day-verdict tile: a ring of habits done, what the day is called, one line under it and the
 * Review button. Tapping it opens the habits sheet (the open habits with their progress, the days to
 * finish, what settled overnight, when the review opens and Pause today). With no habits it is a
 * one-line prompt to add some.
 */
export function VerdictBand() {
  const tile = useDayTile()
  const [sheet, setSheet] = useState(false)
  if (!tile) return null
  if (tile.habits.length === 0) return <NoHabits />
  const { day, view, open, pending, headline, sub, review, warning, onHold } = tile
  const tone = TONE[view.tone]

  return (
    <>
      <section
        aria-label="Day verdict"
        className={`${tone.panel} flex flex-col gap-2.5 rounded-[18px] border border-[#eef2ee]/10 p-4 text-[#eef2ee]`}
      >
        <TileFrame
          onOpen={() => setSheet(true)}
          chevron="text-[#a9b3ac]"
          action={
            <ReviewAction
              state={reviewButtonState(review, pending)}
              review={review}
              className="rounded-xl bg-[#c6ff3d] text-[15px] font-bold text-[#0f1411]"
              off="!bg-[#212823] !text-[#a9b3ac]"
            />
          }
        >
          <Ring done={day.habitsDone} due={day.habitsDue} tone={view.tone} />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <p className={`serif text-[20px] leading-[1.1] font-extrabold uppercase ${tone.head}`}>
              {headline}
            </p>
            <p className="text-[13px] text-[#a9b3ac]">{sub}</p>
          </div>
        </TileFrame>
        {view.open && (
          <DayHabits
            open={open}
            paused={onHold}
            onOpen={() => setSheet(true)}
            tile="icon-tile-night"
          />
        )}
        {warning && (
          <p className="border-t border-[#2a332d] pt-2 text-[13px] text-[#ffb58a]">{warning}</p>
        )}
      </section>
      <HabitsSheet tile={tile} open={sheet} onClose={() => setSheet(false)} />
    </>
  )
}
