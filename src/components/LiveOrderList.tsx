import { ReviewOrderControl } from '../features/review-requests/ReviewOrderControl'
import { buildBusinessOverview } from '../core/analytics/businessOverview'
import type { MissingCostPolicy } from '../core/costs/calculateCosts'
import type { ProductCost } from '../core/costs/types'
import { useMemo, useState } from 'react'
import { summarizeCohortOrders, type OrderCohort } from '../core/analytics/orderLifecycle'

/** Orders can exist before financial postings; source order totals are never treated as revenue. */
export function LiveOrderList({ cohort, costs, policy, normalizeSku, formatMoney, onTrackSafeT }: {
  cohort: OrderCohort
  costs: readonly ProductCost[]
  policy: MissingCostPolicy
  normalizeSku?: (sku: string) => string
  formatMoney: (value: number) => string
  onTrackSafeT?: (orderId: string) => void
}) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [page, setPage] = useState(0)
  const summary = useMemo(() => summarizeCohortOrders(cohort), [cohort])
  const rows = useMemo(() => cohort.orders.filter(order => order.orderId.toLowerCase().includes(query.trim().toLowerCase()))
    .slice().sort((a, b) => (b.saleDate ?? '').localeCompare(a.saleDate ?? '') || a.orderId.localeCompare(b.orderId)), [cohort, query])
  const current = Math.min(page, Math.max(0, Math.ceil(rows.length / 15) - 1))
  const visibleOrders = useMemo(() => open ? rows.slice(current * 15, (current + 1) * 15).map(order => ({
    order,
    financials: order.events.some(event => event.amountClass === 'OPERATING')
      ? buildBusinessOverview(order.events, costs, policy, normalizeSku) : null,
  })) : [], [open, rows, current, costs, policy, normalizeSku])
  return <details className="seller-disclosure live-order-list" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Orders in this period · {summary.count.toLocaleString('en-IN')}{summary.awaitingFinancialCount ? ` · ${summary.awaitingFinancialCount} awaiting financial details` : ''}</summary>
    <p className="seller-footnote">Sales and profit use recorded activity, including deferred transactions. Known deductions include refunds, net charges and available product costs. Later activity updates the original purchase period.</p>
    <input type="search" aria-label="Find order in purchase period" placeholder="Find order ID" value={query} onChange={event => { setQuery(event.target.value); setPage(0) }} />
    <div className="table-scroll"><table aria-label="Order sales, deductions and profit"><thead><tr>
      <th scope="col">Order</th><th scope="col">Recorded sales</th><th scope="col">Known deductions</th><th scope="col">Profit</th>
    </tr></thead><tbody>
      {visibleOrders.map(({ order, financials }) => <tr key={order.orderId}>
        <td>
          <details className="order-money-details">
            <summary>{order.orderId}</summary>
            <small>{order.saleDate} · {order.order?.status ?? 'Status unavailable'}</small>
            {order.order?.orderValue != null ? <small>Order value {order.order.currency} {order.order.orderValue}</small> : null}
            {financials ? <dl>{financials.financialRows.filter(row => row.value !== 0).map(row => <div key={row.label}>
              <dt>{row.label}</dt><dd>{row.value === null ? 'Cost missing' : formatMoney(row.value)}</dd>
            </div>)}</dl> : <small>Awaiting financial details</small>}
            {onTrackSafeT ? <button type="button" className="text-btn" onClick={() => onTrackSafeT(order.orderId)}>Track for SAFE-T</button> : null}
            <ReviewOrderControl orderId={order.orderId} />
          </details>
        </td>
        <td>{financials ? formatMoney(financials.summary.grossSales) : '—'}</td>
        <td>{financials ? formatMoney(financials.deductions) : '—'}</td>
        <td>{financials ? <>
          {financials.costStatus.profitReady ? <strong>{formatMoney(financials.profitAfterAds)}</strong> : null}
          {!financials.costStatus.complete ? <small>{financials.costStatus.profitReady ? 'Estimated · cost missing' : 'Cost missing'}</small> : null}
        </> : <small>Awaiting financial details</small>}</td>
      </tr>)}
      {!rows.length ? <tr><td colSpan={4}>No orders match this search.</td></tr> : null}
    </tbody></table></div>
    <div className="live-order-pagination"><small>Page {current + 1} of {Math.max(1, Math.ceil(rows.length / 15))}</small><button className="secondary" disabled={!current} onClick={() => setPage(current - 1)}>Previous</button><button className="secondary" disabled={(current + 1) * 15 >= rows.length} onClick={() => setPage(current + 1)}>Next</button></div>
  </details>
}
