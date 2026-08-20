'use server'

import { revalidatePath } from 'next/cache'
import { getPayload } from 'payload'

import { DECISION, type Decision } from '@/lib/introduction'
import { MEMBER_FACING } from '@/lib/introductionFlow'
import { getMember } from '@/lib/session'
import configPromise from '@/payload.config'

/**
 * The member's two writes: raising interest, and answering.
 *
 * ADR-0012 lane 3 — a Server Action calling the local API, with the member's own session
 * already in scope. Both run with `overrideAccess: false` and `user`, so the collection's
 * access rules and hooks are the gate, exactly as they would be over REST. This file
 * decides nothing about who may do what; it decides what the person sees when the answer
 * is no.
 *
 * A Server Action is reachable by a direct POST, not only through our own buttons
 * (node_modules/next/dist/docs/01-app/01-getting-started/07-mutating-data.md). That is why
 * the session is re-read here rather than trusted from a prop, and why every rule that
 * matters lives on the collection rather than in this file.
 */

export type ActionResult = {
  ok: boolean
  /** Shown to the member. Never an internal message, never an id. */
  message: string | null
}

const GENERIC_REFUSAL =
  'Permintaanmu belum bisa diproses. Coba lagi, atau hubungi tim kami bila berulang.'

/**
 * Turn a thrown error into something a member may read.
 *
 * Refusals that a member can trigger by using the site normally carry a tagged, translated
 * message (see `refuse()` in introductionFlow.ts). Everything else is a bug, an attack, or
 * an invariant nobody should be able to reach from a button, so it is logged in full and
 * answered with one sentence that gives nothing away.
 */
function present(error: unknown, context: string, log: (message: string) => void): ActionResult {
  const tagged =
    error && typeof error === 'object' && 'data' in error
      ? ((error as { data?: Record<string, unknown> }).data?.[MEMBER_FACING] as string | undefined)
      : undefined

  const detail = error instanceof Error ? error.message : String(error)
  log(`[INTRO][WARN] ${context} refused: ${detail}`)

  return { ok: false, message: tagged ?? GENERIC_REFUSAL }
}

/** "Ajukan Minat" on a catalogue card. */
export async function raiseInterest(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const member = await getMember()
  if (!member) return { ok: false, message: 'Sesi kamu sudah berakhir. Masuk kembali dulu.' }

  const cardId = Number(formData.get('cardId'))
  if (!Number.isInteger(cardId)) {
    return { ok: false, message: GENERIC_REFUSAL }
  }

  const payload = await getPayload({ config: await configPromise })

  try {
    const introduction = await payload.create({
      collection: 'introductions',
      // The only field a member may send. The collection's hook decides everything else,
      // including which member this is for — so a forged POST cannot act for somebody else.
      data: { candidateCard: cardId } as never,
      overrideAccess: false,
      user: member,
    })

    payload.logger.info(
      `[INTRO] introduction=${introduction.id} raised from the catalogue by member=${member.id}`,
    )

    revalidatePath('/perkenalan')
    revalidatePath('/portal')

    return {
      ok: true,
      message: 'Minatmu tercatat. Tim kami akan meninjau dan menghubungi kedua pihak.',
    }
  } catch (error) {
    return present(error, `raiseInterest member=${member.id} card=${cardId}`, (m) =>
      payload.logger.warn(m),
    )
  }
}

/** "Setuju" / "Tolak" on an introduction the member is a party to. */
export async function recordConsent(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const member = await getMember()
  if (!member) return { ok: false, message: 'Sesi kamu sudah berakhir. Masuk kembali dulu.' }

  const introductionId = Number(formData.get('introductionId'))
  const decision = String(formData.get('decision')) as Decision

  if (!Number.isInteger(introductionId)) return { ok: false, message: GENERIC_REFUSAL }
  if (decision !== DECISION.agreed && decision !== DECISION.declined) {
    return { ok: false, message: GENERIC_REFUSAL }
  }

  const payload = await getPayload({ config: await configPromise })

  /*
   * Which consent group is theirs is decided by the collection, from the session — not sent
   * from the browser. The row is read first only to name the field; if the member is not a
   * party, the read returns nothing and the update would be refused anyway.
   */
  try {
    const existing = await payload.findByID({
      collection: 'introductions',
      id: introductionId,
      depth: 0,
      overrideAccess: false,
      user: member,
    })

    const side = existing.member === member.id ? 'memberConsent' : 'candidateConsent'

    await payload.update({
      collection: 'introductions',
      id: introductionId,
      data: { [side]: { decision } } as never,
      overrideAccess: false,
      user: member,
    })

    revalidatePath('/perkenalan')
    revalidatePath('/portal')

    return {
      ok: true,
      message:
        decision === DECISION.agreed
          ? 'Persetujuanmu tercatat. Kontak baru ditukar setelah pihak lain juga setuju.'
          : 'Jawabanmu tercatat. Perkenalan ini dihentikan.',
    }
  } catch (error) {
    return present(
      error,
      `recordConsent member=${member.id} introduction=${introductionId} decision=${decision}`,
      (m) => payload.logger.warn(m),
    )
  }
}
