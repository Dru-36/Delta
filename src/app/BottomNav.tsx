import { Link, useLocation } from 'react-router'
import { Icon, type IconName } from '../components/Icon'
import { AskButton } from '../features/ask/AskButton'
import { useHold } from './useHold'

const tabs: { to: string; label: string; icon: IconName }[] = [
  { to: '/', label: 'Today', icon: 'today' },
  { to: '/habits', label: 'Habits', icon: 'habits' },
  { to: '/workout', label: 'Train', icon: 'train' },
  { to: '/money', label: 'Money', icon: 'money' },
  { to: '/record', label: 'Record', icon: 'record' },
]

/**
 * Which tab a screen belongs to, so a pushed screen keeps its tab pressed in and Back's destination is clear.
 * Health, body and settings screens open from Today; a health or body screen reached from Progress says so in
 * `state.from`.
 */
export function tabFor(pathname: string, from?: unknown): string {
  if (pathname.startsWith('/habits')) return '/habits'
  if (pathname.startsWith('/workout')) return '/workout'
  if (pathname.startsWith('/money')) return '/money'
  // Progress, the evening and weekly reviews live under Record.
  if (
    pathname.startsWith('/record') ||
    pathname.startsWith('/progress') ||
    pathname.startsWith('/review')
  )
    return '/record'
  if (from === '/progress' && (pathname.startsWith('/health') || pathname.startsWith('/body')))
    return '/record'
  return '/'
}

/**
 * The dock: five icons and, beside them, Ask. No tab shows its name; it comes up on press and hold,
 * on hover with a mouse and on keyboard focus, and is always there for screen readers. A pill in the
 * accent slides under the current tab.
 */
export function BottomNav({ habitsBadge = 0 }: { habitsBadge?: number }) {
  const location = useLocation()
  const active = tabFor(location.pathname, (location.state as { from?: string } | null)?.from)
  const at = tabs.findIndex((t) => t.to === active)
  return (
    // Content scrolls under the dock; the ground fades in behind it so nothing peeks past its rounded ends.
    // The space under the dock is padding, not the nav's margin, so the ground covers it too.
    <div className="dock-scrim flex items-center gap-2 px-4 pt-3 pb-[calc(16px+env(safe-area-inset-bottom))]">
      <nav aria-label="Tabs" className="tabbar h-[60px] min-w-0 flex-1 p-1">
        <div className="relative grid h-full grid-cols-5">
          <span
            aria-hidden="true"
            className="dock-pill w-1/5"
            style={{ transform: `translateX(${at * 100}%)` }}
          />
          {tabs.map((tab) => (
            <Tab
              key={tab.to}
              {...tab}
              current={active === tab.to}
              badge={tab.to === '/habits' ? habitsBadge : 0}
            />
          ))}
        </div>
      </nav>
      <AskButton />
    </div>
  )
}

function Tab({
  to,
  label,
  icon,
  current,
  badge,
}: (typeof tabs)[number] & { current: boolean; badge: number }) {
  const { held, bind } = useHold()
  return (
    <Link
      to={to}
      viewTransition
      aria-current={current ? 'page' : undefined}
      {...bind}
      className={`dock-tab dock-hint press grid place-items-center rounded-[13px] ${held ? 'dock-hold' : ''} ${current ? 'text-accent-fg' : 'text-muted'}`}
    >
      <Icon name={icon} size={22} />
      <span className="sr-only">{label}</span>
      {badge > 0 && (
        <span
          data-testid="habits-badge"
          aria-label={`${badge} to decide`}
          className="absolute top-0.5 right-1 grid h-4 min-w-4 place-items-center rounded-full bg-[#c2410c] px-1 text-[11px] leading-none font-bold text-white"
        >
          {badge}
        </span>
      )}
      <span className="dock-tip" aria-hidden="true">
        {label}
      </span>
    </Link>
  )
}
