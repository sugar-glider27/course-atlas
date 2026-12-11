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

  await test.step('1–4: open without setup, set the graduation target, and add courses', async () => {
    await page.goto('/app/')
    await expect(page.getByRole('dialog', { name: 'Welcome to CourseAtlas' })).toBeVisible()
    await page.getByRole('button', { name: /Start with my own courses/ }).click()
    await expect(page.getByRole('dialog')).toBeHidden()
    await page.reload()
    await expect(page.getByRole('dialog')).toBeHidden()
    await nav(page, 'Profile & Settings')
    await page.getByLabel('Entered UC San Diego').selectOption('2024-FA')
    await page.getByLabel('Current quarter').selectOption('2026-FA')
    await page.getByLabel('Expected graduation').selectOption('2028-SP')
    await nav(page, 'My Courses')
    for (const [list, status] of [[COMPLETED, 'completed'], [CURRENT, 'in-progress']] as const) {
      await page.getByRole('button', { name: 'Paste a list' }).click()
      const dialog = page.getByRole('dialog')
      await dialog.getByLabel('Course codes').fill(list)
      await dialog.getByLabel('Status for all').selectOption(status)
      if (status === 'in-progress') await dialog.getByLabel('Quarter for all').selectOption('2026-FA')
      await dialog.getByRole('button', { name: /^Add \d+ courses/ }).click()
    }
    await page.getByRole('button', { name: 'Explore the demo profile' }).waitFor({ state: 'hidden' })
  })

  await test.step('the quarter table shows courses, and several can be given a quarter at once', async () => {
    await nav(page, 'Quarters')
    await page.getByRole('button', { name: 'MATH 18', exact: true }).click()
    await page.getByRole('button', { name: 'DSC 10', exact: true }).click()
    await page.getByLabel('Quarter', { exact: true }).selectOption('2024-FA')
    await page.getByRole('button', { name: 'Set quarter for 2 courses' }).click()
    await expect(page.getByRole('row', { name: /MATH 18 / })).toContainText('DSC 10')
  })

  await test.step('5–6: Home and Requirements show progress', async () => {
    await nav(page, 'Home')
    await expect(page.getByText('requirements completed').first()).toBeVisible()
    await nav(page, 'Requirements')
    await expect(page.getByRole('region', { name: 'Data Science' })).toContainText('DSC 10')
  })

  await test.step('7–9: Discover lists courses for the next quarter', async () => {
    await nav(page, 'Discover')
    for (const list of ['Ranking', 'Electives', 'Core courses']) {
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

  await test.step('transfer credit recorded by name can be counted as the UCSD course', async () => {
    await nav(page, 'My Courses')
    await page.getByRole('button', { name: 'Custom or exam credit' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Name or code').fill('MATH 20E')
    await expect(dialog.getByLabel('Counts as (UCSD course)')).toHaveValue('MATH 20E')
    await dialog.getByLabel('Credit type').selectOption('transfer')
    await dialog.getByRole('button', { name: 'Add credit' }).click()
    await nav(page, 'Requirements')
    await expect(page.getByRole('region', { name: 'Applied Mathematics' }).getByRole('button', { name: /MATH 20E/ }).first()).toBeVisible()
  })

  await test.step('choosing sequences hides the others', async () => {
    const row = page.getByRole('region', { name: 'Applied Mathematics' }).getByRole('listitem').filter({ hasText: 'Two of the following sequences' })
    await row.getByText(/^Choose which 2/).click()
    await row.getByRole('checkbox', { name: 'Probability' }).check()
    await row.getByRole('checkbox', { name: 'Statistics: MATH 181A-B' }).check()
    await expect(row.locator('.req-remaining')).not.toContainText('Combinatorics')
    await expect(row.getByText(/^Your choice: Probability; Statistics/)).toBeVisible()
  })

  await test.step('26–28: back up, reload, and restore in a fresh browser', async () => {
    await nav(page, 'Profile & Settings')
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export backup' }).click()])
    const buffer = readFileSync(await download.path())
    await page.reload()
    await nav(page, 'My Plan')
    await expect(quarter(page, 'Spring 2027')).toContainText('MATH 181A')

    const fresh = await (await browser.newContext()).newPage()
    await fresh.goto('/app/')
    await fresh.getByLabel('Upload my data').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer })
    await fresh.getByRole('button', { name: /^Replace the/ }).click()
    await nav(fresh, 'My Plan')
    await expect(quarter(fresh, 'Spring 2027')).toContainText('MATH 181A')
  })
  expect(problems).toEqual([])
})

test('choosing the demo student on a first visit keeps the demo after the dialog closes and after a reload', async ({ page }) => {
  await page.goto('/app/')
  await page.getByRole('button', { name: /Explore a demo student/ }).click()
  await expect(page.getByRole('heading', { name: 'Welcome to the demo' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Welcome to the demo' })).toBeVisible()
  await expect(page.getByRole('dialog')).toBeHidden()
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

test('courses can be hidden for now or for good, and shown again', async ({ page }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('courseatlas:v1:active')) localStorage.setItem('courseatlas:v1:active', 'demo') })
  await page.goto('/app/#/explorer?q=MATH%20110')
  const card = page.locator('.course-card').filter({ hasText: 'MATH 110' })
  await page.getByRole('button', { name: 'Not interested: hide MATH 110' }).click()
  await expect(card).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(card).toHaveCount(1)
  await page.getByRole('button', { name: 'Maybe later: hide MATH 110 for now' }).click()
  await page.getByText(/^Maybe later \(\d\)/).click()
  await page.getByRole('button', { name: 'Show MATH 110 again' }).click()
  await page.getByText('Courses', { exact: true }).click()
  await expect(card).toHaveCount(1)

})

test('an elective can be hidden in Discover and shown again from the hidden section', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('courseatlas:v1:active', 'demo'))
  await page.goto('/app/#/discover?list=electives')
  await page.getByRole('button', { name: 'Hide COGS 108', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Electives' }).getByText('COGS 108', { exact: true })).toHaveCount(0)
  await page.getByText('Hidden electives (1)').click()
  await page.getByRole('button', { name: 'Show COGS 108 again' }).click()
  await expect(page.getByRole('button', { name: 'Hide COGS 108', exact: true })).toBeVisible()
  await expect(page.getByText(/^Hidden electives/)).toHaveCount(0)
})

test('thirty wanted courses can be put in order by dragging or by typing a position', async ({ page }) => {
  await page.goto('/app/#/wishlist')
  await page.evaluate(() => localStorage.setItem('courseatlas:v1:active', 'demo'))
  await page.reload()
  await page.goto('/app/#/explorer?dept=MATH&level=upper&mine=not-taken')
  for (let i = 0; i < 23; i++) await page.getByRole('button', { name: /^Save MATH .* to wishlist/ }).first().click()
  await page.goto('/app/#/discover?list=ranking')
  const rows = page.getByRole('region', { name: 'Your list' }).locator('.rank-row')
  const codes = () => rows.locator('.course-code').allInnerTexts()
  await expect(rows).toHaveCount(30)
  const before = await codes()
  await page.getByLabel(`Position of ${before[29]}`, { exact: true }).fill('2')
  await page.keyboard.press('Enter')
  await expect(rows.nth(1)).toContainText(before[29])

  await rows.nth(0).scrollIntoViewIfNeeded()
  const from = (await rows.nth(0).locator('.rank-handle').boundingBox())!
  const to = (await rows.nth(3).boundingBox())!
  await page.mouse.move(from.x + 8, from.y + 10)
  await page.mouse.down()
  await page.mouse.move(to.x + 12, to.y + to.height / 2 + 4, { steps: 12 })
  await page.mouse.up()
  await expect(rows.nth(3)).toContainText(before[0])
  const after = await codes()
  await page.waitForTimeout(500)
  await page.reload()
  await expect(rows).toHaveCount(30)
  expect(await codes()).toEqual(after)
})
