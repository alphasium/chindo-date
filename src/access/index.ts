import type { Access } from 'payload'

/**
 * Shared access rules.
 *
 * Phase 1 has exactly two audiences: anonymous public readers, and admin users
 * (Payload's `users` collection). There is no member auth yet — that arrives in
 * Phase 2, at which point these become role-aware rather than boolean.
 */

/** Anyone may read. Use only for content intended to be public. */
export const anyone: Access = () => true

/** Only signed-in admin users. Payload denies by default when this returns false. */
export const authenticated: Access = ({ req }) => Boolean(req.user)

/**
 * Public reads are limited to published documents; admins see drafts too.
 *
 * Without this, an unpublished legal page or an unapproved testimonial would be
 * readable over the public REST/GraphQL API even though it is not linked from a page.
 */
export const publishedOrAuthenticated: Access = ({ req }) => {
  if (req.user) return true
  return { published: { equals: true } }
}
