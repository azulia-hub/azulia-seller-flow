import { isCustomerSale } from '../../core/analytics/dashboardSummary'
import { createPulsePeriodEvaluator, type PulseScoreboardInput } from '../../core/analytics/pulseScoreboard'
import { summarizeProductProfitability } from '../../core/analytics/orderProfit'
import { orderDateFinancialProductsForAdvertising } from '../../core/advertising/workspaceFinancial'
import { getIndiaToday, indiaDateToUtcIso } from '../../core/sync/planner'
import { missingRanges } from '../../core/sync/ranges'
import type { WorkspaceFinancialContext } from './buildWorkspaceModel'

type FinancialInput = Pick<PulseScoreboardInput, 'events' | 'costs' | 'normalizeSku' | 'sourceOrders' | 'includeCustomerTax' | 'estimateMissingPrices'> & {
  policy: PulseScoreboardInput['missingCostPolicy']
  coverage?: PulseScoreboardInput['purchaseCoverage']
  uploadedFrom?: string | null
  uploadedTo?: string | null
  compatible: boolean
}

/** Evaluate the same order-date cohort and pending sales rules as the Dashboard. */
export function createAdvertisingFinancialContext(input: FinancialInput, asOf: string) {
  const evaluator = createPulsePeriodEvaluator({ ...input, missingCostPolicy: input.policy })
  const today = getIndiaToday(Date.parse(asOf))
  const sourceById = new Map(input.sourceOrders?.map(order => [order.orderId, order]))
  const knownProductIds = new Set(input.events.flatMap(event => event.sku && event.amountType === 'PRODUCT_REVENUE' ? [event.sku] : []))

  return ({ from, to }: { from: string; to: string }): WorkspaceFinancialContext => {
    const cohort = evaluator.selectCohort(from, to)
    const period = evaluator.evaluate('Ads', from, to, cohort)
    const products = summarizeProductProfitability(cohort.events, input.costs, input.policy, input.normalizeSku, { includeFeeOnlySkus: true })
    const pendingOrders = period.orders.filter(order => !order.isSettled && order.statusCategory !== 'CANCELED' && order.orderValue > 0)
    const pendingSales = pendingOrders.map(order => {
      const items = sourceById.get(order.orderId)?.items ?? []
      const productIds = [...new Set([...order.skus, ...items.flatMap(item => item.sku ? [item.sku] : [])])]
      return { productIds: items.some(item => !item.sku) ? [] : productIds, amount: order.orderValue }
    })
    const taxFreeProducts = orderDateFinancialProductsForAdvertising(cohort.events, products, false)
    const financialProducts = input.includeCustomerTax === false ? taxFreeProducts
      : orderDateFinancialProductsForAdvertising(cohort.events, products, true)
    const recordedSalesExcludingTax = {
      account: cohort.events.reduce((sum, event) =>
        event.amountType !== 'TAX' && isCustomerSale(event) ? sum + event.amount : sum, 0),
      byProduct: new Map(taxFreeProducts.map(product => [product.productId, product.totalProductSales])),
    }
    const represented = new Set(financialProducts.map(product => product.productId))
    const pendingProductIds = new Set(pendingSales.flatMap(order => order.productIds))
    const awaitingFinancials = [...pendingProductIds].filter(id => !represented.has(id)).map(productId => ({
      productId, totalProductSales: 0, contributionBeforeReportedAds: null, completeCosts: false,
    }))

    // A current-day snapshot can be used through the latest synced purchase time.
    const coverageEnd = to === today ? input.coverage?.filter(range => range.to >= indiaDateToUtcIso(to)).map(range => range.to).sort().at(-1)
      : new Date(Date.parse(indiaDateToUtcIso(to)) + 86400000).toISOString()
    const completeCoverage = input.coverage
      ? Boolean(coverageEnd && missingRanges({ from: indiaDateToUtcIso(from), to: coverageEnd }, input.coverage).length === 0)
      : Boolean(input.uploadedFrom && input.uploadedTo && input.uploadedFrom <= from && input.uploadedTo >= to)
    return { products: [...financialProducts, ...awaitingFinancials], accountSales: period.totalSales, recordedSalesExcludingTax, knownProductIds, pendingSales, awaitingFinancialProductIds: new Set(awaitingFinancials.map(product => product.productId)), completeCoverage, compatibleTaxBasis: input.compatible }
  }
}
