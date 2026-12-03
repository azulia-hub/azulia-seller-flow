import { parseCsv } from '../../core/csv/parseCsv'
import { compareTraffic, type TrafficMetrics } from '../../core/insights/trafficAlerts'
import { trafficIssue } from '../../core/insights/trafficAlerts'
import { notifyProductAlerts } from '../device/productAlerts'

const columns = {
  sessions: ['sessions - total', 'sessions'],
  pageViews: ['page views - total', 'page views'],
  conversion: ['unit session percentage', 'unit session %'],
  featuredOffer: ['featured offer (buy box) percentage', 'featured offer (buy box) percentage - total', 'buy box percentage'],
  units: ['units ordered'],
}
type TrafficRow = TrafficMetrics & { title: string }

function report(text: string) {
  const rows = new Map<string, TrafficRow>()
  for (const row of parseCsv(text)) {
    const fields = Object.fromEntries(Object.entries(row).map(([key, value]) => [key.toLowerCase().replace(/\s+/g, ' ').trim(), value]))
    const asin = (fields['(child) asin'] ?? fields['child asin'] ?? fields.asin)?.toUpperCase()
    if (!asin || !/^[A-Z0-9]{10}$/.test(asin) || rows.has(asin)) {
      throw new Error('Use Sales and Traffic by Child Item CSVs with one row per child ASIN.')
    }
    const field = (names: string[], percent = false) => {
      const raw = names.map(name => fields[name]).find(value => value !== undefined)
      if (!raw || !/^\d[\d,]*(?:\.\d+)?%?$/.test(raw) || (!percent && raw.endsWith('%'))) return null
      const value = Number(raw.replace(/[,%]/g, ''))
      return Number.isFinite(value) && (percent ? value <= 100 : Number.isSafeInteger(value)) ? value : null
    }
    const metrics = {
      sessions: field(columns.sessions), pageViews: field(columns.pageViews),
      conversion: field(columns.conversion, true), featuredOffer: field(columns.featuredOffer, true),
      units: field(columns.units),
    }
    if (Object.values(metrics).every(value => value === null)) throw new Error('The report has no readable Sales and Traffic metrics.')
    rows.set(asin, { title: fields.title || asin, ...metrics })
  }
  if (!rows.size) throw new Error('The Sales and Traffic CSV has no product rows.')
  return rows
}

export function compareTrafficReports(previous: string, current: string) {
  const old = report(previous)
  const next = report(current)
  const matched = [...next].filter(([asin]) => old.has(asin))
  if (!matched.length) throw new Error('The two reports do not contain any matching child ASINs.')
  return matched.flatMap(([asin, product]) => {
    const signals = compareTraffic(old.get(asin)!, product)
    return signals.length ? [{ asin, title: product.title, signals }] : []
  })
}

export interface SavedTrafficComparison {
  readonly end: string
  readonly previousCsv: string
  readonly currentCsv: string
  readonly alerts: ReturnType<typeof compareTrafficReports>
}

export function notifyTrafficComparison(account: string, comparison: SavedTrafficComparison) {
  return notifyProductAlerts(account, 'traffic', comparison.alerts.flatMap(alert => alert.signals.map(signal => ({
    key: `${alert.asin}:${signal.metric}`, title: alert.title, issue: trafficIssue[signal.metric],
  }))))
}
