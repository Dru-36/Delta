import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'

/** How long a press lasts before it shows the button's name instead of acting. */
export const HOLD_MS = 350

/**
 * Press and hold to see what an icon is called. `held` is true while the name should show; the click
 * that ends a hold is swallowed, so a hold never navigates. Spread `bind` on the link or button.
 */
export function useHold() {
  const [held, setHeld] = useState(false)
  const timer = useRef<number | null>(null)
  // Whether the click about to arrive ends a hold.
  const swallow = useRef(false)

  const stop = () => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
  }
  useEffect(() => stop, [])
  const away = () => {
    stop()
    swallow.current = false
    setHeld(false)
  }

  return {
    held,
    bind: {
      draggable: false,
      onPointerDown: (e: PointerEvent) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return
        stop()
        swallow.current = false
        timer.current = window.setTimeout(() => {
          timer.current = null
          swallow.current = true
          setHeld(true)
        }, HOLD_MS)
      },
      onPointerUp: () => {
        stop()
        setHeld(false)
        // The click follows at once; without one (the finger slid off) nothing stays swallowed.
        window.setTimeout(() => (swallow.current = false), 50)
      },
      onPointerCancel: away,
      onPointerLeave: (e: PointerEvent) => {
        if (e.pointerType === 'mouse') away()
      },
      // A long press on a link would otherwise open the phone's own link menu.
      onContextMenu: (e: MouseEvent) => e.preventDefault(),
      onClickCapture: (e: MouseEvent) => {
        if (!swallow.current) return
        swallow.current = false
        e.preventDefault()
        e.stopPropagation()
      },
    },
  }
}
