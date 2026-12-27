/** Original line art for the Chase: a bat raised after a fifty or a hundred, and a ball with its seam. */

/** A bat held up, with a few lines of applause. Decorative: the text beside it says what happened. */
export function BatRaised({ className }: { className?: string }) {
  return (
    <svg viewBox="-40 -60 80 120" aria-hidden="true" className={className}>
      <g stroke="#f2f5f0" strokeWidth="2.5" strokeLinecap="round">
        <line x1="-28" y1="-30" x2="-36" y2="-38" />
        <line x1="28" y1="-30" x2="36" y2="-38" />
        <line x1="0" y1="-50" x2="0" y2="-60" />
      </g>
      <g className="ch-bat">
        <rect x="-3" y="-34" width="6" height="26" rx="2" fill="#c9b98a" />
        <path d="M-9 -8 H9 L8 50 Q0 56 -8 50 Z" fill="#e8dcb4" stroke="#c9b98a" strokeWidth="1.5" />
        <line x1="0" y1="-6" x2="0" y2="46" stroke="#c9b98a" strokeWidth="1.2" />
      </g>
    </svg>
  )
}
