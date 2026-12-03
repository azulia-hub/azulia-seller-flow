import { expect, it } from 'vitest'
import { shiftDate } from '../analytics/timePeriods'
import { detectAdvertisingDeliveryDrops } from './advertisingDelivery'

const today = '2026-12-03'
const date = '2026-12-02'
const from = '2026-11-18'
const coverage = { from, to: today }
const prior = (productId: string, impressions: number) => Array.from({ length: 14 }, (_, index) => ({
  productId, date: shiftDate(from, index), impressions, clicks: 4,
}))
const active = { productId: 'steady', date, impressions: 600, clicks: 25 }

it('prioritizes stopped delivery and significant declines on the latest complete day', () => {
  const result = detectAdvertisingDeliveryDrops([
    ...prior('stopped', 1200), ...prior('slower', 600), ...prior('steady', 650), ...prior('small', 60), active,
    { productId: 'slower', date, impressions: 100, clicks: 4 },
    { productId: 'slower', date, impressions: 50, clicks: 2 },
    { productId: 'stopped', date: today, impressions: 500, clicks: 20 },
  ], coverage, today)
  expect(result).toEqual([
    { productId: 'stopped', date, baselineFrom: from, baselineTo: '2026-12-01', typicalImpressions: 1200, impressions: 0, clicks: 0 },
    { productId: 'slower', date, baselineFrom: from, baselineTo: '2026-12-01', typicalImpressions: 600, impressions: 150, clicks: 6 },
  ])
})

it('waits for covered history and dated account traffic evidence', () => {
  const history = prior('stopped', 1200)
  expect(detectAdvertisingDeliveryDrops(history, coverage, today)).toEqual([])
  expect(detectAdvertisingDeliveryDrops([...history, active], { ...coverage, from: '2026-11-19' }, today)).toEqual([])
  expect(detectAdvertisingDeliveryDrops([...history, active], { ...coverage, to: '2026-12-01' }, today)).toEqual([])
})
