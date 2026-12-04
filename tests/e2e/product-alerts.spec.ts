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
  const advertising = alerts.getByRole('table', { name: 'Advertising alerts' })
  await expect(advertising).toBeVisible()
  for (const tag of ['Inventory', 'Financial', 'Traffic']) {
    const tagButton = alerts.getByRole('button', { name: `${tag} 0` })
    await tagButton.click()
    await expect(tagButton).toHaveAttribute('aria-pressed', 'true')
    await expect(alerts.getByRole('table', { name: `${tag} alerts` })).toContainText(`No ${tag.toLowerCase()} alerts.`)
    await expect(advertising).toBeHidden()
  }
  await alerts.getByRole('button', { name: 'Advertising 1' }).click()
  await expect(advertising.getByRole('rowheader', { name: /Test trolley/ })).toBeVisible()
  expect(await advertising.evaluate(table => table.scrollWidth <= table.clientWidth)).toBe(true)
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

for (const width of [390, 1280]) test(`product profile reads synced child-ASIN traffic at ${width}px`, async ({ page, baseURL }) => {
  await page.setViewportSize({ width, height: 850 })
  await page.clock.setFixedTime(new Date('2026-12-03T14:30:00Z'))
  const account = 'test-traffic'
  const sku = 'Test trolley', asin = 'B000000003', observedAt = '2026-12-03T13:00:00Z'
  const totalAmount = { currencyCode: 'INR', currencyAmount: '300.00' }
  const breakdowns = [{ breakdownType: 'ProductCharges', breakdownAmount: totalAmount }]
  const refundAmount = { ...totalAmount, currencyAmount: '-300.00' }
  const refundBreakdowns = [{ breakdownType: 'ProductCharges', breakdownAmount: refundAmount }]
  const rows = {
    [asin]: { sessions: 150, pageViews: 240, conversion: 12.5, units: 18, featuredOffer: null },
    B000000004: { sessions: 1000, pageViews: 2000, conversion: 8, units: 80, featuredOffer: null },
  }
  const previous = { [asin]: { sessions: 300, pageViews: 410, conversion: 10, units: 30, featuredOffer: null } }
  const inventory = {
    schema: 1, account,
    sources: { listings: { lastSuccess: observedAt, nextAttempt: observedAt, complete: true, error: null } },
    items: [{ id: 'trolley-fbm', sku, asin, title: 'Test trolley', marketplace: 'A21TJRUUN4KGV',
      fulfillmentChannel: 'FBM', quantities: { listed: 2 } }],
    history: [], raw: {},
  }

  await page.route('http://127.0.0.1:8788/**', async route => {
    const url = new URL(route.request().url())
    const path = url.pathname
    if (path === '/api/report-sync/status') return route.fulfill({ json: {
      configured: true, connectionKey: account, revision: 1, records: 2, missingWindows: 0,
      coverage: [], state: 'idle', lastSync: observedAt, nextAttempt: null, error: null,
    } })
    if (path === '/api/report-sync/data') return route.fulfill({ json: {
      connectionKey: account, revision: 1, updatedAt: observedAt, coverage: [],
      records: [{
        transactionId: 'sale', transactionStatus: 'RELEASED', transactionType: 'Shipment', postedDate: observedAt,
        azuliaOrderPurchaseDate: observedAt, totalAmount, breakdowns,
        relatedIdentifiers: [{ relatedIdentifierName: 'ORDER_ID', relatedIdentifierValue: 'order' }],
        items: [{ totalAmount, breakdowns, contexts: [{ contextType: 'ProductContext', sku, asin, quantityShipped: 1, fulfillmentNetwork: 'MFN' }] }],
      }, {
        transactionId: 'refund', transactionStatus: 'RELEASED', transactionType: 'Refund', postedDate: observedAt,
        azuliaOrderPurchaseDate: observedAt, totalAmount: refundAmount, breakdowns: refundBreakdowns,
        relatedIdentifiers: [{ relatedIdentifierName: 'ORDER_ID', relatedIdentifierValue: 'order' }],
        items: [{ totalAmount: refundAmount, breakdowns: refundBreakdowns, contexts: [{ contextType: 'ProductContext', sku, asin, quantityShipped: 1, fulfillmentNetwork: 'MFN' }] }],
      }],
    } })
    if (path === '/api/device/workspace') {
      if (route.request().method() === 'POST') return route.fulfill({ json: { version: 1 } })
      const key = url.searchParams.get('key')
      const value = key === `traffic-comparison:${account}`
        ? { schema: 1, nextAttempt: 0, current: { end: '2026-11-29', rows }, previous: { end: '2026-11-22', rows: previous } }
        : key === `inventory:${account}` ? inventory : null
      return route.fulfill({ json: { version: value ? 1 : 0, value } })
    }
    if (path.startsWith('/api/')) return route.fulfill({ json: { configured: false } })
    return route.fulfill({ response: await route.fetch({ url: new URL(path + url.search, baseURL).href }) })
  })
  await page.goto(`http://127.0.0.1:8788/#product/${encodeURIComponent(sku)}?scope=REPORT`)
  const traffic = page.getByRole('region', { name: 'Traffic and conversion' })
  for (const value of [asin, '150', '240', '12.5%']) {
    await expect(traffic.getByText(value, { exact: true })).toBeVisible()
  }
  const returns = page.getByRole('region', { name: 'Net return loss' })
  await expect(returns.getByText('Customer return loss', { exact: true }).locator('..')).toContainText('₹300')
  await expect(returns.getByText('RTO loss', { exact: true }).locator('..')).toContainText('₹0')
  await expect(traffic).toContainText('2026-11-23 – 2026-11-29')
  await expect(traffic).toContainText('-12 units ordered')
  await expect(traffic).toContainText('10% → 12%')
  await expect(traffic.getByText('B000000004')).toHaveCount(0)
  await expect(page.getByText('Import Sales and Traffic reports')).toHaveCount(0)
  await page.goto('http://127.0.0.1:8788/')
  const trigger = page.getByRole('button', { name: 'Product alerts 1' })
  await trigger.click()
  const combined = page.getByRole('table', { name: 'All alerts' })
  await expect(combined.getByRole('rowheader')).toHaveCount(1)
  await expect(combined).toContainText('2 listed units remaining')
  await expect(combined).toContainText('Product sessions dropped')
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('button', { name: 'Amazon sync', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Amazon connection status' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Manage local Amazon connection' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
