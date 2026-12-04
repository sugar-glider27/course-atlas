/** Text colors must keep WCAG AA contrast (4.5:1) on the surfaces they appear on, in both themes. */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const css = readFileSync(resolve(import.meta.dirname, '../src/styles/tokens.css'), 'utf8')
const tokens = (block: string) => Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]))
const [light, dark] = css.split(':root[data-theme="dark"]').map(tokens)

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

describe.each([['light', light], ['dark', dark]])('%s theme', (_name, t) => {
  const pairs = [
    ...['text', 'text-2', 'text-3'].flatMap((fg) => ['bg', 'bg-sidebar', 'surface', 'surface-2', 'accent-soft'].map((bg) => [fg, bg])),
    ...['ok', 'info', 'warn', 'danger', 'accent'].map((s) => [s, `${s}-soft`]),
  ]
  it.each(pairs)('%s on %s', (fg, bg) => expect(contrast(t[fg], t[bg])).toBeGreaterThanOrEqual(4.5))
})
