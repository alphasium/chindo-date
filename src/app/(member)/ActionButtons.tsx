'use client'

import { useActionState } from 'react'

import { DECISION } from '@/lib/introduction'
import { raiseInterest, recordConsent, type ActionResult } from './actions'

/**
 * The member's two buttons, both talking to Server Actions.
 *
 * `useActionState` gives the pending flag and the returned message in one place, so the
 * button can disable itself while the request is in flight — the thing that stops a member
 * raising the same interest three times because nothing appeared to happen.
 *
 * The button styles repeat `Button.tsx`'s classes rather than importing it, because that
 * component renders links and these are form submits. Extracting a shared shell for two
 * call sites would be the wrong trade; if a third appears, extract then.
 */

const IDLE: ActionResult = { ok: false, message: null }

const BASE =
  'inline-flex items-center justify-center rounded-sm text-sm tracking-[0.02em] ' +
  'transition-colors duration-200 font-body disabled:opacity-50 disabled:cursor-not-allowed'

const PRIMARY = `${BASE} bg-maroon text-cream hover:bg-maroon-dark`
const GHOST = `${BASE} border border-maroon text-maroon hover:bg-maroon hover:text-cream`

/** "Ajukan Minat" on a catalogue card. */
export function InterestButton({
  cardId,
  disabledReason,
}: {
  cardId: number
  /** Set when the member has no capacity. The button stays visible and says why. */
  disabledReason?: string | null
}) {
  const [result, action, pending] = useActionState(raiseInterest, IDLE)

  if (disabledReason) {
    return (
      <p className="mt-4 text-[12px] text-ink-soft" role="note">
        {disabledReason}
      </p>
    )
  }

  return (
    <form action={action} className="mt-4">
      <input type="hidden" name="cardId" value={cardId} />
      <button type="submit" disabled={pending || result.ok} className={`${GHOST} w-full px-3 py-2`}>
        {result.ok ? 'Minat tercatat' : pending ? 'Mengirim…' : 'Ajukan Minat'}
      </button>
      {result.message ? (
        <p
          className={`mt-2 text-[12px] ${result.ok ? 'text-gold-dark' : 'text-maroon'}`}
          role="status"
        >
          {result.message}
        </p>
      ) : null}
    </form>
  )
}

/** "Setuju" / "Tolak" on an introduction awaiting this member's answer. */
export function ConsentButtons({ introductionId }: { introductionId: number }) {
  const [result, action, pending] = useActionState(recordConsent, IDLE)

  return (
    <form action={action} className="mt-4">
      <input type="hidden" name="introductionId" value={introductionId} />
      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          name="decision"
          value={DECISION.agreed}
          disabled={pending || result.ok}
          className={`${PRIMARY} px-5 py-2`}
        >
          Setuju
        </button>
        <button
          type="submit"
          name="decision"
          value={DECISION.declined}
          disabled={pending || result.ok}
          className={`${GHOST} px-5 py-2`}
        >
          Tolak
        </button>
      </div>
      {result.message ? (
        <p
          className={`mt-3 text-[13px] ${result.ok ? 'text-gold-dark' : 'text-maroon'}`}
          role="status"
        >
          {result.message}
        </p>
      ) : null}
    </form>
  )
}
