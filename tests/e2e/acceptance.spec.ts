/** The acceptance workflow from PROJECT_SPEC §38, driven through the interface with a synthetic student. */
import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

const COMPLETED = 'MATH 18\nMATH 20A\nMATH 20B\nMATH 20C\nMATH 20D\nDSC 10\nDSC 20\nDSC 30\nDSC 40A'
const CURRENT = 'MATH 180A\nDSC 40B\nDSC 80'

const nav = (page: Page, name: string) => page.getByRole('link', { name: new RegExp(`^${name}`) }).click()
const details = (page: Page, id: string) => page.getByRole('complementary', { name: `Details for ${id}` })
const quarter = (page: Page, name: string) => page.getByRole('region', { name, exact: true })

async function search(page: Page, id: string) {
  await nav(page, 'Course Explorer')
  await page.getByRole('searchbox', { name: 'Search courses' }).fill(id)
  await page.getByRole('button', { name: new RegExp(`^${id}:`) }).click()
  await expect(details(page, id)).toBeVisible()
}

test('a student can set up, discover, plan, back up and restore', async ({ page, browser }) => {
  const problems: string[] = []
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()) })

  await test.step('1–4: set up college, majors, graduation target and courses', async () => {
    await page.goto('/app/')
    const setup = page.getByRole('dialog')
    const next = () => setup.getByRole('button', { name: 'Next' }).click()
    await setup.getByRole('button', { name: 'Get started' }).click()
    await setup.getByLabel('College').selectOption('seventh')
    await setup.getByLabel('Admission').selectOption('first-year')
    await next()
    for (const major of ['Applied Mathematics', 'Data Science']) {
      await setup.getByRole('checkbox', { name: major }).check()
      await setup.getByLabel(`Catalog year for ${major}`).selectOption('2024-25')
    }
    await next()
    await setup.getByLabel('Entered UC San Diego').selectOption('2024-FA')
    await setup.getByLabel('Current quarter').selectOption('2026-FA')
    await setup.getByLabel('Expected graduation').selectOption('2028-SP')
    await next()
    await setup.getByLabel('Completed courses').fill(COMPLETED)
    await setup.getByLabel('In progress').fill(CURRENT)
    await next()
    await setup.getByRole('button', { name: 'Finish' }).click()
    await expect(setup).toBeHidden()
  })

  await test.step('5–6: Home and Requirements show progress', async () => {
    await expect(page.getByText('requirements completed').first()).toBeVisible()
    await nav(page, 'Requirements')
    await expect(page.getByRole('region', { name: 'Data Science' })).toContainText('DSC 10')
  })

  await test.step('7–9: Discover lists courses for the next quarter', async () => {
    await nav(page, 'Discover')
    for (const list of ['Required', 'Want to take', 'Can take']) {
      await page.getByRole('tab', { name: new RegExp(list) }).click()
      await expect(page.getByRole('tab', { name: new RegExp(list) })).toHaveAttribute('aria-selected', 'true')
    }
    await expect(page.locator('.course-card-main').first()).toBeVisible()
  })

  await test.step('10–13: course details, wishlist and missing prerequisites', async () => {
    await search(page, 'MATH 181A')
    await details(page, 'MATH 181A').getByRole('button', { name: 'Save to wishlist' }).click()
    await expect(details(page, 'MATH 181A')).toContainText('Expected after this quarter')
    await search(page, 'MATH 181B')
    await expect(details(page, 'MATH 181B')).toContainText('MATH 181A')
  })

  await test.step('14–16: find courses for an outstanding requirement', async () => {
    await nav(page, 'Requirements')
    await page.getByRole('region', { name: 'Seventh College' }).getByRole('link', { name: 'Find courses' }).first().click()
    await expect(page.getByText('Courses that could satisfy')).toBeVisible()
    await nav(page, 'Wishlist')
    await expect(page.getByText('MATH 181A').first()).toBeVisible()
  })

  await test.step('17–19: plan courses, drag one, and see units and warnings update', async () => {
    await nav(page, 'My Plan')
    await page.getByRole('button', { name: /^Add quarters through/ }).click()
    for (const id of ['MATH 181A', 'DSC 100']) {
      await page.getByLabel('Add a course to Winter 2027').fill(id)
      await page.getByLabel('Add a course to Winter 2027').press('Enter')
      await expect(quarter(page, 'Winter 2027')).toContainText(id)
    }
    await expect(quarter(page, 'Winter 2027')).toContainText('8 / 16u')
    const from = (await page.getByRole('button', { name: /^Drag MATH 181A/ }).boundingBox())!
    const to = (await quarter(page, 'Spring 2027').locator('.quarter-list').boundingBox())!
    await page.mouse.move(from.x + 5, from.y + 5)
    await page.mouse.down()
    await page.mouse.move(to.x + 60, to.y + 20, { steps: 15 })
    await page.mouse.up()
    await expect(quarter(page, 'Spring 2027')).toContainText('MATH 181A')
    await expect(quarter(page, 'Winter 2027')).toContainText('4 / 16u')
  })

  await test.step('20–22: explore a minor and save an alternative plan', async () => {
    await nav(page, 'Minors')
    await page.getByRole('listitem', { name: 'Finance' }).getByRole('button', { name: 'Explore in this plan' }).click()
    await nav(page, 'Requirements')
    await expect(page.getByText(/Finance \(hypothetical\) shares with/)).toBeVisible()
    await nav(page, 'My Plan')
    await page.getByRole('button', { name: 'Duplicate plan' }).click()
    await expect(page.getByLabel('Active plan')).toContainText('(copy)')
  })

  await test.step('23–25: completing a course updates eligibility', async () => {
    await nav(page, 'My Courses')
    await page.getByRole('button', { name: 'Edit MATH 180A' }).click()
    await page.getByRole('dialog').getByLabel('Status').selectOption('completed')
    await page.getByRole('dialog').getByRole('button', { name: /Save/ }).click()
    await search(page, 'MATH 181A')
    await expect(details(page, 'MATH 181A')).toContainText('Eligible now')
  })

  await test.step('26–28: back up, reload, and restore in a fresh browser', async () => {
    await nav(page, 'Profile & Settings')
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export backup' }).click()])
    const buffer = readFileSync(await download.path())
    await page.reload()
    await nav(page, 'My Plan')
    await expect(quarter(page, 'Spring 2027')).toContainText('MATH 181A')

    const fresh = await (await browser.newContext()).newPage()
    await fresh.goto('/app/#/settings')
    await fresh.getByRole('button', { name: 'Skip setup' }).click()
    await fresh.locator('input[type=file]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer })
    await fresh.getByRole('button', { name: /^Replace the/ }).click()
    await nav(fresh, 'My Plan')
    await expect(quarter(fresh, 'Spring 2027')).toContainText('MATH 181A')
  })
  expect(problems).toEqual([])
})

test('a card can be moved to another quarter with only the keyboard', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('courseatlas:v1:active', 'demo'))
  await page.goto('/app/#/plan')
  for (const card of ['DSC 140A', 'Seventh Alternatives: Arts']) {
    const handle = page.getByRole('button', { name: new RegExp(`^Drag ${card}`) })
    const home = await handle.evaluate((e) => e.closest('section')!.getAttribute('aria-label'))
    await handle.focus()
    await page.keyboard.press('Space')
    await page.waitForTimeout(250)
    await page.keyboard.press('ArrowRight')
    await page.waitForTimeout(350)
    await page.keyboard.press('Space')
    await page.waitForTimeout(400)
    const now = await handle.evaluate((e) => e.closest('section')!.getAttribute('aria-label'))
    expect(now, `${card} should leave ${home}`).not.toBe(home)
  }
})

test('on a phone, the current page stays visible in the navigation and nothing overflows', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => localStorage.setItem('courseatlas:v1:active', 'demo'))
  for (const path of ['plan', 'minors', 'data', 'settings']) {
    await page.goto(`/app/#/${path}`)
    await expect(page.locator('.nav-link.is-active')).toBeInViewport({ ratio: 1 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  }
  await page.goto('/app/#/plan')
  const box = (await page.locator('.whatif').boundingBox())!
  const select = (await page.getByLabel('Program to explore').boundingBox())!
  expect(select.x + select.width).toBeLessThanOrEqual(box.x + box.width)
})
