import { trafficView, type SavedTraffic } from '../adapters/amazon-traffic/sync'
import { savedAndroidAdsReport } from '../adapters/amazon-ads/native'
import type { InventoryState } from '../adapters/amazon-inventory/workspaceTypes'
import { applyClassificationRules } from '../core/classification/classificationRules'
import { normalizeAmazonSku } from '../adapters/amazon/unifiedTransactionAdapter'
import { toUnifiedReport } from '../adapters/amazon-report-sync/toUnifiedReport'
import type { SyncSnapshot } from '../adapters/amazon-report-sync/protocol'
import type { DeviceSettings } from '../core/settings/deviceSettings'
import { indexOrderHistory } from '../core/analytics/orderLifecycle'
import { productHistoryCoverage } from '../core/analytics/productPerformance'
import { shiftDate } from '../core/analytics/timePeriods'
import { detectProductHealthAlerts, financialIssue, productHealthEvidenceRange } from '../core/insights/productHealth'
import { adsEfficiencyIssue } from '../core/insights/advertisingEfficiency'
import { advertisingDeliveryAlerts } from '../app/advertising/deliveryAlerts'
import { notifyProductDigest, type ProductNotice } from '../adapters/device/productAlerts'
import { readDeviceEntry } from '../adapters/device/workspace'
import { trafficIssue } from '../core/insights/trafficAlerts'

async function financialNotices(source: SyncSnapshot, settings: DeviceSettings, today: string) {
  if (productHistoryCoverage(productHealthEvidenceRange(today), source.coverage, source.purchaseCoverage, 330) !== 'DOWNLOADED') return []
  const dataset = applyClassificationRules(toUnifiedReport(source).dataset, settings.rules)
  const { lifecycles } = indexOrderHistory(dataset.events, dataset.orders)
  const alerts = detectProductHealthAlerts({
    lifecycles, financialCoverage: source.coverage, purchaseCoverage: source.purchaseCoverage,
    costs: settings.costs, policy: settings.missingCostPolicy, normalizeSku: normalizeAmazonSku, today, offsetMinutes: 330,
  })
  return alerts.flatMap(alert => alert.signals.map(signal => ({
    key: `financial:${alert.sku}:${signal.metric}`, title: alert.sku, issue: financialIssue[signal.metric],
  })))
}

async function advertisingNotices(account: string, today: string) {
  const report = await savedAndroidAdsReport()
  if (!report || report.minDate > shiftDate(today, -15) || report.maxDate < shiftDate(today, -1)) return []
  const { value: inventory } = await readDeviceEntry<InventoryState>(`inventory:${account}`)
  const alerts = advertisingDeliveryAlerts(report, inventory, today)
  return alerts.flatMap(alert => {
    const prefix = `ads:${report.id}:${alert.productId}`
    return [
      ...(alert.delivery ? [{ key: `${prefix}:delivery`, title: alert.title, issue: alert.delivery.impressions === 0 ? 'Ads received zero impressions' : 'Ad impressions dropped' }] : []),
      ...alert.efficiency.map(signal => ({ key: `${prefix}:${signal.metric}`, title: alert.title, issue: adsEfficiencyIssue[signal.metric] })),
    ]
  })
}

async function trafficNotices(account: string) {
  const { value } = await readDeviceEntry<SavedTraffic>(`traffic-comparison:${account}`)
  const comparison = trafficView(value)
  return comparison?.comparisonReady ? comparison.alerts.flatMap(alert => alert.signals.map(signal => ({
    key: `traffic:${alert.asin}:${signal.metric}`, title: alert.title, issue: trafficIssue[signal.metric],
  }))) : []
}

export async function notifyWeeklyProductDigest(source: SyncSnapshot, settings: DeviceSettings, today: string, inventoryNotices: readonly ProductNotice[]) {
  const account = source.connectionKey
  const results = await Promise.allSettled([financialNotices(source, settings, today), advertisingNotices(account, today), trafficNotices(account)])
  await notifyProductDigest(account, [...inventoryNotices, ...results.flatMap(result => result.status === 'fulfilled' ? result.value : [])])
}
