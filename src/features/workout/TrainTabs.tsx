import type { ReactNode } from 'react'
import { UnderlineTabs, type UnderlineTab } from '../../components/UnderlineTabs'

const TABS = [
  { id: 'routines', label: 'Routines', to: '/workout' },
  { id: 'history', label: 'History', to: '/workout/history' },
  { id: 'exercises', label: 'Exercises', to: '/workout/exercises' },
] as const satisfies readonly UnderlineTab<string>[]

export type TrainTab = (typeof TABS)[number]['id']

/** Routines | History | Exercises at the top of the Train tab, with the screen's own action on the right. */
export function TrainTabs({
  active,
  title,
  trailing,
}: {
  active: TrainTab
  title: string
  trailing?: ReactNode
}) {
  return (
    <UnderlineTabs tabs={TABS} active={active} label="Train" title={title} trailing={trailing} />
  )
}
