import { useMemo } from 'react'
import type { SponsoredProductsReport } from '../core/advertising/types'
import { advertisingDeliveryAlerts } from '../app/advertising/deliveryAlerts'
import type { ProductHealthAlert } from '../core/insights/productHealth'
import { useInventoryWorkspace } from '../features/inventory/useInventoryWorkspace'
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
  readonly formatMoney: (amount: number) => string
  readonly onInvestigate: (sku: string | null, from: string, to: string) => void
}

export function AdvertisingDeliveryAlerts({ report, account, today, onInvestigate, financialAlerts, onOpenProduct, formatMoney }: Props) {
  const { state } = useInventoryWorkspace(account)
  const inventory = state?.account === account ? state : null
  const alerts = useMemo(() => report ? advertisingDeliveryAlerts(report, inventory, today) : [], [report, inventory, today])

  const date = (value: string) => dateLabel.format(new Date(value))
  const dates = (range: { from: string; to: string }) => `${date(range.from)} – ${date(range.to)}`
  const adsLabels = { cpc: 'Cost per click', spend: 'Ad spend', purchaseRate: 'Ad purchase rate', acos: 'ACOS' }
  const financialLabels = { profit: 'Profit per delivered unit', fees: 'Marketplace and shipping fees per sold unit', rto: 'RTO rate', customerReturns: 'Customer return rate' }
  const percent = (value: number) => `${number.format(value)}%`

  const cards = [
    ...alerts.map(alert => {
      const delivery = alert.delivery
      const windows = [
        ...(delivery ? [{ from: delivery.baselineFrom, to: delivery.date }] : []),
        ...alert.efficiency.map(signal => ({ from: signal.previousRange.from, to: signal.range.to })),
      ]
      const from = windows.map(window => window.from).sort()[0]
      const to = windows.map(window => window.to).sort().at(-1)!
      return <article className="delivery-alert" key={`ads:${alert.productId}`}>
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
        {alert.fbaOutOfStockAt ? <small>FBA snapshot showed zero sellable units · {snapshotLabel.format(new Date(alert.fbaOutOfStockAt))} IST</small> : null}
        {alert.merchantListingObservedAt ? <small>Seller-fulfilled stock was listed · {snapshotLabel.format(new Date(alert.merchantListingObservedAt))} IST</small> : null}
        <button className="text-btn" type="button" onClick={() => onInvestigate(alert.sku, from, to)}>Investigate in Advertising →</button>
      </article>
    }),
    ...financialAlerts.map(alert => <article className="delivery-alert" key={`finance:${alert.sku}`}>
      <h3>{alert.sku}</h3>
      <small>Orders bought {dates(alert.previousRange)} vs {dates(alert.range)} · {alert.followUpDays} days of recorded follow-up per order</small>
      {alert.signals.map(signal => {
        const format = signal.metric === 'profit' || signal.metric === 'fees' ? formatMoney : percent
        return <div key={signal.metric}>
          <p><strong>{financialLabels[signal.metric]}</strong> {format(signal.previous)} → {format(signal.current)}</p>
          {signal.largestContributor ? <small>Largest recorded contributor per {signal.metric === 'fees' ? 'sold' : 'delivered'} unit · {signal.largestContributor.label} ({formatMoney(signal.largestContributor.amount)} adverse)</small> : null}
        </div>
      })}
      <button className="text-btn" type="button" onClick={() => onOpenProduct(alert.sku)}>Open product →</button>
    </article>),
  ]

  return <div role="status" aria-live="polite">
    {cards.length ? <section className="panel delivery-alerts" aria-label="Product alerts">
      <h2>Product alerts</h2>
      {cards.slice(0, 4)}
      {cards.length > 4 ? <details><summary>{cards.length - 4} more product alerts</summary>{cards.slice(4)}</details> : null}
    </section> : null}
  </div>
}
