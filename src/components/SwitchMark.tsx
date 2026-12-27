/** A switch's track and knob; the button around it carries the role and state. */
export function SwitchMark({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors motion-reduce:transition-none ${on ? 'bg-accent' : 'bg-surface-2 ring-1 ring-line'}`}
    >
      <span
        className={`absolute top-1 size-5 rounded-full bg-surface transition-transform motion-reduce:transition-none ${on ? 'translate-x-6 shadow-[0_1px_3px_color-mix(in_srgb,var(--accent)_45%,var(--shade))]' : 'translate-x-1 shadow-[0_1px_3px_color-mix(in_srgb,var(--shade)_20%,transparent)]'}`}
      />
    </span>
  )
}
