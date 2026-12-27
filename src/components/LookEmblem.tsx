import type { CSSProperties, ReactNode } from 'react'
import type { Look } from '../themes/types'
import { MarkFaces } from './icons'
import { SILHOUETTE } from './muscleMapShapes'

/**
 * Each look's emblem on a swatch of its own ground, for the look picker in Settings: the Delta mark, the
 * figure, a tall figure 7 on three bands, a brush circle, a scoreboard plate. A swatch shows its look
 * whatever look is on, so its colours are written out here, and its figures are drawn (no font has loaded).
 */
const GROUND: Record<Look, CSSProperties> = {
  lab: {
    background: '#101412',
    backgroundImage:
      'linear-gradient(#eef2ee0d 1px, transparent 1px), linear-gradient(90deg, #eef2ee0d 1px, transparent 1px)',
    backgroundSize: '12px 12px',
  },
  body: { background: '#ff6f31' },
  number: { background: 'linear-gradient(#22307f 0 34%, #f6c62d 34% 67%, #d63420 67%)' },
  roadwork: { background: '#fbfbf9', boxShadow: 'inset 0 0 0 1px #d9d9d6' },
  chase: { background: '#1d2b26' },
}

const SEVEN = 'M-13-26H13V-17L1 26H-9L3-16H-13Z'

const ART: Record<Look, ReactNode> = {
  lab: (
    <svg viewBox="0 0 100 100" width={48} height={48}>
      <MarkFaces />
    </svg>
  ),
  body: (
    <svg viewBox="10 -2 80 108" width={56} height={74} fill="#2a1006">
      <ellipse {...SILHOUETTE.head} fill="#fff" />
      <path d={SILHOUETTE.neck} />
      <path d={SILHOUETTE.body} />
      <path d={SILHOUETTE.arm} />
      <path d={SILHOUETTE.arm} transform="translate(100 0) scale(-1 1)" />
    </svg>
  ),
  number: (
    <svg viewBox="-20 -30 40 60" width={44} height={62}>
      <path d={SEVEN} fill="#fff" />
    </svg>
  ),
  roadwork: (
    <svg viewBox="0 0 60 60" width={54} height={54} fill="none" stroke="#16161a">
      <g transform="rotate(-70 30 30)">
        <circle
          cx="30"
          cy="30"
          r="21"
          strokeWidth="6"
          strokeDasharray="121 132"
          strokeLinecap="round"
        />
        <circle cx="31" cy="29" r="25" strokeWidth="1.4" strokeDasharray="92 158" />
      </g>
      <path d="M30 24v12" stroke="#c8372d" strokeWidth="5" />
    </svg>
  ),
  chase: (
    <svg viewBox="0 0 70 54" width={70} height={54}>
      <path d="M2 2h66v50H2Z" fill="#14201b" stroke="#e9e6d8" strokeWidth="4" />
      <path d="M10 11h22v32H10Z" fill="#f4f3ea" />
      <path d="M38 11h22v32H38Z" fill="#cf4430" />
      <g transform="translate(21 28) scale(.42)">
        <path d={SEVEN} fill="#14201b" />
      </g>
      <path
        d="M49 19c-5 0-6 3-6 8.5s1 8.5 6 8.5 6-3 6-8.5-1-8.5-6-8.5Zm0 4c1.500 0 1.7 1 1.7 4.5s-.2 4.5-1.7 4.5-1.7-1-1.7-4.5.2-4.5 1.7-4.5Z"
        fill="#fff"
      />
      <circle cx="21" cy="14.5" r="1.3" fill="#14201b" />
      <circle cx="49" cy="14.5" r="1.3" fill="#14201b" />
    </svg>
  ),
}

/** The swatch. Decorative; the button around it names the look. */
export function LookEmblem({ look, className = '' }: { look: Look; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`grid place-items-center overflow-hidden ${className}`}
      style={GROUND[look]}
    >
      {ART[look]}
    </span>
  )
}
