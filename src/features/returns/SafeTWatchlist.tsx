import { useState } from 'react'
import type { useSafeTWatchlist } from '../../app/useSafeTWatchlist'
import { formatInr } from '../../adapters/formatting/currency'

const claimsUrl = 'https://sellercentral.amazon.in/gp/fba/safet-claims'
const timeInIndia = (date: string | number) => new Date(date).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
export function SafeTWatchlist({ list, lastSync, checks, syncError }: {
  list: ReturnType<typeof useSafeTWatchlist>
  lastSync?: string | null
  checks?: Record<string, { checkedAt: number; failed: boolean }>
  syncError?: string | null
}) {
  const [orderIds, setOrderIds] = useState('')
  const [error, setError] = useState('')
  return <section className="panel safe-t-watchlist" aria-label="SAFE-T watchlist">
    <header className="safe-t-header">
      <h2>SAFE-T watchlist</h2>
      <a href={claimsUrl} target="_blank" rel="noreferrer">Open SAFE-T Claims in Seller Central</a>
    </header>
    {list.enabled && syncError ? <p role="status">Finance sync needs attention. Saved refund evidence remains visible.</p> : null}
    {!list.enabled ? <p>Connect Amazon Finance to track refund debits.</p> : <form className="safe-t-entry" onSubmit={async event => {
      event.preventDefault()
      const ids = [...new Set(orderIds.trim().split(/[\s,;]+/))]
      if (ids.some(id => !/^\d{3}-\d{7}-\d{7}$/.test(id))) {
        setError('Enter valid Amazon order IDs separated by spaces, commas, or new lines.')
        return
      }
      setError('')
      if (await list.update(entries => [...entries, ...ids.filter(orderId => !entries.some(entry => entry.orderId === orderId))
        .map(orderId => ({ orderId, sku: '', status: 'WATCHING' as const, claimId: '' }))])) {
        setOrderIds('')
      }
    }}>
      <label>Amazon order IDs<textarea value={orderIds} onChange={event => setOrderIds(event.target.value)} required rows={1} maxLength={1500} /></label>
      <button className="primary" disabled={list.busy}>Track orders</button>
    </form>}
    {error || list.error ? <p role="alert">{error || list.error}</p> : null}
    {lastSync ? <small className="safe-t-meta">Finance synced {timeInIndia(lastSync)} IST</small> : null}
    {list.rows.length ? <ul className="safe-t-watches">{list.rows.map(({ watch, refund }) => {
      const matches = (entry: typeof watch) => entry.orderId === watch.orderId && entry.sku === watch.sku
      const update = (patch: Partial<typeof watch>) => void list.update(entries => entries.map(entry => matches(entry) ? { ...entry, ...patch } : entry))
      const check = checks?.[watch.orderId]
      const unread = refund.ids.some(id => !watch.acknowledged?.includes(id))
      return <li key={JSON.stringify([watch.orderId, watch.sku])}>
        <div className="safe-t-order">
          <strong>{watch.orderId}{watch.sku ? ` · ${watch.sku}` : ''}</strong>
          <span className={watch.status === 'WATCHING' && refund.ids.length ? 'safe-t-ready' : undefined}>{watch.status === 'FILED' ? `Filed · ${watch.claimId}` : watch.status === 'ELIGIBLE' ? 'Eligible · confirmed in Seller Central' :
            refund.ids.length ? 'Refund debited · Check SAFE-T' : refund.ambiguous ? 'Refund found · Check which item was refunded' : 'Waiting for refund debit'}</span>
          {refund.ids.length ? <small className="safe-t-meta">Posted refund {formatInr(refund.amount)} · {refund.postedAt ? timeInIndia(refund.postedAt) : 'Date unavailable'} IST</small> : null}
          {check?.checkedAt ? <small className="safe-t-meta">{check.failed ? 'Order check failed' : 'Last order check'} · {timeInIndia(check.checkedAt)} IST</small> : null}
        </div>
        <div className="safe-t-actions">
          {watch.status === 'WATCHING' ? <>
            {unread ? <button className="secondary" disabled={list.busy} onClick={() => update({ acknowledged: [...new Set([...watch.acknowledged ?? [], ...refund.ids])] })}>Mark alert read</button> : null}
            <button className="secondary" disabled={list.busy} onClick={() => update({ status: 'ELIGIBLE' })}>Mark eligible</button>
          </> : watch.status === 'ELIGIBLE' ? <form className="safe-t-entry" onSubmit={event => {
            event.preventDefault()
            const claimId = String(new FormData(event.currentTarget).get('claimId') ?? '').trim()
            if (claimId) update({ status: 'FILED', claimId })
          }}>
            <label>Claim ID<input name="claimId" required maxLength={120} /></label>
            <button className="secondary" disabled={list.busy}>Mark filed</button>
          </form> : null}
          {watch.status === 'ELIGIBLE' ? <button className="secondary" disabled={list.busy} onClick={() => update({ status: 'WATCHING' })}>Resume watching</button> : null}
          <button className="text-btn" disabled={list.busy} onClick={() => void list.update(entries => entries.filter(entry => !matches(entry)))}>Remove from watchlist</button>
        </div>
      </li>
    })}</ul> : null}
  </section>
}
