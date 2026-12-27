import type { CSSProperties } from 'react'

/** Roadwork's own drawings: the belt, the brush, the seal. Everything here is original. */

/**
 * The brush: a filter that frays an edge like ink on paper. Mounted once in the shell while Roadwork is
 * on, and used by the rings, the day's strokes and the win (#rw-brush in roadwork.css).
 */
export function BrushDefs() {
  return (
    <svg width="0" height="0" aria-hidden="true" className="absolute">
      <defs>
        <filter id="rw-brush" x="-20%" y="-20%" width="140%" height="140%">
          <feTurbulence type="fractalNoise" baseFrequency=".09 .22" numOctaves="2" seed="4" />
          <feDisplacementMap in="SourceGraphic" scale="4.5" />
        </filter>
      </defs>
    </svg>
  )
}

/** The most stripes the belt's end has room for. */
const MAX_STRIPES = 10
const TAIL = 'M168 134C150 168 122 198 96 236L126 250C150 212 176 180 190 146Z'

/** A tied belt: brown for the first rank, black after it, with a red stripe for each day of the run. */
export function Belt({ brown, run }: { brown: boolean; run: number }) {
  const [cloth, shade, light] = brown
    ? ['#5b3423', '#3a2015', '#b08a76']
    : ['#23232a', '#0f0f13', '#8d8d99']
  const stripes = Math.min(run, MAX_STRIPES)
  return (
    <svg viewBox="0 82 360 172" aria-hidden="true">
      <g fill={cloth}>
        <path d="M-10 96C60 84 120 92 158 108L160 142C118 124 60 122-10 132Z" />
        <path d="M370 96C300 84 240 92 202 108L200 142C242 124 300 122 370 132Z" />
      </g>
      <path
        d="M-10 108C60 96 112 104 156 120M-10 120C60 108 112 115 156 131M370 108C300 96 248 104 204 120M370 120C300 108 248 115 204 131"
        fill="none"
        stroke={shade}
        strokeWidth="1.6"
        opacity=".6"
      />
      <path d={TAIL} fill={cloth} />
      <path d="M192 134C210 168 236 192 268 224L244 246C214 214 188 182 172 146Z" fill={shade} />
      <path
        d="M162 152C146 178 124 206 106 240"
        fill="none"
        stroke={light}
        strokeWidth="1.6"
        opacity=".5"
      />
      <clipPath id="rw-tail">
        <path d={TAIL} />
      </clipPath>
      <g clipPath="url(#rw-tail)" fill="#c8372d">
        {Array.from({ length: stripes }, (_, i) => (
          <rect
            key={i}
            x="-24"
            y="-2.4"
            width="48"
            height="4.8"
            transform={`translate(${148 - i * 5.2} ${184 + i * 7.6}) rotate(36)`}
          />
        ))}
      </g>
      <path
        d="M150 100C162 88 200 88 212 102 218 116 214 138 204 148 188 156 170 154 156 146 146 134 144 114 150 100Z"
        fill={cloth}
      />
      <path
        d="M212 102C218 116 214 138 204 148 188 156 170 154 156 146 184 146 200 126 198 94 204 96 208 98 212 102Z"
        fill={shade}
      />
      <path
        d="M152 112C170 104 192 106 210 118M150 126C170 118 192 122 208 134"
        fill="none"
        stroke={light}
        strokeWidth="1.8"
        opacity=".55"
      />
    </svg>
  )
}

/** Brush-written characters as outlines (Yuji Syuku, SIL Open Font License), so no font has to load. */
const KOKU =
  'M38.4 34.2Q37.8 35.1 37.1 36Q36.4 36.9 35.3 37.6Q32.2 37.9 29.2 37.9Q26.2 37.9 23.7 37Q22.2 36.5 21 35.5Q19.8 34.6 19 33.1Q19 32.8 19.1 32.4Q19.1 32 19.2 31.6Q19.3 30.4 19.4 29Q19.5 27.7 19 26.9Q18.6 26 17.4 26.1Q17.3 26.3 17.3 26.4Q17.3 26.5 17.4 26.6Q17.4 26.8 17.4 27Q16.3 28 15.4 29.2Q14.5 30.5 13.7 31.9Q12.9 33.2 12 34.3Q11.1 35.4 9.8 36Q9.9 35.9 9.9 35.9Q10 35.8 10 35.7Q9.8 35.7 9.4 35.9Q9.1 36.1 8.8 36.3Q8.2 36.7 7.7 37Q7.1 37.3 6.7 37Q6.3 37.7 5.5 37.9Q4.6 38 3.9 37.9Q6.1 36.8 7.8 35.1Q9.5 33.4 10.9 31.3Q12.2 29.3 13.5 27.2Q13.4 26.9 13.1 26.9Q12.8 26.9 12.8 26.6Q12.5 26.8 12.5 27.1Q12.5 27.4 12 27.5Q11.1 27.2 10.6 26.5Q10.1 25.8 9.3 25.4Q9.2 24.8 9.2 24.3Q9.2 23.8 9.3 23.2Q9.3 22.8 9.3 22.3Q9.4 21.8 9.3 21.2Q9.2 20.2 8.6 19.6Q8.1 19 7.5 18.4Q7 17.9 6.8 17.3Q6.8 17.2 6.8 17.1Q6.9 16.9 6.9 16.8Q6.9 16.7 6.7 16.6Q8.1 15.9 9.6 15.8Q11.2 15.7 12.8 15.7Q14.4 15.6 15.9 15.2Q16 14.8 16 14.4Q16.1 14.1 16.1 13.8Q16.2 13.3 16.3 12.8Q16.4 12.4 16.2 11.8Q14.2 12.2 12.4 12.3Q10.6 12.5 9 13.3Q7.7 12.5 6.6 11.6Q5.5 10.6 4.9 9.1Q5.6 8.9 6.3 9Q7 9.2 7.7 9.4Q8.2 9.5 8.7 9.6Q9.1 9.8 9.6 9.8Q10.5 9.9 11.3 9.8Q12.2 9.7 13.1 9.6Q13.9 9.4 14.7 9.3Q15.5 9.2 16.3 9.3Q16.8 7.6 16.4 6.7Q16 5.8 15.4 5Q15.1 4.4 14.7 3.8Q14.4 3.2 14.3 2.4Q15 2.4 15.6 2.6Q16.2 2.8 16.8 3Q17.3 3.2 17.7 3.3Q18.2 3.5 18.6 3.4Q19.1 4.2 19.4 4.7Q19.7 5.2 20.3 5.9Q20 6.6 19.9 7.4Q19.8 8.2 19.7 9.1Q20.4 9 21.2 9Q22 9 22.8 9Q23.6 9 24.4 8.9Q25.2 8.9 25.8 8.8Q26.3 8.2 27.1 8Q27.8 7.8 28.4 7.9Q29.1 8.5 29.9 8.8Q30.8 9.1 31.5 9.5Q32.3 9.8 32.8 10.6Q32.9 10.8 32.7 11Q32.5 11.1 32.6 11.4Q31 11.5 29.5 11.5Q27.9 11.5 26.3 11.4Q24.8 11.4 23.1 11.4Q21.5 11.4 19.6 11.5Q19.2 12.6 19.1 13.3Q19 14.1 18.6 15Q20.2 15.2 21.7 15Q23.2 14.9 24.2 14.2Q24.7 14.3 25.9 14.5Q27.1 14.8 28.2 14.9Q28.4 15.5 28.9 15.8Q29.4 16.1 30 16.3Q30.6 16.5 31 16.9Q30.9 17.6 30.2 17.9Q29.5 18.2 28.7 18.2Q27.9 18.3 27.4 18.4Q27 19.4 26.8 20.5Q26.6 21.6 26.3 22.7Q26 23.8 25.4 24.4Q25.7 24.7 26.1 24.8Q26.5 24.9 26.7 25.3Q26.3 25.7 25.7 25.7Q25 25.8 24.3 25.8Q23.7 25.8 23.2 25.8Q22.6 25.8 22.1 25.9Q22 26.8 21.9 28.2Q21.8 29.6 21.9 31Q21.9 32.5 22 33.7Q22.8 34.2 24.1 34.4Q25.4 34.7 26.9 34.7Q28.3 34.6 29.6 34.3Q31 34 31.7 33.3Q31.7 33.1 31.5 32.9Q31.4 32.8 31.3 32.6Q32.2 32 32.3 31Q32.4 30 32.3 28.8Q32.2 28.2 32.2 27.5Q32.2 26.9 32.2 26.3Q32.7 26.4 33 26.7Q33.3 27.1 33.6 27.5Q34.1 28.1 34.6 28.6Q35.1 29 35.8 28.9Q36.6 30.5 37.2 31.6Q37.8 32.8 38.4 34.2ZM23.2 17.4Q21.4 17.1 19.4 17.2Q17.4 17.3 15.4 17.6Q13.4 17.9 11.8 18.2L11.7 18.2Q11.7 19.5 11.9 21.2Q12 23 12.7 24.4Q14.9 24.2 17.2 24.1Q19.5 24 21.8 23.6Q22.7 22.6 22.8 20.8Q23 19.1 23.2 17.4Z'
const KI =
  'M37 30.9Q36.2 32.7 34.8 33.6Q33.5 34.6 31.8 34.9Q30.2 35.3 28.3 35.3Q26.4 35.3 24.5 35.3Q23.9 35.2 23.3 35.2Q22.6 35.2 22 35.2Q20.6 35.2 19 35Q17.3 34.9 15.6 34.6Q13.9 34.2 12.4 33.6Q11.5 33.2 10.4 32.3Q9.3 31.4 8.7 30.1Q8 28.9 8.2 27.7Q8.5 26.6 8.5 25.3Q8.5 24 8.4 22.8Q8.4 22.6 8.4 22.3Q8.4 22.1 8.4 21.9Q8.4 20.6 8 19.9Q7.6 19.1 7.1 18.4Q6.6 17.8 6.2 16.8Q6.8 16.4 7.3 16.4Q7.8 16.4 8.4 16.4Q9 16.4 9.6 16.1Q11.5 16.6 13.6 16.5Q15.8 16.5 17.8 16.4Q18.3 16.4 18.8 16.4Q19.3 16.3 19.8 16.3Q20.6 16.3 21.6 16.3Q22.6 16.2 23.4 16.2Q23.7 16.1 24.2 16Q24.6 15.9 24.7 15.6Q24.8 15.6 24.8 15.7Q24.8 15.9 24.8 16Q25.2 16 25.2 15.5Q25.2 15.1 25.3 14.8Q25.2 14.9 25.1 15.1Q25 15.3 25 15.5Q24.9 14.8 25 14.1Q25.1 13.4 25.2 12.6Q25.4 11.7 25.5 10.6Q25.6 9.6 25.4 8.6Q20.5 8.8 16.3 9.1Q12 9.4 8.5 10.3Q8 9.8 7.5 9.4Q7.1 9.1 6.6 8.8Q6.2 8.4 5.7 7.8Q5.6 7.5 5.8 7.5Q5.9 7.5 6 7.5Q6.2 7.5 6.2 7.5Q6.2 7.2 6.1 7Q6.1 6.8 6.1 6.6Q9.1 6.8 12.3 6.7Q15.5 6.6 19.7 6.4H19.8Q20.2 6.3 20.7 6.3Q21.2 6.4 21.6 6.4Q22.8 6.4 23.8 6.3Q24.8 6.2 25.4 5.6Q28.6 5.5 30.6 6.7Q31.1 7.4 31.7 7.9Q32.3 8.4 32.5 9.2Q32 9.8 31.1 10.1Q30.2 10.4 29.6 11.1Q29.3 12.7 29 14.4Q28.8 16.1 28.2 17.5Q27.8 17.6 27.5 17.8Q27.2 18 27 18.3Q26 18.4 24.8 18.4Q23.5 18.4 22.2 18.5Q19.6 18.5 16.9 18.6Q14.1 18.7 12 19.4Q11.7 20.6 11.5 22.2Q11.4 23.8 11.3 25.4Q11.3 27 11.5 28.3Q11.7 29.7 12.3 30.6Q13.8 31.3 16.1 31.6Q18.3 32 20.7 32Q23.1 32 25.1 31.8Q27.8 31.4 29.3 30Q29.6 29.9 29.6 29.9Q29.6 29.9 29.9 30Q30 29.9 29.9 29.7Q29.8 29.6 29.7 29.5Q29.6 29.4 29.7 29.2Q30.5 28.8 30.7 28.2Q30.8 27.6 30.9 27Q31 26.4 31.4 26Q31.2 26.2 31.1 25.9Q31 25.5 31 25Q30.9 24.7 30.9 24.4Q30.8 24.1 30.8 23.9Q30.6 24 30.7 24.1Q30.8 24.2 30.8 24.3Q30.5 24.2 30.5 24Q30.5 23.9 30.5 23.6Q30.5 23.5 30.5 23.3Q30.6 23.2 30.5 23Q31.4 23.3 31.5 24Q31.7 24.7 31.7 25.6Q31.5 25.5 31.5 25.1Q31.6 24.7 31.4 24.6Q31.2 24.8 31.3 25.4Q31.4 25.9 31.7 26Q31.4 26.2 31.3 26.6Q31.1 27.1 31.1 27.5Q31.1 27.9 31.4 28.1Q31.8 27.6 31.9 26.9Q31.9 26.3 31.9 25.4Q31.9 25.2 31.9 25Q31.9 24.9 31.9 24.7Q32.2 25.1 32.3 25.6Q32.4 26.1 32.5 26.5Q32.7 26.4 32.6 26.1Q32.6 25.9 32.5 25.6Q32.4 25.3 32.4 25.2Q32.7 25.3 32.8 25.5Q33 25.7 33.1 25.9Q33.3 26.2 33.6 26.4Q33.9 26.6 34.4 26.6Q34.7 27.6 35.4 28.9Q36.2 30.1 37 30.9ZM25.6 13.6Q25.6 13.9 25.5 14.7Q25.4 15.4 25.4 15.8Q25.6 15.8 25.7 15.3Q25.8 14.9 25.8 14.4Q25.8 13.8 25.6 13.6ZM32.1 28.2Q32.1 28.1 32.1 27.9Q32.2 27.8 32.2 27.7Q32.3 27.5 32.3 27.4Q32.3 27.2 32.1 27.2Q32.1 27.3 32 27.6Q31.9 27.8 31.9 28Q31.8 28.2 32.1 28.2Z'

/** The seal: kokki, mastering yourself. */
export function Seal({ meaning }: { meaning: string }) {
  return (
    <span role="img" aria-label={meaning} className="rw-seal">
      {[KOKU, KI].map((d) => (
        <svg key={d.length} viewBox="0 0 40 40" className="size-6" aria-hidden="true">
          <path d={d} fill="currentColor" />
        </svg>
      ))}
    </span>
  )
}

/** One stroke a habit, inked when it is done. */
export function Strokes({ done, paused = 0 }: { done: boolean[]; paused?: number }) {
  const strokes = [...done, ...Array.from({ length: paused }, () => 'paused' as const)]
  return (
    <span aria-hidden="true" className="flex max-w-[112px] shrink-0">
      {strokes.map((d, i) => (
        <svg
          key={i}
          viewBox="0 0 34 96"
          className="h-[74px] w-[26px] min-w-0 shrink overflow-visible"
        >
          <path
            className="rw-stroke"
            data-done={d === true}
            data-paused={d === 'paused' || undefined}
            d={i % 2 ? 'M16 8C20 34 14 62 19 88' : 'M18 6C15 30 19 60 14 90'}
          />
        </svg>
      ))}
    </span>
  )
}

const RING = 2 * Math.PI * 122

/** The win: one breath, one circle. */
export function Enso() {
  return (
    <svg viewBox="0 0 320 320" aria-hidden="true" className="absolute inset-0 size-full">
      <g
        filter="url(#rw-brush)"
        transform="rotate(-70 160 160)"
        fill="none"
        stroke="var(--ink)"
        style={{ '--len': RING } as CSSProperties}
      >
        <circle
          className="rw-draw"
          cx="160"
          cy="160"
          r="122"
          strokeWidth="30"
          strokeDasharray={`${RING * 0.935} ${RING}`}
          strokeLinecap="round"
        />
        <circle
          className="rw-draw"
          cx="164"
          cy="156"
          r="140"
          strokeWidth="7"
          strokeDasharray="560 880"
        />
        <circle
          className="rw-draw"
          cx="158"
          cy="162"
          r="103"
          strokeWidth="4"
          strokeDasharray="420 767"
        />
      </g>
    </svg>
  )
}
