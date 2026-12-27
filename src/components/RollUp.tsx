import { useState } from 'react'

/** A count that slides up into place when it goes up (`.roll-up` in index.css). Going down, it just changes. */
export function RollUp({ value, text = String(value) }: { value: number; text?: string }) {
  const [last, setLast] = useState(value)
  const [rises, setRises] = useState(0)
  if (value !== last) {
    setLast(value)
    if (value > last) setRises(rises + 1)
  }
  return (
    <span key={rises} className={`inline-block ${rises > 0 ? 'roll-up' : ''}`}>
      {text}
    </span>
  )
}
