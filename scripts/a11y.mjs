/**
 * Accessibility audit with axe-core against the running build.
 *
 * Worth running because the mockups have concrete a11y problems this project has to
 * avoid inheriting: `<div>` used for interactive controls, status conveyed by colour
 * alone, and `outline: none` focus states with only an opacity change.
 *
 * Usage: node scripts/a11y.mjs [baseUrl]
 */
import { createRequire } from 'node:module'

import { firefox } from 'playwright'

const require = createRequire(import.meta.url)
const axePath = require.resolve('axe-core/axe.min.js')
const baseUrl = process.argv[2] || 'http://localhost:3000'

const PAGES = ['/']
const VIEWPORTS = [
  { name: 'mobile', width: 390, height: 900 },
  { name: 'desktop', width: 1440, height: 1200 },
]

async function main() {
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
  }

  if (totalViolations > 0) process.exit(1)
}

main().catch((err) => {
  console.error('[A11Y][ERROR]', err)
  process.exit(1)
})
