import { MarkFaces } from './icons'

/**
 * The Delta mark, its two faces sliding together (`.mark-join` in index.css): on a cold open and when a
 * day is won in Lab. Still under reduced motion.
 */
export function MarkAssemble({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      className={`mark-join overflow-visible ${className}`}
    >
      <MarkFaces />
    </svg>
  )
}
