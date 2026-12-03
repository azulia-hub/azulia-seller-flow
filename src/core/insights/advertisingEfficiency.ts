import { advertisingDimensions, type AdvertisingDataset } from '../advertising/workspace'
import { previousEqualRange, shiftDate, type DateRange } from '../analytics/timePeriods'

export interface EfficiencySignal {
  readonly metric: 'cpc' | 'spend' | 'purchaseRate' | 'acos'
  readonly current: number
  readonly previous: number
  readonly range: DateRange
  readonly previousRange: DateRange
  readonly orders?: { current: number; previous: number; clicks: number; previousClicks: number }
}

export function advertisingEfficiencySignals(dataset: AdvertisingDataset, coverage: DateRange, today: string, observedDate: string) {
  const alerts = new Map<string, EfficiencySignal[]>()
  function compare(end: string, mature: boolean) {
    const range = { from: shiftDate(end, -6), to: end }
    const previousRange = previousEqualRange(range)
    if (coverage.from > previousRange.from || coverage.to < end) return

    const groups = (dates: DateRange) => advertisingDimensions(dataset, { ...dates, scope: { kind: 'ACCOUNT' } }, 'productId')
    const prior = new Map(groups(previousRange).map(row => [row.id, row.metrics]))
    const current = groups(range)
    if (!current.some(row => (row.metrics.clicks ?? 0) > 0)) return
    for (const { id, metrics: now } of current) {
      const old = prior.get(id)
      if (!id || !old || (now.clicks ?? 0) < 20 || (old.clicks ?? 0) < 20) continue
      const signals: EfficiencySignal[] = []
      const add = (metric: EfficiencySignal['metric'], current: number, previous: number) => {
        const orders = metric === 'purchaseRate' && now.purchases !== null && old.purchases !== null && now.clicks !== null && old.clicks !== null
          ? { current: now.purchases, previous: old.purchases, clicks: now.clicks, previousClicks: old.clicks } : undefined
        signals.push({ metric, current, previous, range, previousRange, orders })
      }

      if (!mature) {
        if (now.cpc !== null && old.cpc !== null && old.cpc > 0 && now.cpc >= old.cpc * 1.3 && now.cpc - old.cpc >= 1) add('cpc', now.cpc, old.cpc)
        if (now.spend !== null && old.spend !== null && old.spend > 0 && now.spend >= old.spend * 1.4 && now.spend - old.spend >= 150) add('spend', now.spend, old.spend)
      } else {
        if (now.conversionRate !== null && old.conversionRate !== null && (old.purchases ?? 0) >= 5 &&
          (now.purchases ?? 0) < (old.purchases ?? 0) && now.conversionRate <= old.conversionRate * 0.6 && old.conversionRate - now.conversionRate >= 2) add('purchaseRate', now.conversionRate, old.conversionRate)
        if (now.acos !== null && old.acos !== null && old.acos > 0 && (now.purchases ?? 0) >= 3 && (old.purchases ?? 0) >= 3 &&
          now.acos >= old.acos * 1.3 && now.acos - old.acos >= 10) add('acos', now.acos, old.acos)
      }
      if (signals.length) alerts.set(id, [...(alerts.get(id) ?? []), ...signals])
    }
  }

  const reportDay = coverage.to < shiftDate(today, -1) ? coverage.to : shiftDate(today, -1)
  const matureEnd = shiftDate(observedDate < today ? observedDate : today, -dataset.attributionDays - 1)
  compare(reportDay, false)
  compare(coverage.to < matureEnd ? coverage.to : matureEnd, true)
  return alerts
}
export const adsEfficiencyIssue = { cpc: 'Cost per click rose', spend: 'Ad spend rose', purchaseRate: 'Ad purchase rate fell', acos: 'ACOS rose' }
