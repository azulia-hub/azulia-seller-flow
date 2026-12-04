import type { SyncSnapshot } from '../amazon-report-sync/protocol'
import type { CanonicalOrder } from '../../core/data/types'
import { inventoryViewModel } from './viewModel'
import { initialInventorySettings,type InventorySettings,type InventoryState,type InventoryStorage } from './workspaceTypes'
export interface StockAlert {id:string;itemId:string;sku:string;title:string;status:string;at:string;quantity:number|null}
export interface StockAlertState {statuses:Record<string,string>;events:StockAlert[]}
export const fbmRestockThreshold = 5
export function isImmediateStockAlert(alert: Pick<StockAlert, 'status' | 'quantity'>) {
  return alert.status === 'OUT_OF_STOCK' || (alert.status === 'FBM_LOW_STOCK' && alert.quantity === 0)
}
const asinKey = (item: InventoryState['items'][number]) =>
  JSON.stringify([item.sellerAccount, item.marketplace, item.asin?.trim().toUpperCase()])

export function fbaCoveredFbmItems(stock: InventoryState) {
  if (!stock.sources.fba?.lastSuccess) return new Set<string>()
  const stockedAsins = new Set(stock.items
    .filter(item => item.asin && item.fulfillmentChannel === 'FBA' && (item.quantities.available ?? 0) > 0)
    .map(asinKey))
  return new Set(stock.items
    .filter(item => item.asin && item.fulfillmentChannel === 'FBM' && item.quantities.listed === 0 && stockedAsins.has(asinKey(item)))
    .map(item => item.id))
}

export function needsFbmRestock(item: InventoryState['items'][number], covered: ReadonlySet<string>) {
  return item.fulfillmentChannel === 'FBM' && item.quantities.listed !== null &&
    item.quantities.listed < fbmRestockThreshold && !covered.has(item.id)
}
/** Persisted transition identities prevent repeated alerts for unchanged low stock. */
export async function updateStockAlerts(account:string,source:SyncSnapshot,storage:InventoryStorage):Promise<StockAlert[]> {
  const [stock,config,previous]=await Promise.all([storage.get<InventoryState>(`inventory:${account}`),storage.get<InventorySettings>(`inventory-config:${account}`),storage.get<StockAlertState>(`inventory-alerts:${account}`)])
  if(!stock.value)return []
  const settings=config.value??initialInventorySettings(),today=new Date(Date.now()+330*60000).toISOString().slice(0,10)
  const orders:CanonicalOrder[]=(source.orders??[]).map(order=>({orderId:order.id,purchaseDate:order.purchased,status:order.status,fulfillmentType:order.fulfillmentType,orderValue:order.orderValue,currency:order.currency,items:order.items}))
  const model=inventoryViewModel(stock.value,settings,orders,source.purchaseCoverage??[],today),old=previous.value??{statuses:{},events:[]},statuses={...old.statuses},events=[...old.events]
  const covered = fbaCoveredFbmItems(stock.value)
  const otherStockEvidence = new Set(model.items.filter(item => item.asin && (
    (item.fulfillmentChannel === 'FBM' && stock.value?.sources.listings?.lastSuccess && item.quantities.listed !== null) ||
    (item.fulfillmentChannel === 'FBA' && (item.quantities.available ?? 0) > 0)
  )).map(asinKey))
  for(let i=0;i<model.items.length;i++){
    const item=model.items[i],rec=model.recommendations[i]
    if (covered.has(item.id)) {
      statuses[item.id] = 'COVERED_BY_FBA'
      continue
    }
    const sourceName=item.fulfillmentChannel==='FBA'?'fba':'listings',observed=stock.value.sources[sourceName]
    if(!observed?.complete||!observed.lastSuccess||Date.now()-Date.parse(observed.lastSuccess)>30*60000)continue
    // Unknown demand must not reset a previously established warning, or produce repeated false transitions.
    const low = needsFbmRestock(item, covered)
    const fbaEmpty = item.fulfillmentChannel === 'FBA' && item.quantities.available === 0
    if (fbaEmpty && item.asin && otherStockEvidence.has(asinKey(item))) {
      statuses[item.id] = 'TRACKED_BY_ASIN'
      continue
    }
    const fbaAvailable = item.fulfillmentChannel === 'FBA' && (item.quantities.available ?? 0) > 0
    const recommendation = rec.urgency === 'OUT_OF_STOCK' ? 'CRITICAL_REORDER' : rec.urgency
    const status = low ? item.quantities.listed === 0 ? 'FBM_OUT_OF_STOCK' : 'FBM_LOW_STOCK'
      : fbaEmpty ? 'OUT_OF_STOCK' : fbaAvailable && recommendation === 'UNAVAILABLE' ? 'STOCK_AVAILABLE' : recommendation
    if (item.fulfillmentChannel === 'FBM' && item.quantities.listed === null) continue
    if (status === 'UNAVAILABLE' && !['FBM_LOW_STOCK', 'FBM_OUT_OF_STOCK', 'COVERED_BY_FBA'].includes(old.statuses[item.id])) continue
    if (settings.notifyLowStock && old.statuses[item.id] !== status &&
      (low || (old.statuses[item.id] && ['OUT_OF_STOCK','CRITICAL_REORDER','REORDER_SOON'].includes(status)))) {
      events.push({id:crypto.randomUUID(),itemId:item.id,sku:item.sku,title:item.title??item.sku,status:low ? 'FBM_LOW_STOCK' : status,quantity:low ? item.quantities.listed : rec.suggestedQuantity,at:new Date().toISOString()})
    }
    statuses[item.id]=status
  }
  const next={statuses,events:events.slice(-100)}
  if(JSON.stringify(next)!==JSON.stringify(old))await storage.put(`inventory-alerts:${account}`,next,previous.version)
  if (!settings.notifyLowStock) return []
  const currentFbm = new Map<string, StockAlert>()
  for (const event of next.events) {
    if (event.status === 'FBM_LOW_STOCK' && !covered.has(event.itemId) && statuses[event.itemId] === (event.quantity === 0 ? 'FBM_OUT_OF_STOCK' : event.status)) currentFbm.set(event.itemId, event)
  }
  return [...next.events.filter(event => event.status !== 'FBM_LOW_STOCK' && !covered.has(event.itemId) && statuses[event.itemId] === event.status).slice(-10), ...currentFbm.values()]
}
