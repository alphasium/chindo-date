/**
 * Screenshot the built site next to the reference mockups for visual comparison.
 *
 * Uses Firefox, which is the primary browser here and — more importantly — the
 * engine most likely to expose the font-substitution problem the mockups have,
 * since it does not silently map Calibri/Cambria to a Microsoft face.
 *
 * Usage: node scripts/shoot.mjs [baseUrl]
 */
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { firefox } from 'playwright'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const baseUrl = process.argv[2] || 'http://localhost:3000'
const outDir = resolve(projectRoot, 'screenshots')
const referenceDir = resolve(projectRoot, 'reference')

// Mockup breakpoints (760px and 900px) plus a common Indonesian mobile width.
const VIEWPORTS = [
  { name: 'mobile', width: 390, height: 900 },
  { name: 'tablet', width: 760, height: 1100 },
  { name: 'desktop', width: 1440, height: 1200 },
]

// The mockups are the client's material and are not published with this repository,
// so a clone will not have them. Shooting the build alone is still useful; failing
// with an ENOENT on a path the reader cannot find is not.
const hasReference = existsSync(referenceDir)
if (!hasReference) {
  console.warn(
    `[SHOOT][WARN] ${referenceDir} not found — screenshotting the build only. ` +
      'The design references are kept outside this repository.',
  )
}

const TARGETS = [
  { name: 'build', url: baseUrl },
  ...(hasReference
    ? [
        {
          name: 'mockup-visual',
          url: pathToFileURL(resolve(referenceDir, 'chindo-date-visual.html')).href,
        },
        {
          name: 'mockup-prototype',
          url: pathToFileURL(resolve(referenceDir, 'Chindo_Date_Prototype.html')).href,
        },
      ]
    : []),
]

async function main() {
  await mkdir(outDir, { recursive: true })
  const browser = await firefox.launch()

  try {
    for (const viewport of VIEWPORTS) {
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        deviceScaleFactor: 2,
      })

      for (const target of TARGETS) {
        const page = await context.newPage()
        const failures = []
        page.on('console', (msg) => {
          if (msg.type() === 'error') failures.push(msg.text())
        })
        page.on('pageerror', (err) => failures.push(String(err)))

        await page.goto(target.url, { waitUntil: 'networkidle', timeout: 60_000 })
        // Let webfonts settle so the screenshot shows the real face, not the fallback.
        await page.evaluate(() => document.fonts.ready)

        const file = `${outDir}/${target.name}-${viewport.name}.png`
        await page.screenshot({ path: file, fullPage: true })
        console.log(
          `[SHOOT] ${target.name} @ ${viewport.width}px -> ${file}` +
            (failures.length ? ` [WARN] ${failures.length} console error(s): ${failures[0]}` : ''),
        )
        await page.close()
      }

      await context.close()
    }

    // Report which font families actually resolved on the built page. This is the
    // check the mockups cannot pass: Calibri and Cambria do not exist on Linux.
    const context = await browser.newContext({ viewport: { width: 1440, height: 1200 } })
    const page = await context.newPage()
    await page.goto(baseUrl, { waitUntil: 'networkidle' })
    await page.evaluate(() => document.fonts.ready)
    const fonts = await page.evaluate(() => {
      const used = new Set()
      for (const el of document.querySelectorAll('h1, h2, h3, p, a, li, span')) {
        used.add(getComputedStyle(el).fontFamily.split(',')[0].trim().replace(/["']/g, ''))
      }
      const loaded = [...document.fonts].map((f) => `${f.family} ${f.status}`)
      return { computed: [...used], loaded: [...new Set(loaded)] }
    })
    console.log('[SHOOT] Computed first-choice families:', fonts.computed.join(', '))
    console.log('[SHOOT] Font faces:', fonts.loaded.join(' | '))
    await context.close()
  } finally {
    await browser.close()
  }
}

main().catch((err) => {
  console.error('[SHOOT][ERROR]', err)
  process.exit(1)
})
