import type { CanonicalFinancialEvent, ReturnType } from '../data/types'
import type { ProductCost } from '../costs/types'
import { createProductCostResolver, type ProductCostResolver } from '../costs/calculateCosts'
import { canonicalDateKey } from './dashboardSummary'
import { calculateRecoveryCost, validateDispositions, type ReturnInspectionRecord } from '../return-recovery'

export interface ReturnOrderSummary {
  readonly orderId: string
  readonly date: string | null
  readonly sku: string | null
  readonly state: string | null
  readonly city: string | null
  readonly type: ReturnType
  readonly quantity: number
  readonly refundValue: number
  readonly netShipping: number
  readonly marketplaceCharges: number
  readonly evidence: string
  readonly reimbursements: number
  readonly cogsRecovered: number
  readonly repairExpense?: number
  readonly returnLossBeforeReimbursement: number
  readonly returnLossAfterReimbursement: number
  readonly missingCost: boolean
  readonly items: readonly ReturnLossItem[]
}

interface ReturnLossItem {
  readonly sku: string | null
  readonly type: ReturnType
  readonly quantity: number
  readonly refundValue: number
  readonly loss: number
  readonly lossBeforeReimbursement: number
  readonly recovery: number
  readonly repair: number
  readonly reimbursement: number
  readonly shipping: number
  readonly fees: number
  readonly missingCost: boolean
}

export interface SkuReturnSummary {
  readonly sku: string
  readonly soldQuantity: number
  readonly returnedQuantity: number
  readonly returnRate: number
  readonly rtoQuantity: number
  readonly rtoRate: number
  readonly rtoShare: number
  readonly customerReturnQuantity: number
  readonly customerReturnRate: number
  readonly customerReturnShare: number
  readonly unknownQuantity: number
  readonly unknownShare: number
  readonly refundValue: number
  readonly reimbursements: number
  readonly cogsRecovered: number
  readonly returnLoss: number
  readonly lossByType: Readonly<Record<ReturnType, number>>
  readonly netShipping: number
  readonly marketplaceCharges: number
  readonly reliability: 'LOW' | 'MEDIUM' | 'HIGH'
}

export interface ReturnTrendPoint {
  readonly period: string
  readonly soldQuantity: number
  readonly returnedQuantity: number
  readonly rtoQuantity: number
  readonly customerReturnQuantity: number
  readonly returnRate: number
  readonly rtoRate: number
  readonly customerReturnRate: number
}

export interface SkuReturnFilterSpec {
  readonly search?: string
  readonly type?: ReturnType | 'ALL'
  readonly minimumReturnRate?: number
  readonly minimumReturnedQuantity?: number
  readonly sort?: 'RETURN_RATE' | 'RETURNED_UNITS' | 'REFUND_VALUE' | 'RETURN_LOSS'
  readonly direction?: 'ASC' | 'DESC'
}

const round = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100
const chargeTypes = new Set(['COMMISSION', 'FULFILLMENT_FEE', 'OTHER_FEE'])

function trendPeriod(date: string, grain: 'DAY' | 'WEEK') {
  if (grain === 'DAY') return date
  const parsed = new Date(`${date}T00:00:00Z`)
  const day = parsed.getUTCDay() || 7
  parsed.setUTCDate(parsed.getUTCDate() - day + 1)
  return parsed.toISOString().slice(0, 10)
}

export function buildReturnTrend(events: readonly CanonicalFinancialEvent[], grain: 'DAY' | 'WEEK'): ReturnTrendPoint[] {
  const periods = new Map<string, CanonicalFinancialEvent[]>()
  events.forEach((event) => {
    const date = canonicalDateKey(event.date)
    if (!date) return
    const period = trendPeriod(date, grain)
    periods.set(period, [...(periods.get(period) ?? []), event])
  })
  return [...periods].map(([period, items]) => {
    const product = items.filter((event) => event.amountType === 'PRODUCT_REVENUE')
    const sold = product.filter((event) => event.event === 'SALE' && event.amount > 0).reduce((sum, event) => sum + (event.quantity ?? 0), 0)
    const returned = product.filter((event) => event.event === 'REFUND' && event.amount < 0)
    const returnedQty = returned.reduce((sum, event) => sum + (event.quantity ?? 0), 0)
    const typeQty = (type: ReturnType) => returned.filter((event) => (event.returnType ?? 'UNKNOWN') === type).reduce((sum, event) => sum + (event.quantity ?? 0), 0)
    const rto = typeQty('RTO'), customer = typeQty('CUSTOMER_RETURN')
    return { period, soldQuantity: sold, returnedQuantity: returnedQty, rtoQuantity: rto, customerReturnQuantity: customer, returnRate: sold ? round(returnedQty / sold * 100) : 0, rtoRate: sold ? round(rto / sold * 100) : 0, customerReturnRate: sold ? round(customer / sold * 100) : 0 }
  }).sort((a, b) => a.period.localeCompare(b.period))
}

export function filterSkuReturns(items: readonly SkuReturnSummary[], spec: SkuReturnFilterSpec): SkuReturnSummary[] {
  const search = spec.search?.trim().toLocaleLowerCase()
  const filtered = items.filter((item) => {
    if (search && !item.sku.toLocaleLowerCase().includes(search)) return false
    if ((spec.minimumReturnRate ?? 0) > item.returnRate) return false
    if ((spec.minimumReturnedQuantity ?? 0) > item.returnedQuantity) return false
    if (spec.type === 'RTO' && item.rtoQuantity === 0) return false
    if (spec.type === 'CUSTOMER_RETURN' && item.customerReturnQuantity === 0) return false
    if (spec.type === 'UNKNOWN' && item.unknownQuantity === 0) return false
    return true
  })
  const key = spec.sort ?? 'RETURN_RATE'
  const value = (item: SkuReturnSummary) => key === 'RETURNED_UNITS' ? item.returnedQuantity : key === 'REFUND_VALUE' ? item.refundValue : key === 'RETURN_LOSS' ? item.returnLoss : item.returnRate
  const direction = spec.direction === 'ASC' ? 1 : -1
  return [...filtered].sort((a, b) => direction * (value(a) - value(b)) || a.sku.localeCompare(b.sku))
}

export function summarizeReturns(
  events: readonly CanonicalFinancialEvent[],
  costs: readonly ProductCost[] = [],
  normalizeSku: (sku: string) => string = (sku) => sku,
  resolveCost: ProductCostResolver = createProductCostResolver(costs, normalizeSku),
  inspections: ReadonlyMap<string, ReturnInspectionRecord> | Record<string, ReturnInspectionRecord> = {}
) {
  const inspectionByItem = new Map((inspections instanceof Map ? [...inspections.values()] : Object.values(inspections))
    .map(record => [JSON.stringify([record.identity.orderId, record.identity.sku]), record] as const))
  const refundEvents = events.filter((event) => event.event === 'REFUND' && event.amountType === 'PRODUCT_REVENUE' && event.amount < 0)
  const byOrder = new Map<string, CanonicalFinancialEvent[]>()
  events.forEach((event) => { if (event.orderId) { const group = byOrder.get(event.orderId); if (group) group.push(event); else byOrder.set(event.orderId, [event]) } })
  const refundGroups = new Map<string, CanonicalFinancialEvent[]>()
  refundEvents.forEach((refund) => {
    const key = refund.orderId ?? `Unassigned row ${refund.sourceRow}`
    refundGroups.set(key, [...(refundGroups.get(key) ?? []), refund])
  })
  const orders: ReturnOrderSummary[] = [...refundGroups].map(([orderId, refunds]) => {
    const refund = refunds[0]
    const related = refund.orderId ? byOrder.get(refund.orderId) ?? refunds : refunds
    const refundRows = new Set(refunds.map(event => JSON.stringify([event.sourceDatasetId, event.sourceRow])))
    const returnSideEvents = related.filter((event) => event.amountClass === 'OPERATING' && event.event !== 'SALE' && (event.event === 'REFUND' || refundRows.has(JSON.stringify([event.sourceDatasetId, event.sourceRow])) || (event.amountType === 'SHIPPING_FEE' && event.amount > 0) || event.event === 'REIMBURSEMENT'))
    const adjustments = returnSideEvents.filter(event => !refunds.includes(event))
    const items: ReturnLossItem[] = []
    const totalRefund = -refunds.reduce((sum, event) => sum + event.amount, 0)
    for (const sku of new Set(refunds.map(event => event.sku))) {
      const skuRefunds = refunds.filter(event => event.sku === sku)
      const skuRefund = -skuRefunds.reduce((sum, event) => sum + event.amount, 0)
      const skuQty = skuRefunds.reduce((sum, event) => sum + (event.quantity ?? 0), 0)
      const saleDate = canonicalDateKey(related.find(event => event.event === 'SALE' && event.amountType === 'PRODUCT_REVENUE' && event.sku === sku)?.date ?? null)
      const cost = sku ? resolveCost(sku, saleDate ?? canonicalDateKey(skuRefunds[0].date)) : null
      const inspection = sku && refund.orderId ? inspectionByItem.get(JSON.stringify([refund.orderId, sku])) : undefined
      const recovery = inspection && skuQty > 0 && validateDispositions(skuQty, inspection.dispositions).valid ? calculateRecoveryCost({
        identity: inspection.identity, returnedQuantity: skuQty, unitCost: cost?.unitCost ?? null, inspection,
      }) : null
      for (const type of new Set(skuRefunds.map(event => event.returnType ?? 'UNKNOWN'))) {
        const matching = skuRefunds.filter(event => (event.returnType ?? 'UNKNOWN') === type)
        const refundValue = -matching.reduce((sum, event) => sum + event.amount, 0)
        const quantity = matching.reduce((sum, event) => sum + (event.quantity ?? 0), 0)
        const ratio = refundValue / skuRefund
        const allocate = (event: CanonicalFinancialEvent) => event.sku === sku && sku !== null
          ? event.amount * ratio : event.sku === null ? event.amount * refundValue / totalRefund : 0
        const sum = (filter: (event: CanonicalFinancialEvent) => boolean) =>
          adjustments.filter(filter).reduce((value, event) => value + allocate(event), 0)
        const recoveryShare = skuQty ? quantity / skuQty : 0
        const recovered = (recovery?.confirmedRecoveredCost ?? 0) * recoveryShare
        const repair = (recovery?.totalRepairExpense ?? 0) * recoveryShare
        const reimbursement = sum(event => event.event === 'REIMBURSEMENT')
        const before = refundValue - sum(event => event.event !== 'REIMBURSEMENT') - recovered + repair
        items.push({sku, type, quantity, refundValue, loss: round(Math.max(0, before - reimbursement)),
          lossBeforeReimbursement: round(Math.max(0, before)), recovery: recovered, repair, reimbursement,
          shipping: sum(event => event.amountType === 'SHIPPING_FEE'),
          fees: sum(event => chargeTypes.has(event.amountType)), missingCost: !cost })
      }
    }
    const cogsRecovered = round(items.reduce((sum, item) => sum + item.recovery, 0))
    const totalRepairExpense = round(items.reduce((sum, item) => sum + item.repair, 0))
    const locationEvents = [...refunds, ...related]
    return {
      orderId,
      date: refund.date,
      sku: [...new Set(refunds.flatMap((event) => event.sku ? [event.sku] : []))].join(', ') || null,
      state: locationEvents.find((event) => event.state)?.state ?? null,
      city: locationEvents.find((event) => event.city)?.city ?? null,
      type: items.every(item => item.type === items[0]?.type) ? items[0].type : 'UNKNOWN',
      quantity: refunds.reduce((sum, event) => sum + (event.quantity ?? 0), 0),
      refundValue: round(-refunds.reduce((sum, event) => sum + event.amount, 0)),
      netShipping: round(items.reduce((sum, item) => sum + item.shipping, 0)),
      marketplaceCharges: round(items.reduce((sum, item) => sum + item.fees, 0)),
      evidence: refund.returnEvidence ?? 'Source adapter did not provide return classification evidence',
      reimbursements: round(items.reduce((sum, item) => sum + item.reimbursement, 0)),
      cogsRecovered,
      repairExpense: totalRepairExpense,
      returnLossBeforeReimbursement: round(items.reduce((sum, item) => sum + item.lossBeforeReimbursement, 0)),
      returnLossAfterReimbursement: round(items.reduce((sum, item) => sum + item.loss, 0)),
      missingCost: items.some(item => item.missingCost),
      items,
    }
  }).sort((a, b) => (canonicalDateKey(b.date) ?? '').localeCompare(canonicalDateKey(a.date) ?? ''))
  const returnItems = orders.flatMap(order => order.items)
  const quantity = (type: ReturnType) => returnItems.filter(item => item.type === type).reduce((sum, item) => sum + item.quantity, 0)
  const value = (type: ReturnType) => round(returnItems.filter(item => item.type === type).reduce((sum, item) => sum + item.refundValue, 0))
  const loss = (items: readonly ReturnLossItem[], type: ReturnType) =>
    round(items.filter(item => item.type === type).reduce((sum, item) => sum + item.loss, 0))
  const totalQuantity = orders.reduce((sum, order) => sum + order.quantity, 0)
  const soldQuantity = events.filter((event) => event.event === 'SALE' && event.amountType === 'PRODUCT_REVENUE' && event.amount > 0).reduce((sum, event) => sum + (event.quantity ?? 0), 0)
  const returnedOrderIds = new Set(orders.map((order) => order.orderId))
  const saleOrderIds = new Set(events.flatMap((event) => event.event === 'SALE' && event.amountType === 'PRODUCT_REVENUE' && event.orderId ? [event.orderId] : []))
  const productSkus = [...new Set(events.flatMap((event) => event.sku && event.amountType === 'PRODUCT_REVENUE' ? [event.sku] : []))]
  const skuSummaries: SkuReturnSummary[] = productSkus.map((sku) => {
    const skuProduct = events.filter((event) => event.sku === sku && event.amountType === 'PRODUCT_REVENUE')
    const sold = skuProduct.filter((event) => event.event === 'SALE' && event.amount > 0).reduce((sum, event) => sum + (event.quantity ?? 0), 0)
    const returned = skuProduct.filter((event) => event.event === 'REFUND' && event.amount < 0)
    const returnedQty = returned.reduce((sum, event) => sum + (event.quantity ?? 0), 0)
    const typeQty = (type: ReturnType) => returned.filter((event) => (event.returnType ?? 'UNKNOWN') === type).reduce((sum, event) => sum + (event.quantity ?? 0), 0)
    const rto = typeQty('RTO'), customer = typeQty('CUSTOMER_RETURN'), unknown = typeQty('UNKNOWN')
    const items = returnItems.filter(item => item.sku === sku)
    const total = (field: 'reimbursement' | 'recovery' | 'loss' | 'shipping' | 'fees') =>
      round(items.reduce((sum, item) => sum + item[field], 0))
    const skuMissingCost = items.some(item => item.missingCost)
    const reliability: SkuReturnSummary['reliability'] = sold < 10 || skuMissingCost ? 'LOW' : sold < 30 ? 'MEDIUM' : 'HIGH'
    return {
      sku, soldQuantity: sold, returnedQuantity: returnedQty,
      returnRate: sold ? round(returnedQty / sold * 100) : 0,
      rtoQuantity: rto, rtoRate: sold ? round(rto / sold * 100) : 0, rtoShare: returnedQty ? round(rto / returnedQty * 100) : 0,
      customerReturnQuantity: customer, customerReturnRate: sold ? round(customer / sold * 100) : 0, customerReturnShare: returnedQty ? round(customer / returnedQty * 100) : 0,
      unknownQuantity: unknown, unknownShare: returnedQty ? round(unknown / returnedQty * 100) : 0,
      refundValue: round(-returned.reduce((sum, event) => sum + event.amount, 0)),
      reimbursements: total('reimbursement'),
      cogsRecovered: total('recovery'),
      returnLoss: total('loss'),
      lossByType: { RTO: loss(items, 'RTO'), CUSTOMER_RETURN: loss(items, 'CUSTOMER_RETURN'), UNKNOWN: loss(items, 'UNKNOWN') },
      netShipping: total('shipping'),
      marketplaceCharges: total('fees'),
      reliability,
    }
  }).filter((item) => item.refundValue > 0).sort((a, b) => b.returnRate - a.returnRate || b.returnedQuantity - a.returnedQuantity || a.sku.localeCompare(b.sku))
  return {
    totalQuantity,
    totalRefundValue: round(orders.reduce((sum, order) => sum + order.refundValue, 0)),
    rtoQuantity: quantity('RTO'), customerReturnQuantity: quantity('CUSTOMER_RETURN'), unknownQuantity: quantity('UNKNOWN'),
    rtoValue: value('RTO'), customerReturnValue: value('CUSTOMER_RETURN'), unknownValue: value('UNKNOWN'),
    rtoShare: totalQuantity ? round(quantity('RTO') / totalQuantity * 100) : 0,
    customerReturnShare: totalQuantity ? round(quantity('CUSTOMER_RETURN') / totalQuantity * 100) : 0,
    unknownShare: totalQuantity ? round(quantity('UNKNOWN') / totalQuantity * 100) : 0,
    returnRate: soldQuantity ? totalQuantity / soldQuantity * 100 : 0,
    rtoRate: soldQuantity ? quantity('RTO') / soldQuantity * 100 : 0,
    returnedOrderRate: saleOrderIds.size ? returnedOrderIds.size / saleOrderIds.size * 100 : 0,
    netShipping: round(orders.reduce((sum, order) => sum + order.netShipping, 0)),
    marketplaceCharges: round(orders.reduce((sum, order) => sum + order.marketplaceCharges, 0)),
    reimbursements: round(orders.reduce((sum, order) => sum + order.reimbursements, 0)),
    cogsRecovered: round(orders.reduce((sum, order) => sum + order.cogsRecovered, 0)),
    totalRepairExpense: round(orders.reduce((sum, order) => sum + (order.repairExpense ?? 0), 0)),
    returnLossBeforeReimbursement: round(orders.reduce((sum, order) => sum + order.returnLossBeforeReimbursement, 0)),
    returnLossAfterReimbursement: round(orders.reduce((sum, order) => sum + order.returnLossAfterReimbursement, 0)),
    rtoLoss: loss(returnItems, 'RTO'),
    customerReturnLoss: loss(returnItems, 'CUSTOMER_RETURN'),
    unknownReturnLoss: loss(returnItems, 'UNKNOWN'),
    missingCostOrderCount: orders.filter((order) => order.missingCost).length,
    classificationCoverage: totalQuantity ? round((totalQuantity - quantity('UNKNOWN')) / totalQuantity * 100) : 100,
    dateCoverage: (() => { const dates = events.flatMap((event) => { const date = canonicalDateKey(event.date); return date ? [date] : [] }).sort(); return { from: dates[0] ?? null, to: dates.at(-1) ?? null } })(),
    dailyTrend: buildReturnTrend(events, 'DAY'), weeklyTrend: buildReturnTrend(events, 'WEEK'),
    orders, skuSummaries,
    chartSkus: [...skuSummaries].sort((a, b) => b.returnedQuantity - a.returnedQuantity || b.returnRate - a.returnRate).slice(0, 8),
  }
}
