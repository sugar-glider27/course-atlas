// Render PNG app icons from assets/icon/atlas.svg with Playwright's bundled Chromium
// (already a dev dependency, so no image tooling needs installing).
// Usage: node scripts/render_icons.mjs
import { readFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'

const root = resolve(import.meta.dirname, '..')
const svg = readFileSync(resolve(root, 'assets/icon/atlas.svg'), 'utf8')
const out = resolve(root, 'public/icons')
mkdirSync(out, { recursive: true })

// [file, size, glyph scale, corner radius as a fraction of size]
const targets = [
  ['apple-touch-icon.png', 180, 1, 0],      // full bleed: macOS and iOS apply their own shape
  ['icon-192.png', 192, 1, 0.22],
  ['icon-512.png', 512, 1, 0.22],
  ['icon-maskable-512.png', 512, 0.78, 0],  // glyph inside the maskable safe zone
  ['favicon-32.png', 32, 1, 0.22],
]

const browser = await chromium.launch()
const page = await browser.newPage({ deviceScaleFactor: 1 })
for (const [file, size, scale, radius] of targets) {
  const scaled = svg.replace('<g id="glyph"', `<g id="glyph" transform="translate(24 24) scale(${scale}) translate(-24 -24)"`)
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(`<!doctype html><html><body style="margin:0;background:transparent">
    <div style="width:${size}px;height:${size}px;border-radius:${radius * size}px;overflow:hidden">${scaled.replace('<svg ', `<svg width="${size}" height="${size}" `)}</div>
  </body></html>`)
  await page.screenshot({ path: resolve(out, file), omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } })
  console.log(`rendered ${file}`)
}
await browser.close()
