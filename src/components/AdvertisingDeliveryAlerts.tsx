import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import type { SponsoredProductsReport } from '../core/advertising/types'
import { advertisingDeliveryAlerts } from '../app/advertising/deliveryAlerts'
import { financialIssue, type ProductHealthAlert } from '../core/insights/productHealth'
import { adsEfficiencyIssue } from '../core/insights/advertisingEfficiency'
import { useInventoryWorkspace } from '../features/inventory/useInventoryWorkspace'
import { needsFbmRestock } from '../adapters/amazon-inventory/alerts'
import { inventoryStorage } from '../adapters/amazon-inventory/storage'
import { compareTrafficReports, notifyTrafficComparison, type SavedTrafficComparison } from '../adapters/amazon-traffic/report'
import { trafficIssue } from '../core/insights/trafficAlerts'
import { shiftDate } from '../core/analytics/timePeriods'
import './sellerRefinements.css'

const dateLabel = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' })
const snapshotLabel = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
const number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 })

interface Props {
  readonly report: SponsoredProductsReport | null
  readonly account: string | null
  readonly today: string
  readonly financialAlerts: readonly ProductHealthAlert[]
  readonly onOpenProduct: (sku: string) => void
  readonly onRestock: (sku: string) => void
  readonly formatMoney: (amount: number) => string
  readonly onInvestigate: (sku: string | null, from: string, to: string) => void
}

const csvLimit = 2 * 1024 * 1024

export function AdvertisingDeliveryAlerts({ report, account, today, onInvestigate, financialAlerts, onOpenProduct, onRestock, formatMoney }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const headingId = useId()
  const { state } = useInventoryWorkspace(account)
  const inventory = state?.account === account ? state : null
  const alerts = useMemo(() => report ? advertisingDeliveryAlerts(report, inventory, today) : [], [report, inventory, today])
  const [traffic, setTraffic] = useState<SavedTrafficComparison | null>(null)
  const [trafficMessage, setTrafficMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const trafficKey = account ? `traffic-comparison:${account}` : null
  const listingSnapshot = inventory?.sources.listings?.lastSuccess
  const lowStock = inventory && listingSnapshot ? inventory.items.filter(needsFbmRestock) : []
  useEffect(() => {
    if (!trafficKey) return
    let alive = true
    void inventoryStorage.get<SavedTrafficComparison>(trafficKey).then(
      entry => { if (alive) setTraffic(entry.value) },
      () => { if (alive) setTrafficMessage('Saved traffic comparison could not be opened.') },
    )
    return () => { alive = false }
  }, [trafficKey])

  async function importTraffic(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!account || !trafficKey) return
    const form = new FormData(event.currentTarget)
    const previous = form.get('previous'), current = form.get('current'), end = form.get('end')
    if (!(previous instanceof File) || !(current instanceof File) || !previous.size || !current.size ||
      previous.size > csvLimit || current.size > csvLimit || typeof end !== 'string' || end >= today ||
      !/^\d{4}-\d{2}-\d{2}$/.test(end) || !Number.isFinite(Date.parse(end))) {
      setTrafficMessage('Choose two CSVs up to 2 MB each and the last day of a completed week.')
      return
    }
    setSaving(true)
    setTrafficMessage('')
    try {
      const [previousCsv, currentCsv] = await Promise.all([previous.text(), current.text()])
      const comparison = { end, previousCsv, currentCsv, alerts: compareTrafficReports(previousCsv, currentCsv) }
      const entry = await inventoryStorage.get<SavedTrafficComparison>(trafficKey)
      if (entry.value && end < entry.value.end) throw new Error('Choose a week at least as recent as the saved comparison.')
      await inventoryStorage.put(trafficKey, comparison, entry.version)
      setTraffic(comparison)
      setTrafficMessage(comparison.alerts.length ? 'Traffic comparison saved.' : 'Traffic comparison saved. No alerts for the matched products.')
      void notifyTrafficComparison(account, comparison).catch(() => {})
    } catch (error) {
      setTrafficMessage(error instanceof Error ? error.message : 'Could not save the traffic comparison.')
    } finally {
      setSaving(false)
    }
  }

  const date = (value: string) => dateLabel.format(new Date(value))
  const dates = (range: { from: string; to: string }) => `${date(range.from)} – ${date(range.to)}`
  const adsLabels = { cpc: 'Cost per click', spend: 'Ad spend', purchaseRate: 'Ad purchase rate', acos: 'ACOS' }
  const financialLabels = { profit: 'Profit per delivered unit', fees: 'Marketplace and shipping fees per sold unit', rto: 'RTO rate', customerReturns: 'Customer return rate' }
  const percent = (value: number) => `${number.format(value)}%`

  const cards = [
    ...lowStock.map(item => <article className="delivery-alert" key={item.id}>
      <div className="delivery-alert-issues"><strong className="delivery-issue urgent">Restock FBM</strong></div>
      <h3>{item.title ?? item.sku}</h3>
      <p><strong>{item.quantities.listed} listed units remaining</strong> · SKU {item.sku}</p>
      <small>Amazon listing checked {snapshotLabel.format(new Date(listingSnapshot!))} IST</small>
      <button className="text-btn" type="button" onClick={() => { dialog.current?.close(); onRestock(item.sku) }}>View stock →</button>
    </article>),
    ...alerts.map(alert => {
      const delivery = alert.delivery
      const windows = [
        ...(delivery ? [{ from: delivery.baselineFrom, to: delivery.date }] : []),
        ...alert.efficiency.map(signal => ({ from: signal.previousRange.from, to: signal.range.to })),
      ]
      const from = windows.map(window => window.from).sort()[0]
      const to = windows.map(window => window.to).sort().at(-1)!
      return <article className="delivery-alert" key={`ads:${alert.productId}`}>
        <div className="delivery-alert-issues">
          {delivery ? <strong className={delivery.impressions === 0 ? 'delivery-issue urgent' : 'delivery-issue'}>{delivery.impressions === 0 ? 'Ads received zero impressions' : 'Ad impressions dropped'}</strong> : null}
          {alert.efficiency.map(signal => <strong className="delivery-issue" key={signal.metric}>{adsEfficiencyIssue[signal.metric]}</strong>)}
        </div>
        <div>
          <h3>{alert.title}</h3>
          {alert.title !== alert.productId ? <small>{alert.productId}</small> : null}
        </div>
        {delivery ? <p><strong>{number.format(delivery.impressions)} ad impressions</strong> on {date(delivery.date)}, versus a daily median of {number.format(delivery.typicalImpressions)} over the preceding 14 days. {number.format(delivery.clicks)} clicks were reported.</p> : null}
        {alert.efficiency.map(signal => {
          const isMoney = signal.metric === 'cpc' || signal.metric === 'spend'
          const format = isMoney ? formatMoney : percent
          return <p key={signal.metric}><strong>{adsLabels[signal.metric]}</strong> {format(signal.previous)} → {format(signal.current)} <small>({dates(signal.previousRange)} vs {dates(signal.range)}{isMoney ? '' : ' · mature attribution'})</small>{signal.orders ? <small> · {number.format(signal.orders.previous)} orders from {number.format(signal.orders.previousClicks)} clicks → {number.format(signal.orders.current)} orders from {number.format(signal.orders.clicks)} clicks</small> : null}</p>
        })}
        {alert.fbaOutOfStockAt ? <small><strong>FBA had no sellable stock</strong> · {snapshotLabel.format(new Date(alert.fbaOutOfStockAt))} IST</small> : null}
        {alert.merchantListingObservedAt ? <small><strong>Seller-fulfilled stock was listed</strong> · {snapshotLabel.format(new Date(alert.merchantListingObservedAt))} IST</small> : null}
        <button className="text-btn" type="button" onClick={() => { dialog.current?.close(); onInvestigate(alert.sku, from, to) }}>Investigate in Advertising →</button>
      </article>
    }),
    ...financialAlerts.map(alert => <article className="delivery-alert" key={`finance:${alert.sku}`}>
      <div className="delivery-alert-issues">{alert.signals.map(signal => <strong className={signal.metric === 'profit' ? 'delivery-issue urgent' : 'delivery-issue'} key={signal.metric}>{financialIssue[signal.metric]}</strong>)}</div>
      <h3>{alert.sku}</h3>
      <small>Orders bought {dates(alert.previousRange)} vs {dates(alert.range)} · {alert.followUpDays} days of recorded follow-up per order</small>
      {alert.signals.map(signal => {
        const format = signal.metric === 'profit' || signal.metric === 'fees' ? formatMoney : percent
        return <div key={signal.metric}>
          <p><strong>{financialLabels[signal.metric]}</strong> {format(signal.previous)} → {format(signal.current)}</p>
          {signal.largestContributor ? <small>Largest recorded contributor per {signal.metric === 'fees' ? 'sold' : 'delivered'} unit · {signal.largestContributor.label} ({formatMoney(signal.largestContributor.amount)} adverse)</small> : null}
        </div>
      })}
      <button className="text-btn" type="button" onClick={() => { dialog.current?.close(); onOpenProduct(alert.sku) }}>Open product →</button>
    </article>),
    ...(traffic?.alerts ?? []).map(alert => <article className="delivery-alert" key={`traffic:${alert.asin}`}>
      <div className="delivery-alert-issues">{alert.signals.map(signal => <strong className="delivery-issue" key={signal.metric}>{trafficIssue[signal.metric]}</strong>)}</div>
      <h3>{alert.title}</h3>
      <small>{alert.asin} · {dates({ from: shiftDate(traffic!.end, -13), to: shiftDate(traffic!.end, -7) })} vs {dates({ from: shiftDate(traffic!.end, -6), to: traffic!.end })}</small>
      {alert.signals.map(signal => {
        const format = signal.metric === 'conversion' || signal.metric === 'featuredOffer' ? percent : number.format
        return <p key={signal.metric}>{trafficIssue[signal.metric]} <strong>{format(signal.previous)} → {format(signal.current)}</strong></p>
      })}
    </article>),
  ]

  if (!cards.length && !trafficKey) return null
  return <>
    <button className="secondary product-alert-trigger" type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
      {cards.length ? <span aria-hidden="true">⚠</span> : null} Product alerts <strong>{cards.length}</strong>
    </button>
    <dialog className="delivery-alerts" ref={dialog} aria-labelledby={headingId}>
      <header>
        <h2 id={headingId}>Product alerts</h2>
        <button className="secondary" type="button" onClick={() => dialog.current?.close()}>Close</button>
      </header>
      <div className="delivery-alert-list">
        {cards.length ? cards : <p className="delivery-alert">No product alerts.</p>}
        {trafficKey ? <details className="traffic-alert-import">
          <summary>Import Sales and Traffic reports</summary>
          <form onSubmit={importTraffic}>
            <p>Export Amazon’s Sales and Traffic by Child Item for two consecutive seven-day periods.</p>
            <label>Last day of latest period <input required type="date" name="end" max={shiftDate(today, -1)} /></label>
            <label>Earlier seven-day CSV <input required type="file" name="previous" accept=".csv,text/csv" /></label>
            <label>Latest seven-day CSV <input required type="file" name="current" accept=".csv,text/csv" /></label>
            <button className="secondary" disabled={saving} type="submit">{saving ? 'Comparing…' : 'Compare traffic'}</button>
            <p role="status">{trafficMessage}</p>
          </form>
        </details> : null}
      </div>
    </dialog>
  </>
}
