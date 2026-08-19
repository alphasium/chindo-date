'use client'

import { useRouter } from 'next/navigation'
import { useState, useSyncExternalStore } from 'react'

/**
 * The three auth forms, sharing one submit path.
 *
 * ADR-0012, lane 2: auth writes go to Payload's own REST endpoints rather than to a Server
 * Action. Those endpoints already set the HTTP-only cookie, enforce the lockout configured
 * on the collection, and check CSRF against the allowlist in payload.config.ts. Writing our
 * own would mean re-implementing exactly the parts that must not be wrong.
 */

type Field = { name: string; label: string; type: string; autoComplete?: string }

/**
 * Hydration probe: the server snapshot is `false` and the client snapshot is `true`, so the
 * value flips exactly when React takes over. Nothing ever changes, hence a subscribe that
 * returns an unsubscribe and does nothing else.
 */
const subscribeToNothing = () => () => {}

export function AuthForm({
  action,
  fields,
  submitLabel,
  redirectTo,
  successMessage,
  hidden = {},
}: {
  /** Path under the API base, e.g. 'members/login'. */
  action: string
  fields: Field[]
  submitLabel: string
  /** Where to go on success. Omit to show `successMessage` in place instead. */
  redirectTo?: string
  successMessage?: string
  hidden?: Record<string, string>
}) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [pending, setPending] = useState(false)

  /*
   * Submit stays disabled until this component has hydrated.
   *
   * Without it, a submit that lands before React attaches `onSubmit` is handled by the
   * browser instead — a native form submission, which for a form with no method is a GET
   * and would put the password in the URL, the browser history and the server log. The
   * `method="post"` below covers the same case a second way. Slow connections and
   * autofilling password managers both reach that window in practice.
   */
  const hydrated = useSyncExternalStore(subscribeToNothing, () => true, () => false)

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setError(null)

    const form = new FormData(event.currentTarget)
    const body = { ...hidden, ...Object.fromEntries(form.entries()) }
    const apiBase = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/api`

    try {
      const response = await fetch(`${apiBase}/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // The whole point: let Payload set and send its own session cookie.
        credentials: 'include',
        body: JSON.stringify(body),
      })

      if (!response.ok) {
        // Deliberately not echoing the server's message. It distinguishes "no such
        // account" from "wrong password", which tells a stranger whether an address is
        // registered here — on a matchmaking service that is itself private information.
        setError(
          response.status === 401 || response.status === 403
            ? 'Email atau kata sandi tidak cocok. Setelah beberapa percobaan gagal, akun terkunci sementara selama 10 menit.'
            : 'Terjadi kesalahan. Coba lagi sebentar lagi, atau hubungi admin.',
        )
        setPending(false)
        return
      }

      if (redirectTo) {
        router.push(redirectTo)
        // Server components cache per navigation; without this the portal can render from
        // a snapshot taken before the cookie existed.
        router.refresh()
        return
      }

      setDone(true)
      setPending(false)
    } catch {
      // Fetch rejects on network failure only — a wrong password is a 401, handled above.
      setError('Tidak dapat menghubungi server. Periksa koneksi internet Anda.')
      setPending(false)
    }
  }

  if (done && successMessage) {
    return <p className="text-sm leading-relaxed text-ink-soft">{successMessage}</p>
  }

  return (
    <form method="post" onSubmit={onSubmit} className="flex flex-col gap-4">
      {fields.map((field) => (
        <label key={field.name} className="flex flex-col gap-1.5">
          <span className="font-body text-[13px] font-semibold tracking-[0.08em] text-ink-soft uppercase">
            {field.label}
          </span>
          <input
            name={field.name}
            type={field.type}
            autoComplete={field.autoComplete}
            required
            className="rounded-sm border border-line bg-white px-4 py-3 font-body text-sm text-ink outline-none focus:border-gold"
          />
        </label>
      ))}

      {error ? (
        <p role="alert" className="font-body text-sm leading-relaxed text-maroon">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending || !hydrated}
        className="mt-2 inline-flex items-center justify-center rounded-sm bg-maroon px-6 py-3 font-body text-sm tracking-[0.02em] text-cream transition-colors duration-200 hover:bg-maroon-dark disabled:opacity-60"
      >
        {/* Label stays correct before hydration — the button is disabled, not busy. */}
        {pending ? 'Memproses…' : submitLabel}
      </button>
    </form>
  )
}
