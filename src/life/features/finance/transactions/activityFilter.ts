/**
 * Activity filter <-> URL
 * -----------------------
 * Entries keeps its filter in the query string of /finance/transactions so
 * other screens (Money) can link to it. Pure: parse, serialize, build href.
 *
 * ?period=this_month|last_month|last_60|three_months|custom
 *  &from=YYYY-MM-DD&to=YYYY-MM-DD   (custom only)
 *  &cat=<id>                        one category
 *  &label=<name>                    one label ("Unnecessary" is the stored Avoidable marker)
 *  &avoid=1   Avoidable only
 *  &acct=<account id>               one account (as the account or the other side of a transfer)
 *  &q=<text>
 * Anything missing or invalid = default. Old params (group, kind, uncat,
 * last_90) are ignored.
 */

import type { Transaction } from '../types'
import { periodRange } from '../insights/spendQuery'
import type { PeriodPreset } from '../insights/spendQuery'

export type ActivityPeriod = 'this_month' | 'last_month' | 'last_60' | 'three_months' | 'custom'

export interface ActivityFilter {
  period: ActivityPeriod
  /** Resolved inclusive ISO dates for the period. */
  from: string
  to: string
  categoryId: string | null
  /** One account (bank, cash or card), or null for all. */
  accountId: string | null
  label: string | null
  text: string
  /** Only entries switched Avoidable. */
  avoidable: boolean
}

export const PERIODS: ActivityPeriod[] = [
  'this_month',
  'last_month',
  'last_60',
  'three_months',
  'custom',
]
const ISO = /^\d{4}-\d{2}-\d{2}$/

export function parseActivityFilter(search: string, today: string): ActivityFilter {
  const params = new URLSearchParams(search)
  const rawPeriod = params.get('period')
  let period: ActivityPeriod = 'this_month'
  if (rawPeriod && PERIODS.includes(rawPeriod as ActivityPeriod))
    period = rawPeriod as ActivityPeriod

  let from: string
  let to: string
  if (period === 'custom') {
    const f = params.get('from')
    const t = params.get('to')
    if (f && t && ISO.test(f) && ISO.test(t)) {
      from = f <= t ? f : t
      to = f <= t ? t : f
    } else {
      period = 'this_month'
      ;({ from, to } = periodRange('this_month', today))
    }
  } else {
    ;({ from, to } = periodRange(period as PeriodPreset, today))
  }

  return {
    period,
    from,
    to,
    categoryId: params.get('cat') || null,
    accountId: params.get('acct') || null,
    label: params.get('label')?.trim() || null,
    text: params.get('q') ?? '',
    avoidable: params.get('avoid') === '1',
  }
}

/** Query string (no leading "?") holding only what differs from the defaults. */
export function serializeActivityFilter(filter: Partial<ActivityFilter>): string {
  const p = new URLSearchParams()
  if (filter.period && filter.period !== 'this_month') {
    p.set('period', filter.period)
    if (filter.period === 'custom' && filter.from && filter.to) {
      p.set('from', filter.from)
      p.set('to', filter.to)
    }
  }
  if (filter.categoryId) p.set('cat', filter.categoryId)
  if (filter.accountId) p.set('acct', filter.accountId)
  if (filter.label) p.set('label', filter.label)
  if (filter.avoidable) p.set('avoid', '1')
  if (filter.text && filter.text.trim()) p.set('q', filter.text)
  return p.toString()
}

/** Link into Entries with the given filter. */
export function activityHref(filter: Partial<ActivityFilter> = {}): string {
  const qs = serializeActivityFilter(filter)
  return qs ? `/finance/transactions?${qs}` : '/finance/transactions'
}

/** True when the entry touches the account, as its own account or as the other side of a transfer or payment. No account = everything. */
export function matchesAccount(
  tx: Pick<Transaction, 'accountId' | 'counterpartAccountId'>,
  accountId: string | null,
): boolean {
  return accountId == null || tx.accountId === accountId || tx.counterpartAccountId === accountId
}
