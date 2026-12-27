import { FRONT, SILHOUETTE } from '../../components/muscleMapShapes'

/** The parts of the body that hold a reading, and the muscles that light up for each. */
export type Part = 'sleep' | 'recovery' | 'fuel' | 'strain' | 'steps'

const MUSCLES: Record<Exclude<Part, 'sleep'>, string[]> = {
  recovery: ['chest'],
  fuel: ['abdominals'],
  strain: ['shoulders', 'biceps', 'forearms'],
  steps: ['quadriceps', 'calves', 'adductors', 'abductors'],
}
const partOf = (muscle: string) =>
  (Object.keys(MUSCLES) as (keyof typeof MUSCLES)[]).find((p) => MUSCLES[p].includes(muscle))

const MIRROR = 'translate(100 0) scale(-1 1)'

/**
 * The front of the body, the picked part lit. A tap on a part is a shortcut for the finger only: the
 * labelled numbers beside the figure do the same for everyone.
 */
export function BodyFigure({ part, onPick }: { part: Part; onPick: (p: Part) => void }) {
  return (
    <svg viewBox="4 0 92 218" aria-hidden="true" className="bd-fig">
      <g className="bd-shape">
        <path d={SILHOUETTE.neck} />
        <path d={SILHOUETTE.body} />
        <path d={SILHOUETTE.arm} />
        <path d={SILHOUETTE.arm} transform={MIRROR} />
      </g>
      <ellipse
        {...SILHOUETTE.head}
        className={`bd-shape cursor-pointer ${part === 'sleep' ? 'bd-lit' : ''}`}
        onClick={() => onPick('sleep')}
      />
      {FRONT.map((r) => {
        const p = partOf(r.muscle)
        return (
          <g
            key={r.muscle}
            className={`bd-muscle ${p ? 'cursor-pointer' : ''} ${p === part ? 'bd-lit' : ''}`}
            onClick={p && (() => onPick(p))}
          >
            <path d={r.d} />
            <path d={r.d} transform={MIRROR} />
          </g>
        )
      })}
    </svg>
  )
}
