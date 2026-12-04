import { canonicalDateKey } from '../analytics/dashboardSummary'
import { summarizeProductProfitability, type SkuProfitSummary } from '../analytics/orderProfit'
import { productHistoryCoverage } from '../analytics/productPerformance'
import { previousEqualRange, shiftDate, type DateRange } from '../analytics/timePeriods'
import type { OrderLifecycle } from '../analytics/orderLifecycle'
import type { MissingCostPolicy } from '../costs/calculateCosts'
import type { ProductCost } from '../costs/types'
import type { SyncRange } from '../sync/ranges'

export interface ProductHealthSignal {
  readonly metric: 'profit' | 'fees' | 'rto' | 'customerReturns'
  readonly current: number
  readonly previous: number
  readonly largestContributor?: { label: string; amount: number }
}

export interface ProductHealthAlert {
  readonly sku: string
  readonly range: DateRange
  readonly previousRange: DateRange
  readonly followUpDays: number
  readonly signals: readonly ProductHealthSignal[]
}

export const financialIssue = { profit: 'Profit per delivered unit fell', fees: 'Fees per sold unit rose', rto: 'RTO rate rose', customerReturns: 'Customer return rate rose' }

export function productHealthEvidenceRange(today: string): DateRange {
  return { from: shiftDate(today, -28), to: shiftDate(today, -1) }
}

function profitContributor(now: SkuProfitSummary, old: SkuProfitSummary) {
  const components = (p: SkuProfitSummary) => {
    const known = [
      { label: 'Gross sales', amount: p.grossSales },
      { label: 'Refunds', amount: -(p.customerRefunds ?? p.orders.reduce((sum, order) => sum + order.refunds, 0)) },
      { label: 'Marketplace charges', amount: -p.marketplaceCharges },
      { label: 'Shipping fees', amount: -p.shippingFees },
      { label: 'Inventory cost', amount: -p.netCogs },
      { label: 'Booked advertising', amount: -p.advertising },
      { label: 'Reimbursements', amount: p.reimbursements },
    ]
    return [...known, { label: 'Other recorded activity', amount: p.profit - known.reduce((sum, item) => sum + item.amount, 0) }]
  }
  const previous = components(old)
  return components(now).map(({ label, amount }, i) => ({
    label, amount: previous[i].amount / old.netDeliveredQuantity - amount / now.netDeliveredQuantity,
  })).sort((a, b) => b.amount - a.amount)[0]
}

export function compareProductHealth(now: SkuProfitSummary, old: SkuProfitSummary): ProductHealthSignal[] {
  if (now.soldQuantity < 10 || old.soldQuantity < 10) return []
  const signals: ProductHealthSignal[] = []
  if (now.profitReady && old.profitReady && !now.missingCost && !old.missingCost &&
      now.profitPerDeliveredUnit !== null && old.profitPerDeliveredUnit !== null) {
    const current = now.profitPerDeliveredUnit, previous = old.profitPerDeliveredUnit
    if (previous - current >= Math.max(10, Math.abs(previous) * 0.2)) {
      signals.push({ metric: 'profit', current, previous, largestContributor: profitContributor(now, old) })
    }
  }

  const fees = (row: SkuProfitSummary) => (row.marketplaceCharges + row.shippingFees) / row.soldQuantity
  const currentFees = fees(now), previousFees = fees(old)
  if (currentFees - previousFees >= Math.max(5, Math.abs(previousFees) * 0.2)) {
    const marketplaceIncrease = now.marketplaceCharges / now.soldQuantity - old.marketplaceCharges / old.soldQuantity
    const shippingIncrease = now.shippingFees / now.soldQuantity - old.shippingFees / old.soldQuantity
    const largestContributor = marketplaceIncrease >= shippingIncrease
      ? { label: 'Marketplace charges', amount: marketplaceIncrease }
      : { label: 'Shipping fees', amount: shippingIncrease }
    signals.push({ metric: 'fees', current: currentFees, previous: previousFees, largestContributor })
  }
  const returnIncrease = (metric: 'rto' | 'customerReturns', count: number, previousCount: number) => {
    const current = count / now.soldQuantity * 100, previous = previousCount / old.soldQuantity * 100
    if (count >= 2 && current - previous >= 5) signals.push({ metric, current, previous })
  }
  returnIncrease('rto', now.rtoQuantity, old.rtoQuantity)
  returnIncrease('customerReturns', now.customerReturnQuantity, old.customerReturnQuantity)
  return signals
}

/** Complete purchase weeks with the same recorded follow-up for every order. */
export function detectProductHealthAlerts(input: {
  lifecycles: readonly OrderLifecycle[]
  financialCoverage: readonly SyncRange[] | undefined
  purchaseCoverage: readonly SyncRange[] | undefined
  costs: readonly ProductCost[]
  policy: MissingCostPolicy
  normalizeSku?: (sku: string) => string
  today: string
  offsetMinutes: number
}): ProductHealthAlert[] {
  const followUpDays = 14
  const end = shiftDate(input.today, -followUpDays - 1)
  const range = { from: shiftDate(end, -6), to: end }
  const previousRange = previousEqualRange(range)
  const evidenceRange = productHealthEvidenceRange(input.today)
  if (productHistoryCoverage(evidenceRange, input.financialCoverage, input.purchaseCoverage, input.offsetMinutes) !== 'DOWNLOADED') return []

  function summarize(dates: DateRange) {
    const events = input.lifecycles.flatMap(order => {
      if (!order.saleDate || order.saleDate < dates.from || order.saleDate > dates.to) return []
      const cutoff = shiftDate(order.saleDate, followUpDays)
      return order.events.filter(event => {
        const date = canonicalDateKey(event.date)
        return date && date <= cutoff
      })
    })
    return summarizeProductProfitability(events, input.costs, input.policy, input.normalizeSku)
  }
  const previous = new Map(summarize(previousRange).map(row => [row.sku, row]))
  return summarize(range).flatMap(row => {
    const before = previous.get(row.sku)
    const signals = before ? compareProductHealth(row, before) : []
    return signals.length ? [{ sku: row.sku, range, previousRange, followUpDays, signals }] : []
  }).sort((a, b) => b.signals.length - a.signals.length || a.sku.localeCompare(b.sku))
}
