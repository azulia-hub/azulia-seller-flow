import type { SyncSnapshot } from '../amazon-report-sync/protocol'
import type { CanonicalOrder } from '../../core/data/types'
import { inventoryViewModel } from './viewModel'
import { initialInventorySettings,type InventorySettings,type InventoryState,type InventoryStorage } from './workspaceTypes'
export interface StockAlert {id:string;itemId:string;sku:string;title:string;status:string;at:string;quantity:number|null}
export interface StockAlertState {statuses:Record<string,string>;events:StockAlert[]}
export const fbmRestockThreshold = 5
export function needsFbmRestock(item: InventoryState['items'][number]) {
  return item.fulfillmentChannel === 'FBM' && item.quantities.listed !== null &&
    item.quantities.listed < fbmRestockThreshold
}
/** Persisted transition identities prevent repeated alerts for unchanged low stock. */
export async function updateStockAlerts(account:string,source:SyncSnapshot,storage:InventoryStorage):Promise<StockAlert[]> {
  const [stock,config,previous]=await Promise.all([storage.get<InventoryState>(`inventory:${account}`),storage.get<InventorySettings>(`inventory-config:${account}`),storage.get<StockAlertState>(`inventory-alerts:${account}`)])
  if(!stock.value)return []
  const settings=config.value??initialInventorySettings(),today=new Date(Date.now()+330*60000).toISOString().slice(0,10)
  const orders:CanonicalOrder[]=(source.orders??[]).map(order=>({orderId:order.id,purchaseDate:order.purchased,status:order.status,fulfillmentType:order.fulfillmentType,orderValue:order.orderValue,currency:order.currency,items:order.items}))
  const model=inventoryViewModel(stock.value,settings,orders,source.purchaseCoverage??[],today),old=previous.value??{statuses:{},events:[]},statuses={...old.statuses},events=[...old.events]
  for(let i=0;i<model.items.length;i++){
    const item=model.items[i],rec=model.recommendations[i]
    const sourceName=item.fulfillmentChannel==='FBA'?'fba':'listings',observed=stock.value.sources[sourceName]
    if(!observed?.complete||!observed.lastSuccess||Date.now()-Date.parse(observed.lastSuccess)>30*60000)continue
    // Unknown demand must not reset a previously established warning, or produce repeated false transitions.
    const low = needsFbmRestock(item)
    const status = low ? 'FBM_LOW_STOCK' : rec.urgency
    if (item.fulfillmentChannel === 'FBM' && item.quantities.listed === null) continue
    if (status === 'UNAVAILABLE' && old.statuses[item.id] !== 'FBM_LOW_STOCK') continue
    if (settings.notifyLowStock && old.statuses[item.id] !== status &&
      (low || (old.statuses[item.id] && ['OUT_OF_STOCK','CRITICAL_REORDER','REORDER_SOON'].includes(status)))) {
      events.push({id:crypto.randomUUID(),itemId:item.id,sku:item.sku,title:item.title??item.sku,status,quantity:low ? item.quantities.listed : rec.suggestedQuantity,at:new Date().toISOString()})
    }
    statuses[item.id]=status
  }
  const next={statuses,events:events.slice(-100)}
  if(JSON.stringify(next)!==JSON.stringify(old))await storage.put(`inventory-alerts:${account}`,next,previous.version)
  if (!settings.notifyLowStock) return []
  const currentFbm = new Map<string, StockAlert>()
  for (const event of next.events) {
    if (event.status === 'FBM_LOW_STOCK' && statuses[event.itemId] === event.status) currentFbm.set(event.itemId, event)
  }
  return [...next.events.filter(event => event.status !== 'FBM_LOW_STOCK').slice(-10), ...currentFbm.values()]
}
