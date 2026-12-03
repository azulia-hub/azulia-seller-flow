import { expect, test } from '@playwright/test'
import { shiftDate } from '../../src/core/analytics/timePeriods'

for (const width of [390, 1280]) test(`product delivery alert opens the affected Ads range at ${width}px`, async ({ page, baseURL }) => {
  await page.setViewportSize({ width, height: 850 })
  await page.clock.setFixedTime(new Date('2026-12-03T14:30:00Z'))
  const profileId = 'alert-test'
  const from = '2026-11-18', yesterday = '2026-12-02'
  const status = { profileId, configured: true, revision: 1, state: 'idle' }
  const stopped = { advertisedSku: 'Test trolley', advertisedAsin: 'B000000003', campaign: 'Test campaign', adGroup: 'Test group', portfolio: '',
    impressions: 1000, clicks: 20, spendExcludingTax: 30, attributedSales: 0, advertisedSkuSales: 0, otherSkuSales: 0, orders: 0, units: 0 }

  // Keep the desktop bridge origin while serving the app and its modules from the test Vite server.
  await page.route('http://127.0.0.1:8788/**', async route => {
    const url = new URL(route.request().url())
    const path = url.pathname
    if (path === '/api/ads/status' || path === '/api/ads/sync') return route.fulfill({ json: status })
    if (path === '/api/ads/report') return route.fulfill({ json: { profileId, revision: 1, report: {
      id: `ads-api:${profileId}`, fileName: 'Test ad report', importedAt: '2026-12-03T13:00:00Z', minDate: from, maxDate: '2026-12-03',
      rows: [
        ...Array.from({ length: 14 }, (_, index) => ({ ...stopped, date: shiftDate(from, index), spendExcludingTax: index >= 8 ? 60 : 30 })),
        { ...stopped, date: yesterday, advertisedSku: 'Other SKU', advertisedAsin: 'B000000004' },
      ],
    } } })
    if (path === '/api/device/workspace') return route.fulfill({ json: { version: 0, value: null } })
    if (path.startsWith('/api/')) return route.fulfill({ json: { configured: false } })
    return route.fulfill({ response: await route.fetch({ url: new URL(path + url.search, baseURL).href }) })
  })
  await page.goto('http://127.0.0.1:8788/')
  const trigger = page.getByRole('button', { name: 'Product alerts 1' })
  const alerts = page.getByRole('dialog', { name: 'Product alerts' })
  await expect(trigger).toBeVisible()
  await expect(alerts).toBeHidden()
  await trigger.click()
  await expect(alerts).toBeVisible()
  await expect(alerts.getByText('Ads received zero impressions', { exact: true })).toBeVisible()
  await expect(alerts).toContainText('Test trolley')
  await expect(alerts).toContainText('0 ad impressions')
  await expect(alerts).toContainText('1,000')
  await expect(alerts).toContainText('Cost per click')
  await expect(alerts).toContainText('Ad spend')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.keyboard.press('Escape')
  await expect(alerts).toBeHidden()
  await expect(trigger).toBeFocused()
  await trigger.click()
  await alerts.getByRole('button', { name: /Investigate in Advertising/ }).click()
  const ads = page.getByTestId('advertising-workspace')
  await expect(ads.getByLabel('Start date')).toHaveValue(from)
  await expect(ads.getByLabel('End date')).toHaveValue(yesterday)
  await expect(ads.getByRole('dialog', { name: 'Detail: Test trolley' })).toBeVisible()
})
