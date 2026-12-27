import { memo } from 'react'
import { Icon } from './Icon'
import { BACK, FRONT, SILHOUETTE, type Region } from './muscleMapShapes'
import { shadeStep, type Shade } from './muscleMapShade'

/** The body map's shapes as still pictures: the week's figures on the Train home, and a thumbnail an exercise. */

const MIRROR = 'translate(100 0) scale(-1 1)'

function Body() {
  return (
    <>
      <ellipse {...SILHOUETTE.head} />
      <path d={SILHOUETTE.neck} />
      <path d={SILHOUETTE.body} />
      <path d={SILHOUETTE.arm} />
      <path d={SILHOUETTE.arm} transform={MIRROR} />
    </>
  )
}

const Muscle = ({ region }: { region: Region }) => (
  <>
    <path d={region.d} />
    <path d={region.d} transform={MIRROR} />
  </>
)

/** The more sets, the stronger the won colour. */
const OPACITY: Record<Shade, number> = { 0: 0, 1: 0.35, 2: 0.55, 3: 0.78, 4: 1 }

/**
 * Front and back, each muscle shaded by its sets. `isLit` picks out some muscles and dims the rest. A tap on
 * a muscle calls `onPick`: a shortcut for the finger only, so the list beside it must offer the same.
 */
export function MuscleFigures({
  counts,
  isLit,
  onPick,
  label,
}: {
  counts: Record<string, number>
  isLit?: (muscle: string) => boolean
  onPick?: (muscle: string) => void
  label: string
}) {
  const opacityOf = (muscle: string) => {
    const shade = shadeStep(counts[muscle] ?? 0)
    // Picked out, a muscle shows at full strength, however few its sets.
    return shade > 0 && isLit?.(muscle) ? 1 : OPACITY[shade]
  }
  return (
    <div role="img" aria-label={label} className="flex gap-2">
      {[FRONT, BACK].map((regions, i) => (
        <svg key={i} viewBox="4 0 92 218" className="min-w-0 flex-1" aria-hidden="true">
          <g className="mf-body">
            <Body />
          </g>
          {regions.map((r) => (
            <g
              key={r.muscle}
              className={`mf-muscle ${isLit && !isLit(r.muscle) ? 'mf-dim' : ''}`}
              fillOpacity={opacityOf(r.muscle)}
              onClick={onPick && (() => onPick(r.muscle))}
            >
              <Muscle region={r} />
            </g>
          ))}
        </svg>
      ))}
    </div>
  )
}

const BODY_ID = 'muscle-thumb-body'

/** The silhouette every thumbnail on the page points at. Render it once, above the list. */
export function MuscleThumbDefs() {
  return (
    <svg width="0" height="0" aria-hidden="true" className="absolute">
      <defs>
        <g id={BODY_ID}>
          <Body />
        </g>
      </defs>
    </svg>
  )
}

/** A square window on the body, centred on the muscle and wide enough to show both sides of it. */
function windowOn(region: Region): string {
  const n = region.d.match(/[\d.]+/g)!.map(Number)
  const xs = n.filter((_, i) => i % 2 === 0)
  const ys = n.filter((_, i) => i % 2 === 1)
  const size = Math.max(66, 2 * (50 - Math.min(...xs)) + 10)
  const mid = (Math.min(...ys) + Math.max(...ys)) / 2
  const top = Math.min(Math.max(mid - size / 2, 0), 220 - size)
  return `${50 - size / 2} ${top.toFixed(1)} ${size} ${size}`
}

/** Worked out once: the first figure a muscle is drawn on, and its window. */
const THUMBS = new Map(
  [...BACK, ...FRONT].map((region) => [region.muscle, { region, viewBox: windowOn(region) }]),
)

/** Where an exercise's main muscle is, in 44 px. Decorative: the row names the muscle. Needs MuscleThumbDefs. */
export const MuscleThumb = memo(function MuscleThumb({ muscle }: { muscle: string }) {
  const thumb = THUMBS.get(muscle)
  return (
    <span aria-hidden="true" className="icon-tile size-11 overflow-hidden">
      {thumb ? (
        <svg viewBox={thumb.viewBox} className="size-full">
          <use href={`#${BODY_ID}`} className="mf-body" />
          <g className="mf-muscle">
            <Muscle region={thumb.region} />
          </g>
        </svg>
      ) : (
        <Icon name="gym" size={24} />
      )}
    </span>
  )
})
