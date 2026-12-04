import type { InventoryStorage } from '../amazon-inventory/workspaceTypes'
import { shiftDate } from '../../core/analytics/timePeriods'
import { compareTrafficRows, parseTrafficReport, type SavedTrafficComparison } from './report'
import type { TrafficJob, TrafficRows } from './reader'

interface Period { end: string; rows: TrafficRows }
export interface TrafficSyncState {
  schema: 1
  current?: Period
  previous?: Period
  pending?: { end: string; id: string; started: number }
  nextAttempt: number
  error?: string
  legacy?: SavedTrafficComparison
}
export type SavedTraffic = TrafficSyncState | SavedTrafficComparison

export function trafficView(saved: SavedTraffic | null): {
  end: string | null
  rows: TrafficRows
  error?: string
  previousRows?: TrafficRows
  comparisonReady: boolean
  alerts: SavedTrafficComparison['alerts']
} | null {
  if (!saved) return null
  const state = 'schema' in saved ? saved : null
  if (state?.current) {
    const { end, rows } = state.current
    const previous = state.previous
    const comparisonReady = previous?.end === shiftDate(end, -7)
    return { end, rows, previousRows: comparisonReady ? previous.rows : undefined, error: state.error, comparisonReady, alerts: comparisonReady
      ? compareTrafficRows(new Map(Object.entries(previous.rows)), new Map(Object.entries(rows))) : [] }
  }
  const legacy = state ? state.legacy : saved as SavedTrafficComparison
  return legacy ? { end: legacy.end, rows: Object.fromEntries(parseTrafficReport(legacy.currentCsv)), error: state?.error, previousRows: Object.fromEntries(parseTrafficReport(legacy.previousCsv)), comparisonReady: true, alerts: legacy.alerts }
    : { end: null, rows: {}, error: state?.error, comparisonReady: false, alerts: [] }
}

export async function syncTraffic(account: string, storage: InventoryStorage,
  read: (job: TrafficJob, signal: AbortSignal) => Promise<Record<string, unknown>>, signal: AbortSignal, now = Date.now()) {
  const key = `traffic-comparison:${account}`
  const entry = await storage.get<SavedTraffic>(key)
  const state: TrafficSyncState = entry.value && 'schema' in entry.value ? { ...entry.value }
    : { schema: 1, nextAttempt: 0, legacy: (entry.value as SavedTrafficComparison | null) ?? undefined }
  if (signal.aborted || state.nextAttempt > now) return

  // Allow two completed marketplace days for Amazon to assemble the prior Monday–Sunday report.
  const availableDay = new Date(now + 330 * 60000 - 2 * 86400000)
  const end = shiftDate(availableDay.toISOString().slice(0, 10), -availableDay.getUTCDay())
  const previousEnd = shiftDate(end, -7)
  if (state.current?.end === end && state.previous?.end === previousEnd && !state.pending) return
  const target = state.current?.end === end ? previousEnd : end

  try {
    if (!state.pending || now - state.pending.started > 86400000) {
      const result = await read({ step: 'start', end: target }, signal)
      if (typeof result.reportId !== 'string' || !result.reportId) throw new Error('Amazon did not return a traffic report ID.')
      state.pending = { end: target, id: result.reportId, started: now }
    } else {
      const pending = state.pending
      const result = await read({ step: 'status', id: pending.id }, signal)
      if (result.processingStatus === 'DONE') {
        const document = await read({ step: 'document', id: pending.id, end: pending.end }, signal)
        if (!document.rows || typeof document.rows !== 'object' || Array.isArray(document.rows)) throw new Error('Amazon returned an unrecognized traffic report.')
        const period = { end: pending.end, rows: document.rows as TrafficRows }
        if (!state.current || period.end > state.current.end) {
          if (state.current?.end === shiftDate(period.end, -7)) state.previous = state.current
          state.current = period
        } else if (period.end === shiftDate(state.current.end, -7)) state.previous = period
        state.pending = undefined
      } else if (result.processingStatus !== 'IN_PROGRESS' && result.processingStatus !== 'IN_QUEUE') {
        state.pending = undefined
        throw new Error('Amazon did not complete the Sales and Traffic report. Sync will retry.')
      }
    }
    state.error = undefined
    state.nextAttempt = now + 60000
  } catch (cause) {
    if (signal.aborted) return
    const failure = cause as { status?: number; retryAfter?: number }
    state.error = failure.status === 403
      ? 'Amazon denied Sales and Traffic access. Enable Brand Analytics for this SP-API app and reauthorize the Amazon connection.'
      : 'Amazon Sales and Traffic is temporarily unavailable. Sync will retry.'
    state.nextAttempt = now + Math.max(300, Math.min(86400, Number(failure.retryAfter) || 0)) * 1000
  }
  if (!signal.aborted) await storage.put(key, state, entry.version)
}
