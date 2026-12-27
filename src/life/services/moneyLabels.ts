/**
 * Label and loan services. The label registry lives in settings (moneyLabels, each entry optionally
 * scoped to a category); rename and delete also rewrite the entries carrying the label, in the same
 * transaction. With a categoryId only entries of that category are touched; without one, every
 * entry. Loans ("₹X left as of a date", paid down by later expenses in their category) live in
 * settings.loans. As Arc's labelService.ts and loans.ts.
 */
import {
  labelKey,
  mergeLabels,
  normalizeLabel,
  registryWith,
  registryWithRetired,
} from '../features/finance/labels'
import type { LoanInput } from '../features/finance/loans'
import type { CategoryGroup } from '../features/finance/types'
import { ensureSettings, updateSettings } from './settings'
import { isLive, lifeDb, lifeRepo } from './store'

/** Adds a label to a category (null = no category). */
export async function createLabel(
  name: string,
  categoryId?: string | null,
  group?: CategoryGroup,
): Promise<void> {
  const clean = normalizeLabel(name)
  if (!clean) throw new Error('A label needs a name.')
  const settings = await ensureSettings()
  await updateSettings({
    moneyLabels: registryWith(settings.moneyLabels, clean, group, categoryId),
  })
}

/** Changes a label's group (or removes it) on every registry entry of that name; adds one if none. */
export async function setLabelGroup(name: string, group?: CategoryGroup): Promise<void> {
  const key = labelKey(name)
  const registry = (await ensureSettings()).moneyLabels ?? []
  if (!registry.some((entry) => labelKey(entry.name) === key)) return createLabel(name, null, group)
  await updateSettings({
    moneyLabels: registry.map((entry) => {
      if (labelKey(entry.name) !== key) return entry
      const { group: _old, ...rest } = entry
      return group ? { ...rest, group } : rest
    }),
  })
}

type Scope = string | null | undefined

/** Rewrites the labels of every live entry in scope that carries `oldKey`. */
async function rewriteEntries(
  oldKey: string,
  scope: Scope,
  change: (labels: string[]) => string[],
): Promise<void> {
  const inScope = (cat: string | null) => scope === undefined || cat === scope
  const rows = (await lifeDb().money_transaction.toArray()).filter(isLive)
  for (const tx of rows) {
    if (!tx.labels || !inScope(tx.category_id)) continue
    if (!tx.labels.some((label) => labelKey(label) === oldKey)) continue
    const next = change(tx.labels)
    await lifeRepo().update('money_transaction', tx.id, { labels: next.length ? next : null })
  }
}

/** renameLabel(categoryId, old, new) for one category, or renameLabel(old, new) for all. */
export async function renameLabel(
  categoryId: string | null,
  oldName: string,
  newName: string,
): Promise<void>
export async function renameLabel(oldName: string, newName: string): Promise<void>
export async function renameLabel(a: Scope, b: string, c?: string): Promise<void> {
  const scoped = c !== undefined
  const categoryId = scoped ? (a ?? null) : undefined
  const oldName = scoped ? b : (a as string)
  const next = normalizeLabel(scoped ? c : b)
  if (!next) throw new Error('A label needs a name.')
  const oldKey = labelKey(oldName)
  const inScope = (cat: string | null | undefined) =>
    categoryId === undefined || (cat ?? null) === categoryId
  await lifeRepo().transact(async () => {
    const registry = (await ensureSettings()).moneyLabels ?? []
    const hit = registry.find((e) => labelKey(e.name) === oldKey && inScope(e.categoryId))
    const kept = registry.filter((e) => !(labelKey(e.name) === oldKey && inScope(e.categoryId)))
    await updateSettings({
      moneyLabels: registryWith(kept, next, hit?.group, hit ? hit.categoryId : categoryId),
    })
    await rewriteEntries(oldKey, categoryId, (labels) =>
      mergeLabels(labels.map((label) => (labelKey(label) === oldKey ? next : label))),
    )
  })
}

/** deleteLabel(categoryId, name) for one category, or deleteLabel(name) for all. */
export async function deleteLabel(categoryId: string | null, name: string): Promise<void>
export async function deleteLabel(name: string): Promise<void>
export async function deleteLabel(a: Scope, b?: string): Promise<void> {
  const scoped = b !== undefined
  const categoryId = scoped ? (a ?? null) : undefined
  const key = labelKey(scoped ? b : (a as string))
  const inScope = (cat: string | null | undefined) =>
    categoryId === undefined || (cat ?? null) === categoryId
  await lifeRepo().transact(async () => {
    const registry = (await ensureSettings()).moneyLabels ?? []
    await updateSettings({
      moneyLabels: registry.filter((e) => !(labelKey(e.name) === key && inScope(e.categoryId))),
    })
    await rewriteEntries(key, categoryId, (labels) =>
      labels.filter((label) => labelKey(label) !== key),
    )
  })
}

/** Retires a category label (kept on old entries, no longer offered) or brings it back. */
export async function setLabelRetired(
  categoryId: string,
  name: string,
  retired: boolean,
): Promise<void> {
  const settings = await ensureSettings()
  await updateSettings({
    moneyLabels: registryWithRetired(settings.moneyLabels, categoryId, name, retired),
  })
}

/* ---------- Loans ---------- */

function loanProblem(input: Partial<LoanInput>): string | null {
  if (input.name !== undefined && !input.name.trim()) return 'A loan needs a name.'
  if (input.leftPaise !== undefined && (!Number.isInteger(input.leftPaise) || input.leftPaise < 0))
    return 'Enter what is left in rupees.'
  if (input.categoryId !== undefined && !input.categoryId)
    return 'Pick the category its EMIs are logged in.'
  return null
}

export async function addLoan(input: LoanInput): Promise<string> {
  const issue = loanProblem(input)
  if (issue) throw new Error(issue)
  const id = `loan_${crypto.randomUUID()}`
  await lifeRepo().transact(async () => {
    const settings = await ensureSettings()
    await updateSettings({
      loans: [...(settings.loans ?? []), { ...input, name: input.name.trim(), id }],
    })
  })
  return id
}

export async function updateLoan(id: string, input: Partial<LoanInput>): Promise<void> {
  const issue = loanProblem(input)
  if (issue) throw new Error(issue)
  await lifeRepo().transact(async () => {
    const settings = await ensureSettings()
    await updateSettings({
      loans: (settings.loans ?? []).map((loan) =>
        loan.id === id ? { ...loan, ...input, id } : loan,
      ),
    })
  })
}

export async function removeLoan(id: string): Promise<void> {
  await lifeRepo().transact(async () => {
    const settings = await ensureSettings()
    await updateSettings({ loans: (settings.loans ?? []).filter((loan) => loan.id !== id) })
  })
}
