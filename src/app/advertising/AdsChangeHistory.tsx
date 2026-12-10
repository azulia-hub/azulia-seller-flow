import { useEffect, useState } from 'react'
import { historyCampaignId, type AdsHistoryPage } from '../../adapters/amazon-ads/changeHistory'
import { shiftAdsDate, validAdsDate } from '../../adapters/amazon-ads/report'
import { getIndiaToday } from '../../core/sync/planner'
import { adsFetch, adsResponse } from '../useAdsConnection'

const dateTime = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short',
})
const labels: Readonly<Record<string, string>> = {
  BID_AMOUNT: 'Bid', DEFAULT_BID_AMOUNT: 'Default bid', BUDGET_AMOUNT: 'Budget',
  IN_BUDGET: 'Budget status', PLACEMENT_GROUP: 'Placement adjustment', SMART_BIDDING_STRATEGY: 'Bidding strategy',
}
const label = (value: string) => labels[value] ?? value.toLowerCase().replaceAll('_', ' ').replace(/^./, first => first.toUpperCase())

export function AdsChangeHistory({ profile, campaignId, names }: {
  profile: string | null
  campaignId?: string
  names: ReadonlyMap<string, string>
}) {
  const today = getIndiaToday(), oldest = shiftAdsDate(today, -89)
  const [range, setRange] = useState(() => ({ from: shiftAdsDate(today, -29), to: today }))
  const [page, setPage] = useState(0)
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState<{ key: string; data?: AdsHistoryPage; error?: string }>()
  const valid = validAdsDate(range.from) && validAdsDate(range.to) && range.from >= oldest && range.from <= range.to && range.to <= today
  const identified = !campaignId || historyCampaignId(campaignId)
  const key = JSON.stringify([profile, campaignId, range.from, range.to, page, revision])
  useEffect(() => {
    if (!profile || !identified || !valid) return
    const abort = new AbortController()
    const query = new URLSearchParams({ profile, from: range.from, to: range.to, page: String(page) })
    if (campaignId) query.set('campaign', campaignId)
    void (async () => {
      try {
        const data = await adsResponse(await adsFetch(`/api/ads/history?${query}`, {
          signal: AbortSignal.any([abort.signal, AbortSignal.timeout(35000)]), cache: 'no-store',
        })) as AdsHistoryPage
        if (!abort.signal.aborted) setResult({ key, data })
      } catch (cause) {
        if (!abort.signal.aborted) setResult({ key, error: cause instanceof Error ? cause.message : 'Could not load change history.' })
      }
    })()
    return () => abort.abort()
  }, [campaignId, profile, identified, valid, range.from, range.to, page, key])
  const current = result?.key === key ? result : undefined
  return <section className="adsw-table-card adsw-history" aria-label={campaignId ? 'Campaign change history' : 'Account change history'}>
    <header className="adsw-history-controls">
      <h3>Change history</h3>
      {profile && identified ? <>
        <label>From<input type="date" aria-label="History from" value={range.from} min={oldest} max={today} onChange={event => {
          setRange({ ...range, from: event.target.value }); setPage(0)
        }} /></label>
        <label>To<input type="date" aria-label="History to" value={range.to} min={oldest} max={today} onChange={event => {
          setRange({ ...range, to: event.target.value }); setPage(0)
        }} /></label>
        <button type="button" className="adsw-btn adsw-btn-ghost" disabled={!valid || !current} onClick={() => {
          setPage(0); setRevision(value => value + 1)
        }}>Refresh history</button>
      </> : null}
    </header>
    <p className="adsw-muted">Amazon reports up to 90 days of Sponsored Products and Sponsored Brands changes. It does not identify who made them.</p>
    {!profile ? <p>Connect Amazon Ads to view change history.</p> : !identified ? <p>This campaign needs an Amazon campaign ID to load its history.</p> :
      !valid ? <p role="status">Choose a valid date range within the last 90 days.</p> :
      !current ? <p role="status">Loading history…</p> : current.error ? <p role="alert">{current.error}</p> : current.data ? <>
        {current.data.events.length ? <div className="table-scroll"><table>
          <thead><tr><th scope="col">Changed (IST)</th>{!campaignId ? <th scope="col">Campaign</th> : null}
            <th scope="col">Change</th><th scope="col">Before</th><th scope="col">After</th></tr></thead>
          <tbody>{current.data.events.map((row, index) => <tr key={`${row.timestamp}:${row.entityId}:${row.changeType}:${index}`}>
            <td>{dateTime.format(row.timestamp)}</td>
            {!campaignId ? <td>{names.get(row.campaignId) || row.campaignId || 'Campaign unavailable'}</td> : null}
            <td><strong>{label(row.changeType)}</strong><small>{label(row.entityType)}{row.target ? ` · ${row.target}` : row.entityType !== 'CAMPAIGN' ? ` · ${row.entityId}` : ''}</small></td>
            <td>{row.previousValue ?? '—'}</td><td>{row.newValue ?? '—'}</td>
          </tr>)}</tbody>
        </table></div> : <p role="status">Amazon returned no changes for these dates.</p>}
        {current.data.limited ? <p>Amazon’s page limit was reached. Use a shorter date range to see older changes.</p> : null}
      </> : null}
    {page || current?.data?.hasMore ? <footer className="adsw-history-controls">
      <button type="button" className="adsw-btn adsw-btn-ghost" disabled={!page} onClick={() => setPage(value => value - 1)}>Previous</button>
      <span>Page {page + 1}</span>
      <button type="button" className="adsw-btn adsw-btn-ghost" disabled={!current?.data?.hasMore} onClick={() => setPage(value => value + 1)}>Next</button>
    </footer> : null}
  </section>
}
