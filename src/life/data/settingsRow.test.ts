import { describe, expect, it } from 'vitest'
import { canonicalSettingsId, mergeSettingsRows } from './settingsRow'

describe('settings row', () => {
  it('uses a fixed id per prefix', () => {
    expect(canonicalSettingsId('set')).toBe('setmain')
    expect(canonicalSettingsId('')).toBeUndefined()
  })

  it("keeps the canonical row's values and fills gaps from duplicates", () => {
    const merged = mergeSettingsRows(
      [
        {
          id: 'setabc',
          currency: 'INR',
          hasSeededDemoData: true,
          creed: 'Do the work.',
          reviewStartHour: 21,
        },
        { id: 'setmain', currency: 'INR', hasSeededDemoData: false, reviewStartHour: 19 },
      ],
      'setmain',
    )
    expect(merged.id).toBe('setmain')
    expect(merged.reviewStartHour).toBe(19)
    expect(merged.hasSeededDemoData).toBe(false)
    expect(merged.creed).toBe('Do the work.')
  })

  it('drops sync ownership fields and fills defaults', () => {
    const merged = mergeSettingsRows(
      [
        {
          id: 'setx',
          currency: 'INR',
          hasSeededDemoData: false,
          owner: 'a@b.c',
          realmId: 'rlm',
        } as never,
      ],
      'setmain',
    ) as unknown as Record<string, unknown>
    expect(merged.owner).toBeUndefined()
    expect(merged.realmId).toBeUndefined()
    expect(merged.eveningReminderHour).toBe(20)
  })
})
