import { sponsoredWorkspaceSource } from '../../adapters/amazon-ads/workspaceSource'
import { toIndiaDateString } from '../../core/sync/planner'
import { advertisingEfficiencySignals } from '../../core/insights/advertisingEfficiency'
import type { SponsoredProductsReport } from '../../core/advertising/types'
import { detectAdvertisingDeliveryDrops } from '../../core/insights/advertisingDelivery'
import type { InventoryState } from '../../adapters/amazon-inventory/workspaceTypes'

export function advertisingDeliveryAlerts(report: SponsoredProductsReport, inventory: InventoryState | null, today: string) {
  const observations = report.rows.map(row => ({
    productId: row.advertisedAsin.trim().toUpperCase(), date: row.date, impressions: row.impressions, clicks: row.clicks,
  }))
  const coverage = { from: report.minDate, to: report.maxDate }
  const delivery = new Map(detectAdvertisingDeliveryDrops(observations, coverage, today).map(alert => [alert.productId, alert]))
  const source = sponsoredWorkspaceSource(report).dataset
  const dataset = { ...source, facts: source.facts.map((fact, index) => ({ ...fact, productId: observations[index].productId || null })) }
  const observedDate = toIndiaDateString(report.importedAt)
  const efficiency = observedDate ? advertisingEfficiencySignals(dataset, coverage, today, observedDate) : new Map<string, never[]>()
  const identities = new Set([...delivery.keys(), ...efficiency.keys()])
  if (!identities.size) return []

  const historicalSkus = new Map<string, Map<string, number>>()
  for (const row of report.rows) {
    const asin = row.advertisedAsin.trim().toUpperCase()
    if (!identities.has(asin) || !row.advertisedSku) continue
    const deliveryAlert = delivery.get(asin)
    const windows = efficiency.get(asin) ?? []
    const inDelivery = deliveryAlert && row.date >= deliveryAlert.baselineFrom && row.date <= deliveryAlert.date
    if (!inDelivery && !windows.some(signal => row.date >= signal.previousRange.from && row.date <= signal.range.to)) continue
    const skus = historicalSkus.get(asin) ?? new Map<string, number>()
    skus.set(row.advertisedSku, (skus.get(row.advertisedSku) ?? 0) + row.impressions)
    historicalSkus.set(asin, skus)
  }

  return [...identities].map(productId => {
    const items = inventory?.items.filter(item => item.asin?.toUpperCase() === productId) ?? []
    const fba = items.filter(item => item.fulfillmentChannel === 'FBA' && item.stockBasis === 'NETWORK_AVAILABLE')
    const fbaObservedAt = inventory?.sources.fba?.lastSuccess
    const listingObservedAt = inventory?.sources.listings?.lastSuccess
    const fbaOutOfStock = fbaObservedAt && fba.length > 0 && fba.every(item => item.quantities.available === 0)
    const listed = listingObservedAt ? items.filter(item => item.fulfillmentChannel === 'FBM' && (item.quantities.listed ?? 0) > 0) : []
    const sku = [...(historicalSkus.get(productId) ?? [])].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
    return {
      productId, delivery: delivery.get(productId), efficiency: efficiency.get(productId) ?? [], sku,
      title: items.find(item => item.title)?.title ?? sku ?? productId,
      fbaOutOfStockAt: fbaOutOfStock ? fbaObservedAt : null,
      merchantListingObservedAt: listed.length ? listingObservedAt : null,
    }
  })
}
