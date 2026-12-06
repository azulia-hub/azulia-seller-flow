import { afterEach, expect, it, vi } from 'vitest'
import { loadAnalysisView, resetActiveAnalysisView, saveActiveReportId, saveAnalysisView } from './activeReportStore'

afterEach(() => vi.unstubAllGlobals())

it('reopens the active report with a seven-day filter and preserves other report filters', () => {
  const storage = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  })
  const fullReport = { from: '2025-01-01', to: '2026-12-06', period: 'ALL', basis: 'SALE_PERIOD_ORDERS', fulfillment: 'FBA' } as const
  saveActiveReportId('active')
  saveAnalysisView('active', fullReport)
  const other = { ...fullReport, period: 'CUSTOM' } as const
  saveAnalysisView('other', other)

  expect(loadAnalysisView('active')).toEqual({ ...fullReport, from: '2026-11-30', period: 'LAST_7_DAYS' })

  resetActiveAnalysisView()

  expect(loadAnalysisView('active')).toEqual({ ...fullReport, from: '2026-11-30', period: 'LAST_7_DAYS' })
  expect(loadAnalysisView('other')).toEqual(other)
  expect(JSON.parse(storage.get('azulia.analysis-view.active') ?? '{}').period).toBe('LAST_7_DAYS')
})
