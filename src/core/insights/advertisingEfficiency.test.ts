import { expect, it } from 'vitest'
import { advertisingEfficiencySignals } from './advertisingEfficiency'
import type { AdvertisingDataset, AdvertisingFact } from '../advertising/workspace'

const earlier = { from: '2026-11-01', to: '2026-12-03' }
const row = (date: string, spend: number, clicks: number, purchases: number, attributedSales: number): AdvertisingFact => ({
  id: date, datasetId: 'test', date, productId: 'product', campaignId: null, adGroupId: null, targetId: null,
  searchTerm: null, purchasedProductId: null, impressions: 1000, spend, clicks, purchases, attributedSales,
  promotedSales: null, otherProductSales: null, units: null,
})
const dataset = (facts: AdvertisingFact[]): AdvertisingDataset => ({
  id: 'test', grain: 'PRODUCT', currency: 'INR', moneyDecimals: 2, timezone: 'Asia/Kolkata', taxBasis: 'EXCLUDING_TAX', attributionDays: 7, facts,
})

it('detects recent spend and weighted CPC increases and mature conversion and ACOS deterioration', () => {
  const result = advertisingEfficiencySignals(dataset([
    row('2026-11-17', 100, 100, 10, 1000),
    row('2026-11-24', 120, 100, 3, 200),
    row('2026-12-01', 400, 100, 0, 0),
    row('2026-12-03', 99999, 100, 0, 0),
  ]), earlier, '2026-12-03', '2026-12-03')
  expect(result.get('product')).toEqual([
    expect.objectContaining({ metric: 'cpc', current: 4, previous: 1.2 }),
    expect.objectContaining({ metric: 'spend', current: 400, previous: 120 }),
    expect.objectContaining({ metric: 'purchaseRate', current: 3, previous: 10, orders: { current: 3, previous: 10, clicks: 100, previousClicks: 100 } }),
    expect.objectContaining({ metric: 'acos', current: 60, previous: 10 }),
  ])
})

it('holds immature and low-volume conversions, and requires covered comparison periods', () => {
  const source = dataset([row('2026-11-17', 100, 100, 10, 1000), row('2026-11-24', 100, 4, 0, 0), row('2026-12-01', 100, 100, 0, 0)])
  expect(advertisingEfficiencySignals(source, earlier, '2026-12-03', '2026-12-03').size).toBe(0)
  expect(advertisingEfficiencySignals(source, { ...earlier, from: '2026-11-26' }, '2026-12-03', '2026-12-03').size).toBe(0)
})
