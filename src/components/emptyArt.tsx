/**
 * The drawings for empty screens. Shapes carry only a tone class (es-a strong, es-b soft, es-c faint,
 * es-line, es-stroke, es-mark highlight); emptyState.css colours them from the look's tokens.
 */
import type { ReactNode } from 'react'

const ground = <ellipse className="es-ground" cx="100" cy="119" rx="70" ry="4" />

const ART = {
  barbell: (
    <>
      {ground}
      <rect className="es-b" x="14" y="65" width="172" height="6" rx="3" />
      <rect className="es-a" x="44" y="30" width="13" height="76" rx="5" />
      <rect className="es-a" x="143" y="30" width="13" height="76" rx="5" />
      <rect className="es-b" x="59" y="42" width="10" height="52" rx="4" />
      <rect className="es-b" x="131" y="42" width="10" height="52" rx="4" />
      <rect className="es-b" x="33" y="50" width="8" height="36" rx="3" />
      <rect className="es-b" x="159" y="50" width="8" height="36" rx="3" />
      <path className="es-mark" d="M74 59v18M126 59v18" />
    </>
  ),
  scale: (
    <>
      {ground}
      <rect className="es-c" x="48" y="14" width="104" height="100" rx="22" />
      <rect className="es-line" x="48" y="14" width="104" height="100" rx="22" />
      <path className="es-b" d="M68 58a32 32 0 0 1 64 0Z" />
      <path className="es-line" d="M75 45l5 4M87 33l3 6M100 29v7M113 33l-3 6M125 45l-5 4" />
      <path className="es-mark" d="M100 56l12-19" />
      <circle className="es-a" cx="100" cy="57" r="4.5" />
      <rect className="es-b" x="66" y="78" width="26" height="22" rx="10" />
      <rect className="es-b" x="108" y="78" width="26" height="22" rx="10" />
    </>
  ),
  tape: (
    <>
      {ground}
      <path className="es-c" d="M76 86h102v24H76Z" />
      <path className="es-line" d="M76 110h102V86h-52" />
      <path
        className="es-line"
        d="M116 110v-9M126 110v-5M136 110v-9M146 110v-5M156 110v-9M166 110v-5"
      />
      <circle className="es-a" cx="76" cy="66" r="44" />
      <circle className="es-b" cx="76" cy="66" r="29" />
      <circle className="es-c" cx="76" cy="66" r="11" />
      <path className="es-mark" d="M178 82v32" />
    </>
  ),
  flame: (
    <>
      {ground}
      <path
        className="es-b"
        d="M104 10c4 22 38 34 38 66 0 24-18 40-42 40S58 100 58 77c0-16 9-27 17-34 0 11 4 17 11 19-4-22 4-42 18-52Z"
      />
      <path
        className="es-a"
        d="M101 60c3 13 19 20 19 36 0 12-9 20-20 20S80 108 80 97c0-9 5-14 10-19 1 7 3 10 7 11-3-12-1-21 4-29Z"
      />
      <path className="es-mark" d="M129 70c3 6 4 11 3 17" />
      <path className="es-line" d="M36 52v10M31 57h10M164 36v10M159 41h10" />
    </>
  ),
  rise: (
    <>
      {ground}
      <path className="es-line" d="M24 108h152M24 78h152M24 48h152" strokeDasharray="1 6" />
      <path className="es-c" d="M30 108V92l34-12 30 8 36-36 38-24v80Z" />
      <path className="es-stroke" d="M30 92l34-12 30 8 36-36 38-24" />
      <circle className="es-b" cx="64" cy="80" r="4.5" />
      <circle className="es-b" cx="94" cy="88" r="4.5" />
      <circle className="es-b" cx="130" cy="52" r="4.5" />
      <circle className="es-a" cx="168" cy="28" r="5" />
      <circle className="es-mark" cx="168" cy="28" r="11" />
    </>
  ),
  target: (
    <>
      {ground}
      <circle className="es-c" cx="94" cy="64" r="52" />
      <circle className="es-line" cx="94" cy="64" r="52" />
      <circle className="es-b" cx="94" cy="64" r="34" />
      <circle className="es-c" cx="94" cy="64" r="19" />
      <circle className="es-a" cx="94" cy="64" r="8" />
      <path className="es-stroke" d="M96 62l60-38" />
      <path className="es-mark" d="M148 29l2-15M148 29l15 1M160 22l2-13M160 22l13 1" />
    </>
  ),
  receipt: (
    <>
      {ground}
      <path className="es-c" d="M58 12h72v100l-9-6-9 6-9-6-9 6-9-6-9 6-9-6-9 6Z" />
      <path className="es-line" d="M58 12h72v100l-9-6-9 6-9-6-9 6-9-6-9 6-9-6-9 6Z" />
      <rect className="es-b" x="72" y="28" width="30" height="7" rx="3.5" />
      <path className="es-line" d="M72 50h28M112 50h6M72 62h22M108 62h10M72 74h26M112 74h6" />
      <path className="es-stroke" d="M96 90h22" />
      <circle className="es-b" cx="138" cy="90" r="21" />
      <circle className="es-c" cx="138" cy="90" r="13" />
      <path className="es-mark" d="M138 83v14" />
    </>
  ),
  dumbbell: (
    <>
      {ground}
      <rect className="es-b" x="52" y="71" width="76" height="10" rx="5" />
      <rect className="es-a" x="44" y="46" width="14" height="60" rx="6" />
      <rect className="es-a" x="122" y="46" width="14" height="60" rx="6" />
      <rect className="es-b" x="29" y="56" width="13" height="40" rx="5" />
      <rect className="es-b" x="138" y="56" width="13" height="40" rx="5" />
      <path className="es-line" d="M80 71v10M90 71v10M100 71v10" />
      <circle className="es-b" cx="154" cy="36" r="20" />
      <path className="es-mark" d="M154 27v18M145 36h18" />
    </>
  ),
} satisfies Record<string, ReactNode>

export type ArtName = keyof typeof ART

export function EmptyArt({ name }: { name: ArtName }) {
  return (
    <svg
      className="es-art"
      data-art={name}
      width="200"
      height="128"
      viewBox="0 0 200 128"
      aria-hidden="true"
      focusable="false"
    >
      {ART[name]}
    </svg>
  )
}
