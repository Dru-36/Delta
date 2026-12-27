/**
 * Written non-negotiables on the timeline
 * ---------------------------------------
 * A written line gets a time by adding a block with the same name (the
 * timeline's Anytime chips do this). The block is then drawn as the
 * non-negotiable it holds; the verdict still counts the written line itself.
 */

import type { DayBlock } from '../../data/dayPlan'
import type { NonNegotiable } from '../../data/dayRules'

const key = (text: string) => text.trim().toLowerCase()

/** The written line a placeholder block stands for, if any. */
export function writtenFor(
  block: Pick<DayBlock, 'title' | 'habitId'>,
  written: NonNegotiable[],
): NonNegotiable | undefined {
  if (block.habitId || !key(block.title)) return undefined
  return written.find((item) => key(item.text) === key(block.title))
}

/** Written lines with text and no block yet: the timeline's Anytime chips. */
export function unplacedWritten(
  written: NonNegotiable[],
  blocks: Pick<DayBlock, 'title' | 'habitId'>[],
): NonNegotiable[] {
  return written.filter(
    (item) => key(item.text) && !blocks.some((block) => writtenFor(block, [item])),
  )
}
