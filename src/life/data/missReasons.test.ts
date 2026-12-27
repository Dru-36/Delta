import { describe, expect, it } from 'vitest'
import {
  MISS_CAUSES,
  MISS_DETAILS,
  MISS_DETAIL_LABEL,
  MISS_DETAIL_CAUSE,
  HABIT_REASON_SETS,
  HABIT_MISS_DETAILS,
  detailsFor,
  causeOfMiss,
  isExactMiss,
  missBreakdown,
  missLabel,
  topMissLabel,
  usualReason,
} from './missReasons'

describe('miss reasons', () => {
  it("has 20 shared exact reasons plus each habit set's own, each under one cause", () => {
    const shared = MISS_CAUSES.flatMap((cause) => MISS_DETAILS[cause])
    expect(shared).toHaveLength(20)
    expect(new Set(shared).size).toBe(20)
    const own = HABIT_REASON_SETS.flatMap((set) => HABIT_MISS_DETAILS[set].map((d) => d.detail))
    const all = new Set([...shared, ...own])
    expect(Object.keys(MISS_DETAIL_LABEL).sort()).toEqual([...all].sort())
    for (const detail of all) expect(MISS_CAUSES).toContain(MISS_DETAIL_CAUSE[detail])
  })

  it("offers a habit's own reasons first, then the shared ones", () => {
    const diet = detailsFor('trade_off', 'diet')
    expect(diet[0]).toEqual({ detail: 'diet_out', own: true })
    expect(diet.filter((d) => !d.own).map((d) => d.detail)).toEqual(MISS_DETAILS.trade_off)
    expect(detailsFor('time').every((d) => !d.own)).toBe(true)
    expect(isExactMiss({ reason: 'drive', detail: 'vice_urge' })).toBe(true)
    expect(isExactMiss({ reason: 'energy', detail: 'vice_urge' })).toBe(false)
  })

  it('only counts a detail that belongs to its cause as exact', () => {
    expect(isExactMiss({ reason: 'time', detail: 'work_ran_late' })).toBe(true)
    expect(isExactMiss({ reason: 'energy', detail: 'work_ran_late' })).toBe(false)
    expect(isExactMiss({ reason: 'time' })).toBe(false)
    expect(isExactMiss({ reason: 'low_energy' })).toBe(false)
  })

  it('maps older reasons to a cause without changing them', () => {
    expect(causeOfMiss({ reason: 'low_energy' })).toBe('energy')
    expect(causeOfMiss({ reason: 'chose_not_to' })).toBe('drive')
    expect(causeOfMiss({ reason: 'blocked' })).toBe('setup')
    expect(causeOfMiss({ reason: 'nonsense' })).toBeNull()
    expect(missLabel({ reason: 'chose_not_to' })).toBe('Chose not to (older)')
    expect(missLabel({ reason: 'trade_off', detail: 'friends_family' })).toBe(
      'Trade-off · Friends or family',
    )
  })

  it('breaks misses down by cause, keeping older ones apart', () => {
    const b = missBreakdown([
      { reason: 'time', detail: 'work_ran_late' },
      { reason: 'time', detail: 'work_ran_late' },
      { reason: 'time', detail: 'too_much_on' },
      { reason: 'energy', detail: 'slept_badly' },
      { reason: 'low_energy' },
      { reason: 'low_energy' },
      { reason: 'chose_not_to' },
    ])
    expect(b.total).toBe(7)
    expect(b.exact).toBe(4)
    expect(b.older).toBe(3)
    expect(b.causes.map((c) => [c.cause, c.count, c.exact])).toEqual([
      ['time', 3, 3],
      ['energy', 3, 1],
      ['drive', 1, 0],
    ])
    expect(b.causes[0]!.details).toEqual([
      { detail: 'work_ran_late', count: 2 },
      { detail: 'too_much_on', count: 1 },
    ])
    expect(b.causes[1]!.older).toEqual([{ reason: 'low_energy', count: 2 }])
    expect(b.topDetails[0]).toEqual({ detail: 'work_ran_late', count: 2, cause: 'time' })
  })

  it('finds the usual reason only after enough exact misses', () => {
    expect(usualReason([{ reason: 'time', detail: 'work_ran_late' }])).toBeNull()
    expect(usualReason([{ reason: 'low_energy' }, { reason: 'low_energy' }])).toBeNull()
    expect(
      usualReason([
        { reason: 'time', detail: 'work_ran_late' },
        { reason: 'drive', detail: 'put_off' },
      ]),
    ).toEqual({ cause: 'drive', detail: 'put_off' })
    expect(
      usualReason([
        { reason: 'time', detail: 'work_ran_late' },
        { reason: 'time', detail: 'work_ran_late' },
        { reason: 'drive', detail: 'put_off' },
      ]),
    ).toEqual({ cause: 'time', detail: 'work_ran_late' })
  })

  it('names the top reason for the verdict', () => {
    expect(topMissLabel([])).toBeNull()
    expect(
      topMissLabel([
        { reason: 'time', detail: 'work_ran_late' },
        { reason: 'energy', detail: 'tired' },
        { reason: 'time', detail: 'work_ran_late' },
      ]),
    ).toBe('Time · work ran late')
    expect(topMissLabel([{ reason: 'low_energy' }])).toBe('low energy (older)')
  })
})

describe('missLabel for newer misses', () => {
  it('names bucket and not-said misses', () => {
    expect(missLabel({ reason: 'unsaid' })).toBe('Not said')
    expect(missLabel({ reason: 'body', detail: 'slept_badly' })).toBe('Slept badly')
  })
})
