import { headers as nextHeaders } from 'next/headers'
import { getPayload } from 'payload'

import config from '@/payload.config'
import type { Member } from '@/payload-types'

/**
 * Reading the signed-in member on the server.
 *
 * This is lane 1 of ADR-0012: pages read through Payload's local API in-process, never by
 * calling an HTTP endpoint of our own. `payload.auth` verifies the cookie Payload itself
 * set at login, so there is one session mechanism rather than two that can disagree.
 *
 * The returned member is meant to be passed into queries as `user` alongside
 * `overrideAccess: false`, so collection and field rules decide what comes back instead of
 * each page re-implementing them.
 */

/** Browsers need the deploy's path prefix; server-side calls do not. Never hardcode it. */
export const apiBase = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/api`

/**
 * The signed-in member, or null.
 *
 * Returns null for a signed-in STAFF user as well. Staff have the admin panel; letting a
 * staff session render the member portal would mean every portal query silently ran with
 * staff permissions, which is the opposite of what those pages are meant to prove.
 */
export async function getMember(): Promise<Member | null> {
  const payload = await getPayload({ config: await config })
  const { user } = await payload.auth({ headers: await nextHeaders() })

  if (!user || user.collection !== 'members') return null

  // A suspended or closed account keeps a valid cookie until it expires. Access is a
  // property of the account's current state, not of when the cookie was issued.
  if (user.accountStatus !== 'active') {
    payload.logger.warn(
      `[SESSION][WARN] Refused member session code=${user.code} status=${user.accountStatus}`,
    )
    return null
  }

  return user
}
