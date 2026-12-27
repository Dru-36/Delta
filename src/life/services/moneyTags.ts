/**
 * Tag services (rules in features/finance/tags.ts). Tags live in settings; renaming or deleting one
 * also rewrites the marks on entries that carry it by hand, in the same transaction.
 */
import { normalizeLabel } from '../features/finance/labels'
import {
  findTag,
  labelsWithTag,
  relabelTag,
  tagProblem,
  untaggedCategories,
} from '../features/finance/tags'
import type { MoneyTag } from '../features/finance/types'
import { allCategories, getTransaction } from './moneyData'
import { ensureSettings, updateSettings } from './settings'
import { isLive, lifeDb, lifeRepo } from './store'

export interface TagInput {
  name: string
  from?: string
  to?: string
}

const clean = (input: TagInput): TagInput => ({
  name: normalizeLabel(input.name),
  ...(input.from ? { from: input.from } : {}),
  ...(input.to ? { to: input.to } : {}),
})

export async function createTag(input: TagInput): Promise<MoneyTag> {
  return lifeRepo().transact(async () => {
    const tags = (await ensureSettings()).moneyTags ?? []
    const problem = tagProblem(input, tags, await allCategories())
    if (problem) throw new Error(problem)
    const tag: MoneyTag = { ...clean(input), createdAt: new Date().toISOString() }
    await updateSettings({ moneyTags: [...tags, tag] })
    return tag
  })
}

/** Rewrites the marks of a tag on every live entry; returns the entries as they were. */
async function rewrite(name: string, next: string | null) {
  const before: { id: string; labels: string[] }[] = []
  for (const row of (await lifeDb().money_transaction.toArray()).filter(isLive)) {
    if (!row.labels) continue
    const labels = relabelTag(row.labels, name, next)
    if (labels.length === row.labels.length && labels.every((l, i) => l === row.labels![i]))
      continue
    before.push({ id: row.id, labels: row.labels })
    await lifeRepo().update('money_transaction', row.id, { labels: labels.length ? labels : null })
  }
  return before
}

/** Changes a tag's name or dates. */
export async function updateTag(was: string, input: TagInput): Promise<void> {
  await lifeRepo().transact(async () => {
    const tags = (await ensureSettings()).moneyTags ?? []
    const old = findTag(tags, was)
    if (!old) throw new Error('That tag is gone.')
    const problem = tagProblem(input, tags, await allCategories(), was)
    if (problem) throw new Error(problem)
    const next = clean(input)
    await updateSettings({
      moneyTags: tags.map((t) => (t === old ? { ...next, createdAt: old.createdAt } : t)),
    })
    if (old.name !== next.name) await rewrite(old.name, next.name)
  })
}

/** Deletes a tag. The payments stay. Resolves with a function that puts the tag back. */
export async function deleteTag(name: string): Promise<() => Promise<void>> {
  return lifeRepo().transact(async () => {
    const tags = (await ensureSettings()).moneyTags ?? []
    const old = findTag(tags, name)
    if (!old) throw new Error('That tag is gone.')
    await updateSettings({ moneyTags: tags.filter((t) => t !== old) })
    const before = await rewrite(old.name, null)
    return () =>
      lifeRepo().transact(async () => {
        const now = (await ensureSettings()).moneyTags ?? []
        if (findTag(now, old.name)) return
        await updateSettings({ moneyTags: [...now, old] })
        for (const { id, labels } of before) {
          const tx = await getTransaction(id)
          if (!tx) continue
          const marks = labels.filter((l) => relabelTag([l], old.name, null).length === 0)
          await lifeRepo().update('money_transaction', id, {
            labels: [...(tx.labels ?? []), ...marks],
          })
        }
      })
  })
}

/** Puts a tag on a payment, or takes it off. */
export async function setTag(id: string, name: string, on: boolean): Promise<void> {
  await lifeRepo().transact(async () => {
    const tx = await getTransaction(id)
    if (!tx) throw new Error('That entry is gone.')
    const tag = findTag((await ensureSettings()).moneyTags, name)
    if (!tag) throw new Error('That tag is gone.')
    const labels = labelsWithTag(tx, tag, on, untaggedCategories(await allCategories()))
    await lifeRepo().update('money_transaction', id, { labels: labels.length ? labels : null })
  })
}
