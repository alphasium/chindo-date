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

/*
 * Rendered text contrast — the check axe cannot do on this site.
 *
 * Since 2026-08-23 the page sits on a gold field painted by a fixed ::before
 * pseudo-element (src/app/(chindo)/styles.css). axe-core derives a text node's background
 * by walking ancestor `background-color` values, and a pseudo-element is invisible to that
 * walk. axe therefore reports such nodes as "incomplete" rather than as a violation, and
 * this script only ever counted `violations` — so a palette change could put every
 * paragraph below AA and still print "no violations". That is the exact failure mode the
 * 2026-08-18 "warna pucat" work risks introducing.
 *
 * Method: seed the surface with the DARKEST colour the field can reach, then composite
 * every ancestor background-color back down onto it. Deterministic, and conservative by
 * construction — a node that passes here passes at every point of the gradient.
 *
 * An earlier version sampled screenshot pixels beside each node. It was abandoned: 6px to
 * the left of an inline link is the previous word's antialiasing, and 6px to the left of a
 * button is the page rather than the button, so it reported ~70 failures that were all
 * artefacts of where it happened to look.
 */
const AA_NORMAL = 4.5
const AA_LARGE = 3.0
// WCAG 2.1 "large scale text": 18pt, or 14pt bold, at 96dpi.
const LARGE_PX = 24
const LARGE_BOLD_PX = 18.66
const BOLD_WEIGHT = 700
const MIN_BOX_PX = 4

/**
 * Runs in the page. Returns every text node that fails, plus any node whose background
 * this method cannot determine — an unverifiable node is reported, never assumed to pass.
 */
function auditContrast(config) {
  const { aaNormal, aaLarge, largePx, largeBoldPx, boldWeight, minBoxPx } = config

  /*
   * Resolve any CSS colour to sRGB by painting it.
   *
   * Reading the numbers out of the string does not work here. Tailwind's `/90` opacity
   * suffix compiles to `color-mix(in oklab, ...)`, and getComputedStyle returns that
   * unresolved in Firefox; scraping its digits yields oklab components read as RGB, which
   * turns cream into near-black. A 1x1 canvas with composite 'copy' resolves every colour
   * syntax the browser understands, including color-mix, oklch and named colours.
   */
  const swatch = document.createElement('canvas')
  swatch.width = 1
  swatch.height = 1
  const ctx = swatch.getContext('2d', { willReadFrequently: true })
  ctx.globalCompositeOperation = 'copy'

  const parse = (value) => {
    const input = String(value).trim()
    if (!input || input === 'transparent' || input === 'none') return null
    // 'copy' overwrites the pixel outright, so a previous fill cannot leak into this one.
    ctx.fillStyle = '#000000'
    ctx.fillStyle = input
    // An unparseable value leaves fillStyle at the previous one; detect that rather than
    // silently measuring black.
    if (ctx.fillStyle === '#000000' && !/^(#000000|black|rgba?\(0,\s*0,\s*0)/i.test(input)) {
      return null
    }
    ctx.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
    return { rgb: [r, g, b], alpha: a / 255 }
  }
  const over = (fg, alpha, bg) =>
    alpha >= 1 ? fg : fg.map((c, i) => Math.round(c * alpha + bg[i] * (1 - alpha)))
  const luminance = (rgb) => {
    const c = rgb.map((v) => {
      const x = v / 255
      return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
  }
  const ratio = (a, b) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
    return (hi + 0.05) / (lo + 0.05)
  }
  const hex = (rgb) => '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')

  // The worst case the page field can present to text. Both ends of the gradient are read
  // from the tokens themselves, so retuning the palette retunes this check with it.
  const root = getComputedStyle(document.documentElement)
  const fieldEnds = ['--color-gold-field', '--color-gold-light']
    .map((name) => parse(root.getPropertyValue(name).trim()))
    .filter(Boolean)
  if (fieldEnds.length !== 2) {
    return {
      unverifiable: ['field tokens --color-gold-field / --color-gold-light not readable'],
      failures: [],
      sampled: 0,
    }
  }
  const field = fieldEnds.sort((a, b) => luminance(a.rgb) - luminance(b.rgb))[0].rgb

  const failures = []
  const unverifiable = []
  let sampled = 0

  for (const el of document.querySelectorAll('body *')) {
    // Decorative marks are exempt from 1.4.3, and this site uses several (bullets, the
    // opening quote, the accordion chevron). Counting them would train the reader to
    // ignore this check.
    if (el.closest('[aria-hidden="true"]')) continue

    const own = [...el.childNodes]
      .filter((n) => n.nodeType === Node.TEXT_NODE)
      .map((n) => n.textContent.trim())
      .join(' ')
      .trim()
    if (!own) continue

    const style = getComputedStyle(el)
    if (style.visibility === 'hidden' || style.display === 'none') continue
    if (Number(style.opacity) === 0) continue

    const rect = el.getBoundingClientRect()
    if (rect.width < minBoxPx || rect.height < minBoxPx) continue

    const text = parse(style.color)
    if (!text || text.alpha === 0) continue

    // Composite the ancestor chain down onto the field. A gradient anywhere in that chain
    // would make the result a guess, so say so instead of guessing.
    const layers = []
    let blocked = null
    for (let node = el; node; node = node.parentElement) {
      const nodeStyle = getComputedStyle(node)
      if (nodeStyle.backgroundImage && nodeStyle.backgroundImage !== 'none') {
        blocked = `${node.tagName.toLowerCase()} paints ${nodeStyle.backgroundImage.slice(0, 40)}`
        break
      }
      const bg = parse(nodeStyle.backgroundColor)
      if (bg && bg.alpha > 0) layers.push(bg)
    }
    if (blocked) {
      unverifiable.push(`"${own.slice(0, 30)}" — ${blocked}`)
      continue
    }

    let surface = field
    for (const layer of layers.reverse()) surface = over(layer.rgb, layer.alpha, surface)

    const fg = over(text.rgb, text.alpha, surface)
    const fontSize = parseFloat(style.fontSize)
    const isLarge =
      fontSize >= largePx || (fontSize >= largeBoldPx && Number(style.fontWeight) >= boldWeight)
    const required = isLarge ? aaLarge : aaNormal
    const measured = ratio(fg, surface)
    sampled++

    if (measured < required) {
      const cls = String(el.className || '')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .join('.')
      failures.push({
        text: own.slice(0, 36),
        selector: el.tagName.toLowerCase() + (cls ? '.' + cls : ''),
        ratio: Number(measured.toFixed(2)),
        required,
        fg: hex(fg),
        bg: hex(surface),
        fontSize,
      })
    }
  }

  return { failures, unverifiable, sampled }
}

async function checkRenderedContrast(page, label) {
  const { failures, unverifiable, sampled } = await page.evaluate(auditContrast, {
    aaNormal: AA_NORMAL,
    aaLarge: AA_LARGE,
    largePx: LARGE_PX,
    largeBoldPx: LARGE_BOLD_PX,
    boldWeight: BOLD_WEIGHT,
    minBoxPx: MIN_BOX_PX,
  })

  for (const note of unverifiable) {
    console.log(`[A11Y][WARN] ${label} — contrast not determinable: ${note}`)
  }

  if (failures.length === 0) {
    console.log(
      `[A11Y][OK] ${label} — contrast clears AA on the gold field (${sampled} text nodes)`,
    )
    return unverifiable.length
  }

  console.log(`[A11Y][FAIL] ${label} — ${failures.length} text node(s) under AA on the gold field`)
  for (const f of failures) {
    console.log(
      `      ${f.ratio}:1 (needs ${f.required} at ${f.fontSize}px) ${f.fg} on ${f.bg} ` +
        `— ${f.selector} "${f.text}"`,
    )
  }
  return failures.length + unverifiable.length
}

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
          console.log(
            `[A11Y][OK] ${label} — no violations (${results.passes.length} checks passed)`,
          )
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
        totalViolations += await checkRenderedContrast(page, label)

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
