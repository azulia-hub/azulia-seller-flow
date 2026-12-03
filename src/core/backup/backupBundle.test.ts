import { describe, expect, it } from 'vitest'
import { buildBackupBundle, parseBackupBundle } from './backupBundle'
import { profileDataset } from '../imports/importHistory'
import { normalizeDataset } from '../normalize/normalizeDataset'

describe('backup bundle', () => {
  it('round trips a versioned empty bundle', () => {
    const bundle = buildBackupBundle({ imports: [], costs: [], classificationRules: [] }, '2026-09-12T00:00:00.000Z')
    expect(parseBackupBundle(JSON.stringify(bundle))).toEqual(bundle)
  })
  it('rejects unsupported and malformed backups', () => {
    expect(() => parseBackupBundle('{')).toThrow('valid SellerFlow')
    expect(() => parseBackupBundle(JSON.stringify({ product: 'SellerFlow', version: 2, imports: [], costs: [], classificationRules: [] }))).toThrow('not supported')
  })
  it('accepts complete report metadata and rejects damaged or duplicate reports', () => {
    const dataset = normalizeDataset(
      { id: 'report', name: 'report.csv', rows: [], headers: [] },
      { id: 'test-mapping', source: 'test', fields: {}, amounts: [] },
    )
    const report = { id: 'report', fileName: 'report.csv', importedAt: '2026-09-12T00:00:00.000Z', dataset, profile: profileDataset(dataset) }
    const bundle = buildBackupBundle({ imports: [report], costs: [], classificationRules: [] })
    expect(parseBackupBundle(JSON.stringify(bundle))).toEqual(bundle)
    expect(() => parseBackupBundle(JSON.stringify({ ...bundle, imports: [{ id: 'report', dataset: { events: [] } }] }))).toThrow('invalid report')
    expect(() => parseBackupBundle(JSON.stringify({ ...bundle, imports: [report, report] }))).toThrow('duplicate reports')
  })
})
