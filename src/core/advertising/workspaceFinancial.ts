import { isCustomerSale } from '../analytics/dashboardSummary'
import type { CanonicalFinancialEvent } from '../data/types'
import type { SkuProfitSummary } from '../analytics/orderProfit'
import type { AdvertisingFinancialProduct } from './workspace'

/** SKU sales use the Dashboard's gross sales basis where the financial record can be assigned to a SKU. */
export function orderDateFinancialProductsForAdvertising(events: readonly CanonicalFinancialEvent[], products: readonly SkuProfitSummary[], includeCustomerTax: boolean): readonly AdvertisingFinancialProduct[] {
  const orderSkus = new Map<string, Set<string>>()
  if (!includeCustomerTax) for (const event of events) {
    if (!event.orderId || !event.sku || event.amountType !== 'PRODUCT_REVENUE') continue
    const skus = orderSkus.get(event.orderId) ?? new Set<string>()
    skus.add(event.sku)
    orderSkus.set(event.orderId, skus)
  }
  const taxes = new Map<string, number>()
  if (!includeCustomerTax) for (const event of events) {
    if (event.amountType !== 'TAX' || !isCustomerSale(event)) continue
    const linked = event.orderId ? orderSkus.get(event.orderId) : undefined
    const sku = event.sku || (linked?.size === 1 ? linked.values().next().value : undefined)
    if (sku) taxes.set(sku, (taxes.get(sku) ?? 0) + event.amount)
  }
  return products.map(product => ({
    productId: product.sku,
    totalProductSales: Math.max(0, Math.round((product.grossSales - (taxes.get(product.sku) ?? 0)) * 100) / 100),
    contributionBeforeReportedAds: product.profitReady && !product.missingCost ? product.profit + product.advertising : null,
    completeCosts: product.profitReady && !product.missingCost,
  }))
}
