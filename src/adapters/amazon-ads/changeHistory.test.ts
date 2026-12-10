import { expect, it } from 'vitest'
import { changeHistoryRequest, parseChangeHistory } from './changeHistory'

const now = Date.parse('2026-12-10T10:00:00Z')

it('requests account events and restricts campaign history to the campaign and its children', () => {
  const account = changeHistoryRequest('2026-12-01', '2026-12-10', '', 0, now)
  expect(account).toMatchObject({ fromDate: Date.parse('2026-11-30T18:30:00Z'), toDate: now, count: 50,
    eventTypes: { CAMPAIGN: { parents: [{ useProfileIdAdvertiser: true }] }, KEYWORD: { parents: [{ useProfileIdAdvertiser: true }] } } })
  expect(changeHistoryRequest('2026-12-01', '2026-12-10', '12345', 1, now)).toMatchObject({ pageOffset: 1,
    eventTypes: { CAMPAIGN: { eventTypeIds: ['12345'] }, KEYWORD: { parents: [{ campaignId: '12345' }] } } })
  expect(() => changeHistoryRequest('2026-01-01', '2026-12-10', '', 0, now)).toThrow('last 90 days')
  expect(() => changeHistoryRequest('2026-12-01', '2026-12-10', 'name:["workbook"]', 0, now)).toThrow('Invalid')
})

it('preserves before and after values, foreign change types and pagination without guessing actors', () => {
  const response = { totalRecords: 51, events: [{ entityType: 'KEYWORD', entityId: '456', changeType: 'FUTURE_TYPE',
    previousValue: 0, newValue: '8.50', timestamp: now, metadata: { campaignId: '123', keyword: 'bedside lamp' } }] }
  expect(parseChangeHistory(response, 0)).toEqual({ hasMore: true, limited: false, events: [{
    campaignId: '123', entityType: 'KEYWORD', entityId: '456', changeType: 'FUTURE_TYPE', previousValue: '0',
    newValue: '8.50', target: 'bedside lamp', timestamp: now,
  }] })
  expect(parseChangeHistory(response, 1).hasMore).toBe(false)
  expect(parseChangeHistory({ ...response, totalRecords: 10001 }, 199).limited).toBe(true)
  expect(() => parseChangeHistory({ events: [{}] }, 0)).toThrow('missing fields')
})
