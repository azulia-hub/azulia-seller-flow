import { trafficChange } from '../core/insights/trafficChange'
import { TrafficChangeSummary } from './TrafficChangeSummary'
import { useId, useMemo, useRef, useState, type ReactNode } from 'react'
import type { SponsoredProductsReport } from '../core/advertising/types'
import { advertisingDeliveryAlerts } from '../app/advertising/deliveryAlerts'
import { financialIssue, type ProductHealthAlert } from '../core/insights/productHealth'
import { adsEfficiencyIssue } from '../core/insights/advertisingEfficiency'
import { useInventoryWorkspace } from '../features/inventory/useInventoryWorkspace'
import { fbaCoveredFbmItems, needsFbmRestock } from '../adapters/amazon-inventory/alerts'
import { useAmazonTraffic } from '../app/useAmazonTraffic'
import { trafficIssue } from '../core/insights/trafficAlerts'
import { shiftDate } from '../core/analytics/timePeriods'
import './sellerRefinements.css'

const dateLabel = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' })
const snapshotLabel = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
const number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 })

interface Props {
  readonly productAsins?: ReadonlyMap<string, string>
  readonly report: SponsoredProductsReport | null
  readonly account: string | null
  readonly today: string
  readonly financialAlerts: readonly ProductHealthAlert[]
  readonly onOpenProduct: (sku: string) => void
  readonly onRestock: (sku: string) => void
  readonly formatMoney: (amount: number) => string
  readonly onInvestigate: (sku: string | null, from: string, to: string) => void
}

export function AdvertisingDeliveryAlerts({ productAsins, report, account, today, onInvestigate, financialAlerts, onOpenProduct, onRestock, formatMoney }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const headingId = useId()
  const { state } = useInventoryWorkspace(account)
  const inventory = state?.account === account ? state : null
  const alerts = useMemo(() => report ? advertisingDeliveryAlerts(report, inventory, today) : [], [report, inventory, today])
  const trafficResult = useAmazonTraffic(account)
  const traffic = trafficResult?.value
  const trafficEnd = traffic?.end
  const trafficComparison = traffic?.previousRows ? trafficChange(traffic.previousRows, traffic.rows) : null
  const trafficStatus = trafficResult?.error ?? traffic?.error ?? (trafficEnd
    ? traffic?.comparisonReady ? null : 'Waiting for the earlier Sales and Traffic report from Amazon.'
    : 'Waiting for the first Sales and Traffic report from Amazon.')
  const [selectedTag, setSelectedTag] = useState<string | null>(null)
  const listingSnapshot = inventory?.sources.listings?.lastSuccess
  const lowStock = useMemo(() => {
    if (!inventory || !listingSnapshot) return []
    const covered = fbaCoveredFbmItems(inventory)
    return inventory.items.filter(item => needsFbmRestock(item, covered))
  }, [inventory, listingSnapshot])
  const date = (value: string) => dateLabel.format(new Date(value))
  const dates = (range: { from: string; to: string }) => `${date(range.from)} – ${date(range.to)}`
  const adsLabels = { cpc: 'Cost per click', spend: 'Ad spend', purchaseRate: 'Ad purchase rate', acos: 'ACOS' }
  const financialLabels = { profit: 'Profit per delivered unit', fees: 'Marketplace and shipping fees per sold unit', rto: 'RTO rate', customerReturns: 'Customer return rate' }
  const percent = (value: number) => `${number.format(value)}%`

  const identity = (sku: string) => {
    const asin = productAsins?.get(sku)
    return asin ? `asin:${asin}` : `sku:${sku}`
  }
  type AlertRow = { product: string; title: string; subtitle?: string; details: ReactNode }
  const groups: { tag: string; rows: AlertRow[] }[] = [
    { tag: 'Inventory', rows: lowStock.map(item => ({
      product: item.asin ? `asin:${item.asin.trim().toUpperCase()}` : identity(item.sku),
      title: item.title ?? item.sku, subtitle: item.title ? item.sku : undefined,
      details: <div className="delivery-alert">
        <div className="delivery-alert-issues"><strong className="delivery-issue urgent">Restock FBM</strong></div>
        <p><strong>{item.quantities.listed} listed units remaining</strong></p>
        <small>Amazon listing checked {snapshotLabel.format(new Date(listingSnapshot!))} IST</small>
        <button className="text-btn" type="button" onClick={() => { dialog.current?.close(); onRestock(item.sku) }}>View stock →</button>
      </div>,
    })) },
    { tag: 'Advertising', rows: alerts.map(alert => {
      const delivery = alert.delivery
      const windows = [
        ...(delivery ? [{ from: delivery.baselineFrom, to: delivery.date }] : []),
        ...alert.efficiency.map(signal => ({ from: signal.previousRange.from, to: signal.range.to })),
      ]
      const from = windows.map(window => window.from).sort()[0]
      const to = windows.map(window => window.to).sort().at(-1)!
      return {
        product: `asin:${alert.productId}`, title: alert.title, subtitle: alert.title !== alert.productId ? alert.productId : undefined,
        details: <div className="delivery-alert">
          <div className="delivery-alert-issues">
            {delivery ? <strong className={delivery.impressions === 0 ? 'delivery-issue urgent' : 'delivery-issue'}>{delivery.impressions === 0 ? 'Ads received zero impressions' : 'Ad impressions dropped'}</strong> : null}
            {alert.efficiency.map(signal => <strong className="delivery-issue" key={signal.metric}>{adsEfficiencyIssue[signal.metric]}</strong>)}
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
        </div>,
      }
    }) },
    { tag: 'Financial', rows: financialAlerts.map(alert => ({
      product: identity(alert.sku), title: alert.sku, details: <div className="delivery-alert">
        <div className="delivery-alert-issues">{alert.signals.map(signal => <strong className={signal.metric === 'profit' ? 'delivery-issue urgent' : 'delivery-issue'} key={signal.metric}>{financialIssue[signal.metric]}</strong>)}</div>
        <small>Orders bought {dates(alert.previousRange)} vs {dates(alert.range)} · {alert.followUpDays} days of recorded follow-up per order</small>
        {alert.signals.map(signal => {
          const format = signal.metric === 'profit' || signal.metric === 'fees' ? formatMoney : percent
          return <div key={signal.metric}>
            <p><strong>{financialLabels[signal.metric]}</strong> {format(signal.previous)} → {format(signal.current)}</p>
            {signal.largestContributor ? <small>Largest recorded contributor per {signal.metric === 'fees' ? 'sold' : 'delivered'} unit · {signal.largestContributor.label} ({formatMoney(signal.largestContributor.amount)} adverse)</small> : null}
          </div>
        })}
        <button className="text-btn" type="button" onClick={() => { dialog.current?.close(); onOpenProduct(alert.sku) }}>Open product →</button>
      </div>,
    })) },
    { tag: 'Traffic', rows: (trafficEnd ? traffic?.alerts ?? [] : []).map(alert => ({
      product: `asin:${alert.asin}`, title: alert.title, subtitle: alert.title !== alert.asin ? alert.asin : undefined,
      details: <div className="delivery-alert">
        <div className="delivery-alert-issues">{alert.signals.map(signal => <strong className="delivery-issue" key={signal.metric}>{trafficIssue[signal.metric]}</strong>)}</div>
        <small>{dates({ from: shiftDate(trafficEnd!, -13), to: shiftDate(trafficEnd!, -7) })} vs {dates({ from: shiftDate(trafficEnd!, -6), to: trafficEnd! })}</small>
        {alert.signals.map(signal => {
          const format = signal.metric === 'conversion' || signal.metric === 'featuredOffer' ? percent : number.format
          return <p key={signal.metric}>{trafficIssue[signal.metric]} <strong>{format(signal.previous)} → {format(signal.current)}</strong></p>
        })}
      </div>,
    })) },
  ]
  const combined = new Map<string, { row: AlertRow; signals: Map<string, ReactNode[]> }>()
  for (const group of groups) {
    for (const row of group.rows) {
      const item = combined.get(row.product) ?? { row, signals: new Map<string, ReactNode[]>() }
      const signals = item.signals.get(group.tag) ?? []
      signals.push(row.details)
      item.signals.set(group.tag, signals)
      combined.set(row.product, item)
    }
  }
  const grouped = groups.map(group => {
    const rows = [...combined.values()].flatMap(({ row, signals }) => {
      const details = signals.get(group.tag)
      return details ? [{ ...row, details: details.map((detail, index) => <div key={index}>{detail}</div>) }] : []
    })
    return { ...group, rows }
  })
  const all = { tag: 'All', rows: [...combined.values()].map(({ row, signals }) => ({
    ...row,
    details: [...signals].map(([tag, details]) => <div className="delivery-alert-category" key={tag}>
      <strong>{tag}</strong>{details.map((detail, index) => <div key={index}>{detail}</div>)}
    </div>),
  })) }
  const tabs = [all, ...grouped]
  const populated = grouped.filter(group => group.rows.length > 0)
  const activeGroup = tabs.find(group => group.tag === selectedTag) ?? (populated.length === 1 ? populated[0] : all)
  const alertCount = combined.size

  if (!alertCount && !account) return null
  return <>
    <button className="secondary product-alert-trigger" type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
      {alertCount ? <span aria-hidden="true">⚠</span> : null} Product alerts <strong>{alertCount}</strong>
    </button>
    <dialog className="delivery-alerts" ref={dialog} aria-labelledby={headingId}>
      <header>
        <h2 id={headingId}>Product alerts</h2>
        <button className="secondary" type="button" onClick={() => dialog.current?.close()}>Close</button>
      </header>
      <div className="delivery-alert-list">
        <div className="delivery-alert-tags" role="group" aria-label="Alert tags">
          {tabs.map(group => <button key={group.tag} className="secondary" type="button"
            aria-pressed={group.tag === activeGroup.tag} onClick={() => setSelectedTag(group.tag)}>
            {group.tag} <strong>{group.rows.length}</strong>
          </button>)}
        </div>
        <section aria-label={activeGroup.tag}>
          <table className="delivery-alert-table" aria-label={`${activeGroup.tag} alerts`}>
            <thead><tr><th scope="col">Product</th><th scope="col">Alert details</th></tr></thead>
            <tbody>{activeGroup.rows.length ? activeGroup.rows.map(row => <tr key={row.product}>
              <th scope="row">{row.title}{row.subtitle ? <small>{row.subtitle}</small> : null}</th>
              <td>{row.details}</td>
            </tr>) : <tr><td colSpan={2}>No {activeGroup.tag === 'All' ? 'product' : activeGroup.tag.toLowerCase()} alerts.</td></tr>}</tbody>
          </table>
        </section>
        {activeGroup.tag === 'Traffic' && trafficComparison && trafficEnd ? <TrafficChangeSummary summary={trafficComparison} end={trafficEnd} /> : null}
        {account && activeGroup.tag === 'Traffic' && trafficStatus ? <p role="status">{trafficStatus}</p> : null}
      </div>
    </dialog>
  </>
}
