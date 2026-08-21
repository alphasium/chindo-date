import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'

import { AuthForm } from './AuthForm'
import { Logo } from '@/components/Brand'
import { getMember } from '@/lib/session'

export const metadata: Metadata = { title: 'Masuk' }

export default async function LoginPage() {
  // Already signed in — send them on rather than showing a form that would replace a
  // working session with the same one.
  if (await getMember()) redirect('/portal')

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-16">
      <div className="mb-8">
        <Logo className="h-10 w-auto" />
      </div>
      <h1 className="mb-2 text-3xl">Masuk</h1>
      <p className="mb-8 font-body text-sm leading-relaxed text-ink-soft">
        Akun dibuat oleh tim Chindo Date setelah wawancara. Belum punya akun?{' '}
        <Link href="/" className="text-maroon underline">
          Mulai dari halaman utama
        </Link>
        .
      </p>

      <AuthForm
        action="members/login"
        submitLabel="Masuk"
        redirectTo="/portal"
        fields={[
          { name: 'email', label: 'Email', type: 'email', autoComplete: 'email' },
          {
            name: 'password',
            label: 'Kata Sandi',
            type: 'password',
            autoComplete: 'current-password',
          },
        ]}
      />

      <Link
        href="/lupa-sandi"
        className="mt-6 font-body text-sm text-ink-soft underline hover:text-maroon"
      >
        Lupa kata sandi
      </Link>
    </main>
  )
}
