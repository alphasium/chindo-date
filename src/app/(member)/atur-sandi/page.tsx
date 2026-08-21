import type { Metadata } from 'next'
import Link from 'next/link'

import { AuthForm } from '../masuk/AuthForm'
import { Logo } from '@/components/Brand'

export const metadata: Metadata = { title: 'Atur Kata Sandi' }

/**
 * Set or reset a password using the token from the emailed link.
 *
 * The same page serves both cases: a new member setting their first password, and an
 * existing member who forgot theirs. Payload's `reset-password` endpoint does not care
 * which, and a member creation flow that emails a set-password link means staff never
 * choose or see a password (ADR-0010).
 */
export default async function SetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>
}) {
  const { token } = await searchParams

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-16">
      <div className="mb-8">
        <Logo className="h-10 w-auto" />
      </div>
      <h1 className="mb-2 text-3xl">Atur Kata Sandi</h1>

      {token ? (
        <>
          <p className="mb-8 font-body text-sm leading-relaxed text-ink-soft">
            Buat kata sandi baru untuk akun Anda.
          </p>
          <AuthForm
            action="members/reset-password"
            submitLabel="Simpan Kata Sandi"
            redirectTo="/portal"
            hidden={{ token }}
            fields={[
              {
                name: 'password',
                label: 'Kata Sandi Baru',
                type: 'password',
                autoComplete: 'new-password',
              },
            ]}
          />
        </>
      ) : (
        <p className="font-body text-sm leading-relaxed text-ink-soft">
          Tautan ini tidak lengkap atau sudah kedaluwarsa. Minta tautan baru melalui{' '}
          <Link href="/lupa-sandi" className="text-maroon underline">
            Lupa Kata Sandi
          </Link>
          .
        </p>
      )}
    </main>
  )
}
