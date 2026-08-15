import { describe, expect, it } from 'vitest'

import { formatPerMonth, formatRupiah, formatRupiahShort } from '@/lib/money'

/**
 * These assert against the exact strings printed in the client mockups
 * (reference/Chindo_Date_Prototype.html #paket). The mockups are the contract for
 * what the client expects to see, so a formatting change that silently disagrees
 * with their own published prices is a real defect, not a cosmetic one.
 */

describe('formatRupiah', () => {
  it('uses Indonesian thousands separators', () => {
    // Would catch a locale regression to "Rp498,000" (US grouping).
    expect(formatRupiah(498_000)).toBe('Rp498.000')
    expect(formatRupiah(1_148_000)).toBe('Rp1.148.000')
    expect(formatRupiah(98_000)).toBe('Rp98.000')
  })

  it('handles zero', () => {
    expect(formatRupiah(0)).toBe('Rp0')
  })
})

describe('formatRupiahShort', () => {
  it('abbreviates clean thousands', () => {
    expect(formatRupiahShort(498_000)).toBe('Rp498rb')
    expect(formatRupiahShort(1_148_000)).toBe('Rp1.148rb')
  })

  it('falls back to the full format when not a clean multiple of 1.000', () => {
    // "Rp92,6rb" would be worse than the full number; assert we do not emit it.
    expect(formatRupiahShort(92_667)).toBe('Rp92.667')
  })
})

describe('formatPerMonth', () => {
  it('matches the per-month figures printed in the mockup', () => {
    // Regression guard for a real bug: rounding to nearest produced Rp93rb and
    // Rp67rb, disagreeing with the published "≈Rp92rb" and "≈Rp66rb".
    expect(formatPerMonth(278_000, 3)).toBe('≈Rp92rb/bln') // 92.667 -> floor 92
    expect(formatPerMonth(498_000, 6)).toBe('≈Rp83rb/bln') // exact
    expect(formatPerMonth(798_000, 12)).toBe('≈Rp66rb/bln') // 66.5 -> floor 66
  })

  it('never overstates the monthly cost', () => {
    // Under an "≈" the figure must not exceed the true per-month amount, or the
    // page advertises a higher price than the customer actually pays.
    for (const [total, months] of [
      [278_000, 3],
      [498_000, 6],
      [798_000, 12],
      [149_999, 7],
    ] as const) {
      const label = formatPerMonth(total, months)
      expect(label).not.toBeNull()
      const shown = Number(label!.replace(/[^0-9]/g, '')) * 1000
      expect(shown).toBeLessThanOrEqual(total / months)
    }
  })

  it('returns null for single-month and invalid durations', () => {
    // A "per month" line on a 1-month package is noise, not information.
    expect(formatPerMonth(98_000, 1)).toBeNull()
    expect(formatPerMonth(98_000, 0)).toBeNull()
    expect(formatPerMonth(98_000, Number.NaN)).toBeNull()
  })
})
