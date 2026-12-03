import { shiftDate } from '../analytics/timePeriods'

export interface DeliveryObservation {
  readonly productId: string
  readonly date: string
  readonly impressions: number
  readonly clicks: number
}

export interface DeliveryAlert {
  readonly productId: string
  readonly date: string
  readonly baselineFrom: string
  readonly baselineTo: string
  readonly typicalImpressions: number
  readonly impressions: number
  readonly clicks: number
}

const median = (values: number[]) => {
  values.sort((a, b) => a - b)
  return (values[Math.floor(values.length / 2)] + values[Math.floor((values.length - 1) / 2)]) / 2
}

/** Compare completed report days with a product's own recent delivery. */
export function detectAdvertisingDeliveryDrops(
  observations: readonly DeliveryObservation[],
  coverage: { from: string; to: string },
  today: string,
): DeliveryAlert[] {
  const date = shiftDate(today, -1)
  const baselineFrom = shiftDate(date, -14)
  const baselineTo = shiftDate(date, -1)
  if (coverage.from > baselineFrom || coverage.to < date) return []

  const products = new Map<string, Map<string, { impressions: number; clicks: number }>>()
  const activeDays = new Set<string>()
  for (const row of observations) {
    if (row.date < baselineFrom || row.date > date) continue
    if (row.impressions > 0) activeDays.add(row.date)
    if (!row.productId) continue

    const days = products.get(row.productId) ?? new Map()
    const totals = days.get(row.date) ?? { impressions: 0, clicks: 0 }
    totals.impressions += row.impressions
    totals.clicks += row.clicks
    days.set(row.date, totals)
    products.set(row.productId, days)
  }

  // Wait for evidence that the latest report day contains delivered traffic.
  if (!activeDays.has(date)) return []
  const baselineDays = Array.from({ length: 14 }, (_, index) => shiftDate(baselineFrom, index))
  const alerts: DeliveryAlert[] = []
  for (const [productId, days] of products) {
    const current = days.get(date) ?? { impressions: 0, clicks: 0 }
    const prior = baselineDays.map(day => days.get(day)?.impressions ?? 0)
    const typicalImpressions = median(prior)
    if (typicalImpressions >= 100 && current.impressions <= typicalImpressions / 4) {
      alerts.push({ productId, date, baselineFrom, baselineTo, typicalImpressions, ...current })
    }
  }
  return alerts.sort((a, b) => (b.typicalImpressions - b.impressions) - (a.typicalImpressions - a.impressions) || a.productId.localeCompare(b.productId))
}
