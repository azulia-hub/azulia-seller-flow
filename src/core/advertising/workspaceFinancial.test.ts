import { expect, it } from 'vitest'
import type { CanonicalFinancialEvent } from '../data/types'
import type { SkuProfitSummary } from '../analytics/orderProfit'
import { orderDateFinancialProductsForAdvertising } from './workspaceFinancial'

it('follows the Dashboard tax setting and restores only already-booked SKU ads', () => {
  const events = [{ sku: 'sku', event: 'SALE', amountType: 'PRODUCT_REVENUE', amount: 1000 }, { sku: 'sku', event: 'TAX', amountType: 'TAX', amount: 180, rawType: 'Order', id: 'sales-gst' }, { sku: 'sku', event: 'SALE', amountType: 'SHIPPING_REVENUE', amount: 50 }, { sku: 'sku', event: 'REFUND', amountType: 'PRODUCT_REVENUE', amount: -500 }, { sku: 'sku', event: 'SETTLEMENT', amountType: 'OTHER', amount: 9999 }] as unknown as CanonicalFinancialEvent[]
  const products = [{ sku: 'sku', grossSales: 1230, profit: 100, advertising: 20, profitReady: true, missingCost: false }] as SkuProfitSummary[]
  expect(orderDateFinancialProductsForAdvertising(events, products, false)).toEqual([{ productId: 'sku', totalProductSales: 1050, contributionBeforeReportedAds: 120, completeCosts: true }])
  expect(orderDateFinancialProductsForAdvertising(events, [{ ...products[0], missingCost: true }], true)[0].contributionBeforeReportedAds).toBeNull()
})
