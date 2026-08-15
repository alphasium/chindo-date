/**
 * Rupiah formatting.
 *
 * Prices are stored as whole rupiah integers. IDR has no circulating subunit, and
 * every price in the mockups is a whole number of thousands, so there is nothing to
 * gain from minor units and a real risk of a 100x error if the two conventions mix.
 *
 * The mockups use two formats interchangeably:
 *   full  — "Rp498.000"  (reference/chindo-date-visual.html)
 *   short — "Rp498rb"    (reference/Chindo_Date_Prototype.html)
 * Both are provided; the site standardises on `full` for clarity about actual cost.
 */

const RUPIAH_PER_RIBU = 1_000

const idNumber = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 })

/** "Rp498.000" */
export function formatRupiah(amount: number): string {
  return `Rp${idNumber.format(Math.round(amount))}`
}

/**
 * "Rp498rb" — the colloquial short form. Falls back to the full format when the
 * amount is not a clean multiple of 1.000, since "Rp498,5rb" reads worse than the
 * full number.
 */
export function formatRupiahShort(amount: number): string {
  const rounded = Math.round(amount)
  if (rounded % RUPIAH_PER_RIBU !== 0) return formatRupiah(rounded)
  return `Rp${idNumber.format(rounded / RUPIAH_PER_RIBU)}rb`
}

/**
 * Effective monthly cost, e.g. "≈Rp83rb/bln" for 6 months at Rp498.000.
 *
 * Derived rather than stored: the mockups show this alongside the headline price,
 * and storing it separately guarantees the two drift apart the first time a price
 * is edited in the admin panel.
 *
 * Rounds DOWN to the nearest thousand, which reproduces the mockup's own figures
 * (Rp278.000/3 shown as "≈Rp92rb", Rp798.000/12 as "≈Rp66rb"). Rounding to nearest
 * would print 93 and 67, disagreeing with the published figures — and under an "≈"
 * the monthly cost should never be overstated.
 */
export function formatPerMonth(totalAmount: number, durationMonths: number): string | null {
  if (!Number.isFinite(durationMonths) || durationMonths <= 1) return null
  const perMonth = totalAmount / durationMonths
  return `≈${formatRupiahShort(Math.floor(perMonth / RUPIAH_PER_RIBU) * RUPIAH_PER_RIBU)}/bln`
}
