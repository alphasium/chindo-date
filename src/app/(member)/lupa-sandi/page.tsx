import type { Metadata } from 'next'
import Link from 'next/link'

import { AuthForm } from '../masuk/AuthForm'
import { Logo } from '@/components/Brand'

export const metadata: Metadata = { title: 'Lupa Kata Sandi' }

export default function ForgotPasswordPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-16">
      <div className="mb-8">
        <Logo className="h-10 w-auto" />
      </div>
      <h1 className="mb-2 text-3xl">Lupa Kata Sandi</h1>
      <p className="mb-8 font-body text-sm leading-relaxed text-ink-soft">
        Masukkan email akun Anda. Kami kirimkan tautan untuk mengatur kata sandi baru.
      </p>

      <AuthForm
        action="members/forgot-password"
        submitLabel="Kirim Tautan"
        fields={[{ name: 'email', label: 'Email', type: 'email', autoComplete: 'email' }]}
        /*
         * Deliberately the same message whether or not the address is registered. Payload
         * returns 200 either way, and saying "no such account" would let anyone test which
         * addresses belong to members of a matchmaking service.
         */
        successMessage="Jika email tersebut terdaftar, tautan pengaturan kata sandi sudah dikirim. Periksa kotak masuk Anda."
      />

      <Link
        href="/masuk"
        className="mt-6 font-body text-sm text-ink-soft underline hover:text-maroon"
      >
        Kembali ke halaman masuk
      </Link>
    </main>
  )
}
