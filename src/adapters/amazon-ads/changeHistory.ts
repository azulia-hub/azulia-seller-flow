import { validAdsDate } from './report.ts'

const day = 86400000
const indiaOffset = 330 * 60000
export const historyPageSize = 50
export const historyMaxPages = 10000 / historyPageSize
export const historyCampaignId = (id: string) => /^[a-zA-Z0-9_-]{1,128}$/.test(id)
const eventTypes = ['CAMPAIGN', 'AD_GROUP', 'AD', 'KEYWORD', 'NEGATIVE_KEYWORD', 'PRODUCT_TARGETING', 'NEGATIVE_PRODUCT_TARGETING', 'THEME']

export function changeHistoryRequest(from: string, to: string, campaignId: string, page: number, now: number) {
  if (!validAdsDate(from) || !validAdsDate(to) || from > to || (campaignId && !historyCampaignId(campaignId)) ||
      !Number.isSafeInteger(page) || page < 0 || page >= historyMaxPages) throw new Error('Invalid advertising history selection.')
  const start = Date.parse(from) - indiaOffset
  const end = Math.min(now, Date.parse(to) - indiaOffset + day - 1)
  if (start < now - 90 * day || start >= end || Date.parse(to) - indiaOffset > now) throw new Error('Choose dates within the last 90 days.')
  return { fromDate: start, toDate: end, count: historyPageSize, pageOffset: page, sort: { key: 'DATE', direction: 'DESC' },
    eventTypes: Object.fromEntries(eventTypes.map(type => [type, campaignId && type === 'CAMPAIGN'
      ? { eventTypeIds: [campaignId] }
      : { parents: [campaignId ? { campaignId } : { useProfileIdAdvertiser: true }] }])) }
}

export interface AdsHistoryEvent {
  timestamp: number
  entityType: string
  entityId: string
  campaignId: string
  changeType: string
  previousValue: string | null
  newValue: string | null
  target: string
}

export interface AdsHistoryPage {
  events: AdsHistoryEvent[]
  hasMore: boolean
  limited: boolean
}

export function parseChangeHistory(raw: unknown, page: number): AdsHistoryPage {
  const data = raw as { events?: Record<string, unknown>[]; nextToken?: unknown; totalRecords?: unknown } | null
  if (!Array.isArray(data?.events) || data.events.length > historyPageSize) throw new Error('Amazon Ads returned an unsupported history page.')
  const string = (value: unknown) => typeof value === 'string' ? value : typeof value === 'number' ? String(value) : ''
  const value = (input: unknown) => input == null ? null : typeof input === 'object' ? JSON.stringify(input) : string(input)
  const events = data.events.map(event => {
    if (!event || typeof event.timestamp !== 'number' || !Number.isFinite(event.timestamp) || !event.entityType || !event.entityId || !event.changeType) {
      throw new Error('Amazon Ads returned a history entry with missing fields.')
    }
    const timestamp = event.timestamp < 100000000000 ? event.timestamp * 1000 : event.timestamp
    if (!Number.isFinite(new Date(timestamp).getTime())) throw new Error('Amazon Ads returned an invalid history date.')
    const meta = event.metadata as Record<string, unknown> | undefined
    return { timestamp, entityType: string(event.entityType), entityId: string(event.entityId), changeType: string(event.changeType),
      campaignId: event.entityType === 'CAMPAIGN' ? string(event.entityId) : string(meta?.campaignId),
      previousValue: value(event.previousValue), newValue: value(event.newValue),
      target: string(meta?.keyword ?? meta?.targetingExpression ?? meta?.theme ?? meta?.placementGroupPosition) }
  })
  const next = typeof data.nextToken === 'string' && !!data.nextToken ||
    typeof data.totalRecords === 'number' && (page + 1) * historyPageSize < data.totalRecords
  return { events, hasMore: next && page + 1 < historyMaxPages, limited: next && page + 1 >= historyMaxPages }
}
