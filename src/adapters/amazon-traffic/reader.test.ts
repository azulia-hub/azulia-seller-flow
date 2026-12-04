import { expect, it, vi } from 'vitest'
import { shiftDate } from '../../core/analytics/timePeriods'
import { createTrafficReader } from './reader'
import { syncTraffic, trafficView, type SavedTraffic } from './sync'
import type { InventoryStorage } from '../amazon-inventory/workspaceTypes'

it('requests child-ASIN traffic and downloads the gzip document without sending the SP-API token', async () => {
  const end = shiftDate(new Date().toISOString().slice(0, 10), -3)
  const from = shiftDate(end, -6)
  const reportType = 'GET_SALES_AND_TRAFFIC_REPORT'
  const reportOptions = { dateGranularity: 'DAY', asinGranularity: 'CHILD' }
  const marketplaceIds = ['A21TJRUUN4KGV']
  const document = {
    reportSpecification: { reportType, reportOptions, marketplaceIds, dataStartTime: from, dataEndTime: end },
    salesAndTrafficByAsin: [{
      childAsin: 'B000000001',
      trafficByAsin: { sessions: 0, pageViews: 73, unitSessionPercentage: 120, buyBoxPercentage: 95 },
      salesByAsin: { unitsOrdered: 5 },
    }],
  }
  const compressed = await new Response(new Blob([JSON.stringify(document)]).stream()
    .pipeThrough(new CompressionStream('gzip'))).arrayBuffer()
  const request: typeof fetch = vi.fn(async (input, init) => {
    const url = new URL(String(input))
    if (init?.method === 'POST') {
      expect(JSON.parse(String(init.body))).toEqual({
        reportType, reportOptions, marketplaceIds, dataStartTime: from + 'T00:00:00Z', dataEndTime: end + 'T00:00:00Z',
      })
      return Response.json({ reportId: 'report' }, { status: 202 })
    }
    if (url.pathname.endsWith('/reports/report')) return Response.json({ reportType, processingStatus: 'DONE', reportDocumentId: 'doc' })
    if (url.pathname.endsWith('/documents/doc')) return Response.json({ url: 'https://seller-report.s3.eu-west-1.amazonaws.com/doc?signed=1', compressionAlgorithm: 'GZIP' })
    expect(url.hostname).toBe('seller-report.s3.eu-west-1.amazonaws.com')
    expect(new Headers(init?.headers).has('x-amz-access-token')).toBe(false)
    expect(init?.redirect).toBe('error')
    return new Response(compressed)
  })
  const read = createTrafficReader({}, request, 'test-token')
  const signal = new AbortController().signal
  expect(await read({ step: 'start', end }, signal)).toEqual({ reportId: 'report' })
  expect(await read({ step: 'status', id: 'report' }, signal)).toEqual({ processingStatus: 'DONE' })
  expect(await read({ step: 'document', id: 'report', end }, signal)).toEqual({
    rows: { B000000001: { sessions: 0, pageViews: 73, conversion: 120, featuredOffer: 95, units: 5 } },
  })
  await expect(read({ step: 'document', id: 'report', end: shiftDate(end, -7) }, signal)).rejects.toThrow('coverage')
})

it('resumes a pending report, preserves metrics during a permission failure, and compares equal weeks', async () => {
  let saved: SavedTraffic | null = null, version = 0
  const storage: InventoryStorage = {
    async get<T>() { return { version, value: saved as T | null } },
    async put(_key, value, expected) {
      expect(expected).toBe(version)
      saved = structuredClone(value) as SavedTraffic
      return { version: ++version }
    },
  }
  let time = Date.parse('2026-12-04T10:00:00Z')
  const signal = new AbortController().signal
  let blocked = false
  const read = vi.fn<ReturnType<typeof createTrafficReader>>(async job => {
    if (blocked) throw Object.assign(new Error('forbidden'), { status: 403, retryAfter: 3600 })
    if (job.step === 'start') return { reportId: job.end }
    if (job.step === 'status') return { processingStatus: 'DONE' }
    const sessions = job.end === '2026-11-29' ? 40 : 100
    return { rows: { B000000001: { sessions, pageViews: 80, conversion: 10, featuredOffer: 90, units: 4 } } }
  })
  const run = () => syncTraffic('account', storage, read, signal, time)
  await run()
  expect(read).toHaveBeenCalledWith({ step: 'start', end: '2026-11-29' }, signal)
  await run()
  expect(read).toHaveBeenCalledTimes(1)
  time += 60000
  await run()
  expect(trafficView(saved)?.rows.B000000001.sessions).toBe(40)
  blocked = true
  time += 60000
  await run()
  expect(trafficView(saved)).toMatchObject({ end: '2026-11-29', error: expect.stringContaining('Brand Analytics') })
  blocked = false
  time += 3600000
  await run()
  expect(read).toHaveBeenLastCalledWith({ step: 'start', end: '2026-11-22' }, signal)
  time += 60000
  await run()
  expect(trafficView(saved)?.alerts[0].signals).toContainEqual({ metric: 'sessions', previous: 100, current: 40 })
  const count = read.mock.calls.length
  time += 60000
  await run()
  expect(read).toHaveBeenCalledTimes(count)
})
