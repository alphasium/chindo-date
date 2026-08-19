import type { Access, FieldAccess } from 'payload'

/**
 * Shared Payload access rules.
 *
 * TWO AUTH COLLECTIONS, SO "LOGGED IN" IS NO LONGER A USEFUL QUESTION.
 *
 * Staff live in `users`; members live in `members` (ADR-0010). Both put a user on
 * `req.user`, so the Phase 1 rule `Boolean(req.user)` would now hand a signed-in member
 * create and delete rights over the CMS content collections. Every rule below therefore
 * asks WHICH collection the user came from, never merely whether one exists.
 *
 * `req.user.collection` is server-only, which is exactly where access control runs
 * (payload/dist/auth/types.d.ts).
 */

/** Collection slugs, so a typo cannot silently turn a check into `undefined === undefined`. */
const STAFF_COLLECTION = 'users'
const MEMBER_COLLECTION = 'members'

export type StaffRole = 'admin' | 'matchmaker'

type RequestUser = {
  collection?: string
  id?: number | string
  roles?: StaffRole[] | null
} | null

/** True only for the internal team. A member is never staff. */
export function isStaff(user: RequestUser): boolean {
  return user?.collection === STAFF_COLLECTION
}

/** True only for a member account. */
export function isMember(user: RequestUser): boolean {
  return user?.collection === MEMBER_COLLECTION
}

/**
 * Staff carrying one of the given roles.
 *
 * A staff user with no roles at all passes nothing. That is deliberate: an empty role list
 * is a half-created account, and treating it as "probably an admin" is how a support user
 * ends up able to delete the catalogue.
 */
export function hasRole(user: RequestUser, ...roles: StaffRole[]): boolean {
  if (!isStaff(user)) return false
  const held = user?.roles
  return Array.isArray(held) && held.some((role) => roles.includes(role))
}

/** Anyone may read. Use only for content intended to be public. */
export const anyone: Access = () => true

/** Any signed-in staff user, whatever their role. Replaces Phase 1's `authenticated`. */
export const staff: Access = ({ req }) => isStaff(req.user as RequestUser)

/** Admins only. For settings whose change affects everyone. */
export const adminOnly: Access = ({ req }) => hasRole(req.user as RequestUser, 'admin')

/** Admins and matchmakers — the people who run introductions. */
export const matchmakingStaff: Access = ({ req }) =>
  hasRole(req.user as RequestUser, 'admin', 'matchmaker')

/**
 * Public reads are limited to published documents; staff see drafts too.
 *
 * Without this, an unpublished legal page or an unapproved testimonial would be readable
 * over the public REST/GraphQL API even though it is not linked from a page.
 */
export const publishedOrStaff: Access = ({ req }) => {
  if (isStaff(req.user as RequestUser)) return true
  return { published: { equals: true } }
}

/**
 * A member may read their own record; staff may read any. Nobody else reads anything.
 *
 * Returning a `where` rather than `true` matters: it constrains list queries as well as
 * single-document reads, so a member asking for "all members" receives exactly one.
 */
export const selfOrStaff: Access = ({ req }) => {
  const user = req.user as RequestUser
  if (isStaff(user)) return true
  if (isMember(user) && user?.id != null) return { id: { equals: user.id } }
  return false
}

/**
 * A member may read rows that belong to them; staff may read any. Nobody else reads anything.
 *
 * The member-record equivalent of `selfOrStaff`, for collections that point AT a member
 * rather than being one — `memberships` and `entitlement-events`. Same reason for returning
 * a `where` rather than `true`: it constrains list queries, so a member asking for "all
 * memberships" receives only their own.
 */
export const memberScopedOrStaff: Access = ({ req }) => {
  const user = req.user as RequestUser
  if (isStaff(user)) return true
  if (isMember(user) && user?.id != null) return { member: { equals: user.id } }
  return false
}

/**
 * Nobody, ever — not a member, not a matchmaker, not an admin.
 *
 * For append-only collections. "Admins only" would not be append-only; it would be a log
 * whose custodian can edit it, which is worth nothing in the dispute it exists for
 * (ADR-0013). Corrections are made by writing a compensating event.
 */
export const never: Access = () => false

/** Field-level equivalent of `staff`, for fields a member must not see on their own record. */
export const staffFieldOnly: FieldAccess = ({ req }) => isStaff(req.user as RequestUser)
