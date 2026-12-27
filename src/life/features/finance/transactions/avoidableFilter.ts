/**
 * The Avoidable filter for Entries. Pure: which entries pass the "Avoidable" switch.
 */

import { isMarkedUnnecessary } from '../labels'
import type { Transaction } from '../types'

export interface AvoidableFilterState {
  avoidable: boolean
}

type Row = Pick<Transaction, 'labels'>

/** True when the entry passes the Avoidable filter (unset passes everything). */
export function matchesAvoidableFilter(tx: Row, filter: AvoidableFilterState): boolean {
  return !filter.avoidable || isMarkedUnnecessary(tx)
}
