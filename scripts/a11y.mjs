/**
 * Accessibility audit with axe-core against the running build.
 *
 * Worth running because the mockups have concrete a11y problems this project has to
 * avoid inheriting: `<div>` used for interactive controls, status conveyed by colour
 * alone, and `outline: none` focus states with only an opacity change.
 *
 * Starts `npm run dev` itself when nothing is listening, and stops it again afterwards —
 * mirroring Playwright's `reuseExistingServer`. Without that, `npm run verify` fails here
 * with a bare connection error whenever a dev server does not happen to be running, which
 * makes the project's own "run this before calling anything done" command unusable.
 *
 * An explicit baseUrl argument is never started or stopped: pointing this at a deployed
 * URL must not spawn a local server.
 *
 * Usage: node scripts/a11y.mjs [baseUrl]
 */
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { setTimeout as sleep } from 'node:timers/promises'

import { firefox } from 'playwright'

const require = createRequire(import.meta.url)
const axePath = require.resolve('axe-core/axe.min.js')
const explicitBaseUrl = process.argv[2]
const baseUrl = explicitBaseUrl || 'http://localhost:3000'

const SERVER_READY_TIMEOUT_MS = 120_000
const SERVER_POLL_INTERVAL_MS = 1_000
const SERVER_PROBE_TIMEOUT_MS = 2_000
const SERVER_STOP_GRACE_MS = 5_000

async function isReachable(url) {
  try {
    await fetch(url, { signal: AbortSignal.timeout(SERVER_PROBE_TIMEOUT_MS) })
    return true
  } catch {
    // Any failure — refused, DNS, timeout — means "not serving yet". The caller either
    // starts a server or reports that the given URL is unreachable.
    return false
  }
}

/**
 * Start `npm run dev` and wait for it to answer. Returns a stop function, or null when a
 * server is already listening (in which case it is not ours to stop).
 */
async function ensureServer() {
  if (await isReachable(baseUrl)) {
    console.log(`[A11Y] Using the server already listening on ${baseUrl}`)
    return null
  }

  if (explicitBaseUrl) {
    throw new Error(
      `[A11Y][ERROR] ${baseUrl} is not reachable. An explicit URL is never started ` +
        'automatically — start it, or run without an argument to use a local dev server.',
    )
  }

  console.log(`[A11Y] Nothing listening on ${baseUrl} — starting \`npm run dev\``)

  // detached so the whole process tree can be signalled: `npm run dev` spawns Next, and
  // killing only npm would leave the server holding the port.
  const child = spawn('npm', ['run', 'dev'], { detached: true, stdio: ['ignore', 'pipe', 'pipe'] })

  let output = ''
  child.stdout.on('data', (d) => (output += d))
  child.stderr.on('data', (d) => (output += d))

  let exited = null
  child.on('exit', (code) => (exited = code))

  const stop = async () => {
    if (exited !== null) return
    try {
      process.kill(-child.pid, 'SIGTERM')
    } catch {
      // Already gone between the check and the signal. Nothing to clean up.
      return
    }
    const deadline = Date.now() + SERVER_STOP_GRACE_MS
    while (exited === null && Date.now() < deadline) await sleep(100)
    if (exited === null) {
      try {
        process.kill(-child.pid, 'SIGKILL')
      } catch {
        // Exited during the grace period.
      }
    }
    console.log('[A11Y] Stopped the dev server it started')
  }

  const deadline = Date.now() + SERVER_READY_TIMEOUT_MS
  while (Date.now() < deadline) {
    if (exited !== null) {
      throw new Error(`[A11Y][ERROR] \`npm run dev\` exited with code ${exited}:\n${output}`)
    }
    if (await isReachable(baseUrl)) {
      console.log(`[A11Y] Dev server ready on ${baseUrl}`)
      return stop
    }
    await sleep(SERVER_POLL_INTERVAL_MS)
  }

  await stop()
  throw new Error(
    `[A11Y][ERROR] Dev server did not answer on ${baseUrl} within ` +
      `${SERVER_READY_TIMEOUT_MS / 1000}s. Last output:\n${output}`,
  )
}

// The member area's public entry points are audited too: they are new UI, and
// conventions.md requires zero violations. Pages behind the login need a session, so they
// are checked by hand until there is a signed-in audit path.
const PAGES = ['/', '/masuk', '/lupa-sandi']
const VIEWPORTS = [
  { name: 'mobile', width: 390, height: 900 },
  { name: 'desktop', width: 1440, height: 1200 },
]

async function main() {
  const stopServer = await ensureServer()
  const browser = await firefox.launch()
  let totalViolations = 0

  try {
    for (const viewport of VIEWPORTS) {
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
      })

      for (const path of PAGES) {
        const page = await context.newPage()
        await page.goto(`${baseUrl}${path}`, { waitUntil: 'networkidle' })
        await page.evaluate(() => document.fonts.ready)
        await page.addScriptTag({ path: axePath })

        const results = await page.evaluate(async () => {
          // @ts-expect-error axe is injected above
          return await window.axe.run(document, {
            runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
          })
        })

        const label = `${path} @ ${viewport.name}`
        if (results.violations.length === 0) {
          console.log(`[A11Y][OK] ${label} — no violations (${results.passes.length} checks passed)`)
        } else {
          totalViolations += results.violations.length
          console.log(`[A11Y][FAIL] ${label} — ${results.violations.length} violation(s)`)
          for (const v of results.violations) {
            console.log(`  - [${v.impact}] ${v.id}: ${v.help}`)
            for (const node of v.nodes.slice(0, 3)) {
              console.log(`      ${node.target.join(' ')}`)
              if (node.failureSummary) {
                console.log(`      ${node.failureSummary.replace(/\n/g, ' ')}`)
              }
            }
          }
        }
        await page.close()
      }

      await context.close()
    }
  } finally {
    await browser.close()
    if (stopServer) await stopServer()
  }

  if (totalViolations > 0) process.exit(1)
}

main().catch((err) => {
  console.error('[A11Y][ERROR]', err)
  process.exit(1)
})
