import { formatInr } from '../../adapters/formatting/currency'
import { selectSearchTermRows } from '../../features/advertising-workspace/searchTermRows'
import { sortPerformanceRows } from '../../features/advertising-workspace/sortPerformanceRows'
import { getIndiaToday } from '../../core/sync/planner'
import { aggregateAdvertisingFacts, advertisingDimensions, indexAdvertisingFacts, compareAdvertisingMetrics, summarizeAdvertisingPerformance, joinAdvertisingFinancials, type AdvertisingDataset, type AdvertisingFinancialProduct, type AdvertisingMetrics, type AdvertisingQuery } from '../../core/advertising/workspace'
import { rankAdvertisingEfficiency, rankAdvertisingLosses } from '../../core/insights/focusAnalysis'
import type { AdsWorkspaceSource } from '../../adapters/amazon-ads/workspaceSource'
import type { AdvertisingDateRange, AdvertisingDetailModel, AdvertisingEntity, AdvertisingEntityRow, AdvertisingFinding, AdvertisingGroup, AdvertisingSummaryMetric, AdvertisingTrendPoint, AdvertisingViewQuery, AdvertisingWorkspaceModel } from '../../features/advertising-workspace/contract'
import { searchTermDimensions, searchTermRow, supplementalModel, type WorkspaceSupplementalSources } from './supplementalModel'

export interface WorkspaceFinancialContext {
  readonly products: readonly AdvertisingFinancialProduct[]
  readonly accountSales?: number
  readonly recordedSalesExcludingTax?: { readonly account: number; readonly byProduct: ReadonlyMap<string, number> }
  readonly knownProductIds?: ReadonlySet<string>
  readonly awaitingFinancialProductIds?: ReadonlySet<string>
  readonly pendingSales?: readonly { productIds: readonly string[]; amount: number }[]
  readonly completeCoverage: boolean
  readonly compatibleTaxBasis: boolean
}
export interface BuildAdvertisingWorkspaceInput {
  readonly source: AdsWorkspaceSource | null
  readonly query: AdvertisingViewQuery
  readonly advertiser: string
  readonly asOf: string
  readonly financial: WorkspaceFinancialContext | null
  readonly previousFinancial?: WorkspaceFinancialContext | null
  readonly productNames?: ReadonlyMap<string, string>
  readonly groups: readonly AdvertisingGroup[]
  readonly selectedEntity: AdvertisingEntity | null
  readonly refreshing: boolean
  readonly error: string | null
  readonly supplemental?: WorkspaceSupplementalSources
  readonly searchTermSelection?: { readonly id: string; readonly range: AdvertisingDateRange } | null
  readonly detailContext?: AdvertisingQuery | null
}
const views = [{ id: 'overview', label: 'Overview' }, { id: 'campaigns', label: 'Campaigns' }, { id: 'products', label: 'Products' }] as const
const emptyDataset: AdvertisingDataset = { id: 'empty', grain: 'PRODUCT', currency: 'INR', timezone: 'Asia/Kolkata', taxBasis: 'EXCLUDING_TAX', attributionDays: 7, moneyDecimals: 2, facts: [] }
function priorRange(query: AdvertisingViewQuery) {
  const days = Math.round((Date.parse(query.to) - Date.parse(query.from)) / 86400000) + 1
  return { from: new Date(Date.parse(query.from) - days * 86400000).toISOString().slice(0, 10), to: new Date(Date.parse(query.from) - 86400000).toISOString().slice(0, 10) }
}
function summary(metrics: AdvertisingMetrics, changes: ReturnType<typeof compareAdvertisingMetrics>, financialReason: string, adsCovered = true, contributionReason = 'Complete product costs are required.', tacosSales?: number): AdvertisingSummaryMetric[] {
  const definitions = {
    spend: ['Ad spend', 'MONEY', 'Reported Sponsored Products spend before GST. Campaign, product and search-term reports are alternative breakdowns, not extra spend.'],
    attributedSales: ['Sales credited to ads', 'MONEY', 'Total sales credited within seven days of an ad click, including other-product purchases. Not added to financial sales.'],
    totalProductSales: ['Sales by order date', 'MONEY', 'Dashboard sales basis for the selected dates and products. Includes recorded gross sales and available pending order values. Pending values count in a product selection when the entire order belongs to that selection.'],
    profitAfterAds: ['Combined profit after ads', 'MONEY', 'Selected product contribution after refunds, recorded marketplace, Easy Ship, fulfillment and return charges, net product cost and reported Sponsored Products spend. Includes recorded reversals and reimbursements. Excludes advertising GST and shared account expenses.'],
    acos: ['ACOS', 'PERCENT', 'Reported spend divided by ad-attributed sales, multiplied by 100.'],
    roas: ['ROAS', 'MULTIPLIER', 'Ad-attributed sales divided by reported spend.'],
    tacos: ['TACOS · excl. GST', 'PERCENT', 'Sponsored Products spend before GST divided by recorded sales before GST, by order date. Pending orders lack a verified tax split and are excluded.'],
    breakEvenTacos: ['Break-even TACOS', 'PERCENT', 'Available pre-ad contribution for the selected scope divided by recorded sales before GST. A zero ceiling means the scope has no positive contribution to cover ads.'],
    breakEvenAcos: ['Break-even ACOS', 'PERCENT', 'Available pre-ad contribution for the selected scope divided by seven-day ad-attributed sales, including cross-sales. This is a period estimate at observed sales, and excludes advertising GST and shared expenses.'],
    adSpendHeadroom: ['Ad spend headroom', 'MONEY', 'Break-even ad spend ceiling minus reported spend. A negative amount shows how far spending exceeded the ceiling. The ceiling is zero when pre-ad contribution is zero or negative.'],
    profitAfterAdsMargin: ['Profit after ads margin', 'PERCENT', 'Combined profit after ads divided by sales by order date.'],
    otherProductSalesShare: ['Other-SKU sales share', 'PERCENT', 'Share of ad-attributed sales credited to purchases of SKUs other than the one advertised. For groups, this can include purchases of other group members.'],
  } as const
  const unavailableReason = (id: keyof typeof definitions): string => {
    if (id === 'acos') return 'No positive ad-attributed sales.'
    if (id === 'roas') return 'No positive ad spend.'
    if (id === 'otherProductSalesShare') return 'Other-SKU sales or positive attributed sales are unavailable.'
    if (id === 'spend' || id === 'attributedSales') return 'Source value is unavailable.'
    if (metrics.totalProductSales === null) return financialReason
    if (!adsCovered) return 'Advertising coverage is incomplete for this selection.'
    if (id === 'breakEvenAcos' && (metrics.attributedSales ?? 0) <= 0) return 'No positive ad-attributed sales.'
    if ((id === 'tacos' || id === 'breakEvenTacos' || id === 'profitAfterAdsMargin') && metrics.totalProductSales <= 0) return 'No positive sales by order date.'
    if (id === 'tacos' && metrics.spend !== null) return 'No positive recorded sales before GST.'
    if (metrics.spend === null && id !== 'breakEvenAcos' && id !== 'breakEvenTacos') return 'Reported ad spend is unavailable.'
    return contributionReason
  }
  return (Object.keys(definitions) as (keyof typeof definitions)[]).map(id => ({
    id, label: definitions[id][0], value: metrics[id], format: definitions[id][1], definition: id === 'tacos' && metrics.tacos !== null && tacosSales !== undefined
      ? `${definitions[id][2]} Recorded sales before GST used here: ${formatInr(tacosSales)}.` : definitions[id][2], change: changes[id] ?? null,
    ...(metrics[id] === null ? { unavailableReason: unavailableReason(id) } : {}),
  }))
}

/** Application orchestration only: calculations remain in tested generic selectors. */
export function buildAdvertisingWorkspaceModel(input: BuildAdvertisingWorkspaceInput): AdvertisingWorkspaceModel {
  const { source, query } = input, dataset = source?.dataset ?? emptyDataset
  const analysisQuery: AdvertisingQuery = { from: query.from, to: query.to, scope: query.scope, campaignId: query.campaignId }
  const base = aggregateAdvertisingFacts(dataset, analysisQuery)
  const supplemental = supplementalModel(source, input.supplemental ?? {}, analysisQuery, { searchTerms: query.view === 'searchTerms', targets: false, crossSales: false })
  const previous = priorRange(query), sourceCovers = (range: { from: string; to: string }) => Boolean(source && source.coveredFrom <= range.from && source.coveredTo >= range.to)
  const fullCoverage = sourceCovers(query), previousCoverage = sourceCovers(previous)
  const hasCoveredDates = Boolean(source && source.coveredFrom <= query.to && source.coveredTo >= query.from)
  const today = getIndiaToday(Date.parse(input.asOf))
  const closedPeriod = query.to < today
  const notices: string[] = [...(source?.identityNotices ?? []), ...supplemental.notices]
  if (source && !fullCoverage) notices.push('Selected advertising dates are not fully covered. Displayed values are observed results only; comparisons and financial joins are unavailable.')
  if (!closedPeriod) notices.push('This period includes today. Current-day coverage and seven-day conversion attribution can still change; period comparison is unavailable.')
  else notices.push('Seven-day click attribution can revise recent conversion results. Review signals do not prove wasted spend or incremental sales.')
  const financialById = new Map(input.financial?.products.map(product => [product.productId, product]) ?? [])
  const knownWithoutFinancialActivity = (id: string, context: WorkspaceFinancialContext) =>
    context.knownProductIds?.has(id) || Boolean(source?.products.has(id) && !source.ambiguousProductIds?.has(id))
  const missingFinancialIds = (ids: readonly string[], context: WorkspaceFinancialContext) =>
    ids.filter(id => !knownWithoutFinancialActivity(id, context) && !context.products.some(product => product.productId === id))
  const scopeReasons = (ids: readonly string[] | null, campaignId?: string) => {
    const context = input.financial
    if (campaignId) return { sales: 'Campaign-level total order sales are unavailable.' }
    if (!context?.completeCoverage || !context.compatibleTaxBasis) return { sales: 'Order-date sales coverage is unavailable or incomplete.' }
    const unmatched = ids ? missingFinancialIds(ids, context) : []
    const selected = ids ?? [...financialById.keys()]
    const pending = selected.filter(id => context.awaitingFinancialProductIds?.has(id))
    const missingCosts = selected.filter(id => financialById.get(id)?.completeCosts === false && !context.awaitingFinancialProductIds?.has(id))
    const contribution = [
      missingCosts.length ? `Product costs required for ${missingCosts.join(', ')}.` : '',
      pending.length ? `Awaiting financial transactions for ${pending.join(', ')}.` : '',
    ].filter(Boolean).join(' ')
    return {
      sales: unmatched.length ? `No matching financial SKU for ${unmatched.join(', ')}.` : 'No compatible financial sales for the full selection.',
      contribution: contribution || undefined,
    }
  }
  const tacosSalesFor = (ids: readonly string[] | null, context = input.financial) => {
    const taxFree = context?.recordedSalesExcludingTax
    if (!taxFree) return undefined
    const sales = ids ? [...new Set(ids)].reduce((sum, id) => sum + (taxFree.byProduct.get(id) ?? 0), 0) : taxFree.account
    return Math.round((sales + Number.EPSILON) * 100) / 100
  }
  const finance = (metrics: AdvertisingMetrics, ids: readonly string[] | null, context = input.financial, adsCovered = fullCoverage) => {
    if (!context?.compatibleTaxBasis || !context.completeCoverage || query.campaignId) return metrics
    const members = ids ? new Set(ids) : null
    const selected = members ? context.products.filter(product => members.has(product.productId)) : context.products
    const represented = new Set(selected.map(product => product.productId))
    const inactiveIds = ids?.filter(id => !represented.has(id)) ?? []
    if (inactiveIds.some(id => !knownWithoutFinancialActivity(id, context))) return metrics
    const selectedProducts = [...selected, ...inactiveIds.map(productId => ({
      productId, totalProductSales: 0, completeCosts: true, contributionBeforeReportedAds: 0,
    }))]
    const recordedSales = selected.reduce((sum, product) => sum + product.totalProductSales, 0)
    const pendingSales = members ? (context.pendingSales ?? []).reduce((sum, order) =>
      order.productIds.length && order.productIds.every(id => members.has(id)) ? sum + order.amount : sum, 0) : 0
    const sales = members ? recordedSales + pendingSales : context.accountSales ?? recordedSales
    const totalProductSales = Math.round((sales + Number.EPSILON) * 100) / 100
    const result = joinAdvertisingFinancials(metrics, selectedProducts, {
      compatible: adsCovered, completeCoverage: true, expectedProductIds: ids ?? undefined, totalSalesOverride: totalProductSales,
      tacosSalesOverride: tacosSalesFor(ids, context),
    })
    return source ? { ...result, totalProductSales } : result
  }
  const scopeIds = query.scope.kind === 'ACCOUNT' ? null : query.scope.kind === 'PRODUCT' ? [query.scope.productId] : [...new Set(query.scope.productIds)]
  const pendingTacosNotice = (ids: readonly string[] | null) => {
    if (!input.financial?.recordedSalesExcludingTax) return null
    const members = ids ? new Set(ids) : null
    const excluded = (input.financial.pendingSales ?? []).reduce((sum, order) =>
      !members || order.productIds.some(id => members.has(id)) ? sum + order.amount : sum, 0)
    return excluded > 0 ? `TACOS is provisional. Pending orders with ${formatInr(excluded)} in order value are excluded because their pre-GST sales are unavailable.` : null
  }
  const tacosNotice = query.campaignId ? null : pendingTacosNotice(scopeIds)
  if (tacosNotice) notices.push(tacosNotice)
  const reasons = scopeReasons(scopeIds, query.campaignId)
  const metrics = finance(base.metrics, scopeIds)
  const noRecordedActivityNotice = (ids: readonly string[] | null) => {
    if (!ids || !fullCoverage || !input.financial?.completeCoverage || !input.financial.compatibleTaxBasis) return null
    const adsOnly = ids.filter(id => !financialById.has(id) && !input.financial?.knownProductIds?.has(id) && source?.products.has(id) && !source.ambiguousProductIds?.has(id))
    return adsOnly.length ? `No recorded order activity for ${adsOnly.join(', ')}. Their reported ad spend is included.` : null
  }
  const scopeNotice = noRecordedActivityNotice(scopeIds)
  if (scopeNotice && !query.campaignId) notices.push(scopeNotice)
  const comparable = fullCoverage && previousCoverage && closedPeriod
  const priorQuery = { ...analysisQuery, ...previous }
  const priorAds = aggregateAdvertisingFacts(dataset, priorQuery).metrics
  const previousMetrics = input.previousFinancial ? finance(priorAds, scopeIds, input.previousFinancial, previousCoverage) : priorAds
  const changes = compareAdvertisingMetrics(metrics, previousMetrics, comparable)
  if (!comparable && source) notices.push('Comparison requires both complete equal-length advertising windows and a closed current date range.')
  if (scopeIds && input.financial?.pendingSales?.some(order => !order.productIds.length || (order.productIds.some(id => scopeIds.includes(id)) && order.productIds.some(id => !scopeIds.includes(id))))) notices.push('Some pending order totals cannot be assigned in full to this product selection. They are included in All products sales.')
  if (base.unassignedProductFacts) notices.push(`${base.unassignedProductFacts} source observations have no product identity and cannot be assigned to this product selection.`)

  const productName = (id: string) => input.productNames?.get(id) || source?.products.get(id)?.name || id
  const productSlices = advertisingDimensions(dataset, analysisQuery, 'productId')
  const productRows: AdvertisingEntityRow[] = productSlices.map(slice => {
    const id = slice.id ?? 'unidentified-product', rowMetrics = slice.id === null ? slice.metrics : finance(slice.metrics, [id])
    return { entity: { kind: 'PRODUCT', id }, name: slice.id === null ? 'Unidentified advertised product' : productName(id), subtitle: source?.products.get(id)?.asins.join(', '), metrics: rowMetrics, change: null, status: null,
      relatedCampaigns: new Set(slice.dataset.facts.map(fact => fact.campaignId).filter(Boolean)).size,
      note: slice.id === null ? 'Product identity is missing; no financial amounts were assigned.' : !financialById.has(id) ? rowMetrics.totalProductSales === 0 ? 'No recorded order activity in these dates. Reported ad spend is included.' : 'No verified financial SKU match for TACOS or contribution.' : undefined }
  })
  // Known financial products with no SP observations can still be selected/grouped.
  const includedProducts = new Set(productRows.map(row => row.entity.id))
  for (const product of fullCoverage ? input.financial?.products ?? [] : []) {
    if (query.campaignId || includedProducts.has(product.productId) || scopeIds && !scopeIds.includes(product.productId)) continue
    const zero = aggregateAdvertisingFacts({ ...dataset, facts: [] }, analysisQuery).metrics
    productRows.push({ entity: { kind: 'PRODUCT', id: product.productId }, name: productName(product.productId), metrics: finance(zero, [product.productId]), change: null, status: null,
      note: fullCoverage ? 'No reported Sponsored Products activity in these dates.' : 'Advertising coverage is incomplete; absence of rows does not establish zero spend.' })
  }
  const campaignSlices = advertisingDimensions(dataset, analysisQuery, 'campaignId')
  const campaignRows: AdvertisingEntityRow[] = campaignSlices.map(slice => ({ entity: { kind: 'CAMPAIGN', id: slice.id ?? 'unidentified-campaign' }, name: slice.id === null ? 'Unidentified campaign' : source?.campaigns.get(slice.id)?.name || slice.id,
    metrics: slice.metrics, change: null, status: null, note: slice.id ? source?.campaigns.get(slice.id)?.note || 'Current status and budget require authoritative campaign metadata.' : 'Campaign identity is unavailable.' }))
  const campaignComparisons = new Map(advertisingDimensions(dataset, priorQuery, 'campaignId').map(slice => [slice.id, slice.metrics]))
  const productComparisons = new Map(advertisingDimensions(dataset, priorQuery, 'productId').map(slice => [slice.id, slice.metrics]))
  const rowChanges = (rows: AdvertisingEntityRow[], prior: ReadonlyMap<string | null, AdvertisingMetrics>) => rows.map(row => ({ ...row, change: prior.has(row.entity.id) ? compareAdvertisingMetrics(row.metrics, prior.get(row.entity.id)!, comparable).spend ?? null : null }))
  const sortRows = (rows: readonly AdvertisingEntityRow[], search = query.search) => {
    const tokens = search.trim().toLowerCase().split(/\s+/).filter(Boolean)
    return sortPerformanceRows(rows.filter(row => tokens.every(token => `${row.name} ${row.subtitle ?? ''}`.toLowerCase().includes(token))), query)
  }
  const campaigns = sortRows(rowChanges(campaignRows, campaignComparisons)), products = sortRows(rowChanges(productRows, productComparisons))
  const searchTerms = query.view === 'searchTerms' ? selectSearchTermRows(supplemental.searchTerms, query) : []
  const searchTermTotals = query.view === 'searchTerms' && input.supplemental?.searchTerm
    ? { ...summarizeAdvertisingPerformance(searchTerms.map(row => row.metrics), input.supplemental.searchTerm.dataset.moneyDecimals), filtered: Boolean(query.search.trim()) }
    : undefined
  const campaignReview = rankAdvertisingEfficiency(campaignRows.map(row => ({ id: row.entity.id, label: row.name, value: row.metrics.spend ?? 0, adSpend: row.metrics.spend ?? undefined, sales: row.metrics.attributedSales ?? undefined })))
  const productReview = rankAdvertisingLosses(productRows.map(row => ({ id: row.entity.id, label: row.name, value: 0, adSpend: row.metrics.spend ?? undefined, sales: row.metrics.attributedSales ?? undefined, totalSales: tacosSalesFor([row.entity.id]) ?? row.metrics.totalProductSales ?? undefined, profitAfterAds: row.metrics.profitAfterAds })))
  const findings: AdvertisingFinding[] = fullCoverage ? [
    ...productReview.rows.map(item => ({ id: `product:${item.id}`, title: item.label, explanation: item.reviewReason ?? 'Review supported product losses after ads.', entity: { kind: 'PRODUCT' as const, id: item.id }, severity: 'REVIEW' as const, evidence: ['Known negative product contribution with TACOS above 20%.', 'Uses existing cost coverage and before-GST advertising policy.'] })),
    ...campaignReview.rows.map(item => ({ id: `campaign:${item.id}`, title: item.label, explanation: item.reviewReason ?? 'Review campaign performance.', entity: { kind: 'CAMPAIGN' as const, id: item.id }, severity: 'REVIEW' as const, evidence: ['Compares reported campaign spend and attributed sales.', 'Review attribution lag and sample size before changing targeting.'] })),
  ].slice(0, 3) : []
  const trend: AdvertisingTrendPoint[] = advertisingDimensions(dataset, analysisQuery, 'date').map(slice => ({ date: slice.id!, metrics: slice.metrics })).sort((a, b) => a.date.localeCompare(b.date))
  let detail: AdvertisingDetailModel | null = null
  if (input.selectedEntity && input.selectedEntity.kind !== 'SEARCH_TERM') {
    const entity = input.selectedEntity, group = entity.kind === 'GROUP' ? input.groups.find(item => item.id === entity.id) : undefined
    const detailBase = input.detailContext ? { ...input.detailContext, from: query.from, to: query.to } : analysisQuery
    const detailQuery: AdvertisingQuery = entity.kind === 'CAMPAIGN' ? { ...detailBase, campaignId: entity.id } : { ...detailBase, scope: group ? { kind: 'GROUP', groupId: group.id, version: group.version, productIds: group.productIds } : { kind: 'PRODUCT', productId: entity.id } }
    const detailIds = detailQuery.scope.kind === 'ACCOUNT' ? null : detailQuery.scope.kind === 'PRODUCT' ? [detailQuery.scope.productId] : detailQuery.scope.productIds
    const detailNotice = detailQuery.campaignId ? null : noRecordedActivityNotice(detailIds)
    const detailTacosNotice = detailQuery.campaignId ? null : pendingTacosNotice(detailIds)
    const detailReasons = scopeReasons(detailIds, detailQuery.campaignId)
    const detailMetrics = detailQuery.campaignId ? aggregateAdvertisingFacts(dataset, detailQuery).metrics : finance(aggregateAdvertisingFacts(dataset, detailQuery).metrics, detailIds)
    const detailSupplemental = supplementalModel(source, input.supplemental ?? {}, detailQuery)
    const detailCampaignRows: AdvertisingEntityRow[] = advertisingDimensions(dataset, detailQuery, 'campaignId').map(item => ({ entity: { kind: 'CAMPAIGN', id: item.id ?? 'unidentified-campaign' }, name: item.id ? source?.campaigns.get(item.id)?.name || item.id : 'Unidentified campaign', metrics: item.metrics, change: null, status: null, note: 'Performance is restricted to the selected product/group context.' }))
    const detailProductRows: AdvertisingEntityRow[] = advertisingDimensions(dataset, detailQuery, 'productId').map(item => ({ entity: { kind: 'PRODUCT', id: item.id ?? 'unidentified-product' }, name: item.id ? productName(item.id) : 'Unidentified product', metrics: detailQuery.campaignId || item.id === null ? item.metrics : finance(item.metrics, [item.id]), change: null, status: null }))
    detail = { entity, searchTermMoneyDecimals: input.supplemental?.searchTerm?.dataset.moneyDecimals, title: group?.name || (entity.kind === 'CAMPAIGN' ? source?.campaigns.get(entity.id)?.name : productName(entity.id)) || entity.id,
      subtitle: group ? `${group.productIds.length} products · group version ${group.version}` : entity.kind === 'CAMPAIGN' ? 'Observed campaign performance; current state is not supplied by this report.' : 'Advertised-product performance and compatible financial context.',
      summary: summary(detailMetrics, {}, detailReasons.sales, fullCoverage, detailReasons.contribution, tacosSalesFor(detailIds)), metrics: detailMetrics,
      campaigns: sortRows(detailCampaignRows, ''), products: sortRows(detailProductRows, ''), searchTerms: detailSupplemental.searchTerms, targets: detailSupplemental.targets, crossSales: detailSupplemental.crossSales,
      trend: advertisingDimensions(dataset, detailQuery, 'date').map(item => ({ date: item.id!, metrics: item.metrics })).sort((a, b) => a.date.localeCompare(b.date)),
      notices: [...detailSupplemental.notices, ...(detailTacosNotice ? [detailTacosNotice] : []), ...(detailNotice ? [detailNotice] : []), 'Other-product sales alone do not establish parent membership. Cross-sales are already included in total attributed sales.', 'Current configured bids and status require authoritative metadata; actual CPC is not a bid.'],
      availableSections: [...(entity.kind === 'CAMPAIGN' ? ['summary', 'products'] as const : ['summary', 'campaigns'] as const), ...(input.supplemental?.searchTerm ? ['searchTerms'] as const : []), ...(input.supplemental?.targeting ? ['targets'] as const : []), ...(input.supplemental?.purchasedProduct ? ['crossSales'] as const : [])] }
  }
  const termSelection = input.searchTermSelection ?? (input.selectedEntity?.kind === 'SEARCH_TERM' ? { id: input.selectedEntity.id, range: query } : null)
  const termSource = input.supplemental?.searchTerm
  let searchTermDetail: AdvertisingDetailModel | null = null
  if (termSelection && termSource) {
    const facts = indexAdvertisingFacts(termSource.dataset, searchTermDimensions).get(termSelection.id)
    if (facts?.length) {
      const { from, to } = termSelection.range
      const range = { from, to }
      const termQuery: AdvertisingQuery = { ...range, scope: { kind: 'ACCOUNT' } }
      const termDataset = { ...termSource.dataset, facts }
      const result = aggregateAdvertisingFacts(termDataset, termQuery)
      const incomplete = termSource.coveredFrom > from || termSource.coveredTo < to
      const metrics = incomplete && !result.includedFactIds.length ? {
        ...result.metrics, spend: null, attributedSales: null, promotedSales: null, otherProductSales: null,
        impressions: null, clicks: null, purchases: null, units: null,
      } : result.metrics
      const row = searchTermRow(termSource, termSelection.id, facts[0], metrics)
      const notices = row.note ? [row.note] : []
      if (incomplete) {
        notices.push(`Search-term report coverage is partial for these dates (${termSource.coveredFrom} – ${termSource.coveredTo}).`)
      }
      if (!result.includedFactIds.length) notices.push('No search-term observations are available for these dates.')
      searchTermDetail = { entity: row.entity, title: row.name, subtitle: row.subtitle ?? '', imageAsin: row.imageAsin, range,
        summary: summary(metrics, {}, 'Search terms have no defensible financial sales denominator.'), metrics,
        campaigns: [], products: [], searchTerms: [], targets: [], crossSales: [],
        trend: advertisingDimensions(termDataset, termQuery, 'date').map(item => ({ date: item.id!, metrics: item.metrics })).sort((a, b) => a.date.localeCompare(b.date)),
        notices, availableSections: ['summary'] }
    }
  }
  if (!input.searchTermSelection && input.selectedEntity?.kind === 'SEARCH_TERM') detail = searchTermDetail
  const choices = new Map<string, string>()
  for (const [id] of source?.products ?? []) choices.set(id, productName(id))
  for (const product of input.financial?.products ?? []) choices.set(product.productId, productName(product.productId))
  const pageSize = 30, totalRows = query.view === 'campaigns' ? campaigns.length : query.view === 'products' ? products.length : query.view === 'searchTerms' ? searchTerms.length : 0
  const page = Math.min(Math.max(1, query.page), Math.max(1, Math.ceil(totalRows / pageSize)))
  const start = (page - 1) * pageSize
  return { advertiser: input.advertiser, marketplace: 'India', currency: dataset.currency, timezone: dataset.timezone, adProductLabel: 'Sponsored Products', query: { ...query, page },
    availableViews: [...views, ...(input.supplemental?.searchTerm ? [{ id: 'searchTerms' as const, label: 'Search terms' }] : [])], sourceState: input.error && !source ? 'ERROR' : !source ? input.refreshing ? 'LOADING' : 'EMPTY' : !fullCoverage || !closedPeriod ? 'PARTIAL' : dataset.facts.length ? 'READY' : 'EMPTY',
    error: input.error, refreshing: input.refreshing, lastUpdated: source?.observedAt ?? null, coveredFrom: source?.coveredFrom ?? null, coveredTo: source?.coveredTo ?? null,
    basisLabel: 'Sales by order date · SP spend before GST · 7-day click attribution', comparisonLabel: comparable ? `${previous.from} – ${previous.to}` : null,
    notices, summary: summary(hasCoveredDates ? metrics : { ...metrics, spend: null, attributedSales: null, acos: null, roas: null, tacos: null }, changes, reasons.sales, fullCoverage, reasons.contribution, tacosSalesFor(scopeIds)), findings, trend,
    campaigns: query.view === 'campaigns' ? campaigns.slice(start, start + pageSize) : query.view === 'overview' ? campaigns.slice(0, 5) : [], products: query.view === 'products' ? products.slice(start, start + pageSize) : [],
    searchTerms: searchTerms.slice(start, start + pageSize), searchTermTotals, groups: input.groups, productChoices: [...choices].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)), totalRows, pageSize, detail, searchTermDetail: input.searchTermSelection ? searchTermDetail : null }
}
