import './sort.css'

/** A tag on a payment: outlined in the accent while on, so a filled Avoidable still stands out. */
export function TagPill({
  tag,
  on,
  name,
  small = false,
  onChange,
}: {
  tag: string
  on: boolean
  /** Which payment, for a screen reader. */
  name: string
  small?: boolean
  onChange: (on: boolean) => void
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`${tag}, ${name}`}
      className={`rv-chip so-tag ${small ? 'so-avoid-sm hit' : ''} ${on ? 'is-on' : ''}`}
      onClick={() => onChange(!on)}
    >
      {tag}
    </button>
  )
}
