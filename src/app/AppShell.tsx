import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { Outlet, useLocation } from 'react-router'
import { AskHost } from '../features/ask/AskSheet'
import { useReviewState } from '../features/review/useReviewState'
import { WinMomentHost } from '../features/game/WinMoment'
import { GymPromptHost } from '../features/workout/gymPrompt'
import { BrushDefs } from '../features/game/dojoArt'
import { useLook, useLookSync } from '../themes/look'
import { BottomNav } from './BottomNav'
import { DbBlockedBanner } from './DbBlockedBanner'
import { ResumeBar } from './ResumeBar'
import { UndoToast } from './UndoToast'

export function AppShell() {
  const chrome = useRef<HTMLDivElement>(null)
  const [pad, setPad] = useState(72)
  useLookSync()
  const look = useLook()
  const badge = useReviewState()?.badge ?? 0
  // A workout in progress is full screen: no tab bar and no Ask, only its own controls (and Undo).
  const focus = useLocation().pathname === '/workout/session'

  // The app icon carries the same count as the Habits tab (where the browser supports it).
  useEffect(() => {
    if (typeof navigator.setAppBadge !== 'function') return
    if (badge > 0) void navigator.setAppBadge(badge).catch(() => undefined)
    else void navigator.clearAppBadge?.().catch(() => undefined)
  }, [badge])

  useLayoutEffect(() => {
    const el = chrome.current
    if (!el) return
    const apply = () => setPad(el.offsetHeight)
    apply()
    const observer = new ResizeObserver(apply)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return (
    <div className="relative mx-auto h-full max-w-[480px]">
      <main
        className="h-full overflow-x-clip overflow-y-auto px-4 pt-[max(env(safe-area-inset-top),1.25rem)]"
        style={{ paddingBottom: pad + 28, '--chrome': `${pad}px` } as CSSProperties}
      >
        <Outlet />
      </main>
      {look === 'roadwork' && <BrushDefs />}
      <GymPromptHost />
      <WinMomentHost />
      <DbBlockedBanner />
      <AskHost />
      <div ref={chrome} className="vt-chrome absolute inset-x-0 bottom-0">
        <UndoToast />
        <ResumeBar />
        {!focus && <BottomNav habitsBadge={badge} />}
        {focus && <div className="pb-[env(safe-area-inset-bottom)]" />}
      </div>
    </div>
  )
}
