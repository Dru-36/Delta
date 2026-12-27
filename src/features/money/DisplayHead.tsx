import type { ReactNode, Ref } from 'react'
import { ChevronLeft } from '../../components/icons'
import { btn } from '../../components/ui'
import '../review/review.css'

/** The evening review's header, for the money screens it leads to: back, a small line, a light title. */
export function DisplayHead({
  eyebrow,
  title,
  sub,
  onBack,
  trailing,
  titleRef,
}: {
  eyebrow: string
  title: string
  sub?: string
  onBack: () => void
  trailing?: ReactNode
  titleRef?: Ref<HTMLHeadingElement>
}) {
  return (
    <header className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <button type="button" className={btn.icon} aria-label="Back" onClick={onBack}>
          <ChevronLeft />
        </button>
        {trailing}
      </div>
      <p className="eyebrow pt-2">{eyebrow}</p>
      <h1 ref={titleRef} tabIndex={-1} className="rv-title" aria-live="polite">
        {title}
      </h1>
      {sub && <p className="text-[15px] text-muted">{sub}</p>}
    </header>
  )
}
