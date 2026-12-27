import { expect, test, type Page } from '@playwright/test'
import { instantAt } from '@/shared/clock'
import {
  importSample,
  stubNetwork,
  type ChangeFile,
} from '@test/helpers/real-database'

const LISBON = 'Europe/Lisbon'
const TODAY = '/trips/portugal-sample/today'

test.use({
  timezoneId: LISBON,
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
  serviceWorkers: 'block',
})

async function openToday(
  page: Page,
  date: string,
  time: string,
  change?: ChangeFile,
): Promise<void> {
  await stubNetwork(page)
  await importSample(page, change)
  await page.clock.install({ time: instantAt(date, time, LISBON) })
  await page.goto(TODAY)
  await expect(page.locator('.today__day')).toBeVisible()
}

const tap = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).tap()
const row = (page: Page, name: string) =>
  page.locator('.today__body .today-row', { hasText: name })
const clock = (page: Page) => page.locator('.today-next__clock')
const bar = (page: Page) => page.locator('.today-bar')

test('a name and one tap add a stop with no signal, and the next stops move', async ({
  page,
  context,
}) => {
  await openToday(page, '2027-05-13', '10:48')
  await context.setOffline(true)
  await tap(page, 'Add a stop')
  const sheet = page.getByRole('dialog', { name: 'Add a stop' })
  await expect(sheet.locator('.today-change')).toHaveText([
    /The new stop\s*new, 10:50/,
    /Tram ride through Alfama\s*11:00 to 11:20/,
    /Lunch in Alfama\s*12:00 to 12:20/,
    /Oceanário de Lisboa, fixed\s*14:00 stays/,
  ])
  await expect(
    sheet.getByRole('button', { name: 'Add and save new times' }),
  ).toBeDisabled()
  await sheet.getByLabel('Name').fill('Pharmacy')
  await tap(page, 'Add and save new times')

  await expect(sheet).toHaveCount(0)
  await expect(bar(page)).toContainText(
    'Pharmacy is in the plan. 2 stops moved.',
  )
  await expect(clock(page)).toHaveText('10:50')
  await expect(page.getByRole('heading', { name: 'Pharmacy' })).toBeVisible()
  await expect(row(page, 'Tram ride')).toContainText('11:20')

  await context.setOffline(false)
  await page.reload()
  await expect(clock(page)).toHaveText('10:50')
  await tap(page, 'Undo')
  await expect(clock(page)).toHaveText('11:00')
  await expect(page.getByText('Pharmacy')).toHaveCount(0)
})

test('a stop can go behind the next stop, with a place as text', async ({
  page,
}) => {
  await openToday(page, '2027-05-13', '10:48')
  await tap(page, 'Add a stop')
  await page.getByLabel('Name').fill('Coffee')
  await tap(page, 'After the next stop')
  await tap(page, '30 min')
  await tap(page, 'Add a place')
  await page.getByLabel('Place or address').fill('Rua do Exemplo 3')
  await expect(page.locator('.today-change')).toHaveText([
    /Coffee\s*new, 12:00/,
    /Lunch in Alfama\s*12:00 to 12:50/,
    /Oceanário de Lisboa, fixed\s*14:00 stays/,
  ])
  await expect(page.getByRole('alert')).toContainText('Oceanário de Lisboa')
  await tap(page, 'Skip Lunch in Alfama')
  await row(page, 'Coffee').tap()
  const sheet = page.getByRole('dialog', { name: 'Coffee' })
  await expect(sheet.getByText('Rua do Exemplo 3')).toBeVisible()
  await expect(sheet.getByText('12:00 to 12:30')).toBeVisible()
})

test('a stop for any time waits in its own list', async ({ page }) => {
  await openToday(page, '2027-05-13', '10:48')
  await tap(page, 'Add a stop')
  await page.getByLabel('Name').fill('Buy stamps')
  await tap(page, 'Any time')
  await expect(page.locator('.today-change')).toHaveCount(0)
  await tap(page, 'Add')
  await expect(
    page.getByRole('region', { name: 'Any time today' }),
  ).toContainText('Buy stamps')
})

test('a day with no plan offers a stop for today', async ({ page }) => {
  await openToday(page, '2027-05-13', '10:00', (name, text) =>
    name === 'day-4.trkip'
      ? text.replace(/items:[\s\S]*?\n---/, 'items: []\n---')
      : text,
  )
  await expect(page.getByText('No plan today.')).toBeVisible()
  await tap(page, 'Add a stop today')
  await page.getByLabel('Name').fill('Beach')
  await tap(page, 'Add')
  await expect(page.getByRole('heading', { name: 'Beach' })).toBeVisible()
  await expect(page.getByText('No plan today.')).toHaveCount(0)
})

test('the plus button keeps its menu on every other page', async ({ page }) => {
  await openToday(page, '2027-05-13', '10:48')
  await expect(
    page.getByRole('button', { name: 'New trip or import' }),
  ).toHaveCount(0)
  await page.getByRole('link', { name: 'Settings' }).tap()
  await expect(
    page.getByRole('button', { name: 'New trip or import' }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Add a stop', exact: true }),
  ).toHaveCount(0)
})

test('the plus button keeps its menu when today has no day in the trip', async ({
  page,
}) => {
  await openToday(page, '2027-05-17', '09:00')
  await expect(page.getByText('The trip is over.')).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'New trip or import' }),
  ).toBeVisible()
})
