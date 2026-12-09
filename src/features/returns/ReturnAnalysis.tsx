import { ChoiceGroup } from '../../components/ChoiceGroup'
import { useMemo, useState } from 'react'
import { filterSkuReturns, summarizeReturns, type SkuReturnFilterSpec } from '../../core/analytics/returnSummary'
import { ReturnCharts } from '../../components/ReturnCharts'
import { downloadCsv } from '../../adapters/browser/downloadCsv'
import { ProductThumbnail } from '../../components/ProductThumbnail'
import type { SellerProductOverview } from '../../core/advertising/sellerOverview'
import type { ProductCost } from '../../core/costs/types'
import { createProductCostResolver } from '../../core/costs/calculateCosts'
import {
  calculateRecoveryCost,
  calculateFinancialRecovery,
  summarizeRecoveryPortfolio,
  stableRecoveryKey,
  type ReturnInspectionRecord,
  type ReturnItemIdentity,
} from '../../core/return-recovery'
import { filterRecoveryItems } from '../../core/return-recovery/recoveryFilter'
import {
  ReturnRecoveryTable,
  ReturnRecoverySummary,
  ReturnInspectionForm,
  type ReturnItemRowData,
} from '../return-recovery'
import '../return-recovery/returnRecovery.css'

type Summary = ReturnType<typeof summarizeReturns>
type Props = {
  summary: Summary
  formatMoney: (value: number) => string
  onSelectSku: (sku: string) => void
  fileName: string
  products?: readonly SellerProductOverview[]
  account?: string | null
  costs?: readonly ProductCost[]
  inspections: Record<string, ReturnInspectionRecord>
  inspectionError?: string
  onTrackSafeT?: (orderId: string, sku: string) => Promise<boolean>
  onSaveInspection: (record: ReturnInspectionRecord) => Promise<boolean>
}

export function ReturnAnalysis({
  summary,
  formatMoney,
  onSelectSku,
  fileName,
  products,
  account,
  costs,
  inspections: activeInspections,
  inspectionError,
  onSaveInspection,
  onTrackSafeT,
}: Props) {
  const [viewMode, setViewMode] = useState<'INTELLIGENCE' | 'RECOVERY'>('INTELLIGENCE')
  const [expandedReturn, setExpandedReturn] = useState('')
  function returnDetailsButton(key: string) {
    return <button type="button" className="responsive-row-toggle text-btn" aria-expanded={expandedReturn === key}
      onClick={() => setExpandedReturn(expandedReturn === key ? '' : key)}>{expandedReturn === key ? 'Hide details' : 'More details'}</button>
  }
  const [search, setSearch] = useState('')
  const [type, setType] = useState<NonNullable<SkuReturnFilterSpec['type']>>('ALL')
  const [minimumRate, setMinimumRate] = useState(0)
  const [minimumUnits, setMinimumUnits] = useState(0)
  const [sort, setSort] = useState<NonNullable<SkuReturnFilterSpec['sort']>>('RETURN_RATE')
  const filteredSkus = useMemo(() => filterSkuReturns(summary.skuSummaries, { search, type, minimumReturnRate: minimumRate, minimumReturnedQuantity: minimumUnits, sort }), [summary.skuSummaries, search, type, minimumRate, minimumUnits, sort])
  const skuImageMap = useMemo(() => new Map((products ?? []).filter(p => p.imageUrl).map(p => [p.sku, p.imageUrl!])), [products])
  const skuTitleMap = useMemo(() => new Map((products ?? []).filter(p => p.name).map(p => [p.sku, p.name!])), [products])

  // --- Recovery State and Portfolio Logic ---
  const costResolver = useMemo(() => createProductCostResolver(costs ?? []), [costs])
  const [recoverySearch, setRecoverySearch] = useState('')
  const [recoveryTab, setRecoveryTab] = useState<'ALL' | 'UNCONFIRMED' | 'REPAIRABLE' | 'DAMAGED_LOST' | 'REIMBURSEMENT_REVIEW'>('ALL')
  const [savingInspection, setSavingInspection] = useState(false)
  const [selectedInspectItem, setSelectedInspectItem] = useState<ReturnItemRowData | null>(null)

  const effectiveAccount = account ?? 'default'

  const recoveryItems: ReturnItemRowData[] = useMemo(() => {
    return summary.orders.flatMap(order => {
      if (order.orderId.startsWith('Unassigned row ')) return []
      const items = new Map<string, { quantity: number; amount: number }>()
      for (const item of order.items) {
        if (!item.sku || !Number.isSafeInteger(item.quantity) || item.quantity < 1) continue
        const entry = items.get(item.sku) ?? { quantity: 0, amount: 0 }
        entry.quantity += item.quantity
        entry.amount += item.shipping + item.fees + item.reimbursement - item.refundValue
        items.set(item.sku, entry)
      }
      return [...items].map(([sku, { quantity: qtyPerSku, amount: netPerSku }]) => {
        const identity: ReturnItemIdentity = {
          sellerAccount: effectiveAccount,
          marketplace: 'amazon.in',
          orderId: order.orderId,
          sku,
        }
        const key = stableRecoveryKey(identity)
        const inspection = activeInspections[key]
        const cost = costResolver(sku, order.date)
        const unitCost = cost?.unitCost ?? null
        const consumedCost = unitCost !== null ? unitCost * qtyPerSku : null

        const recoveryCost = calculateRecoveryCost({
          identity,
          returnedQuantity: qtyPerSku,
          unitCost,
          inspection,
        })

        const financialResult = calculateFinancialRecovery({
          identity,
          financialNet: netPerSku,
          consumedCost,
          recoveryCost,
        })

        return {
          identity,
          orderId: order.orderId,
          sku,
          productTitle: skuTitleMap.get(sku) ?? null,
          productImage: skuImageMap.get(sku) ?? null,
          returnedQuantity: qtyPerSku,
          returnDate: order.date,
          unitCost,
          financialNet: netPerSku,
          consumedCost,
          inspection,
          financialResult,
        }
      })
    })
  }, [summary.orders, effectiveAccount, activeInspections, costResolver, skuTitleMap, skuImageMap])

  const portfolioSummary = useMemo(() => {
    const results = recoveryItems.map(i => i.financialResult).filter((r): r is NonNullable<typeof r> => Boolean(r))
    return summarizeRecoveryPortfolio(results)
  }, [recoveryItems])

  const filteredRecoveryItems = useMemo(() => {
    return filterRecoveryItems(recoveryItems, {
      search: recoverySearch,
      status: recoveryTab,
    })
  }, [recoveryItems, recoverySearch, recoveryTab])

  const handleSaveInspection = async (record: ReturnInspectionRecord) => {
    setSavingInspection(true)
    try {
      if (await onSaveInspection(record)) setSelectedInspectItem(null)
    } finally { setSavingInspection(false) }
  }

  const breakdown = [
    { label: 'RTO', quantity: summary.rtoQuantity, value: summary.rtoValue, tone: 'rto' },
    { label: 'Customer return', quantity: summary.customerReturnQuantity, value: summary.customerReturnValue, tone: 'customer' },
    { label: 'Unknown', quantity: summary.unknownQuantity, value: summary.unknownValue, tone: 'unknown' },
  ]
  const max = Math.max(1, ...breakdown.map((item) => item.quantity))

  return <>
    {inspectionError && !selectedInspectItem ? <p className="profit-status" role="alert">{inspectionError}</p> : null}
    <section className="return-hero">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <span className="eyebrow">Returns & Recovery</span>
          <h1>{viewMode === 'INTELLIGENCE' ? 'Understand RTO and customer returns.' : 'Physical return recovery & warehouse inspections.'}</h1>
          <p>{viewMode === 'INTELLIGENCE' ? 'RTO is identified when an Easy Ship handling-fee reversal exists for the same refund order.' : 'Inspect returned items, restore sellable stock, record repair expenses, and track reimbursement claims.'}</p>
        </div>
        <div style={{ minWidth: 260 }}>
          <ChoiceGroup
            label="Module"
            value={viewMode}
            onChange={setViewMode}
            options={[
              { value: 'INTELLIGENCE', label: 'Returns intelligence' },
              { value: 'RECOVERY', label: 'Return recovery' },
            ]}
          />
        </div>
      </div>
    </section>

    {viewMode === 'RECOVERY' ? (
      <>
        <p className="metric-note">Physical inspections require a recorded order ID, SKU, and returned quantity.</p>
        <ReturnRecoverySummary
          summary={portfolioSummary}
          activeTab={recoveryTab}
          onSelectTab={setRecoveryTab}
          formatMoney={formatMoney}
        />
        <ReturnRecoveryTable
          items={filteredRecoveryItems}
          searchQuery={recoverySearch}
          onSearchChange={setRecoverySearch}
          onSelectInspect={item => setSelectedInspectItem(item)}
          formatMoney={formatMoney}
        />
        {selectedInspectItem && (
          <ReturnInspectionForm
            identity={selectedInspectItem.identity}
            returnedQuantity={selectedInspectItem.returnedQuantity}
            unitCost={selectedInspectItem.unitCost}
            productTitle={selectedInspectItem.productTitle}
            productImage={selectedInspectItem.productImage}
            returnDate={selectedInspectItem.returnDate}
            currentInspection={selectedInspectItem.inspection}
            onTrackSafeT={onTrackSafeT ? () => onTrackSafeT(selectedInspectItem.identity.orderId, selectedInspectItem.identity.sku) : undefined}
            saving={savingInspection}
            saveError={inspectionError}
            onSave={handleSaveInspection}
            onClose={() => setSelectedInspectItem(null)}
          />
        )}
      </>
    ) : (
      <>
        <div className="section-label"><span>Return snapshot</span><small>Current dashboard filters apply</small></div>
        <section className="return-kpi-grid">
          <article className="return-kpi negative"><span>Total returned</span><strong>{summary.totalQuantity.toLocaleString('en-IN')}</strong><small>{formatMoney(summary.totalRefundValue)} refunded</small></article>
          <article className="return-kpi rto"><span>RTO units</span><strong>{summary.rtoQuantity.toLocaleString('en-IN')}</strong><small>{summary.rtoRate.toFixed(2)}% of sold units</small></article>
          <article className="return-kpi customer"><span>Customer returns</span><strong>{summary.customerReturnQuantity.toLocaleString('en-IN')}</strong><small>{formatMoney(summary.customerReturnValue)} refunded</small></article>
          <article className="return-kpi accent"><span>Unit return rate</span><strong>{summary.returnRate.toFixed(2)}%</strong><small>Returned units ÷ sold units</small></article>
          <article className="return-kpi accent"><span>Returned-order rate</span><strong>{summary.returnedOrderRate.toFixed(2)}%</strong><small>Returned orders ÷ sale orders</small></article>
          <article className="return-kpi warning"><span>Net return shipping</span><strong>{formatMoney(summary.netShipping)}</strong><small>Charges and reversals on return orders</small></article>
          <article className="return-kpi neutral"><span>Return marketplace fees</span><strong>{formatMoney(summary.marketplaceCharges)}</strong><small>Net fees linked to returned orders</small></article>
          <article className="return-kpi negative"><span>Return loss</span><strong>{formatMoney(summary.returnLossAfterReimbursement)}</strong><small>{formatMoney(summary.returnLossBeforeReimbursement)} before reimbursements</small></article>
          <article className="return-kpi positive"><span>COGS recovered</span><strong>{formatMoney(summary.cogsRecovered)}</strong><small>Resellable returned inventory</small></article>
          <article className="return-kpi positive"><span>Reimbursements</span><strong>{formatMoney(summary.reimbursements)}</strong><small>Applied to return loss</small></article>
        </section>
        <section className="return-content-grid">
          <div className="panel"><div className="panel-head"><div><small>Classification</small><h3>Return type breakdown</h3></div></div><div className="return-breakdown">{breakdown.map((item) => <div className={item.tone} key={item.label}><div><span>{item.label}</span><strong>{item.quantity} units · {formatMoney(item.value)}</strong></div><div className="return-track"><i style={{ width: `${item.quantity / max * 100}%` }} /></div></div>)}</div></div>
          <div className="panel return-rule"><div className="panel-head"><div><small>Classification rule</small><h3>How the app decides</h3></div></div><div className="rule-flow"><div><b>Refund</b><span>+</span><b>Easy Ship reversal</b><strong>RTO</strong></div><div><b>Refund</b><span>+</span><b>No reversal</b><strong>Customer return</strong></div></div><p>The evidence is shown for every row below so the result can be audited.</p></div>
        </section>
        <section className={`return-quality ${summary.classificationCoverage < 100 || summary.missingCostOrderCount ? 'warning' : 'good'}`}><strong>{summary.classificationCoverage.toFixed(1)}% classified · {summary.dateCoverage.from ?? '—'} to {summary.dateCoverage.to ?? '—'}</strong><span>{summary.missingCostOrderCount ? `${summary.missingCostOrderCount} returned orders have missing costs. Loss is understated for those orders. ` : ''}Customer-return classification can change if a later Easy Ship reversal is imported.</span></section>
        <ReturnCharts summary={summary} />
        <section className="panel table-panel sku-return-table"><div className="panel-head"><div><small>SKU return performance</small><h3>Returns categorized by product</h3><p>Click a SKU for its metrics, graphs, and order-level profit view.</p></div><button className="text-btn" onClick={() => downloadCsv(`${fileName}-return-skus.csv`, ['SKU','Sold','Returned','Return rate %','RTO units','Customer units','Refund value','COGS recovered','Reimbursements','Return loss','RTO loss','Customer return loss','Unclassified return loss','Reliability'], filteredSkus.map((sku) => [sku.sku,sku.soldQuantity,sku.returnedQuantity,sku.returnRate,sku.rtoQuantity,sku.customerReturnQuantity,sku.refundValue,sku.cogsRecovered,sku.reimbursements,sku.returnLoss,sku.lossByType.RTO,sku.lossByType.CUSTOMER_RETURN,sku.lossByType.UNKNOWN,sku.reliability]))}>Export SKUs</button></div><div className="return-controls"><input aria-label="Search SKU" placeholder="Search SKU" value={search} onChange={(event) => setSearch(event.target.value)} /><ChoiceGroup label="Return type" value={type} onChange={setType} options={[{ value: 'ALL', label: 'All returns' }, { value: 'RTO', label: 'RTO' }, { value: 'CUSTOMER_RETURN', label: 'Customer' }, { value: 'UNKNOWN', label: 'Unknown' }]} /><label>Min rate <input type="number" min="0" value={minimumRate} onChange={(event) => setMinimumRate(Number(event.target.value))} /></label><label>Min units <input type="number" min="0" value={minimumUnits} onChange={(event) => setMinimumUnits(Number(event.target.value))} /></label><select aria-label="Sort SKUs" value={sort} onChange={(event) => setSort(event.target.value as typeof sort)}><option value="RETURN_RATE">Highest rate</option><option value="RETURNED_UNITS">Most returned</option><option value="REFUND_VALUE">Highest refund value</option><option value="RETURN_LOSS">Highest loss</option></select></div><div className="table-scroll responsive-records"><table><thead><tr><th>Product & SKU</th><th>Reliability</th><th>Sold / returned</th><th>Return rate</th><th>RTO</th><th>Customer</th><th>Refund value</th><th>COGS recovered</th><th>Net shipping</th><th>Return loss</th></tr></thead><tbody>{!filteredSkus.length ? <tr><td colSpan={10}>No SKU returns match these filters.</td></tr> : filteredSkus.map((sku) => <tr className={expandedReturn === `sku:${sku.sku}` ? 'is-expanded' : undefined} key={sku.sku}><td data-primary="true"><button className="sku-drill-link" onClick={() => onSelectSku(sku.sku)} style={{ display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left', background: 'none', border: 0, padding: 0 }}><ProductThumbnail url={skuImageMap.get(sku.sku) ?? null} /><span><strong title={skuTitleMap.get(sku.sku) ?? sku.sku}>{skuTitleMap.get(sku.sku) ?? sku.sku}</strong>{skuTitleMap.get(sku.sku) ? <small style={{ display: 'block', fontSize: 11, color: 'var(--muted)' }}>{sku.sku}</small> : null}</span></button>{returnDetailsButton(`sku:${sku.sku}`)}</td><td data-label="Reliability"><span className={`reliability ${sku.reliability.toLowerCase()}`}>{sku.reliability}</span></td><td data-label="Sold / returned">{sku.soldQuantity} / {sku.returnedQuantity}</td><td data-label="Return rate" data-primary="true"><span className={`rate-badge ${sku.returnRate >= 20 ? 'high' : sku.returnRate >= 10 ? 'medium' : 'low'}`}>{sku.returnRate.toFixed(2)}%</span></td><td data-label="RTO">{sku.rtoQuantity}<small className="cell-sub">{sku.rtoShare.toFixed(1)}% of returns</small></td><td data-label="Customer">{sku.customerReturnQuantity}<small className="cell-sub">{sku.customerReturnShare.toFixed(1)}% of returns</small></td><td data-label="Refund value">{formatMoney(sku.refundValue)}</td><td data-label="COGS recovered">{formatMoney(sku.cogsRecovered)}</td><td data-label="Net shipping">{formatMoney(sku.netShipping)}</td><td className="bad-text" data-label="Return loss" data-primary="true">{formatMoney(sku.returnLoss)}
          <small className="cell-sub">RTO {formatMoney(sku.lossByType.RTO)} · Customer {formatMoney(sku.lossByType.CUSTOMER_RETURN)}</small>
          {sku.lossByType.UNKNOWN ? <small className="cell-sub">Unknown {formatMoney(sku.lossByType.UNKNOWN)}</small> : null}
        </td></tr>)}</tbody></table></div></section>
        <section className="panel table-panel return-table"><div className="panel-head"><div><small>Return orders</small><h3>Classification and financial impact</h3></div><button className="text-btn" onClick={() => downloadCsv(`${fileName}-return-orders.csv`, ['Order ID','Date','SKU','City','State','Type','Quantity','Refund value','Net shipping','Marketplace charges','COGS recovered','Reimbursements','Loss after reimbursement','Evidence'], summary.orders.map((order) => [order.orderId,order.date,order.sku,order.city,order.state,order.type,order.quantity,order.refundValue,order.netShipping,order.marketplaceCharges,order.cogsRecovered,order.reimbursements,order.returnLossAfterReimbursement,order.evidence]))}>Export orders</button></div><div className="table-scroll responsive-records"><table><thead><tr><th>Order ID</th><th>Date</th><th>Product & SKU</th><th>City</th><th>State</th><th>Classification</th><th>Qty</th><th>Refund value</th><th>Shipping</th><th>Fees</th><th>COGS recovered</th><th>Reimbursement</th><th>Net loss</th><th>Evidence</th><th>Action</th></tr></thead><tbody>{!summary.orders.length ? <tr><td colSpan={15}>No returned orders in this selection.</td></tr> : summary.orders.map((order, index) => {
          const matchingRow = recoveryItems.find(item => item.orderId === order.orderId)
          const key = `order:${order.orderId}-${order.sku}-${index}`
          return <tr className={expandedReturn === key ? 'is-expanded' : undefined} key={key}>
            <td data-primary="true"><strong>{order.orderId}</strong>{returnDetailsButton(key)}</td>
            <td data-label="Date">{order.date ?? '—'}</td>
            <td data-label="Product & SKU"><div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>{order.sku ? <ProductThumbnail url={skuImageMap.get(order.sku) ?? null} /> : null}<span><strong>{order.sku && skuTitleMap.get(order.sku) ? skuTitleMap.get(order.sku) : (order.sku ?? '—')}</strong>{order.sku && skuTitleMap.get(order.sku) ? <small style={{ display: 'block', fontSize: 11, color: 'var(--muted)' }}>{order.sku}</small> : null}</span></div></td>
            <td data-label="City">{order.city ?? '—'}</td>
            <td data-label="State">{order.state ?? '—'}</td>
            <td data-label="Classification" data-primary="true"><span className={`return-pill ${order.type.toLowerCase()}`}>{order.type === 'CUSTOMER_RETURN' ? 'Customer return' : order.type}</span></td>
            <td data-label="Quantity">{order.quantity}</td>
            <td data-label="Refund value">{formatMoney(order.refundValue)}</td>
            <td data-label="Shipping">{formatMoney(order.netShipping)}</td>
            <td data-label="Fees">{formatMoney(order.marketplaceCharges)}</td>
            <td data-label="COGS recovered">{order.missingCost ? <span className="bad-text">Missing cost</span> : formatMoney(order.cogsRecovered)}</td>
            <td data-label="Reimbursement">{formatMoney(order.reimbursements)}</td>
            <td className="bad-text" data-label="Net loss" data-primary="true">{formatMoney(order.returnLossAfterReimbursement)}</td>
            <td className="evidence-cell" data-label="Evidence">{order.evidence}</td>
            <td data-label="Action">
              <button
                className="text-btn inspect-btn"
                style={{ fontSize: 12, padding: '4px 8px', whiteSpace: 'nowrap' }}
                onClick={() => {
                  if (matchingRow) {
                    setSelectedInspectItem(matchingRow)
                    setViewMode('RECOVERY')
                  }
                }}
              >
                Inspect
              </button>
            </td>
          </tr>
        })}</tbody></table></div></section>
      </>
    )}
  </>
}
