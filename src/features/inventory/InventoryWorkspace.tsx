import { CopyValue } from '../../components/CopyValue'
import { useMemo,useState,useEffect } from 'react'
import type { CanonicalOrder } from '../../core/data/types'
import type { SyncRange } from '../../core/sync/ranges'
import { inventoryViewModel } from '../../adapters/amazon-inventory/viewModel'
import { InventoryTable } from './InventoryTable'
import { ReplenishmentSettingsForm } from './ReplenishmentSettingsForm'
import { useInventoryWorkspace } from './useInventoryWorkspace'
import type { InventorySettings } from '../../adapters/amazon-inventory/workspaceTypes'
import './inventory.css'

export interface InventoryTargetIdentity {
  readonly account?: string
  readonly marketplace?: string
  readonly sku?: string
  readonly fulfillmentChannel?: string
}

export function InventoryWorkspace({account,orders,coverage,today,productTitles,productImages,onRefresh,refreshing,initialSku,inventoryTarget}:{initialSku?:string;inventoryTarget?:InventoryTargetIdentity|null;account:string|null;orders:readonly CanonicalOrder[];coverage:readonly SyncRange[];today:string;productTitles:Readonly<Record<string,string>>;productImages:Readonly<Record<string,string>>;onRefresh:()=>Promise<unknown>;refreshing:boolean}){
  const data=useInventoryWorkspace(account)
  const [selectedId,setSelectedId]=useState<string|null>(null),[editId,setEditId]=useState<string|null>(null),[physical,setPhysical]=useState(''),[sellerId,setSellerId]=useState(''),[message,setMessage]=useState(''),[saving,setSaving]=useState(false)
  const [targetNotice,setTargetNotice]=useState<string|null>(null)
  const model=useMemo(()=>inventoryViewModel(data.state,data.settings,orders,coverage,today),[data.state,data.settings,orders,coverage,today])
  const selected=model.items.find(item=>item.id===selectedId),edit=model.items.find(item=>item.id===editId)

  useEffect(() => {
    if (!inventoryTarget?.sku || !data.loaded) return
    const exact = model.items.find(item =>
      item.sku.toLowerCase() === inventoryTarget.sku!.toLowerCase() &&
      (!inventoryTarget.marketplace || item.marketplace.toLowerCase() === inventoryTarget.marketplace.toLowerCase()) &&
      (!inventoryTarget.fulfillmentChannel || item.fulfillmentChannel.toUpperCase() === inventoryTarget.fulfillmentChannel.toUpperCase()) &&
      (!inventoryTarget.account || item.sellerAccount === inventoryTarget.account)
    )
    if (exact) {
      setSelectedId(exact.id)
      setTargetNotice(null)
    } else {
      const other = model.items.find(item => item.sku.toLowerCase() === inventoryTarget.sku!.toLowerCase())
      if (other) {
        setTargetNotice(`The requested SKU "${inventoryTarget.sku}" exists under channel ${other.fulfillmentChannel} (${other.marketplace}), but not the requested ${inventoryTarget.fulfillmentChannel ?? ''} (${inventoryTarget.marketplace ?? ''}). Different channel or marketplace items are never silently substituted.`)
      } else {
        setTargetNotice(`Requested inventory item (SKU: "${inventoryTarget.sku}", Channel: "${inventoryTarget.fulfillmentChannel ?? 'any'}", Marketplace: "${inventoryTarget.marketplace ?? 'any'}") was not found in this account’s inventory.`)
      }
    }
  }, [inventoryTarget, data.loaded, model.items])

  useEffect(() => {
    if (selectedId) {
      const existing = data.settings?.overrides[selectedId]?.physical
      setPhysical(existing !== null && existing !== undefined ? String(existing) : '')
      document.getElementById('inventory-item-details')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
    }
  }, [selectedId, data.settings])
  const recommendation=model.recommendations.find(item=>item.identity.sellerAccount===selected?.sellerAccount&&item.identity.marketplace===selected?.marketplace&&item.identity.sku===selected?.sku&&item.identity.fulfillmentChannel===selected?.fulfillmentChannel)
  const save=async(update:(value:InventorySettings)=>InventorySettings)=>{setSaving(true);setMessage('');try{await data.save(update);setMessage('Inventory settings saved.')}finally{setSaving(false)}}
  if(!account)return <section className="panel"><h2>Inventory & restock</h2><p>Connect Amazon to fetch inventory. Uploaded financial reports do not establish current stock.</p></section>
  return <section className="inventory-workspace" aria-label="Inventory and replenishment">
    <header><h2>Inventory & restock</h2><p>Current stock, independent of the dashboard’s historical dates. Updates normally run every 15 minutes alongside automatic sync.</p>{(data.state?.sources.fba?.error||data.state?.sources.listings?.error)?<button className="secondary" disabled={refreshing} onClick={()=>{setMessage('');void onRefresh().then(()=>setMessage('Stock refresh requested; saved quantities remain visible.')).catch(()=>setMessage('Could not request stock. Existing data is retained.'))}}>{refreshing?'Syncing…':'Retry inventory download'}</button>:null}<small>Pull down at the top to request an immediate refresh.</small></header>
    {targetNotice?<div className="panel" role="alert" style={{borderLeft:'4px solid var(--accent, #d56346)',background:'var(--surface-sunken, #fceded)',padding:'10px 14px',marginBottom:'16px'}}><strong>Inventory item unavailable</strong><p style={{margin:'4px 0 0'}}>{targetNotice}</p></div>:null}
    {data.error?<p className="bad-text" role="alert">{data.error}</p>:null}{message?<p role="status">{message}</p>:null}
    {!data.loaded?<p role="status">Loading saved inventory…</p>:null}
    <details className="inventory-howto" open={!model.items.length}><summary>How to use inventory</summary><ol><li><strong>Check stock.</strong> FBA stock comes from Amazon. For FBM, tap Enter stock and provide your actual warehouse count; Amazon’s listed quantity is shown separately.</li><li><strong>Set replenishment.</strong> Open Restock settings for supplier lead time, safety days and pack size.</li><li><strong>Use the suggestion.</strong> Days remaining and suggested reorder appear when stock and shipment history are known. Unknown does not mean zero.</li></ol></details>
    <details><summary>Connection & data freshness</summary><div className="inventory-source-status">{(['fba','listings'] as const).map(source=>{const status=data.state?.sources[source];return <article key={source}><strong>{source==='fba'?'FBA stock':'Listings / FBM availability'}</strong><p>{status?.lastSuccess?`Last completed update: ${new Date(status.lastSuccess).toLocaleString('en-IN')}`:'Not downloaded yet'}</p>{status?.error?<small className="bad-text">{status.error}</small>:null}{status?.lastSuccess&&Date.now()-Date.parse(status.lastSuccess)>30*60000?<small>Stock may be stale.</small>:null}</article>})}</div></details>
    <div className="inventory-controls-bar"><label>Demand window<select value={data.settings?.windowDays??30} disabled={!data.loaded||saving} onChange={event=>{const days=Number(event.target.value) as 7|30|90;void save(value=>({...value,windowDays:days})).catch(()=>{})}}>{[7,30,90].map(days=><option key={days} value={days}>Last {days} completed days</option>)}</select></label><small>Shipped orders grouped by purchase date; pending/unshipped orders are excluded. Missing order-item history can make recommendations unavailable.</small></div>
    <details><summary>Inventory settings</summary><label>Seller ID (optional override)<input value={sellerId} onChange={event=>setSellerId(event.target.value)} placeholder={data.settings?.sellerId??'Detected from financial activity when available'}/></label><button className="secondary" disabled={saving||!data.loaded} onClick={()=>{const id=sellerId.trim();if(id&&!/^[A-Z0-9]{8,32}$/.test(id)){setMessage('Enter the Amazon seller ID, or leave blank for automatic detection.');return}void save(value=>({...value,sellerId:id||undefined})).catch(()=>{})}}>Save seller ID</button><label><input type="checkbox" checked={data.settings?.notifyLowStock??true} disabled={!data.loaded||saving} onChange={event=>{const enabled=event.target.checked;void save(value=>({...value,notifyLowStock:enabled})).catch(()=>{})}}/>Show low-stock alerts when status changes</label></details>
    {data.settings?.notifyLowStock && data.alerts?.events.length ? <details><summary>Stock alerts ({data.alerts.events.length})</summary>{data.alerts.events.slice(-10).reverse().map(alert=><p key={alert.id}>{alert.title} · {alert.status === 'FBM_LOW_STOCK' ? 'Restock FBM' : alert.status.replaceAll('_',' ').toLowerCase()} · {new Date(alert.at).toLocaleString('en-IN')} · {alert.status === 'FBM_LOW_STOCK' ? 'Listed units remaining' : 'Suggested reorder'}: {alert.quantity??'Unavailable'}</p>)}</details> : null}
    <InventoryTable initialQuery={inventoryTarget?.sku ?? initialSku} items={model.items} recommendations={model.recommendations} productTitles={productTitles} productImages={productImages} onEditSettings={id=>setEditId(id)} onSelectSku={id=>setSelectedId(id)}/>
    {selected?<section id="inventory-item-details" className="panel inventory-product-detail"><h3>{productTitles[selected.sku]??selected.title??selected.sku} · {selected.fulfillmentChannel}</h3><p>{selected.sku} <CopyValue label="SKU" value={selected.sku} />{selected.asin ? <> · {selected.asin} <CopyValue label="ASIN" value={selected.asin} /></> : " · ASIN unavailable"}</p><p>Listed availability: {selected.quantities.listed??'Unknown'} · Physical count: {selected.quantities.manualPhysical??'Not entered'}</p><label>Physical stock count<input type="number" min="0" step="1" value={physical} onChange={event=>setPhysical(event.target.value)} placeholder="Enter counted units"/></label><div style={{display:'flex',gap:'8px',flexWrap:'wrap'}}><button className="secondary" disabled={saving} onClick={()=>{if(physical.trim()===''){setMessage('Enter a physical count, or use Clear count to reset.');return}const count=Number(physical);if(!Number.isSafeInteger(count)||count<0){setMessage('Enter a nonnegative whole quantity.');return}void save(value=>({...value,overrides:{...value.overrides,[selected.id]:{...value.overrides[selected.id],physical:count,countedAt:new Date().toISOString()}}})).catch(()=>{})}}>Save physical count</button>{data.settings?.overrides[selected.id]?.physical!==null&&data.settings?.overrides[selected.id]?.physical!==undefined?<button type="button" className="secondary text-btn" disabled={saving} onClick={()=>{setPhysical('');void save(value=>({...value,overrides:{...value.overrides,[selected.id]:{...value.overrides[selected.id],physical:null,countedAt:new Date().toISOString()}}})).catch(()=>{})}}>Clear count</button>:null}</div><p>Last count: {data.settings?.overrides[selected.id]?.countedAt ? new Date(data.settings.overrides[selected.id].countedAt!).toLocaleString('en-IN') : 'Not recorded'}. Physical counts are snapshots, not an automatically maintained warehouse ledger. Recount after stock movements. Listed FBM quantity is not physical stock.</p>{recommendation?<p>Suggested reorder: {recommendation.suggestedQuantity??'Unavailable'} · Usable stock: {recommendation.usableStock??'Unknown'} · Stock cover: {recommendation.stockCoverDays===null?'Unavailable':`${recommendation.stockCoverDays} days`}</p>:null}{recommendation?.unavailableReasons.map(reason=><p key={reason}>{reason}</p>)}{model.demands.get(selected.id)?.notes.map(note=><small className="cell-sub" key={note}>{note}</small>)}<details><summary>Retained stock history</summary>{data.state?.history.filter(sample=>sample.id===selected.id).slice(-30).reverse().map(sample=><p key={sample.at}>{new Date(sample.at).toLocaleDateString('en-IN')} · Available {sample.quantities.available??'Unknown'} · Listed {sample.quantities.listed??'Unknown'}</p>)}</details></section>:null}
    {edit?<ReplenishmentSettingsForm key={edit.id} sku={edit.id} displaySku={edit.sku} productTitle={`${productTitles[edit.sku]??edit.title??edit.sku} · ${edit.fulfillmentChannel}`} initialConfig={data.settings?.overrides[edit.id]?.config} onSave={(id,config)=>save(value=>({...value,overrides:{...value.overrides,[id]:{...value.overrides[id],config}}}))} onClose={()=>setEditId(null)}/>:null}
    <p>Recommendations use lead time 14 days, safety stock 7 days and coverage 30 days until changed per item. Inbound offsets require your explicit arrival assumption. Unknown stock is never treated as zero.</p>
  </section>
}
