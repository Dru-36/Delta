/**
 * A reading on the old scoreboard: one painted tin plate a character, hung on a pin. Decorative: give the
 * reading in words beside it, or on the link around it.
 */
export function Plates({
  text,
  red = false,
  big = false,
}: {
  text: string
  red?: boolean
  big?: boolean
}) {
  return (
    <span
      aria-hidden="true"
      className={`ch-plates ${red ? 'ch-plates-red' : ''} ${big ? 'ch-plates-big' : ''}`}
    >
      {[...text].map((c, i) => (
        <i key={i} className={/[.,]/.test(c) ? 'ch-point' : ''}>
          {c}
        </i>
      ))}
    </span>
  )
}
