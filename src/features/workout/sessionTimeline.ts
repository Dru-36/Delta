/**
 * The workout timeline: exercises in blocks (a superset is one block), each done, current or next,
 * and which block is open. `view` reads an item's id, superset and sets. Pure, so it is tested
 * without a database.
 */

export interface TimelineItem {
  id: string
  superset_group: string | number | null
  sets: { completed_at: string | null }[]
}

export type BlockState = 'done' | 'current' | 'next'

export interface TimelineBlock<T> {
  /** The first item's id. */
  id: string
  items: T[]
  state: BlockState
  open: boolean
}

/** Every set ticked (and at least one set). */
export const isFinished = (it: TimelineItem) =>
  it.sets.length > 0 && it.sets.every((s) => s.completed_at)

/** Consecutive exercises of one superset make one block; every other exercise is its own. */
function blocksOf<T>(items: T[], view: (t: T) => TimelineItem): T[][] {
  const out: T[][] = []
  for (const it of items) {
    const prev = out.at(-1)
    const group = view(it).superset_group
    if (prev && group !== null && view(prev[0]!).superset_group === group) prev.push(it)
    else out.push([it])
  }
  return out
}

/**
 * The open block is the one holding `openId` (the exercise the user last tapped or ticked), else
 * the first block with an unticked set. Before it, blocks read as done when all their sets are
 * ticked; the current block is the first unfinished one.
 */
export function timeline<T>(
  items: T[],
  openId: string | null,
  view: (t: T) => TimelineItem,
): TimelineBlock<T>[] {
  const blocks = blocksOf(items, view)
  const finished = blocks.map((b) => b.every((it) => isFinished(view(it))))
  const current = finished.indexOf(false)
  const pinned =
    openId === null ? -1 : blocks.findIndex((b) => b.some((it) => view(it).id === openId))
  const open = pinned >= 0 ? pinned : current
  return blocks.map((b, i) => ({
    id: view(b[0]!).id,
    items: b,
    state: finished[i] ? 'done' : i === current ? 'current' : 'next',
    open: i === open,
  }))
}
