import fs from 'node:fs'
import path from 'node:path'
import type { PayloadEmailAdapter, SendEmailOptions } from 'payload'

/**
 * Email transport selection.
 *
 * WHY THIS MODULE EXISTS
 *
 * With no adapter configured, Payload logs outgoing mail to the console. In development
 * that reads as working — the password-reset link is right there in the terminal — and in
 * production it sends nothing at all, silently. A login system whose reset mail quietly
 * goes nowhere is the exact failure this module prevents.
 *
 * Both transports are chosen here and nowhere else. Application code always calls
 * `payload.sendEmail` and never learns which one it got, so the code path exercised
 * locally is the code path that runs on a server.
 *
 * See ADR-0009 (local-first Phase 2) for why the seam is built before it is needed.
 */

/** Written to disk instead of sent. Never reaches a mail server, so it cannot be real. */
const SINK_FROM_ADDRESS = 'no-reply@chindo-date.local'
const SINK_FROM_NAME = 'Chindo Date (local)'
const DEFAULT_SINK_DIR = '.mail'
const DEFAULT_SMTP_PORT = 587

type Transport = 'file' | 'smtp'

/**
 * Directory the file sink writes to. Exported so tests read the same location the
 * adapter writes to rather than re-deriving it and drifting.
 */
export function emailSinkDir(): string {
  return path.resolve(process.env.EMAIL_FILE_SINK_DIR || DEFAULT_SINK_DIR)
}

function resolveTransport(): Transport {
  const raw = (process.env.EMAIL_TRANSPORT || 'file').toLowerCase()
  if (raw !== 'file' && raw !== 'smtp') {
    throw new Error(
      `[EMAIL][ERROR] EMAIL_TRANSPORT must be "file" or "smtp", received "${raw}". ` +
        'See .env.example.',
    )
  }
  return raw
}

/**
 * Development transport: every message is written to disk as JSON.
 *
 * Recipient addresses are personal data, so they stay inside the file and never reach a
 * log line or a filename — see docs/compliance/data-protection.md.
 */
function fileSinkAdapter(): PayloadEmailAdapter {
  return ({ payload }) => ({
    name: 'file-sink',
    defaultFromAddress: process.env.EMAIL_FROM_ADDRESS || SINK_FROM_ADDRESS,
    defaultFromName: process.env.EMAIL_FROM_NAME || SINK_FROM_NAME,
    async sendEmail(message: SendEmailOptions) {
      const dir = emailSinkDir()
      await fs.promises.mkdir(dir, { recursive: true })

      const sentAt = new Date()
      // Timestamp plus a random suffix: two messages sent in the same millisecond must
      // not overwrite each other, and the recipient must not appear in the filename.
      const filename = `${sentAt.toISOString().replace(/[:.]/g, '-')}-${Math.random()
        .toString(36)
        .slice(2, 8)}.json`
      const filePath = path.join(dir, filename)

      await fs.promises.writeFile(
        filePath,
        JSON.stringify({ sentAt: sentAt.toISOString(), ...message }, null, 2),
        'utf8',
      )

      payload.logger.info(
        `[EMAIL] transport=file-sink subject=${JSON.stringify(message.subject ?? '')} file=${filename}`,
      )

      return { filePath }
    },
  })
}

async function smtpAdapter(): Promise<PayloadEmailAdapter> {
  const host = process.env.SMTP_HOST
  const fromAddress = process.env.EMAIL_FROM_ADDRESS
  const fromName = process.env.EMAIL_FROM_NAME

  // Fail at boot rather than at the first password reset. The nodemailer adapter falls
  // back to a throwaway Ethereal test account when given no transport options, which
  // would accept every message and deliver none.
  const missing = [
    !host && 'SMTP_HOST',
    !fromAddress && 'EMAIL_FROM_ADDRESS',
    !fromName && 'EMAIL_FROM_NAME',
  ].filter(Boolean)

  if (missing.length) {
    throw new Error(
      `[EMAIL][ERROR] EMAIL_TRANSPORT=smtp requires ${missing.join(', ')}. See .env.example.`,
    )
  }

  const port = Number(process.env.SMTP_PORT || DEFAULT_SMTP_PORT)
  if (!Number.isInteger(port) || port <= 0) {
    throw new Error(`[EMAIL][ERROR] SMTP_PORT must be a positive integer, received "${process.env.SMTP_PORT}".`)
  }

  const user = process.env.SMTP_USER
  const pass = process.env.SMTP_PASSWORD

  // Imported here rather than at module scope so the development path never loads the
  // SMTP stack, and a missing optional dependency cannot break a file-sink boot.
  const { nodemailerAdapter } = await import('@payloadcms/email-nodemailer')

  return nodemailerAdapter({
    defaultFromAddress: fromAddress!,
    defaultFromName: fromName!,
    transportOptions: {
      host,
      port,
      // Implicit TLS on 465, STARTTLS elsewhere — nodemailer's own convention.
      secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465,
      ...(user && pass ? { auth: { user, pass } } : {}),
    },
  })
}

export async function buildEmailAdapter(): Promise<PayloadEmailAdapter> {
  const transport = resolveTransport()

  // A production build with the file sink is almost always a misconfiguration, and the
  // symptom — reset mail that never arrives — appears long after the deploy. Refuse to
  // boot instead. The one legitimate case is a build that produces no running server at
  // all (the static export), which opts out explicitly rather than by accident.
  if (
    transport === 'file' &&
    process.env.NODE_ENV === 'production' &&
    process.env.EMAIL_ALLOW_FILE_SINK !== 'true'
  ) {
    throw new Error(
      '[EMAIL][ERROR] EMAIL_TRANSPORT=file writes mail to disk and sends nothing. ' +
        'A production deployment must set EMAIL_TRANSPORT=smtp — otherwise account ' +
        'verification and password reset fail silently. If this build genuinely has no ' +
        'mail path (the static export), set EMAIL_ALLOW_FILE_SINK=true. See .env.example.',
    )
  }

  if (transport === 'smtp') {
    return smtpAdapter()
  }

  return fileSinkAdapter()
}
