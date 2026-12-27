import type { ReactNode } from 'react'
import { UnderlineTabs, type UnderlineTab } from '../../components/UnderlineTabs'

const TABS = [
  { id: 'month', label: 'This month', to: '/money' },
  { id: 'accounts', label: 'Accounts', to: '/money/accounts' },
  { id: 'entries', label: 'All entries', to: '/money/transactions' },
] as const satisfies readonly UnderlineTab<string>[]

export type MoneyTab = (typeof TABS)[number]['id']

/** This month | Accounts | All entries at the top of the Money tab, with the screen's action on the right. */
export function MoneyTabs({
  active,
  title,
  trailing,
}: {
  active: MoneyTab
  title: string
  trailing?: ReactNode
}) {
  return (
    <UnderlineTabs tabs={TABS} active={active} label="Money" title={title} trailing={trailing} />
  )
}
