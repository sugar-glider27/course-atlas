// Capture documentation screenshots of the running app with the synthetic demo profile, using
// Playwright's bundled Chromium (already a dev dependency). Every browser context starts with empty
// storage, so only the fictional demo student appears; no personal profile is ever read.
// Usage: start the dev server (npm run dev), then: node scripts/capture_screenshots.mjs [base URL]
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'

const base = process.argv[2] ?? 'http://127.0.0.1:5173/app/'
const out = resolve(import.meta.dirname, '..', 'public/screenshots')
mkdirSync(out, { recursive: true })

// [file, hash route, color scheme]
const shots = [
  ['home', '#/', 'light'],
  ['plan', '#/plan', 'light'],
  ['plan-dark', '#/plan', 'dark'],
  ['requirements', '#/requirements', 'light'],
  ['minors', '#/minors', 'light'],
  ['discover', '#/discover', 'light'],
  ['course', '#/explorer?q=MATH%20181&course=MATH%20181A', 'light'],
]

const browser = await chromium.launch()
for (const [file, route, colorScheme] of shots) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, colorScheme })
  await context.addInitScript(() => localStorage.setItem('courseatlas:v1:active', 'demo'))
  const page = await context.newPage()
  await page.goto(base + route, { waitUntil: 'networkidle' })
  await page.waitForSelector('main')
  await page.waitForTimeout(600) // let fonts settle and the detail panel finish sliding in
  await page.screenshot({ path: resolve(out, `${file}.jpg`), type: 'jpeg', quality: 82 })
  console.log(`captured ${file}.jpg`)
  await context.close()
}
await browser.close()
