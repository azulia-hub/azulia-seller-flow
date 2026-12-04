import { trafficChange } from '../core/insights/trafficChange'
import { TrafficChangeSummary } from './TrafficChangeSummary'
import type { SkuReturnSummary } from '../core/analytics/returnSummary'
import { FbaBadge } from './FbaBadge'
import { ProfitSimulator } from './ProfitSimulator'
import { CopyValue } from './CopyValue'
import { useLayoutEffect, useMemo, useRef } from 'react'
import type { SkuProfitSummary } from '../core/analytics/orderProfit'
import { buildSkuAdvertisingEconomics, type SponsoredProductsAttribution } from '../core/advertising/sponsoredProducts'
import { ProductCostEditor } from './ProductCostEditor'
import { SkuWorkspace } from './SkuWorkspace'
import { SkuTrendChart } from './SkuTrendChart'
import { ProductThumbnail } from './ProductThumbnail'
import { compareProductPerformance, productPerformanceFigures, type HistoryCoverage } from '../core/analytics/productPerformance'
import { shiftDate, type DateRange } from '../core/analytics/timePeriods'
import { ProductComparison } from './ProductComparison'
import { productImage } from '../core/search/productTitles'

import { useAmazonTraffic } from '../app/useAmazonTraffic'

const trafficNumber = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 })

function ProductTraffic({ account, asins }: { account: string; asins: readonly string[] }) {
  const traffic = useAmazonTraffic(account)
  const report = traffic?.value
  const comparison = report?.previousRows ? trafficChange(report.previousRows, report.rows, asins) : null
  const status = traffic?.error ?? report?.error
  const matches = asins.flatMap(asin => {
    const row = report?.rows[asin]
    return row ? [{ asin, row }] : []
  })
  return <section aria-label="Traffic and conversion">
    <h2>Traffic and conversion</h2>
    {report?.end ? <p>Amazon Sales and Traffic · {shiftDate(report.end, -6)} – {report.end}</p> : null}
    {matches.map(({ asin, row }) => <div key={asin}>
      <h3>{asin}</h3>
      <div className="product-page-metrics">
        <article><span>Sessions</span><strong>{row.sessions === null ? '—' : trafficNumber.format(row.sessions)}</strong></article>
        <article><span>Page views</span><strong>{row.pageViews === null ? '—' : trafficNumber.format(row.pageViews)}</strong></article>
        <article><span>Conversion (unit session percentage)</span><strong>{row.conversion === null ? '—' : `${trafficNumber.format(row.conversion)}%`}</strong></article>
      </div>
    </div>)}
    {comparison && report?.end ? <TrafficChangeSummary summary={comparison} end={report.end} /> : null}
    {status ? <p role="status">{status}</p> : null}
    {matches.length === 0 && !status ? <p role="status">{report?.end
      ? 'No traffic data for this product in the latest report.'
      : 'Waiting for the first Sales and Traffic report from Amazon.'}</p> : null}
  </section>
}

export function ProductPage({ returnDetails, inspectionError, account, productAsins, product, isFba, advertisingProduct, sponsored, title, basis, backLabel, formatMoney, onBack, onViewInventory, onViewAdvertising, previousProduct, comparisonCoverage = 'UNVERIFIED', comparisonRange,comparisonAsOf }: {
  returnDetails?: SkuReturnSummary; inspectionError?: string;
  account: string | null; productAsins: readonly string[];
  comparisonAsOf?:string;
  onViewInventory?: () => void;
  onViewAdvertising?: () => void;
  previousProduct?: SkuProfitSummary; comparisonCoverage?: HistoryCoverage; comparisonRange?: DateRange;
  product: SkuProfitSummary; advertisingProduct?: SkuProfitSummary; sponsored: SponsoredProductsAttribution;
  isFba?: boolean; title?: string; basis: string; backLabel: string; formatMoney: (value: number) => string; onBack: () => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => { heading.current?.focus({ preventScroll: true }) }, [product.sku])
  const ads = sponsored.skus.find(item => item.sku === product.sku)
  const economics = useMemo(() => ads && advertisingProduct ? buildSkuAdvertisingEconomics(advertisingProduct, ads) : null, [ads, advertisingProduct])
  const result = ads ? economics?.contributionAfterReportedAds ?? null : product.missingCost ? null : product.profitBeforeAds
  const image = useMemo(() => {
    const events = product.orders.flatMap(order => order.events).filter(event => event.sku === product.sku)
    return productImage(events)
  }, [product])
  const asins = [...new Set([...productAsins, ...(ads?.asin.split(', ') ?? [])].map(asin => asin.trim().toUpperCase()).filter(Boolean))]


  const figures = useMemo(() => productPerformanceFigures(product), [product])
  const comparison = useMemo(() => compareProductPerformance(product, previousProduct, comparisonCoverage), [product, previousProduct, comparisonCoverage])

  return <section className="product-page" aria-label="Product profile">
    <button className="product-page-back text-btn" onClick={onBack}>← Back to {backLabel}</button>
    <header className="product-page-header">
      <div className="product-page-identity" style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <ProductThumbnail url={image} />
        <div>
          <span className="eyebrow">Product overview</span>
          <h1 ref={heading} tabIndex={-1}>{title || product.sku}</h1>
          <p>{product.sku} {isFba ? <FbaBadge /> : null} · {basis} <CopyValue label="SKU" value={product.sku} /></p>
          {asins.map(asin => <p key={asin}>{asin} <CopyValue label="ASIN" value={asin} /></p>)}
        </div>
      </div>
      <ProductCostEditor sku={product.sku} missingCost={product.missingCost || Boolean(advertisingProduct?.missingCost)} />
    </header>
    <button className="secondary product-simulator-shortcut" onClick={() => {
      const simulator = document.querySelector<HTMLDetailsElement>('#product-simulator details')
      if (!simulator) return
      simulator.open = true
      simulator.scrollIntoView({ block: 'start' })
      simulator.querySelector('summary')?.focus({ preventScroll: true })
    }}>Open profit simulator</button>
    <nav className="product-section-nav" aria-label="Product sections">{[['product-advertising','Advertising'],['product-costs','Costs & returns'],['product-orders','Orders'],['product-locations','Locations']].map(([id,label]) => <button className="text-btn" key={id} onClick={() => document.getElementById(id)?.scrollIntoView({ behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block:'start' })}>{label}</button>)}{onViewInventory?<button className="text-btn" onClick={onViewInventory}>Inventory & restock</button>:null}</nav>
    {comparisonRange ? <p className="product-comparison-basis">Period comparison · {comparisonAsOf?`Current data through ${new Date(comparisonAsOf).toLocaleString('en-IN')}. `:''}Compared with {comparisonRange.from} – {comparisonRange.to} · {comparisonCoverage === 'DOWNLOADED' ? 'Date windows downloaded; later order activity can update either period.' : 'Previous-period history incomplete or unverified; changes are hidden.'}</p> : null}
    <section className="product-page-metrics" aria-label="Product performance summary">
      <article><span>Total product sales</span><strong>{formatMoney(product.grossSales)}</strong><small>{product.soldQuantity.toLocaleString('en-IN')} units sold</small>{comparisonRange ? <ProductComparison change={comparison.sales} formatValue={formatMoney}/> : null}</article>
      <article><span>Net Amazon proceeds</span><strong>{formatMoney(figures.proceeds)}</strong><small>After refunds and net marketplace/shipping fees, plus reimbursements. Before costs and ads; not a bank deposit.</small>{comparisonRange ? <ProductComparison change={comparison.proceeds} formatValue={formatMoney}/> : null}</article>
      <article><span>{ads ? 'Profit after ads' : 'Profit before ads'}</span><strong className={result !== null && result < 0 ? 'bad-text' : ''}>{result === null ? '—' : formatMoney(result)}</strong><small>{result === null ? 'Add cost for the applicable periods' : ads ? 'After reported ads · excludes ad GST and account expenses' : 'Before unassigned advertising and account expenses'}</small>{!ads && comparisonRange ? <ProductComparison change={comparison.profit} formatValue={formatMoney}/> : null}</article>
      <article><span>Return rate</span><strong>{product.returnRate.toFixed(1)}%</strong><small>{product.returnQuantity.toLocaleString('en-IN')} units returned</small>{comparisonRange ? <ProductComparison change={comparison.returnRate} formatValue={value=>`${value}%`}/> : null}</article>
      <article><span>Net product cost</span><strong>{product.missingCost ? '—' : formatMoney(product.netCogs)}</strong><small>Current calculation reverses cost on refund; sellable recovery is not verified</small></article>
    </section>
    {inspectionError ? <p role="alert">{inspectionError}</p> : null}
    {returnDetails ? <section className="product-page-metrics" aria-label="Net return loss">
      <article><span>Net return loss</span><strong>{formatMoney(returnDetails.returnLoss)}</strong><small>After return charges, reimbursements, and confirmed recovery</small></article>
      <article><span>RTO loss</span><strong>{formatMoney(returnDetails.lossByType.RTO)}</strong></article>
      <article><span>Customer return loss</span><strong>{formatMoney(returnDetails.lossByType.CUSTOMER_RETURN)}</strong></article>
      {returnDetails.lossByType.UNKNOWN ? <article><span>Unclassified return loss</span><strong>{formatMoney(returnDetails.lossByType.UNKNOWN)}</strong></article> : null}
    </section> : null}
    {account ? <ProductTraffic key={account} account={account} asins={asins} /> : null}
    {onViewAdvertising ? <button className="text-btn" onClick={onViewAdvertising}>Investigate ads · campaigns, search terms & cross-sales →</button> : null}
    <div id="product-simulator"><ProfitSimulator product={product} adSpend={sponsored.status === 'AVAILABLE' && advertisingProduct === product && ads ? ads.spend : product.advertising || null} basis={basis} money={formatMoney} /></div>
    <section className="product-page-trend"><SkuTrendChart data={product.trend} formatMoney={formatMoney} /></section>
    <SkuWorkspace returnDetails={returnDetails} previousProduct={comparisonRange ? previousProduct : undefined} product={product} advertisingProduct={advertisingProduct} sponsored={sponsored} financialBasis={basis} showSnapshot={false} formatMoney={formatMoney} />
  </section>
}
