/** Words and addresses for the tag screens. Pure. */
import { tagKey } from '../../life/features/finance/tags'
import type { MoneyTag } from '../../life/features/finance/types'
import { dayMonth } from './moneyView'

export const tagPath = (name: string) => `/money/tag/${encodeURIComponent(tagKey(name))}`
export const tagListPath = (name: string) =>
  `/money/transactions?tag=${encodeURIComponent(tagKey(name))}`

export const paymentCount = (n: number) => `${n} ${n === 1 ? 'payment' : 'payments'}`

/** "6 Feb to 14 Feb", or null without dates. */
export const tagDates = (tag: Pick<MoneyTag, 'from' | 'to'>): string | null =>
  tag.from && tag.to
    ? tag.from === tag.to
      ? dayMonth(tag.from)
      : `${dayMonth(tag.from)} to ${dayMonth(tag.to)}`
    : null
