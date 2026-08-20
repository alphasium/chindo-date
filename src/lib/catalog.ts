/**
 * The vocabulary of the catalogue, in one place (ADR-0014).
 *
 * The collection, the site-settings global, the sync routine, the pages and the tests all
 * have to mean the same strings by these names. A typo in any one of them would otherwise
 * turn a privacy rule into a comparison that is quietly always false.
 */

/**
 * What an anonymous visitor sees of the catalogue.
 *
 * Which of the three is right is the client's decision and has not been made — it is
 * question 3 of the Stage 4 list in the phase 2 plan. Making it a setting means the answer
 * is a toggle rather than a rebuild.
 */
export const CATALOG_VISIBILITY = {
  /** Demo cards are shown publicly, as the Phase 1 landing page does today. */
  publicDemo: 'public-demo',
  /** No cards, only a count. The page says how many members there are and stops. */
  teaser: 'teaser',
  /** Nothing at all until someone signs in. */
  membersOnly: 'members-only',
} as const

export type CatalogVisibility = (typeof CATALOG_VISIBILITY)[keyof typeof CATALOG_VISIBILITY]

/**
 * The default, and it must stay `public-demo`.
 *
 * The GitHub Pages export has no server and therefore no login (ADR-0008,
 * scripts/build-static.sh stashes the whole `(member)` route group). Any other default
 * would empty the catalogue section of the deployed proof-of-concept.
 */
export const DEFAULT_CATALOG_VISIBILITY: CatalogVisibility = CATALOG_VISIBILITY.publicDemo

/**
 * Whether a card is on show.
 *
 * `tayang` is never reachable by hand for a member's card — `syncCatalogCard()` is the only
 * writer, and it checks consent, account status, verification and an active membership
 * first. `ditarik` is a tombstone: the row stays so its code cannot be reused, and every
 * personal field on it has been cleared.
 */
export const PUBLICATION = {
  draft: 'draf',
  live: 'tayang',
  withdrawn: 'ditarik',
} as const

export type Publication = (typeof PUBLICATION)[keyof typeof PUBLICATION]

/**
 * The fields a card copies from the member it describes.
 *
 * Named once because two places must agree about them: the sync routine writes exactly
 * these, and withdrawal clears exactly these. A field that appears in one list and not the
 * other is either a card that never updates or personal data left behind after somebody
 * asked to be removed.
 */
export const SNAPSHOT_FIELDS = [
  'honorific',
  'birthDate',
  'city',
  'profession',
  'relationshipGoal',
  'verified',
  'visibleUntil',
] as const

/**
 * Set on `req.context` by the sync routine.
 *
 * The collection refuses hand edits to a member card's snapshot fields — they belong to the
 * member record — and this flag is how the one legitimate writer is let through.
 */
export const CATALOG_SYNC_CONTEXT = 'catalogSync'
