// Shared class strings. Touch targets are at least 44 px tall; 36 px chips get the rest from `hit`.
// Press feedback starts on pointer-down (`:active`), and scales back the instant you lift.
// Lab: flat cards with a hairline on graph paper; cobalt fills what you act on and what's selected.
// ink-card / ink-btn / ink-btn-2 carry no style of their own: a look (Roadwork) restyles them.
const press = 'press transition-transform duration-100 ease-out active:scale-[0.97]'
// Button labels never wrap: a wrapped label reads as two buttons. Shorten the copy instead.
const label = 'whitespace-nowrap'

export const btn = {
  primary: `ink-btn min-h-12 rounded-xl bg-accent px-5 text-[15px] font-bold tracking-[0.06em] uppercase text-accent-fg disabled:opacity-40 ${label} ${press}`,
  secondary: `ink-btn-2 min-h-11 rounded-xl border border-line bg-surface px-5 text-[15px] font-bold tracking-[0.04em] uppercase text-fg disabled:opacity-40 ${label} ${press}`,
  ghost: `min-h-11 rounded-xl px-3 text-[15px] font-semibold text-accent disabled:opacity-40 ${label} ${press}`,
  danger: `min-h-11 rounded-xl border border-line bg-surface px-5 text-[15px] font-bold tracking-[0.04em] uppercase text-danger disabled:opacity-40 ${label} ${press}`,
  icon: `grid size-11 place-items-center rounded-xl border border-line bg-surface text-fg ${press}`,
}
/** A card: white (graphite at night) with a hairline. */
export const card = 'ink-card rounded-2xl border border-line bg-surface px-4 py-4'
/** A well: a filled panel for secondary facts and explanations. */
export const well = 'rounded-2xl bg-surface-2 px-4 py-3.5'
export const input =
  'min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3 text-[17px] text-fg placeholder:text-ghost outline-none focus-visible:ring-2 focus-visible:ring-accent'
export const chip = (on: boolean) =>
  `hit min-h-9 shrink-0 rounded-lg border px-3.5 text-[15px] font-semibold ${label} ${press} ${on ? 'border-accent bg-accent text-accent-fg' : 'border-line bg-surface text-fg'}`
