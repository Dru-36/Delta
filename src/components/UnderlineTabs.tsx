import type { ReactNode } from 'react'
import { Link } from 'react-router'

export interface UnderlineTab<Id extends string> {
  id: Id
  label: string
  to: string
}

/**
 * Screen-level tabs as underlined text (the Habits tab's segments, the Train and Money tabs), with the
 * screen's own action on the right. Each tab is its own route, so these are links. The screen's name
 * stays as a hidden h1 for screen readers.
 */
export function UnderlineTabs<Id extends string>({
  tabs,
  active,
  label,
  title,
  trailing,
}: {
  tabs: readonly UnderlineTab<Id>[]
  active: Id
  /** The nav landmark's name. */
  label: string
  title: string
  trailing?: ReactNode
}) {
  return (
    <header className="flex items-center justify-between gap-2">
      <h1 className="sr-only">{title}</h1>
      <nav aria-label={label} className="hb-tabs flex min-w-0 gap-[22px] text-[15px] font-semibold">
        {tabs.map((t) => (
          <Link
            key={t.id}
            to={t.to}
            replace
            aria-current={active === t.id ? 'page' : undefined}
            className={`relative flex min-h-11 items-center ${active === t.id ? 'text-fg after:absolute after:inset-x-0 after:bottom-1.5 after:h-0.5 after:rounded-full after:bg-accent' : 'text-muted'}`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {trailing}
    </header>
  )
}
