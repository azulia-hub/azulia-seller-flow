import { describe, expect, it } from 'vitest'
import type { CanonicalFinancialEvent } from '../data/types'
import { buildReturnTrend, filterSkuReturns, summarizeReturns } from './returnSummary'

const base = { source: 'x', sourceDatasetId: 'd', sourceRow: 1, date: '1 Aug 2026', sku: 'A', quantity: 1, amountClass: 'OPERATING' as const, state: null, city: null, status: null, rawType: '', rawDescription: null, classified: true, raw: {} }
const events: CanonicalFinancialEvent[] = [
  { ...base, sourceRow: 1, city: 'Old city', state: 'Old state', id: 'sale1', orderId: '1', event: 'SALE', amount: 100, amountType: 'PRODUCT_REVENUE' },
  { ...base, sourceRow: 2, city: 'Pune', state: 'Maharashtra', id: 'refund1', orderId: '1', event: 'REFUND', amount: -100, amountType: 'PRODUCT_REVENUE', returnType: 'RTO', returnEvidence: 'reversal' },
  { ...base, sourceRow: 3, id: 'reverse1', orderId: '1', event: 'FEE', quantity: null, amount: 20, amountType: 'SHIPPING_FEE' },
  { ...base, sourceRow: 4, id: 'sale2', orderId: '2', event: 'SALE', amount: 200, amountType: 'PRODUCT_REVENUE' },
  { ...base, sourceRow: 5, id: 'refund2', orderId: '2', event: 'REFUND', amount: -200, amountType: 'PRODUCT_REVENUE', returnType: 'CUSTOMER_RETURN' },
  { ...base, sourceRow: 5, id: 'fee2', orderId: '2', event: 'FEE', quantity: null, amount: -10, amountType: 'COMMISSION' },
  { ...base, sourceRow: 6, id: 'reimbursement2', orderId: '2', event: 'REIMBURSEMENT', quantity: null, amount: 50, amountType: 'OTHER' },
]

describe('return summary', () => {
  it('separates adapter-classified RTO and customer returns with related charges', () => {
    const summary = summarizeReturns(events, [{ sku: 'A', unitCost: 40, updatedAt: '' }])
    expect(summary).toMatchObject({ totalQuantity: 2, rtoQuantity: 1, customerReturnQuantity: 1, rtoValue: 100, customerReturnValue: 200, rtoShare: 50, customerReturnShare: 50, returnRate: 100, rtoRate: 50, returnedOrderRate: 100, netShipping: 20, marketplaceCharges: -10, cogsRecovered: 0, reimbursements: 50, returnLossBeforeReimbursement: 290, returnLossAfterReimbursement: 240, rtoLoss: 80, customerReturnLoss: 160 })
    expect(summary.skuSummaries[0]).toMatchObject({ sku: 'A', soldQuantity: 2, returnedQuantity: 2, returnRate: 100, rtoQuantity: 1, customerReturnQuantity: 1, refundValue: 300, cogsRecovered: 0, reimbursements: 50, returnLoss: 240, lossByType: { RTO: 80, CUSTOMER_RETURN: 160, UNKNOWN: 0 } })
    expect(summary.orders.find((order) => order.orderId === '1')).toMatchObject({ city: 'Pune', state: 'Maharashtra' })
  })

  it('keeps unit rate separate from returned-order rate', () => {
    const multiUnitSale = events.map((event) => event.id === 'sale2' ? { ...event, quantity: 3 } : event)
    expect(summarizeReturns(multiUnitSale)).toMatchObject({ returnRate: 50, rtoRate: 25, returnedOrderRate: 100 })
  })

  it('builds trends and applies reusable SKU filters', () => {
    expect(buildReturnTrend(events, 'DAY')[0]).toMatchObject({ period: '2026-08-01', soldQuantity: 2, returnedQuantity: 2, rtoQuantity: 1, customerReturnQuantity: 1 })
    const skus = summarizeReturns(events).skuSummaries
    expect(filterSkuReturns(skus, { search: 'a', type: 'RTO', minimumReturnRate: 50 })).toHaveLength(1)
    expect(filterSkuReturns(skus, { type: 'UNKNOWN' })).toHaveLength(0)
  })

  it('incorporates physical warehouse return inspections when provided', () => {
    const costs = [{ sku: 'A', unitCost: 40, updatedAt: '' }]
    // Order 1 is confirmed SELLABLE with 0 repair
    // Order 2 is DAMAGED with 0 recovered value, 0 repair
    const inspections = {
      '1': {
        identity: { sellerAccount: 'seller', marketplace: 'amazon.in', orderId: '1', sku: 'A' },
        returnedQuantity: 1,
        dispositions: [{
          id: 'd1',
          state: 'SELLABLE' as const,
          quantity: 1,
          recoveredValue: 40,
          repairExpense: 0,
          repairConfirmed: true,
          inspectedAt: '2026-08-02',
        }],
        overallStatus: 'CONFIRMED' as const,
        updatedAt: '2026-08-02',
        version: 1,
      },
      '2': {
        identity: { sellerAccount: 'seller', marketplace: 'amazon.in', orderId: '2', sku: 'A' },
        returnedQuantity: 1,
        dispositions: [{
          id: 'd2',
          state: 'DAMAGED' as const,
          quantity: 1,
          recoveredValue: 0,
          repairExpense: 0,
          repairConfirmed: true,
          inspectedAt: '2026-08-02',
        }],
        overallStatus: 'CONFIRMED' as const,
        updatedAt: '2026-08-02',
        version: 1,
      },
    }

    const summary = summarizeReturns(events, costs, sku => sku, undefined, inspections)
    // Order 1: cogsRecovered = 40. Order 2: cogsRecovered = 0. Total cogsRecovered = 40 (vs 80 in legacy)
    expect(summary.cogsRecovered).toBe(40)
    expect(summary.totalRepairExpense).toBe(0)
    expect(summary.skuSummaries[0].lossByType).toEqual({ RTO: 40, CUSTOMER_RETURN: 160, UNKNOWN: 0 })
    const mixed = summarizeReturns(events.map(event => event.orderId === '2' ? { ...event, orderId: '1', sku: 'B' } : event), costs, sku => sku, undefined, inspections)
    expect(mixed.skuSummaries.find(sku => sku.sku === 'A')?.lossByType.RTO).toBe(40)
    expect(mixed.skuSummaries.find(sku => sku.sku === 'B')).toMatchObject({ cogsRecovered: 0, lossByType: { CUSTOMER_RETURN: 160 } })
    expect(mixed.returnLossAfterReimbursement).toBe(200)
    expect(summary.orders.find(o => o.orderId === '1')?.cogsRecovered).toBe(40)
    expect(summary.orders.find(o => o.orderId === '2')?.cogsRecovered).toBe(0)
  })
})
