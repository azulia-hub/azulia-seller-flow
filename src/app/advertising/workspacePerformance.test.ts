import { expect, it } from 'vitest'
import { computePulseScoreboard } from '../../core/analytics/pulseScoreboard'
import { aggregateAdvertisingFacts, indexAdvertisingFacts } from '../../core/advertising/workspace'
import { resolveWorkspaceProducts, sponsoredWorkspaceSource } from '../../adapters/amazon-ads/workspaceSource'
import type { CanonicalFinancialEvent } from '../../core/data/types'
import { replaceSupplementalWindow, supplementalWorkspaceSource } from '../../adapters/amazon-ads/supplemental'
import { selectSearchTermRows } from '../../features/advertising-workspace/searchTermRows'
import { buildAdvertisingWorkspaceModel } from './buildWorkspaceModel'
import { enrichWorkspaceModel } from './enrichWorkspaceModel'
import { calculateAdvertisingWorkspace } from './calculateWorkspace'
import type { AdvertisingViewQuery } from '../../features/advertising-workspace/contract'

const range = { from: '2026-11-01', to: '2026-11-21' }
const query: AdvertisingViewQuery = { ...range, view: 'overview', scope: { kind: 'ACCOUNT' }, search: '', sort: 'SPEND', direction: 'DESC', page: 1 }
const source = sponsoredWorkspaceSource({ id: 'primary', importedAt: '2026-11-22T00:00:00Z', fileName: 'Synthetic', minDate: range.from, maxDate: range.to, rows: [{ date: '2026-11-10', advertisedSku: 'SKU', advertisedAsin: 'B000000001', campaign: 'Campaign', adGroup: 'Group', portfolio: '', spendExcludingTax: 100, attributedSales: 500, advertisedSkuSales: 400, otherSkuSales: 100, impressions: 1000, clicks: 50, orders: 5, units: 5, raw: { campaignId: 'c', adGroupId: 'g' } }] })
function supplemental() {
  return supplementalWorkspaceSource(replaceSupplementalWindow(null, range, Array.from({ length: 10000 }, (_, i) => ({ date: '2026-11-10', campaignId: 'c', adGroupId: 'g', keywordId: `k${i % 200}`, searchTerm: `term ${i % 6000}`, keyword: `keyword ${i % 200}`, impressions: 10, clicks: 2, cost: 1, sales7d: 4, attributedSalesSameSku7d: 3, salesOtherSku7d: 1, purchases7d: 1, unitsSoldClicks7d: 1 })), '123', 'searchTerm', '2026-11-22T00:00:00Z'))
}
const input = { source, query, advertiser: 'Synthetic', asOf: '2026-11-22T00:00:00Z', financial: null, groups: [], selectedEntity: null, refreshing: false, error: null }

it('does not build off-screen search rows and keeps all headline observations', () => {
  const searchTerm = supplemental()
  const model = buildAdvertisingWorkspaceModel({ ...input, supplemental: { searchTerm } })
  expect(model.searchTerms).toEqual([])
  expect(model.summary.find(item => item.id === 'spend')?.value).toBe(100)
  const terms = buildAdvertisingWorkspaceModel({ ...input, query: { ...query, view: 'searchTerms' }, supplemental: { searchTerm } })
  expect(terms.totalRows).toBe(6000)
  expect(terms.searchTerms).toHaveLength(30)
  expect(terms.searchTermTotals).toEqual({ spend: 10000, attributedSales: 40000, purchases: 10000, acos: 25, filtered: false })
  const matching = buildAdvertisingWorkspaceModel({ ...input, query: { ...query, view: 'searchTerms', search: 'keywrod 1', searchTermField: 'TARGET' }, supplemental: { searchTerm } })
  expect(matching.searchTermTotals).toEqual({ spend: 50, attributedSales: 200, purchases: 50, acos: 25, filtered: true })
  expect(matching.totalRows).toBe(30)
})

it('ranks literal keyword hits before typo matches and looks up ASINs literally', () => {
  const metrics = aggregateAdvertisingFacts({ ...source.dataset, facts: [] }, query).metrics
  const rows = ['shoo rack', 'shoe rack', 'B087654321', 'B087654322'].map((name, index) => ({
    entity: { kind: 'SEARCH_TERM' as const, id: String(index) }, name,
    metrics: { ...metrics, spend: index }, change: null, status: null,
  }))
  expect(selectSearchTermRows(rows, { ...query, search: 'shoo rack' }).map(row => row.name)).toEqual(['shoo rack', 'shoe rack'])
  expect(selectSearchTermRows(rows, { ...query, search: 'B087654321' }).map(row => row.name)).toEqual(['B087654321'])
  expect(selectSearchTermRows(rows, { ...query, search: 'B087654323' })).toEqual([])
})

it('indexes once instead of scanning every source row per visible recommendation', () => {
  const searchTerm = supplemental()
  const model = buildAdvertisingWorkspaceModel({ ...input, query: { ...query, view: 'searchTerms' }, supplemental: { searchTerm } })
  let reads = 0
  const instrumented = { ...searchTerm, dataset: { ...searchTerm.dataset, facts: searchTerm.dataset.facts.map(fact => ({ ...fact, get searchTerm() { reads++; return fact.searchTerm } })) } }
  const result = enrichWorkspaceModel(model, source, { searchTerm: instrumented }, undefined, input.asOf)
  expect(reads).toBeLessThanOrEqual(10000)
  expect(result.searchTerms).toHaveLength(30)
  const buckets = indexAdvertisingFacts(searchTerm.dataset, ['campaignId', 'adGroupId', 'targetId', 'searchTerm'])
  const first = result.searchTerms[0]
  const metrics = aggregateAdvertisingFacts({ ...searchTerm.dataset, facts: buckets.get(first.entity.id)! }, { ...query, scope: { kind: 'ACCOUNT' } }).metrics
  expect(first.metrics).toEqual(metrics)
  expect(first.recommendation).toBeDefined()
})

it('attaches synced exclusions to the actual search-term row without changing performance', () => {
  const searchTerm = supplemental()
  const selection = { ...input, query: { ...query, view: 'searchTerms' as const, search: 'term 1' }, supplemental: { searchTerm } }
  const baseline = buildAdvertisingWorkspaceModel(selection)
  const result = enrichWorkspaceModel(baseline, source, { searchTerm }, {
    negativeKeywords: {
      complete: true, observedAt: input.asOf,
      rows: [{ campaignId: 'c', adGroupId: 'g', keywordText: 'Term 1', matchType: 'NEGATIVE_EXACT', state: 'ENABLED' }],
    },
  }, input.asOf)
  const term = result.searchTerms.find(row => row.name === 'term 1')
  expect(term?.negativeMatches).toMatchObject([{ scope: 'Ad group', type: 'Exact keyword' }])
  expect(term?.metrics).toEqual(baseline.searchTerms.find(row => row.name === 'term 1')?.metrics)
  expect(result.searchTerms.filter(row => row.negativeMatches?.length)).toEqual([term])
})

it('accepts structured-cloneable worker input and preserves explicit SKU aliases', () => {
  const sale: CanonicalFinancialEvent = { id: 'sale', source: 'synthetic', sourceDatasetId: 'financial', sourceRow: 1, date: '2026-11-10', orderId: 'order', sku: 'SKU-MFN', event: 'SALE', quantity: 2, amount: 1000, amountClass: 'OPERATING', amountType: 'PRODUCT_REVENUE', state: null, city: null, status: null, rawType: 'Order', rawDescription: 'Item', classified: true, raw: {} }
  const workerInput = structuredClone({ ...input, query: { ...query, view: 'products' as const }, source: resolveWorkspaceProducts(source, new Map([['SKU', 'SKU-MFN']])), financialInput: { events: [sale], costs: [{ sku: 'SKU', unitCost: 20, updatedAt: '2026-11-01' }], policy: 'BLOCK' as const, compatible: true, uploadedFrom: range.from, uploadedTo: range.to }, skuAliases: [['SKU-MFN', 'SKU']] as const })
  const result = calculateAdvertisingWorkspace(workerInput)
  expect(result.summary.find(item => item.id === 'spend')?.value).toBe(100)
  expect(result.products[0].metrics.profitAfterAds).toBe(860)
  expect(result.products[0].metrics.tacos).toBe(10)
  expect(calculateAdvertisingWorkspace({ ...workerInput, skuAliases: undefined }).products[0].metrics.profitAfterAds).toBeNull()
})


it('shows combined profit net of posted refunds, commission, shipping and return fees', () => {
  const sale: CanonicalFinancialEvent = {
    id: 'sale', source: 'synthetic', sourceDatasetId: 'financial', sourceRow: 1, date: '2026-11-10',
    orderId: 'order', sku: 'SKU', event: 'SALE', quantity: 2, amount: 1000, amountClass: 'OPERATING',
    amountType: 'PRODUCT_REVENUE', state: null, city: null, status: null, rawType: 'Order',
    rawDescription: null, classified: true, raw: {},
  }
  const events: CanonicalFinancialEvent[] = [
    sale,
    { ...sale, id: 'commission', event: 'FEE', amountType: 'COMMISSION', amount: -60, quantity: null },
    { ...sale, id: 'shipping', event: 'FEE', amountType: 'SHIPPING_FEE', amount: -50, quantity: null },
    { ...sale, id: 'refund', event: 'REFUND', amount: -500, quantity: 1 },
    { ...sale, id: 'return-fee', event: 'REFUND', amountType: 'OTHER_FEE', amount: -30, quantity: null },
    { ...sale, id: 'booked-ads', event: 'FEE', amountType: 'ADVERTISING_FEE', amount: -90, quantity: null },
  ]
  const model = calculateAdvertisingWorkspace({
    ...input, query: { ...query, scope: { kind: 'PRODUCT', productId: 'SKU' } },
    financialInput: {
      events, costs: [{ sku: 'SKU', unitCost: 20, updatedAt: '2026-11-01' }],
      policy: 'BLOCK', compatible: true, uploadedFrom: range.from, uploadedTo: range.to,
    },
  })
  expect(model.summary.find(item => item.id === 'totalProductSales')?.value).toBe(1000)
  expect(model.summary.find(item => item.id === 'profitAfterAds')?.value).toBe(240)
  expect(model.summary.find(item => item.id === 'profitAfterAdsMargin')?.value).toBe(24)
  expect(model.summary.find(item => item.id === 'otherProductSalesShare')?.value).toBe(20)

  const feeOnly: CanonicalFinancialEvent = {
    ...sale, id: 'fee-only', orderId: null, sku: 'fee-only-sku', event: 'FEE',
    amountType: 'OTHER_FEE', amount: -20, quantity: null,
  }
  const group = calculateAdvertisingWorkspace({
    ...input, query: { ...query, scope: { kind: 'GROUP', groupId: 'fee-group', version: 1, productIds: ['SKU', 'fee-only-sku'] } },
    financialInput: {
      events: [...events, feeOnly], costs: [{ sku: 'SKU', unitCost: 20, updatedAt: '2026-11-01' }],
      policy: 'BLOCK', compatible: true, uploadedFrom: range.from, uploadedTo: range.to,
    },
  })
  expect(group.summary.find(item => item.id === 'profitAfterAds')?.value).toBe(220)
})

it('matches Dashboard sales and applies later financial activity to the original order period', () => {
  const sale: CanonicalFinancialEvent = {
    id: 'nov-sale', source: 'synthetic', sourceDatasetId: 'financial', sourceRow: 1, date: '2026-11-15',
    orderId: 'nov-order', orderPurchaseDate: '2026-11-09', sku: 'SKU', event: 'SALE', quantity: 2,
    amount: 1000, amountClass: 'OPERATING', amountType: 'PRODUCT_REVENUE',
    state: null, city: null, status: null, rawType: 'Order', rawDescription: null, classified: true, raw: {},
  }
  const october = { ...sale, id: 'oct-sale', orderId: 'oct-order', orderPurchaseDate: '2026-10-30', amount: 650 }
  const refund = { ...sale, id: 'dec-refund', date: '2026-12-03', event: 'REFUND' as const, amount: -500, quantity: 1 }
  const returnFee = { ...refund, id: 'dec-return-fee', amountType: 'SHIPPING_FEE' as const, amount: -45, quantity: null }
  const sourceOrders = [{ orderId: 'pending', purchaseDate: '2026-11-20', status: 'Pending', orderValue: 250, sku: 'SKU' }]
  const costs = [{ sku: 'SKU', unitCost: 20, updatedAt: '2026-11-01' }]
  const transactions = [sale, october]
  const dashboard = computePulseScoreboard({
    events: transactions, costs, sourceOrders, anchorDate: range.to, missingCostPolicy: 'BLOCK',
  }).thisMonth
  const modelInput = {
    ...input, financialInput: { events: transactions, costs, sourceOrders, policy: 'BLOCK' as const,
      compatible: true, uploadedFrom: '2026-10-01', uploadedTo: '2026-12-03' },
  }
  const values = (model: ReturnType<typeof calculateAdvertisingWorkspace>) =>
    Object.fromEntries(model.summary.map(card => [card.id, card.value]))

  const before = values(calculateAdvertisingWorkspace(modelInput))
  expect(before.totalProductSales).toBe(dashboard.totalSales)
  expect(before.totalProductSales).toBe(1250)
  expect(before.tacos).toBe(8)
  expect(before.breakEvenTacos).toBeCloseTo(960 / 1250 * 100)
  expect(before.profitAfterAds).toBe(860)

  const afterReturn = values(calculateAdvertisingWorkspace({
    ...modelInput, financialInput: { ...modelInput.financialInput, events: [...transactions, refund, returnFee] },
  }))
  expect(afterReturn.totalProductSales).toBe(1250)
  expect(afterReturn.tacos).toBe(8)
  expect(afterReturn.profitAfterAds).toBe(335)
  expect(afterReturn.breakEvenTacos).toBeCloseTo(435 / 1250 * 100)

  const pendingSale = { ...sale, id: 'pending-posted', orderId: 'pending', orderPurchaseDate: '2026-11-20', date: '2026-12-01', amount: 260, quantity: 1 }
  const afterSale = values(calculateAdvertisingWorkspace({
    ...modelInput, query: { ...query, scope: { kind: 'PRODUCT', productId: 'SKU' } },
    financialInput: { ...modelInput.financialInput, events: [...transactions, pendingSale] },
  }))
  expect(afterSale.totalProductSales).toBe(1260)
})
