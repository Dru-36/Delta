/**
 * Transaction service: every money movement write goes through here, with Arc's rules
 * (transactionService.ts):
 * - payment: from cash or bank (never a card) to a credit card; transfer: between two different
 *   non-card accounts (lending to and repayment from an "Owed to me" account too). Both carry the
 *   counterpart and never a category.
 * - refund ("money back") may land on any account, a card too, and may be uncategorized, but a
 *   category must be an expense one.
 * - the balance-fix flag survives only on expense and income; a kind change away clears it.
 * - labels are deduped case-insensitively; an update that leaves labels out keeps them.
 * - why and with-whom are never asked: an update neither writes nor erases them; only a create
 *   given them (Undo of a delete) stores them.
 * Balances are derived on read, so a write touches only its own row. Deletes are soft (Undo).
 */
import { isTagMark, isUnnecessary, mergeLabels, UNNECESSARY } from '../features/finance/labels'
import { validatePayment, validateTransfer } from '../features/finance/ledger'
import { parseQuickEntry, type QuickParse } from '../features/finance/capture/quickLog'
import { sortPayment } from '../features/finance/capture/sorter'
import { EVERYDAY_WORDS } from '../features/finance/spendingMap'
import type { SpendWhy, WithWhom } from '../features/finance/spendWhy'
import type { Account, Category, Transaction } from '../features/finance/types'
import { daysInMonth, monthDateRange } from '../shared/lib/money'
import { transactionToRow } from '../rows'
import { getAccount, getCategory, getTransaction, listTransactionsInRange } from './moneyData'
import { lifeRepo } from './store'

export interface TransactionInput {
  date: string
  /** Paise, more than 0. */
  amount: number
  kind: Transaction['kind']
  accountId: string
  counterpartAccountId?: string | null
  categoryId: string | null
  note: string
  recurring?: boolean
  /** The capture-inbox alert this entry came from. */
  captureId?: string
  /** Label names. Left out on an update = keep the entry's labels. */
  labels?: string[]
  /** A balance fix (expense or income only). Left out on an update = keep. */
  adjustment?: boolean
  /** Only used to put a deleted entry back with the why it had. Never written on an update. */
  why?: SpendWhy
  withWhom?: WithWhom | null
}

const hasCounterpart = (kind: Transaction['kind']) => kind === 'payment' || kind === 'transfer'
const adjustable = (kind: Transaction['kind']) => kind === 'expense' || kind === 'income'

async function account(id: string | null | undefined, missing: string): Promise<Account> {
  const found = id ? await getAccount(id) : undefined
  if (!found) throw new Error(missing)
  return found
}

async function assertValid(input: TransactionInput): Promise<void> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new Error('Pick a date.')
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw new Error('Enter an amount.')
  if (input.kind === 'payment') {
    const source = await account(input.accountId, 'Pay card needs a cash/bank account and a card.')
    const card = await account(input.counterpartAccountId, 'Card not found.')
    const issue = validatePayment(source, card)
    if (issue) throw new Error(issue)
    return
  }
  if (input.kind === 'transfer') {
    const source = await account(
      input.accountId,
      'A transfer needs a source and a destination account.',
    )
    const dest = await account(input.counterpartAccountId, 'Destination account not found.')
    const issue = validateTransfer(source, dest)
    if (issue) throw new Error(issue)
    return
  }
  await account(input.accountId, 'Pick an account.')
  if (input.kind === 'refund' && input.categoryId != null) {
    const category = await getCategory(input.categoryId)
    if (category?.kind === 'income') throw new Error('Money back goes against an expense category.')
  }
}

/** The fields every write shares, with the kind rules applied. */
function coreFields(input: TransactionInput) {
  return {
    date: input.date,
    amount: input.amount,
    kind: input.kind,
    accountId: input.accountId,
    counterpartAccountId: hasCounterpart(input.kind) ? (input.counterpartAccountId ?? null) : null,
    categoryId: hasCounterpart(input.kind) ? null : input.categoryId,
    note: input.note.trim(),
    recurring: Boolean(input.recurring),
  }
}

/**
 * Logs an entry. `row.id` gives it a fixed id (an entry from a bank alert has the same one on every
 * device); `row.at` stamps it with that time instead of now.
 */
export async function createTransaction(
  input: TransactionInput,
  row: { id?: string; at?: string } = {},
): Promise<string> {
  return lifeRepo().transact(async () => {
    await assertValid(input)
    const labels = mergeLabels(input.labels)
    const tx: Transaction = {
      ...coreFields(input),
      ...(labels.length > 0 ? { labels } : {}),
      ...(input.adjustment && adjustable(input.kind) ? { adjustment: true } : {}),
      ...(input.captureId ? { captureId: input.captureId } : {}),
      ...(input.why ? { why: input.why } : {}),
      ...(input.withWhom ? { withWhom: input.withWhom } : {}),
      createdAt: new Date().toISOString(),
    }
    const { id: _id, ...columns } = transactionToRow(tx)
    const fields = { ...columns, ...(row.id ? { id: row.id } : {}) }
    return (await lifeRepo().insert('money_transaction', fields, row.at)).id
  })
}

/** Marks a payment avoidable, or takes the mark off. Its other labels stay. */
export async function setAvoidable(id: string, on: boolean): Promise<void> {
  await lifeRepo().transact(async () => {
    const tx = await getTransaction(id)
    if (!tx) throw new Error('That entry is gone.')
    const rest = (tx.labels ?? []).filter((l) => !isUnnecessary(l))
    const labels = on ? mergeLabels(rest, [UNNECESSARY]) : rest
    await lifeRepo().update('money_transaction', id, { labels: labels.length ? labels : null })
  })
}

/** Files a payment under another category. Labels belong to a category, so only Avoidable and tags stay. */
export async function setEntryCategory(id: string, categoryId: string): Promise<void> {
  await lifeRepo().transact(async () => {
    const tx = await getTransaction(id)
    if (!tx) throw new Error('That entry is gone.')
    if (tx.categoryId === categoryId) return
    const category = await getCategory(categoryId)
    if (!category || category.kind === 'income') throw new Error('Pick a spending category.')
    const labels = (tx.labels ?? []).filter((l) => isUnnecessary(l) || isTagMark(l))
    await lifeRepo().update('money_transaction', id, {
      category_id: categoryId,
      labels: labels.length ? labels : null,
    })
  })
}

export async function updateTransaction(id: string, input: TransactionInput): Promise<void> {
  await lifeRepo().transact(async () => {
    const existing = await getTransaction(id)
    if (!existing) throw new Error('That entry is gone.')
    await assertValid(input)
    const labels = input.labels !== undefined ? mergeLabels(input.labels) : existing.labels
    const adjustment =
      input.adjustment !== undefined || !adjustable(input.kind)
        ? adjustable(input.kind) && input.adjustment
        : existing.adjustment
    const { id: _id, ...columns } = transactionToRow({
      ...existing,
      ...coreFields(input),
      labels: labels && labels.length > 0 ? labels : undefined,
      adjustment: adjustment ? true : undefined,
      captureId: input.captureId ?? existing.captureId,
    })
    await lifeRepo().update('money_transaction', id, columns)
  })
}

/** Soft-deletes an entry (restoreTransaction undoes it). */
export async function deleteTransaction(id: string): Promise<void> {
  await lifeRepo().softDelete('money_transaction', id)
}

export async function restoreTransaction(id: string): Promise<void> {
  await lifeRepo().restore('money_transaction', id)
}

/** Ties an entry to the bank alert it came from, so the alert leaves the inbox. */
export async function setCaptureId(id: string, captureId: string): Promise<void> {
  await lifeRepo().update('money_transaction', id, { capture_id: captureId })
}

/** Last month's repeating movements that this month does not have yet. */
export function pendingRecurring(previous: Transaction[], current: Transaction[]): Transaction[] {
  return previous.filter(
    (tx) =>
      tx.recurring &&
      !current.some(
        (row) =>
          row.accountId === tx.accountId &&
          row.counterpartAccountId === tx.counterpartAccountId &&
          row.categoryId === tx.categoryId &&
          row.amount === tx.amount &&
          row.kind === tx.kind &&
          row.note === tx.note,
      ),
  )
}

/** Copies last month's repeating movements into a month (same day, capped at its last day). */
export async function copyRecurringIntoMonth(year: number, monthIndex: number): Promise<number> {
  const prev = new Date(year, monthIndex - 1, 1)
  const prevRange = monthDateRange(prev.getFullYear(), prev.getMonth())
  const thisRange = monthDateRange(year, monthIndex)
  return lifeRepo().transact(async () => {
    const previous = await listTransactionsInRange(prevRange.start, prevRange.end)
    const current = await listTransactionsInRange(thisRange.start, thisRange.end)
    const lastDay = daysInMonth(year, monthIndex)
    let created = 0
    for (const tx of pendingRecurring(previous, current)) {
      const day = Math.min(Number(tx.date.slice(8, 10)), lastDay)
      await createTransaction({
        date: `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
        amount: tx.amount,
        kind: tx.kind,
        accountId: tx.accountId,
        counterpartAccountId: tx.counterpartAccountId,
        categoryId: tx.categoryId,
        note: tx.note,
        recurring: true,
        // Last month's trip isn't this month's.
        labels: tx.labels?.filter((l) => !isTagMark(l)),
      })
      created += 1
    }
    return created
  })
}

/**
 * Reads a one-line entry ("340 swiggy lunch"): amount, an account or category named by a word, the
 * rest as the note. With no category named it is sorted as a bank payment is (the same place before,
 * then everyday words); last, the spending map's words for a category sharing its first word
 * (Arc's starter "Food & dining").
 */
export function quickEntry(
  text: string,
  accounts: Account[],
  categories: Category[],
  history: Transaction[] = [],
): QuickParse {
  const parsed = parseQuickEntry(text, accounts, categories, [], history)
  if (parsed.categoryId) return parsed
  if (parsed.note) {
    const { sure } = sortPayment(parsed.note, parsed.amount ?? 0, history, categories)
    if (sure) return { ...parsed, categoryId: sure }
  }
  const lower = text.toLowerCase()
  const expense = categories.filter((c) => c.id != null && c.kind !== 'income')
  for (const [word, hit] of Object.entries(EVERYDAY_WORDS)) {
    if (!new RegExp(`(^|[^a-z])${word}([^a-z]|$)`).test(lower)) continue
    // Exact name first, then a name sharing its lead word ("Food" finds "Food & dining").
    const want = hit.category.toLowerCase()
    const lead = (name: string) => name.toLowerCase().split(/[^a-z]+/)[0]
    const category =
      expense.find((c) => c.name.toLowerCase() === want) ??
      expense.find((c) => lead(c.name) === lead(want))
    if (category?.id) return { ...parsed, categoryId: category.id }
  }
  return parsed
}
