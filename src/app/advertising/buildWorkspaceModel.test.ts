import { createAdvertisingFinancialContext } from './financialContext'
import type { CanonicalFinancialEvent } from '../../core/data/types'
import { describe, expect, it } from 'vitest'
import { sponsoredWorkspaceSource } from '../../adapters/amazon-ads/workspaceSource'
import type { SponsoredProductRow, SponsoredProductsReport } from '../../core/advertising/types'
import type { AdvertisingViewQuery } from '../../features/advertising-workspace/contract'
import { buildAdvertisingWorkspaceModel, type BuildAdvertisingWorkspaceInput } from './buildWorkspaceModel'
import { replaceSupplementalWindow, supplementalWorkspaceSource } from '../../adapters/amazon-ads/supplemental'

const row = (sku: string, spend: number, sales: number, date = '2026-11-10', campaignId = 'c1'): SponsoredProductRow => ({ date, advertisedSku: sku, advertisedAsin: 'B012345678', campaign: 'Same campaign name', adGroup: 'Shared group', portfolio: '', spendExcludingTax: spend, attributedSales: sales, advertisedSkuSales: sales / 2, otherSkuSales: sales / 2, impressions: 100, clicks: 10, orders: 1, units: 1, raw: { campaignId, adGroupId: 'g1', adId: sku, futureField: 'keep' } })
const report: SponsoredProductsReport = { id: 'ads-api:123', fileName: 'API', importedAt: '2026-11-19T00:00:00Z', minDate: '2026-10-14', maxDate: '2026-11-18', rows: [row('white', 900, 5000), row('walnut', 100, 1000), row('white', 200, 500, '2026-10-20')] }
const query: AdvertisingViewQuery = { view: 'overview', from: '2026-11-01', to: '2026-11-18', scope: { kind: 'ACCOUNT' }, search: '', sort: 'SPEND', direction: 'DESC', page: 0 }
const fixture = (): BuildAdvertisingWorkspaceInput => ({ source: sponsoredWorkspaceSource(report), query, advertiser: 'Seller', asOf: '2026-11-19T12:00:00Z', groups: [], selectedEntity: null, refreshing: false, error: null,
  financial: { completeCoverage: true, compatibleTaxBasis: true, products: [{ productId: 'white', totalProductSales: 8000, contributionBeforeReportedAds: 1500, completeCosts: true }, { productId: 'walnut', totalProductSales: 4000, contributionBeforeReportedAds: 500, completeCosts: true }] } })
describe('advertising workspace model orchestration', () => {
  it('uses recorded sales before GST for account and product TACOS regardless of the sales display setting', () => {
    const base: CanonicalFinancialEvent = { source: 'synthetic', sourceDatasetId: 'test', sourceRow: 1,
      id: 'sale', date: '2026-11-10', orderId: 'sale', sku: 'white', quantity: 1, amountClass: 'OPERATING',
      event: 'SALE', amountType: 'PRODUCT_REVENUE', amount: 5000, state: null, city: null, status: null,
      rawType: 'Order', rawDescription: null, classified: true, raw: {} }
    for (const includeCustomerTax of [true, false]) {
      const input = fixture()
      const evaluate = createAdvertisingFinancialContext({
        events: [base, { ...base, id: 'customer-tax', event: 'TAX', sku: null, amountType: 'TAX', amount: 900 }],
        costs: [{ sku: 'white', unitCost: 1000, updatedAt: '' }], policy: 'BLOCK',
        sourceOrders: [{ orderId: 'pending', purchaseDate: '2026-11-10', sku: 'white', status: 'Pending', orderValue: 1180 }],
        includeCustomerTax, uploadedFrom: query.from, uploadedTo: query.to, compatible: true,
      }, input.asOf)
      const financial = evaluate(query)
      const account = buildAdvertisingWorkspaceModel({ ...input, financial })
      expect(account.summary.find(metric => metric.id === 'totalProductSales')?.value).toBe(includeCustomerTax ? 7080 : 6180)
      expect(account.summary.find(metric => metric.id === 'tacos')).toMatchObject({ value: 20, definition: expect.stringContaining('₹5,000.00') })
      expect(account.summary.find(metric => metric.id === 'acos')?.value).toBeCloseTo(1000 / 6000 * 100)
      expect(account.notices.join(' ')).toContain('₹1,180.00')
      const product = buildAdvertisingWorkspaceModel({ ...input, financial, selectedEntity: { kind: 'PRODUCT', id: 'white' },
        query: { ...query, scope: { kind: 'PRODUCT', productId: 'white' } } })
      expect(product.summary.find(metric => metric.id === 'tacos')?.value).toBe(18)
      expect(product.detail?.metrics.tacos).toBe(18)
    }
  })
  it('keeps supplemental spend separate and labels product search-term evidence as shared', () => {
    const source = supplementalWorkspaceSource(replaceSupplementalWindow(null, { from: query.from, to: query.to }, [{ date: '2026-11-10', campaignId: 'c1', adGroupId: 'g1', keywordId: 'k', keyword: 'desk', matchType: 'BROAD', searchTerm: 'small desk', impressions: 50, clicks: 5, cost: 700, sales7d: 1000, attributedSalesSameSku7d: 800, salesOtherSku7d: 200, purchases7d: 2, unitsSoldClicks7d: 2 }], '123', 'searchTerm', report.importedAt))
    const model = buildAdvertisingWorkspaceModel({ ...fixture(), supplemental: { searchTerm: source }, selectedEntity: { kind: 'PRODUCT', id: 'white' } })
    expect(model.summary.find(item => item.id === 'spend')?.value).toBe(1000)
    expect(model.detail?.metrics.spend).toBe(900)
    expect(model.detail?.searchTerms[0]).toMatchObject({ attributionScope: 'SHARED_AD_GROUP', metrics: { spend: 700, tacos: null, profitAfterAds: null } })
    expect(model.availableViews.map(item => item.id)).toContain('searchTerms')
    expect(model.detail?.availableSections).toContain('searchTerms')
  })
  it('recalculates only the exact search-term identity across independent dates', () => {
    const term = { campaignId: 'c1', adGroupId: 'g1', keywordId: 'k', keyword: 'desk', searchTerm: 'small desk', impressions: 50, clicks: 5, cost: 25, sales7d: 100, attributedSalesSameSku7d: 100, salesOtherSku7d: 0, purchases7d: 2, unitsSoldClicks7d: 2 }
    const range = { from: '2026-10-20', to: '2026-10-31' }
    const source = supplementalWorkspaceSource(replaceSupplementalWindow(null, { from: range.from, to: query.to }, [
      { ...term, date: '2026-11-10' },
      { ...term, date: '2026-10-20', cost: 40, sales7d: 80, clicks: 8, purchases7d: 1 },
      { ...term, date: '2026-10-20', keywordId: 'other', cost: 99 },
    ], '123', 'searchTerm', report.importedAt))
    const input: BuildAdvertisingWorkspaceInput = { ...fixture(), query: { ...query, view: 'searchTerms' }, supplemental: { searchTerm: source } }
    const initial = buildAdvertisingWorkspaceModel(input)
    const id = initial.searchTerms[0].entity.id
    const model = buildAdvertisingWorkspaceModel({ ...input, searchTermSelection: { id, range } })
    expect(model.query).toEqual(initial.query)
    expect(model.searchTerms).toEqual(initial.searchTerms)
    expect(model.summary).toEqual(initial.summary)
    expect(model.searchTermDetail).toMatchObject({ range, title: 'small desk', metrics: { spend: 40, attributedSales: 80, acos: 50, roas: 2, clicks: 8, cpc: 5, purchases: 1 } })
    expect(model.searchTermDetail?.trend.map(point => point.date)).toEqual(['2026-10-20'])
    const empty = buildAdvertisingWorkspaceModel({ ...input, searchTermSelection: { id, range: { from: '2026-09-01', to: '2026-09-10' } } })
    expect(empty.searchTermDetail).toMatchObject({ title: 'small desk', metrics: { spend: null }, trend: [] })
    expect(empty.searchTermDetail?.notices.join(' ')).toContain('coverage is partial')
  })
  it('recomputes group ratios from totals and shows cross-sale evidence without extra spend', () => {
    const group = { id: 'family', name: 'Family', version: 1, origin: 'MANUAL' as const, productIds: ['white', 'walnut'] }
    const primary = sponsoredWorkspaceSource({ ...report, rows: report.rows.map(item => ({ ...item, advertisedAsin: item.advertisedSku === 'white' ? 'B000000001' : 'B000000002' })) })
    const purchased = supplementalWorkspaceSource(replaceSupplementalWindow(null, query, [{ date: '2026-11-10', campaignId: 'c1', adGroupId: 'g1', advertisedSku: 'white', advertisedAsin: 'B000000001', purchasedAsin: 'B000000002', sales7d: 0, purchases7d: 0, unitsSoldClicks7d: 0, salesOtherSku7d: 450, purchasesOtherSku7d: 1, unitsSoldOtherSku7d: 1 }], '123', 'purchasedProduct', report.importedAt))
    const model = buildAdvertisingWorkspaceModel({ ...fixture(), source: primary, groups: [group], query: { ...query, scope: { kind: 'GROUP', groupId: group.id, version: 1, productIds: group.productIds } }, selectedEntity: { kind: 'GROUP', id: group.id }, supplemental: { purchasedProduct: purchased } })
    expect(model.detail?.metrics.acos).toBeCloseTo(1000 / 6000 * 100)
    expect(model.detail?.metrics.breakEvenTacos).toBeCloseTo(2000 / 12000 * 100)
    expect(model.summary.find(item => item.id === 'breakEvenAcos')?.value).toBeCloseTo(2000 / 6000 * 100)
    expect(model.detail?.crossSales[0]).toMatchObject({ advertisedProduct: 'white', purchasedProduct: 'walnut', relationship: 'SIBLING', attributedSales: 450 })
    expect(model.summary.find(item => item.id === 'attributedSales')?.value).toBe(6000)
    expect(model.summary.find(item => item.id === 'totalProductSales')?.value).toBe(12000)
    expect(model.summary.find(item => item.id === 'profitAfterAds')?.value).toBe(1000)
    expect(model.summary.find(item => item.id === 'profitAfterAdsMargin')?.value).toBeCloseTo(1000 / 12000 * 100)
    expect(model.summary.find(item => item.id === 'adSpendHeadroom')?.value).toBe(1000)
    expect(model.summary.find(item => item.id === 'otherProductSalesShare')?.value).toBe(50)
  })
  it('shows product break-even ratios with separate sales bases and requires complete costs', () => {
    const input = fixture()
    const productQuery = { ...query, scope: { kind: 'PRODUCT' as const, productId: 'white' } }
    const scoped = buildAdvertisingWorkspaceModel({ ...input, query: productQuery })
    expect(scoped.summary.find(item => item.id === 'breakEvenAcos')?.value).toBe(30)
    expect(scoped.summary.find(item => item.id === 'breakEvenTacos')?.value).toBe(18.75)

    const white = input.financial!.products[0]
    const noCost = buildAdvertisingWorkspaceModel({ ...input, query: productQuery, financial: {
      ...input.financial!, products: [{ ...white, contributionBeforeReportedAds: null, completeCosts: false }],
    } })
    expect(noCost.summary.filter(item => item.id.startsWith('breakEven'))).toEqual([
      expect.objectContaining({ value: null, unavailableReason: 'Product costs required for white.' }),
      expect.objectContaining({ value: null, unavailableReason: 'Product costs required for white.' }),
    ])

    const loss = buildAdvertisingWorkspaceModel({ ...input, query: productQuery, financial: {
      ...input.financial!, products: [{ ...white, contributionBeforeReportedAds: -100 }],
    } })
    expect(loss.summary.filter(item => item.id.startsWith('breakEven')).map(item => item.value)).toEqual([0, 0])
    expect(loss.summary.find(item => item.id === 'adSpendHeadroom')?.value).toBe(-900)
    expect(loss.summary.find(item => item.id === 'profitAfterAds')?.value).toBe(-1000)
    expect(noCost.summary.find(item => item.id === 'totalProductSales')?.value).toBe(8000)
    expect(noCost.summary.find(item => item.id === 'profitAfterAds')?.value).toBeNull()
  })
  it('names the unmatched group SKU instead of requesting a cost', () => {
    const group = { id: 'plywood', name: 'Plywood', version: 1, origin: 'MANUAL' as const, productIds: ['white', 'ads-only'] }
    const model = buildAdvertisingWorkspaceModel({
      ...fixture(), groups: [group], selectedEntity: { kind: 'GROUP', id: group.id },
      query: { ...query, scope: { kind: 'GROUP', groupId: group.id, version: 1, productIds: group.productIds } },
    })
    expect(model.summary.find(item => item.id === 'profitAfterAds')?.unavailableReason).toBe('No matching financial SKU for ads-only.')
    expect(model.detail?.summary.find(item => item.id === 'breakEvenTacos')?.unavailableReason).toBe('No matching financial SKU for ads-only.')
  })
  it('keeps ad-only members in group spend and calculates financial metrics from recorded activity', () => {
    const group = { id: 'plywood', name: 'Plywood', version: 1, origin: 'MANUAL' as const, productIds: ['white', 'ads-only'] }
    const sourceReport = { ...report, rows: [...report.rows, row('ads-only', 75, 0)] }
    const source = sponsoredWorkspaceSource(sourceReport)
    const selection = { ...fixture(), source, groups: [group], selectedEntity: { kind: 'GROUP' as const, id: group.id },
      query: { ...query, scope: { kind: 'GROUP' as const, groupId: group.id, version: 1, productIds: group.productIds } } }
    const model = buildAdvertisingWorkspaceModel(selection)
    expect(model.detail?.metrics).toMatchObject({ spend: 975, totalProductSales: 8000, profitAfterAds: 525 })
    expect(model.summary.find(item => item.id === 'tacos')?.value).toBeCloseTo(975 / 8000 * 100)
    expect(model.notices).toContain('No recorded order activity for ads-only. Their reported ad spend is included.')

    const individual = buildAdvertisingWorkspaceModel({
      ...selection, query: { ...query, scope: { kind: 'PRODUCT', productId: 'ads-only' } },
    })
    expect(individual.summary.find(item => item.id === 'profitAfterAds')?.value).toBe(-75)
    expect(individual.summary.find(item => item.id === 'tacos')?.value).toBeNull()

    const ambiguous = buildAdvertisingWorkspaceModel({
      ...selection, source: sponsoredWorkspaceSource(sourceReport, new Map(), new Set(['ads-only'])),
    })
    expect(ambiguous.summary.find(item => item.id === 'profitAfterAds')?.value).toBeNull()
  })
  it('uses page one for the first 30 results and clamps stale page choices', () => {
    const source = sponsoredWorkspaceSource({ ...report, rows: Array.from({ length: 35 }, (_, index) => row(`sku${index}`, 35 - index, 100, '2026-11-10', `c${index}`)) })
    const first = buildAdvertisingWorkspaceModel({ ...fixture(), source, query: { ...query, view: 'campaigns', page: 1 } })
    const second = buildAdvertisingWorkspaceModel({ ...fixture(), source, query: { ...query, view: 'campaigns', page: 999 } })
    expect(first.campaigns).toHaveLength(30)
    expect(first.campaigns[0].entity.id).toBe('c0')
    expect(second.query.page).toBe(2)
    expect(second.campaigns).toHaveLength(5)
  })
  it('uses order-date sales for TACOS and retains seven-day total sales including cross-sales', () => {
    const model = buildAdvertisingWorkspaceModel({ ...fixture(), query: { ...query, view: 'products' } })
    expect(model.summary.find(item => item.id === 'tacos')?.value).toBeCloseTo(1000 / 12000 * 100)
    expect(model.summary.find(item => item.id === 'acos')?.value).toBeCloseTo(1000 / 6000 * 100)
    expect(model.products.find(item => item.entity.id === 'white')?.metrics.profitAfterAds).toBe(600)
  })
  it('restricts campaign drilldown amounts to the selected product instead of showing the whole campaign', () => {
    const model = buildAdvertisingWorkspaceModel({ ...fixture(), selectedEntity: { kind: 'PRODUCT', id: 'white' } })
    expect(model.campaigns[0].metrics.spend).toBe(1000)
    expect(model.detail?.campaigns[0].metrics.spend).toBe(900)
    const nested = buildAdvertisingWorkspaceModel({ ...fixture(), selectedEntity: { kind: 'CAMPAIGN', id: 'c1' }, detailContext: { ...query, scope: { kind: 'PRODUCT', productId: 'white' } } })
    expect(nested.detail?.metrics.spend).toBe(900)
    expect(nested.detail?.products).toHaveLength(1)
    const campaign = buildAdvertisingWorkspaceModel({ ...fixture(), selectedEntity: { kind: 'CAMPAIGN', id: 'c1' } })
    expect(campaign.detail?.products.every(item => item.metrics.tacos === null && item.metrics.profitAfterAds === null)).toBe(true)
  })
  it('uses equal complete closed windows and percentage-point changes for ACOS', () => {
    const model = buildAdvertisingWorkspaceModel(fixture())
    expect(model.comparisonLabel).toBe('2026-10-14 – 2026-10-31')
    expect(model.summary.find(item => item.id === 'spend')?.change).toMatchObject({ value: 400, unit: 'PERCENT', favorable: null })
    expect(model.summary.find(item => item.id === 'acos')?.change?.unit).toBe('PERCENTAGE_POINTS')
    const partial = buildAdvertisingWorkspaceModel({ ...fixture(), asOf: '2026-11-18T12:00:00Z' })
    expect(partial.summary.every(item => item.change === null)).toBe(true)
    expect(partial.sourceState).toBe('PARTIAL')
  })
  it('never manufactures financial campaign profitability or missing-cost profit', () => {
    const input = fixture()
    const campaign = buildAdvertisingWorkspaceModel({ ...input, query: { ...query, view: 'products', campaignId: 'c1' } })
    expect(campaign.summary.find(item => item.id === 'tacos')?.value).toBeNull()
    expect(campaign.products.every(item => item.metrics.profitAfterAds === null)).toBe(true)
    const missingCost = buildAdvertisingWorkspaceModel({ ...input, query: { ...query, view: 'products' }, financial: { ...input.financial!, products: input.financial!.products.map(item => ({ ...item, completeCosts: false, contributionBeforeReportedAds: null })) } })
    expect(missingCost.products.every(item => item.metrics.profitAfterAds === null)).toBe(true)
  })
  it('keeps duplicate campaign names distinct using source IDs and excludes unimplemented views', () => {
    const source = sponsoredWorkspaceSource({ ...report, rows: [row('white', 900, 5000, '2026-11-10', 'c1'), row('walnut', 100, 1000, '2026-11-10', 'c2')] })
    const model = buildAdvertisingWorkspaceModel({ ...fixture(), source })
    expect(model.campaigns).toHaveLength(2)
    expect(model.campaigns.map(item => item.entity.id)).toEqual(['c1', 'c2'])
    expect(model.availableViews.map(item => item.id)).not.toContain('searchTerms')
    expect(source.dataset.facts[0].raw?.futureField).toBe('keep')
  })
  it('does not turn missing advertising coverage into zero-ad financial product rows', () => {
    const model = buildAdvertisingWorkspaceModel({ ...fixture(), source: null })
    expect(model.products).toEqual([])
    expect(model.summary.every(item => item.value === null)).toBe(true)
    const outside = buildAdvertisingWorkspaceModel({ ...fixture(), query: { ...query, from: '2026-08-01', to: '2026-08-31' } })
    expect(outside.summary.find(item => item.id === 'totalProductSales')?.value).toBe(12000)
    expect(outside.summary.filter(item => item.id !== 'totalProductSales').every(item => item.value === null)).toBe(true)
  })
})
