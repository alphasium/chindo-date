import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'

/**
 * What this catches: mail that is accepted and never delivered.
 *
 * Payload's default behaviour with no email adapter is to log the message and return
 * success. Every call site looks healthy, the test suite stays green, and password reset
 * is dead. This test asserts a real `forgotPassword` produces a real artefact containing
 * the reset token — so removing or misconfiguring the adapter in src/email fails here
 * rather than in production.
 *
 * Nothing is mocked. The payload instance, the adapter and the filesystem write are the
 * real ones; only the sink directory is redirected so the test does not depend on, or
 * pollute, the developer's .mail folder.
 */

const TEST_EMAIL = 'email-sink-probe@chindo-date.local'
const TEST_PASSWORD = 'probe-password-not-a-secret'

let payload: Payload
let sinkDir: string
let previousSinkDir: string | undefined

describe('email transport', () => {
  beforeAll(async () => {
    sinkDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'chindo-mail-'))
    previousSinkDir = process.env.EMAIL_FILE_SINK_DIR
    process.env.EMAIL_FILE_SINK_DIR = sinkDir

    payload = await getPayload({ config: await config })

    await payload.delete({ collection: 'users', where: { email: { equals: TEST_EMAIL } } })
    await payload.create({
      collection: 'users',
      data: { email: TEST_EMAIL, password: TEST_PASSWORD, roles: ['admin'] },
    })
  })

  afterAll(async () => {
    await payload.delete({ collection: 'users', where: { email: { equals: TEST_EMAIL } } })
    await fs.promises.rm(sinkDir, { recursive: true, force: true })
    if (previousSinkDir === undefined) {
      delete process.env.EMAIL_FILE_SINK_DIR
    } else {
      process.env.EMAIL_FILE_SINK_DIR = previousSinkDir
    }
  })

  it('is configured, rather than falling back to Payload logging the message', () => {
    // `file-sink` in development, `nodemailer` once SMTP is configured. What must never
    // appear here is Payload's built-in console fallback.
    expect(payload.email?.name).toBeDefined()
    expect(['file-sink', 'nodemailer']).toContain(payload.email.name)
  })

  it('writes a password-reset message the recipient could actually act on', async () => {
    const token = await payload.forgotPassword({
      collection: 'users',
      data: { email: TEST_EMAIL },
      disableEmail: false,
    })

    const files = await fs.promises.readdir(sinkDir)
    expect(files.length).toBe(1)

    const message = JSON.parse(await fs.promises.readFile(path.join(sinkDir, files[0]), 'utf8'))

    expect(message.to).toBe(TEST_EMAIL)
    expect(message.from).toBeTruthy()
    expect(message.subject).toBeTruthy()

    // The whole point of the message. A reset mail without the token is a dead end, and
    // that is exactly what a console-logging fallback leaves the user with.
    expect(String(message.html ?? message.text ?? '')).toContain(token)
  })

  it('keeps recipient addresses out of the filename', async () => {
    // Filenames reach logs, shell history and screenshots. Addresses are personal data
    // and stay inside the file — see docs/compliance/data-protection.md.
    const files = await fs.promises.readdir(sinkDir)
    expect(files.length).toBeGreaterThan(0)
    for (const name of files) {
      expect(name).not.toContain('@')
      expect(name).not.toContain('email-sink-probe')
    }
  })
})
