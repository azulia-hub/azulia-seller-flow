import { AdsChangeHistory } from './AdsChangeHistory'
import type { PulseSourceOrder } from '../../core/analytics/pulseScoreboard'
import { getIndiaToday } from '../../core/sync/planner'
import { useAdsEntities } from './useAdsEntities'
import { useAdvertisingCalculation } from './useAdvertisingCalculation'
import type { AdvertisingCalculationInput } from './calculateWorkspace'
import { useAdsCatalog } from './useAdsCatalog'
import { VisibleAdsAsins } from '../../features/advertising-workspace/ui/VisibleAsins'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { AdvertisingWorkspaceView } from '../../features/advertising-workspace/ui/AdvertisingWorkspaceView'
import type { AdvertisingGroup, AdvertisingEntity, AdvertisingViewQuery, AdvertisingWorkspaceViewProps } from '../../features/advertising-workspace/contract'
import type { CanonicalFinancialEvent } from '../../core/data/types'
import type { ProductCost } from '../../core/costs/types'
import type { MissingCostPolicy } from '../../core/costs/calculateCosts'
import type { SponsoredProductsReport } from '../../core/advertising/types'
import type { SyncRange } from '../../core/sync/ranges'
import { matchAdvertisingSkus, resolveWorkspaceProducts, sponsoredWorkspaceSource } from '../../adapters/amazon-ads/workspaceSource'
import { advertisingGroupsKey, readAdvertisingGroups, saveAdvertisingGroup, type AdvertisingGroupEntry } from '../../adapters/amazon-ads/groups'
import { validAdsDate, shiftAdsDate } from '../../adapters/amazon-ads/report'
import { useSupplementalAds } from './useSupplementalAds'
import type { AdvertisingQuery } from '../../core/advertising/workspace'
import type { AdsConnection } from '../useAdsConnection'

export interface AdvertisingWorkspaceProps {
  report: SponsoredProductsReport | null
  events: readonly CanonicalFinancialEvent[]
  costs: readonly ProductCost[]
  policy: MissingCostPolicy
  normalizeSku?: (sku: string) => string
  financialCoverage?: readonly SyncRange[]
  sourceOrders?: readonly PulseSourceOrder[]
  includeCustomerTax?: boolean
  estimateMissingPrices?: boolean
  financialFrom: string | null
  financialTo: string | null
  financialCompatible: boolean
  financialIdentity: string | null
  from: string
  to: string
  productNames: ReadonlyMap<string, string>
  productImages?: ReadonlyMap<string, string>
  connection: AdsConnection
  initialProduct?: string | null
  onOpenSettings: () => void
  onOpenFinancialProduct: (id: string) => void
  formatMoney: (value: number) => string
}

const emptyGroups: readonly AdvertisingGroup[] = []

/** React owns interaction/lifecycle only; selectors own financial and Ads calculations. */
export function AdvertisingWorkspace(props: AdvertisingWorkspaceProps) {
  const today = getIndiaToday()
  const [query, setQuery] = useState<AdvertisingViewQuery>(() => ({ view: 'overview', from: validAdsDate(props.from) ? props.from : props.report?.minDate ?? shiftAdsDate(today, -29), to: validAdsDate(props.to) ? props.to : props.report?.maxDate ?? today,
    scope: props.initialProduct ? { kind: 'PRODUCT', productId: props.initialProduct } : { kind: 'ACCOUNT' }, search: '', sort: 'SPEND', direction: 'DESC', page: 1 }))
  const [entity, setEntity] = useState<AdvertisingEntity | null>(props.initialProduct ? { kind: 'PRODUCT', id: props.initialProduct } : null)
  const [detailContext, setDetailContext] = useState<AdvertisingQuery | null>(null)
  const termHistoryKey = useId()
  const [term, setTerm] = useState<{ id: string } | null>(null)
  const termEntry = useRef<typeof term>(null)
  const termOpen = useRef(false)
  const termOrigin = useRef<{ trigger: HTMLElement | null; drawer: HTMLElement | null; scroll: number } | null>(null)
  useEffect(() => {
    function restoreTerm(event: PopStateEvent) {
      if (event.state?.azuliaSearchTerm === termHistoryKey) {
        termOpen.current = true
        setTerm(termEntry.current)
      } else if (termOpen.current) {
        termOpen.current = false
        setTerm(null)
        const origin = termOrigin.current
        if (origin) requestAnimationFrame(() => {
          if (origin.drawer?.isConnected) origin.drawer.scrollTop = origin.scroll
          else if (!origin.drawer) window.scrollTo({ top: origin.scroll, behavior: 'instant' })
          origin.trigger?.focus({ preventScroll: true })
        })
      }
    }
    window.addEventListener('popstate', restoreTerm)
    return () => window.removeEventListener('popstate', restoreTerm)
  }, [termHistoryKey])
  const [detailAsins, setDetailAsins] = useState<readonly string[]>([])
  const [refresh, setRefresh] = useState(0), [queryError, setQueryError] = useState<string | null>(null)
  const [groupState, setGroupState] = useState<{ key: string; entry: AdvertisingGroupEntry } | null>(null), [groupError, setGroupError] = useState<string | null>(null)
  const [groupKey, setGroupKey] = useState<string | null>(null)
  const status = props.connection.status
  const connected = props.connection.enabled && props.connection.supported && Boolean(status?.configured && props.report?.id === `ads-api:${status.profileId}`)
  useEffect(() => { if (props.connection.enabled) void props.connection.requestRange(false, { from: query.from, to: query.to }) }, [props.connection.requestRange, props.connection.enabled, query.from, query.to])
  const configuration = useAdsEntities(status?.profileId ?? null, connected, refresh)
  const historyNames = useMemo(() => {
    const names = new Map(props.report?.rows.flatMap(row => {
      const id = row.raw?.campaignId
      return (typeof id === 'number' || typeof id === 'string') && row.campaign ? [[String(id), row.campaign] as const] : []
    }))
    for (const row of configuration?.snapshot?.campaigns?.rows ?? []) {
      if (typeof row.name === 'string') names.set(String(row.campaignId), row.name)
    }
    return names
  }, [props.report, configuration?.snapshot])
  const supplemental = useSupplementalAds({ enabled: connected, profileId: status?.profileId ?? null, from: query.from, to: query.to, refresh })
  useEffect(() => {
    let current = true
    setGroupKey(null); setGroupError(null)
    const profile = connected ? status?.profileId : props.report?.id
    if (!profile) return
    void advertisingGroupsKey(profile, connected ? status?.sellerId ?? 'selected-seller' : props.financialIdentity ?? 'uploaded-workspace').then(async key => {
      const entry = await readAdvertisingGroups(key)
      if (current) { setGroupKey(key); setGroupState({ key, entry }) }
    }).catch(cause => { if (current) setGroupError(cause instanceof Error ? cause.message : 'Saved groups unavailable.') })
    return () => { current = false }
  }, [connected, status?.profileId, status?.sellerId, props.report?.id, props.financialIdentity])
  const groups = groupKey && groupState?.key === groupKey ? groupState.entry.value.groups : emptyGroups
  const skuMatches = useMemo(() => matchAdvertisingSkus(props.report?.rows.map(row => row.advertisedSku) ?? [], [
    ...props.events.flatMap(event => event.sku ? [event.sku] : []),
    ...(props.sourceOrders ?? []).flatMap(order => [order.sku, ...(order.items ?? []).map(item => item.sku)].filter((sku): sku is string => Boolean(sku))),
  ], props.normalizeSku), [props.report, props.events, props.sourceOrders, props.normalizeSku])
  const resolvedProducts = skuMatches.resolved
  const source = useMemo(() => props.report ? sponsoredWorkspaceSource(props.report, resolvedProducts, skuMatches.ambiguous) : null, [props.report, skuMatches, resolvedProducts])
  const supplementalSources = useMemo(() => ({ ...supplemental?.sources,
    purchasedProduct: supplemental?.sources.purchasedProduct ? resolveWorkspaceProducts(supplemental.sources.purchasedProduct, resolvedProducts) : null,
  }), [supplemental?.sources, resolvedProducts])
  const skuAliases = useMemo(() => props.normalizeSku ? [...new Set([...props.events.flatMap(event => event.sku ? [event.sku] : []), ...props.costs.map(cost => cost.sku)])].map(sku => [sku, props.normalizeSku!(sku)] as const) : undefined, [props.events, props.costs, props.normalizeSku])
  const financialInput = useMemo(() => ({ events: props.events, costs: props.costs, policy: props.policy,
    sourceOrders: props.sourceOrders, includeCustomerTax: props.includeCustomerTax, estimateMissingPrices: props.estimateMissingPrices,
    coverage: props.financialCoverage, uploadedFrom: props.financialFrom, uploadedTo: props.financialTo, compatible: props.financialCompatible,
  }), [props.events, props.costs, props.policy, props.sourceOrders, props.includeCustomerTax, props.estimateMissingPrices, props.financialCoverage, props.financialFrom, props.financialTo, props.financialCompatible])
  const calculationInput = useMemo<AdvertisingCalculationInput>(() => ({ source, query, detailContext, searchTermSelection: term ? { id: term.id, range: query } : null, advertiser: status?.accountName ?? 'Selected report', asOf: new Date().toISOString(),
    financialInput, skuAliases, productNames: props.productNames, groups, selectedEntity: entity, supplemental: supplementalSources, entities: configuration?.snapshot, refreshing: false, error: null,
  }), [source, query, detailContext, term, status?.accountName, financialInput, skuAliases, props.productNames, groups, entity, supplementalSources, configuration?.snapshot])
  const calculation = useAdvertisingCalculation(calculationInput)
  const reviewedModel = calculation.model
  const visibleAsins = [...detailAsins, ...[...(query.view === 'products' ? reviewedModel?.products ?? [] : []), ...(query.view === 'searchTerms' ? reviewedModel?.searchTerms ?? [] : [])].flatMap(item => item.imageAsin ? [item.imageAsin] : [])]
  if (reviewedModel?.detail?.imageAsin) visibleAsins.push(reviewedModel.detail.imageAsin)
  if (reviewedModel?.searchTermDetail?.imageAsin) visibleAsins.unshift(reviewedModel.searchTermDetail.imageAsin)
  const catalog = useAdsCatalog(status?.profileId ?? null, connected, visibleAsins.slice(0, 60))
  const image = (sku: string, asin?: string | null) => props.productImages?.get(sku) ?? (asin ? catalog[asin]?.imageUrl : null) ?? null
  const imageRow = (item: NonNullable<typeof reviewedModel>['products'][number]) => ({ ...item, imageUrl: image(item.entity.id, item.imageAsin) })
  const reportReceived = connected && props.report ? Date.parse(props.report.importedAt) : NaN
  const currentDayNotice = query.to >= today && query.from <= today && Number.isFinite(reportReceived)
    ? `Today's spend is provisional. The latest Sponsored Products report was received ${new Date(reportReceived).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })} IST and may lag Campaign Manager.`
    : null
  const displayModel = reviewedModel ? { ...reviewedModel,
    query: { ...reviewedModel.query, sort: query.sort, direction: query.direction, sortSelected: query.sortSelected, search: query.search, searchTermField: query.searchTermField },
    products: reviewedModel.products.map(imageRow), searchTerms: reviewedModel.searchTerms.map(imageRow), canRefresh: Boolean(props.connection.enabled && props.connection.supported && status?.configured), refreshing: calculation.pending || status?.state === 'syncing', error: calculation.error ?? queryError ?? groupError ?? props.connection.error ?? status?.error ?? null, notices: [...(currentDayNotice ? [currentDayNotice] : []), ...reviewedModel.notices, ...(supplemental?.errors ?? []), ...(configuration?.errors ?? []), ...(!connected && props.report ? ['Workbook mode: supplemental API sources are not combined with this uploaded report.'] : []), 'Financial sales follow order dates. Later linked refunds and fees update product contribution when synced. Product contribution excludes ad GST and unassigned account expenses.', ...[...new Set(Object.values(catalog).flatMap(item => item.error ? [`Image lookup: ${item.error}`] : []))].slice(0, 2)], detail: entity && reviewedModel.detail ? { ...reviewedModel.detail,
    imageUrl: image(reviewedModel.detail.entity.id, reviewedModel.detail.imageAsin), targets: reviewedModel.detail.targets.map(item => ({ ...item, imageUrl: image('', item.imageAsin) })), products: reviewedModel.detail.products.map(imageRow), searchTerms: reviewedModel.detail.searchTerms.map(imageRow),
    crossSales: reviewedModel.detail.crossSales.map(item => ({ ...item, advertisedImageUrl: image(item.advertisedProduct, item.advertisedAsin), purchasedImageUrl: image(item.purchasedProduct ?? '', item.purchasedAsin) })),
  } : null, searchTermDetail: term && reviewedModel.searchTermDetail?.entity.id === term.id ? { ...reviewedModel.searchTermDetail,
    imageUrl: image(term.id, reviewedModel.searchTermDetail.imageAsin),
    notices: [...reviewedModel.searchTermDetail.notices, ...(supplemental?.errors.filter(error => error.startsWith('searchTerm:')) ?? [])],
  } : null } : null
  function changeQuery(patch: Partial<AdvertisingViewQuery>) {
    const next = { ...query, ...patch }
    if (!validAdsDate(next.from) || !validAdsDate(next.to) || next.from > next.to) { setQueryError('Choose valid start/end dates, with the end on or after the start.'); return }
    if (next.targetAcos !== undefined && (!Number.isFinite(next.targetAcos) || next.targetAcos <= 0 || next.targetAcos > 100)) { setQueryError('Target ACOS must be above 0 and at most 100%.'); return }
    setQueryError(null); setQuery(next)
    if (patch.from === undefined && patch.to === undefined) setDetailContext(null)
    if (patch.scope || patch.campaignId !== undefined) setEntity(null)
  }
  function openEntity(next: AdvertisingEntity) {
    if (next.kind === 'SEARCH_TERM') {
      const entry = { id: next.id }
      const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null
      const drawer = trigger?.closest<HTMLElement>('.adsw-detail-drawer') ?? null
      termOrigin.current = { trigger, drawer, scroll: drawer?.scrollTop ?? window.scrollY }
      termOpen.current = true
      termEntry.current = entry
      window.history.pushState({ ...window.history.state, azuliaSearchTerm: termHistoryKey }, '')
      setTerm(entry)
      return
    }
    if (entity) {
      const context: AdvertisingQuery = detailContext ?? { from: query.from, to: query.to, scope: query.scope, campaignId: query.campaignId }
      const group = entity.kind === 'GROUP' ? groups.find(item => item.id === entity.id) : null
      setDetailContext(entity.kind === 'PRODUCT' ? { ...context, scope: { kind: 'PRODUCT', productId: entity.id } }
        : group ? { ...context, scope: { kind: 'GROUP', groupId: group.id, version: group.version, productIds: group.productIds } }
        : entity.kind === 'CAMPAIGN' ? { ...context, campaignId: entity.id } : context)
    } else setDetailContext(null)
    setEntity(next)
  }
  const saveGroup: AdvertisingWorkspaceViewProps['onSaveGroup'] = async draft => {
    if (!groupKey || !groupState || groupState.key !== groupKey) throw new Error('Wait for saved groups to load before saving.')
    const entry = await saveAdvertisingGroup(groupKey, groupState.entry, draft)
    setGroupState({ key: groupKey, entry }); setDetailContext(null)
    const group = entry.value.groups.find(item => draft.id ? item.id === draft.id : !groupState.entry.value.groups.some(old => old.id === item.id))
    if (group) { setQuery(current => ({ ...current, scope: { kind: 'GROUP', groupId: group.id, version: group.version, productIds: group.productIds }, page: 1 })); setEntity({ kind: 'GROUP', id: group.id }) }
  }
  if (!displayModel) return <section role="status" className="workspace-loading">{calculation.error ?? 'Preparing advertising results…'}</section>
  return <VisibleAdsAsins.Provider value={setDetailAsins}><AdvertisingWorkspaceView model={displayModel}
    renderHistory={campaignId => <AdsChangeHistory profile={props.connection.enabled && status?.configured ? status.profileId : null}
      campaignId={campaignId} names={historyNames} />} formatMoney={props.formatMoney} onQueryChange={changeQuery} onOpenEntity={openEntity} onCloseDetail={() => { setEntity(null); setDetailContext(null) }} requestedRange={query} onCloseSearchTerm={() => {
    if (window.history.state?.azuliaSearchTerm === termHistoryKey) window.history.back()
    else setTerm(null)
  }} onOpenSettings={props.onOpenSettings} onOpenFinancialProduct={props.onOpenFinancialProduct} onSaveGroup={saveGroup}
    onRefresh={() => { void props.connection.refresh({ from: query.from, to: query.to }); setRefresh(value => value + 1) }} /></VisibleAdsAsins.Provider>
}
