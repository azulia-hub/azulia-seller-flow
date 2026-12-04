import type { PilotCredentials } from '../amazon-api/authorization'
import { SourceError, sourceAccessToken } from '../amazon-api/reader'
import { object, text } from '../amazon-report-sync/money'
import { shiftDate } from '../../core/analytics/timePeriods'
import type { TrafficMetrics } from '../../core/insights/trafficAlerts'

const reportType = 'GET_SALES_AND_TRAFFIC_REPORT'
const marketplace = 'A21TJRUUN4KGV'
const path = 'https://sellingpartnerapi-eu.amazon.com/reports/2021-06-30'
const maxBytes = 16 * 1024 * 1024
export type TrafficJob = { step: 'start'; end: string } | { step: 'status'; id: string } | { step: 'document'; id: string; end: string }
export type TrafficRows = Record<string, TrafficMetrics>

export function parseTrafficDocument(value: unknown, end: string): TrafficRows {
  const report = object(value)
  const spec = object(report.reportSpecification)
  const options = object(spec.reportOptions)
  if (spec.reportType !== reportType || options.asinGranularity !== 'CHILD' || options.dateGranularity !== 'DAY' ||
    !Array.isArray(spec.marketplaceIds) || spec.marketplaceIds.length !== 1 || spec.marketplaceIds[0] !== marketplace ||
    text(spec.dataStartTime).slice(0, 10) !== shiftDate(end, -6) || text(spec.dataEndTime).slice(0, 10) !== end) {
    throw new SourceError('Amazon returned unexpected traffic report coverage.')
  }
  const entries = report.salesAndTrafficByAsin
  if (!Array.isArray(entries)) throw new SourceError('Amazon returned an unrecognized Sales and Traffic report.')
  const rows: TrafficRows = {}
  const metric = (value: unknown, whole = false, max = Infinity) =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max && (!whole || Number.isSafeInteger(value)) ? value : null
  for (const entry of entries) {
    const row = object(entry), asin = text(row.childAsin).toUpperCase(), traffic = object(row.trafficByAsin)
    if (!/^[A-Z0-9]{10}$/.test(asin) || rows[asin]) throw new SourceError('Amazon returned invalid or duplicate child ASINs.')
    rows[asin] = {
      sessions: metric(traffic.sessions, true),
      pageViews: metric(traffic.pageViews, true),
      conversion: metric(traffic.unitSessionPercentage),
      featuredOffer: metric(traffic.buyBoxPercentage, false, 100),
      units: metric(object(row.salesByAsin).unitsOrdered, true),
    }
  }
  return rows
}

async function boundedJson(stream: ReadableStream<Uint8Array> | null, limit: number) {
  if (!stream) throw new SourceError('Amazon returned an empty traffic response.')
  const reader = stream.getReader(), decoder = new TextDecoder('utf-8', { fatal: true })
  let size = 0, result = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return JSON.parse(result + decoder.decode()) as unknown
      size += value.byteLength
      if (size > limit) throw new SourceError('Amazon traffic report exceeds the supported size.', 3600)
      result += decoder.decode(value, { stream: true })
    }
  } finally { await reader.cancel() }
}

export function createTrafficReader(credentials: PilotCredentials, request: typeof fetch = fetch, sessionToken?: string) {
  let token = sessionToken, tokenUntil = sessionToken ? Infinity : 0
  async function api(endpoint: string, signal: AbortSignal, body?: object) {
    if (!token || tokenUntil <= Date.now()) {
      token = await sourceAccessToken(credentials, request)
      tokenUntil = Date.now() + 45 * 60000
    }
    const response = await request(path + endpoint, {
      redirect: 'error', signal, method: body ? 'POST' : 'GET',
      headers: { 'x-amz-access-token': token, 'Content-Type': 'application/json', 'User-Agent': 'Azulia/0.2' },
      body: body ? JSON.stringify(body) : undefined,
    })
    if (!response.ok) {
      await response.body?.cancel()
      if (response.status === 401 && !sessionToken) tokenUntil = 0
      const forbidden = response.status === 403
      throw new SourceError(forbidden
        ? 'Amazon denied Sales and Traffic access. Enable Brand Analytics for this SP-API app and reauthorize the Amazon connection.'
        : 'Amazon Sales and Traffic is temporarily unavailable. Sync will retry.',
      Math.max(forbidden ? 3600 : 60, Number(response.headers.get('retry-after')) || 0), response.status)
    }
    return object(await boundedJson(response.body, 32768))
  }

  return async (job: TrafficJob, parent: AbortSignal): Promise<Record<string, unknown>> => {
    const signal = AbortSignal.any([parent, AbortSignal.timeout(30000)])
    if (job.step === 'start') {
      const end = job.end, time = Date.parse(end)
      if (!/^\d{4}-\d{2}-\d{2}$/.test(end) || !Number.isFinite(time) || time > Date.now() - 86400000 || time < Date.now() - 60 * 86400000 || new Date(time).toISOString().slice(0, 10) !== end) {
        throw new SourceError('Unsupported traffic report dates.', 3600, 400)
      }
      const result = await api('/reports', signal, {
        reportType, marketplaceIds: [marketplace], reportOptions: { dateGranularity: 'DAY', asinGranularity: 'CHILD' },
        dataStartTime: shiftDate(end, -6) + 'T00:00:00Z', dataEndTime: end + 'T00:00:00Z',
      })
      return { reportId: text(result.reportId) }
    }
    if (!/^[A-Za-z0-9._-]{1,180}$/.test(job.id)) throw new SourceError('Invalid Amazon report identifier.', 3600, 400)
    const report = await api('/reports/' + job.id, signal)
    if (report.reportType !== reportType) throw new SourceError('Amazon returned an unexpected report type.')
    if (job.step === 'status') return { processingStatus: report.processingStatus }
    const documentId = text(report.reportDocumentId)
    if (report.processingStatus !== 'DONE' || !/^[A-Za-z0-9._-]{1,180}$/.test(documentId)) {
      throw new SourceError('Amazon has no completed traffic report to download.')
    }
    const result = await api('/documents/' + documentId, signal)
    const url = new URL(text(result.url))
    if (url.href.length > 16000 || url.protocol !== 'https:' || url.port || url.username || url.password || url.hash ||
      !/^(?:[a-z0-9.-]+\.)?s3(?:[.-][a-z0-9-]+)?\.amazonaws\.com$/.test(url.hostname)) {
      throw new SourceError('Amazon returned an unsupported traffic report download location.')
    }
    const gzip = result.compressionAlgorithm === 'GZIP'
    if (result.compressionAlgorithm && !gzip) throw new SourceError('Amazon returned an unsupported traffic report format.')
    const response = await request(url, { redirect: 'error', signal })
    if (!response.ok || !response.body) {
      await response.body?.cancel()
      throw new SourceError('Amazon traffic report could not be downloaded.')
    }
    const stream = gzip ? response.body.pipeThrough(new DecompressionStream('gzip')) : response.body
    return { rows: parseTrafficDocument(await boundedJson(stream, maxBytes), job.end) }
  }
}
