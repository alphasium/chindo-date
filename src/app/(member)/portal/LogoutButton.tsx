'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

/** Logout is an auth write, so it goes to Payload's endpoint like the others (ADR-0012). */
export function LogoutButton() {
  const router = useRouter()
  const [pending, setPending] = useState(false)

  async function logout() {
    setPending(true)
    const apiBase = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/api`
    try {
      await fetch(`${apiBase}/members/logout`, { method: 'POST', credentials: 'include' })
    } catch {
      // Network failure while logging out: fall through to the redirect anyway. The
      // server-side session may survive, but leaving the member on a page that looks
      // signed-in is worse — the portal re-checks the session on every render.
    }
    router.push('/masuk')
    router.refresh()
  }

  return (
    <button
      type="button"
      onClick={logout}
      disabled={pending}
      className="font-body text-sm text-ink-soft underline hover:text-maroon disabled:opacity-60"
    >
      {pending ? 'Keluar…' : 'Keluar'}
    </button>
  )
}
