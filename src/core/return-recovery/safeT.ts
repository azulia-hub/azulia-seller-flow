import type { CanonicalFinancialEvent } from '../data/types'

export interface SafeTWatch {
  orderId: string
  sku: string
  status: 'WATCHING' | 'ELIGIBLE' | 'FILED'
  claimId: string
  acknowledged?: readonly string[]
}

export function safeTRefund(watch: Pick<SafeTWatch, 'orderId' | 'sku'>, events: readonly CanonicalFinancialEvent[], knownSkus: readonly string[] = [], unknownItems = false) {
  const skus = new Set(events.filter(event => event.orderId === watch.orderId && event.amountType === 'PRODUCT_REVENUE' && event.event === 'SALE' && event.sku).map(event => event.sku))
  for (const sku of knownSkus) skus.add(sku)
  const matched: CanonicalFinancialEvent[] = []
  let ambiguous = false
  for (const event of events) {
    if (event.orderId !== watch.orderId || event.event !== 'REFUND' || event.amountType !== 'PRODUCT_REVENUE' ||
        event.amountClass !== 'OPERATING' || event.releaseState !== 'RELEASED' || !Number.isFinite(event.amount) || event.amount >= 0) continue
    if (watch.sku && event.sku && event.sku !== watch.sku) continue
    if ((!watch.sku && (skus.size !== 1 || unknownItems)) || (!event.sku && (unknownItems || skus.size !== 1 || (watch.sku && !skus.has(watch.sku))))) {
      ambiguous = true
      continue
    }
    matched.push(event)
  }
  const ids = [...new Set(matched.map(event => event.sourceTransactionId || event.id))].sort()
  return { ids, ambiguous, amount: Math.round(matched.reduce((sum, event) => sum - event.amount, 0) * 100) / 100,
    postedAt: matched.map(event => event.date).sort().at(-1) ?? null }
}
