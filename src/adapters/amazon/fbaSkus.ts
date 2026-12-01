import type { CanonicalFinancialEvent, CanonicalOrder, CanonicalOrderItem } from '../../core/data/types'

type FulfillmentEvent = Pick<CanonicalFinancialEvent, 'sku' | 'fulfillmentType'>
type FulfillmentOrder = Pick<CanonicalOrder, 'fulfillmentType'> & { items?: readonly Pick<CanonicalOrderItem, 'sku'>[] }

function isAmazonFulfilled(value: string | null | undefined): boolean {
  const channel = value?.trim().toUpperCase()
  return channel === 'AFN' || channel === 'FBA' || channel === 'AMAZON'
}

/** Index exact SKUs with explicit FBA evidence anywhere in the active report. */
export function findFbaSkus(events: readonly FulfillmentEvent[], orders: readonly FulfillmentOrder[] = []): ReadonlySet<string> {
  const skus = new Set<string>()
  for (const event of events) {
    if (event.sku && isAmazonFulfilled(event.fulfillmentType)) skus.add(event.sku)
  }
  for (const order of orders) {
    if (!isAmazonFulfilled(order.fulfillmentType)) continue
    for (const item of order.items ?? []) {
      if (item.sku) skus.add(item.sku)
    }
  }
  return skus
}
