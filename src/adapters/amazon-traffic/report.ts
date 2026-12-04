import { parseCsv } from '../../core/csv/parseCsv'
import { compareTraffic, type TrafficMetrics } from '../../core/insights/trafficAlerts'

const columns = {
  sessions: ['sessions - total', 'sessions'],
  pageViews: ['page views - total', 'page views'],
  conversion: ['unit session percentage', 'unit session %'],
  featuredOffer: ['featured offer (buy box) percentage', 'featured offer (buy box) percentage - total', 'buy box percentage'],
  units: ['units ordered'],
}
type TrafficRow = TrafficMetrics & { title: string }

export function parseTrafficReport(text: string) {
  const rows = new Map<string, TrafficRow>()
  for (const row of parseCsv(text)) {
    const fields = Object.fromEntries(Object.entries(row).map(([key, value]) => [key.toLowerCase().replace(/\s+/g, ' ').trim(), value]))
    const asin = (fields['(child) asin'] ?? fields['child asin'] ?? fields.asin)?.trim().toUpperCase()
    if (!asin || !/^[A-Z0-9]{10}$/.test(asin) || rows.has(asin)) {
      throw new Error('Use Sales and Traffic by Child Item CSVs with one row per child ASIN.')
    }
    const field = (names: string[], percentMax?: number) => {
      const raw = names.map(name => fields[name]).find(value => value !== undefined)
      if (!raw || !/^\d[\d,]*(?:\.\d+)?%?$/.test(raw) || (percentMax === undefined && raw.endsWith('%'))) return null
      const value = Number(raw.replace(/[,%]/g, ''))
      return Number.isFinite(value) && (percentMax === undefined ? Number.isSafeInteger(value) : value <= percentMax) ? value : null
    }
    const metrics = {
      sessions: field(columns.sessions), pageViews: field(columns.pageViews),
      conversion: field(columns.conversion, Infinity), featuredOffer: field(columns.featuredOffer, 100),
      units: field(columns.units),
    }
    if (Object.values(metrics).every(value => value === null)) throw new Error('The report has no readable Sales and Traffic metrics.')
    rows.set(asin, { title: fields.title || asin, ...metrics })
  }
  if (!rows.size) throw new Error('The Sales and Traffic CSV has no product rows.')
  return rows
}

export function compareTrafficReports(previous: string, current: string) {
  const old = parseTrafficReport(previous)
  const next = parseTrafficReport(current)
  const alerts = compareTrafficRows(old, next)
  if (![...next.keys()].some(asin => old.has(asin))) throw new Error('The two reports do not contain any matching child ASINs.')
  return alerts
}

export function compareTrafficRows(old: ReadonlyMap<string, TrafficMetrics>, next: ReadonlyMap<string, TrafficMetrics & { title?: string }>) {
  const matched = [...next].filter(([asin]) => old.has(asin))
  return matched.flatMap(([asin, product]) => {
    const signals = compareTraffic(old.get(asin)!, product)
    return signals.length ? [{ asin, title: product.title ?? asin, signals }] : []
  })
}

export interface SavedTrafficComparison {
  readonly end: string
  readonly previousCsv: string
  readonly currentCsv: string
  readonly alerts: ReturnType<typeof compareTrafficReports>
}
