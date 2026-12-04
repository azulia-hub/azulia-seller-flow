import type { ProductNotice } from '../adapters/device/productAlerts'
import { isImmediateStockAlert } from '../adapters/amazon-inventory/alerts'
import { syncTraffic } from '../adapters/amazon-traffic/sync'
import { initializeHosted, syncHosted, hostedView, requestOrderDetails } from '../adapters/amazon-hosted/client'
import { snapshot } from '../adapters/amazon-hosted/cache'
import { nativeRequest } from '../adapters/device/bridge'
import { readDeviceEntry, writeDeviceEntry } from '../adapters/device/workspace'
import { calculateReading, calculationKey } from '../adapters/amazon-report-sync/calculateReading'
import {hasPriorityReviewWork,runReviewCycle} from '../adapters/amazon-reviews/service'
import {reviewOrders} from '../adapters/amazon-reviews/orders'
import {nativeReviewTransport} from '../adapters/amazon-reviews/native'
import { syncInventory } from '../adapters/amazon-inventory/syncInventory'
import { androidAmazon } from '../adapters/device/amazon'
import { syncAndroidAds } from '../adapters/amazon-ads/native'
import { currentPreferences, applyPreferences } from '../adapters/preferences/runtime'
import type { DeviceSettings } from '../core/settings/deviceSettings'
import { resolveTimePeriod } from '../core/analytics/timePeriods'
import { notifyWeeklyProductDigest } from './productAlerts'
interface Intent { requestedThrough?:number; from?:string;to?:string;force?:boolean;orderIds?:string[];budgetMs?:number }
let busy=false,activeRange={from:'',to:''}
async function run(intent:Intent={}) {
  if(busy)return
  busy=true
  try {
    const saved=await readDeviceEntry<DeviceSettings>('settings')
    const settings=saved.value??{costs:[],rules:[],missingCostPolicy:'BLOCK' as const}
    applyPreferences(settings.preferences)
    await initializeHosted()
    const account=hostedView().account
    if(!account||!hostedView().connected)throw new Error('Connect Amazon to resume automatic syncing.')
    const requiredThrough=intent.requestedThrough??Date.now()-2*60000
    const today=new Date(Date.now()+330*60000).toISOString().slice(0,10)
    const range=intent.from&&intent.to?{from:intent.from,to:intent.to}:resolveTimePeriod(currentPreferences().defaultPeriod,today).current
    activeRange=range
    const storage={get:readDeviceEntry,put:writeDeviceEntry}
    const reviewPriority=await hasPriorityReviewWork(storage,account).catch(()=>false)
    await nativeRequest('engine.phase',{phase:'fetching',message:'Checking Amazon for new and changed activity…',from:range.from,to:range.to})
    requestOrderDetails(intent.orderIds??[],range)
    await syncHosted(range,{silent:true,forceRecent:true,forceHistory:Boolean(intent.force),budgetMs:intent.budgetMs??65000,recentOnly:reviewPriority&&!intent.requestedThrough&&!intent.orderIds?.length&&!intent.force})
    const source=await snapshot(account)
    const info=await nativeRequest<{revision:number;calculationKey?:string;calculatedAt?:string}>('reading.status',{account})
    const key=calculationKey(settings)
    if(info.revision!==source.revision||info.calculationKey!==key||!info.calculatedAt?.startsWith(today)) {
      await nativeRequest('engine.phase',{phase:'calculating',message:'Calculating updated results…'})
      const reading=calculateReading(source,settings)
      await nativeRequest('engine.phase',{phase:'saving',message:'Saving completed results…'})
      // Reading upload commits atomically and checks source revision before replacing anything.
      await writeDeviceEntry(`reading:${account}`,reading)
    }
    let reviewsPending=false
    try { reviewsPending=(await runReviewCycle({get:readDeviceEntry,put:writeDeviceEntry},{account,orders:reviewOrders(source.orders??[],source.records),freshOrdersAt:hostedView().state?.recentOrdersCheckedAt??null},nativeReviewTransport,async value=>(await nativeRequest<{delivered:boolean}>('reviews.notify',{...value})).delivered)).pending } catch { /* Reviews are optional and sending is opt-in. */ }
    if(!reviewsPending) {
      await syncTraffic(account, {get:readDeviceEntry,put:writeDeviceEntry}, (job, signal) => androidAmazon({action:'traffic',...job}, signal), AbortSignal.timeout(55000)).catch(() => {})
      let inventoryNotices: ProductNotice[] = []
      try {
        await nativeRequest('engine.phase',{phase:'inventory',message:'Updating stock; financial results are saved…'})
        const alerts = await syncInventory(account, source, { get: readDeviceEntry, put: writeDeviceEntry },
          (job, signal) => androidAmazon({ action: 'inventory', ...job }, signal), Boolean(intent.force))
        const immediate = alerts.filter(isImmediateStockAlert)
        inventoryNotices = alerts.filter(alert => !isImmediateStockAlert(alert)).map(alert => ({
          key: `inventory:${alert.itemId}`, title: alert.title,
          issue: alert.status === 'FBM_LOW_STOCK' ? 'Low FBM stock' : 'Review replenishment',
        }))
        if (immediate.length) await nativeRequest('inventory.notify', { account, alerts: immediate })
      } catch { /* Financial completion is independent from optional stock access. */ }
      await syncAndroidAds().catch(() => {})
      if (currentPreferences().notifyWeeklyProductDigest) await notifyWeeklyProductDigest(source, settings, today, inventoryNotices).catch(() => {})
    }
    const error=hostedView().error
    await nativeRequest('engine.completed',{reviewsPending,ordersThrough:hostedView().state?.recentOrdersThrough??'',ordersCheckedAt:hostedView().state?.recentOrdersCheckedAt??'',ordersFresh:Date.parse(hostedView().state?.recentOrdersThrough??'')>=requiredThrough-1000,revision:source.revision,error:error||'',message:error?'Saved available data; Amazon will be checked again automatically.':hostedView().state?.jobs.some(job=>job.scope===`${range.from}/${range.to}`)?'Results saved. Remaining history continues automatically.':'Latest downloaded data and calculations are saved.'})
  } catch(cause) { await nativeRequest('engine.completed',{error:cause instanceof Error?cause.message:'Background processing will retry. Saved data is retained.'}).catch(()=>{}) }
  finally {busy=false}
}
declare global {interface Window { AzuliaBackground?:{run:(intent:Intent)=>Promise<void>;prioritize:(ids:string[])=>void} }}
window.AzuliaBackground={run,prioritize:ids=>requestOrderDetails(ids,activeRange)}
void nativeRequest('engine.ready')
