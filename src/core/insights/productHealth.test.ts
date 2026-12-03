import { expect, it } from 'vitest'
import { indexOrderHistory } from '../analytics/orderLifecycle'
import type { CanonicalFinancialEvent } from '../data/types'
import { compareProductHealth, detectProductHealthAlerts } from './productHealth'
import type { SkuProfitSummary } from '../analytics/orderProfit'

const product = (patch: Partial<SkuProfitSummary> = {}): SkuProfitSummary => ({
  sku: 'one', soldQuantity: 20, netDeliveredQuantity: 20, grossSales: 2000, customerRefunds: 0,
  rtoQuantity: 0, customerReturnQuantity: 0, marketplaceCharges: 100, shippingFees: 100, netCogs: 800,
  advertising: 0, reimbursements: 0, profit: 1000, profitReady: true, missingCost: false, profitPerDeliveredUnit: 50,
  ...patch,
} as SkuProfitSummary)

it('flags profit, fees and each return type with their measured evidence', () => {
  expect(compareProductHealth(product({
    netDeliveredQuantity: 16, customerRefunds: 400, rtoQuantity: 2, customerReturnQuantity: 2,
    marketplaceCharges: 300, profit: 400, profitPerDeliveredUnit: 25,
  }), product())).toEqual([
    { metric: 'profit', current: 25, previous: 50, largestContributor: { label: 'Refunds', amount: 25 } },
    { metric: 'fees', current: 20, previous: 10, largestContributor: { label: 'Marketplace charges', amount: 10 } },
    { metric: 'rto', current: 10, previous: 0 },
    { metric: 'customerReturns', current: 10, previous: 0 },
  ])
})

it('keeps profit unavailable with missing costs and skips thin samples', () => {
  expect(compareProductHealth(product({ missingCost: true, profitPerDeliveredUnit: -100, rtoQuantity: 2 }), product()).map(item => item.metric)).toEqual(['rto'])
  expect(compareProductHealth(product({ soldQuantity: 2, rtoQuantity: 2 }), product())).toEqual([])
  expect(detectProductHealthAlerts({ lifecycles: [], financialCoverage: [], purchaseCoverage: [], costs: [], policy: 'BLOCK', today: '2026-12-03', offsetMinutes: 330 })).toEqual([])
})

it('compares verified purchase weeks with the same follow-up and ignores later fees', () => {
  const orders = indexOrderHistory([
    ...orderEvents('previous', '2026-11-11', '2026-11-25', 100),
    ...orderEvents('current', '2026-11-18', '2026-12-02', 500),
    { ...eventBase, id: 'later-fee', orderId: 'previous', date: '2026-11-26', event: 'FEE', amountType: 'COMMISSION', amount: -700 },
  ])
  const coverage = [{ from: '2026-11-04T00:00:00Z', to: '2026-12-03T00:00:00Z' }]
  expect(detectProductHealthAlerts({ lifecycles: orders.lifecycles, financialCoverage: coverage, purchaseCoverage: coverage,
    costs: [{ sku: 'one', unitCost: 25, updatedAt: '' }], policy: 'BLOCK', today: '2026-12-03', offsetMinutes: 0,
  })).toMatchObject([{
    sku: 'one', followUpDays: 14, range: { from: '2026-11-12', to: '2026-11-18' },
    signals: [
      { metric: 'profit', current: 50, previous: 70, largestContributor: { label: 'Marketplace charges', amount: 20 } },
      { metric: 'fees', current: 25, previous: 5 },
    ],
  }])
})

const eventBase = {
  source: 'test', sourceDatasetId: 'test', sourceRow: 1, sku: 'one', quantity: null, amountClass: 'OPERATING' as const,
  state: null, city: null, status: 'Released', rawType: '', rawDescription: null, classified: true, raw: {},
}

function orderEvents(orderId: string, purchase: string, feeDate: string, fee: number): CanonicalFinancialEvent[] {
  return [
    { ...eventBase, id: `${orderId}-sale`, orderId, date: purchase, quantity: 20, event: 'SALE', amountType: 'PRODUCT_REVENUE', amount: 2000 },
    { ...eventBase, id: `${orderId}-fee`, orderId, date: feeDate, event: 'FEE', amountType: 'COMMISSION', amount: -fee },
  ]
}
