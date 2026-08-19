/**
 * Values derived from a member record, never stored on it.
 *
 * Age is the whole reason this file exists: it is shown on the portal and on every
 * catalogue card, and storing it would make every member's age wrong the day after their
 * birthday. Same rule as `formatPerMonth()` in money.ts — derive on read, and there is no
 * scheduled job that can silently stop running.
 */

/**
 * Whole years elapsed, in the viewer's timezone.
 *
 * Returns null for a missing or unparseable date rather than a misleading 0 — a member
 * with no birthday recorded has an unknown age, not an age of zero.
 */
export function ageFrom(birthDate: string | Date | null | undefined, now: Date = new Date()): number | null {
  if (!birthDate) return null

  const born = birthDate instanceof Date ? birthDate : new Date(birthDate)
  if (Number.isNaN(born.getTime())) return null

  let age = now.getFullYear() - born.getFullYear()

  // Subtract a year when the birthday has not come round yet this year. Comparing month
  // and day separately avoids the leap-day edge case that date arithmetic introduces.
  const monthDiff = now.getMonth() - born.getMonth()
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < born.getDate())) age -= 1

  return age >= 0 ? age : null
}

/** `Ci Amelia W.` — how a member is addressed anywhere their real name is not shown. */
export function memberLabel(honorific: string | null | undefined, displayName: string): string {
  return honorific ? `${honorific} ${displayName}` : displayName
}
