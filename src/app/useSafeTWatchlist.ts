import { useEffect, useMemo, useState } from 'react'
import { inventoryStorage } from '../adapters/amazon-inventory/storage'
import type { CanonicalFinancialEvent, CanonicalOrder } from '../core/data/types'
import { safeTRefund, type SafeTWatch } from '../core/return-recovery/safeT'

const empty: readonly SafeTWatch[] = []
export function useSafeTWatchlist(account: string | null, events: readonly CanonicalFinancialEvent[], orders?: readonly CanonicalOrder[]) {
  const key = account ? `safe-t:${account}` : null
  const [saved, setSaved] = useState<{ key: string; watches: readonly SafeTWatch[] }>()
  const [failure, setFailure] = useState<{ key: string; message: string }>()
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!key) return
    let active = true
    void inventoryStorage.get<SafeTWatch[]>(key).then(
      entry => { if (active) setSaved({ key, watches: entry.value ?? empty }) },
      () => { if (active) setFailure({ key, message: 'Could not load the SAFE-T watchlist.' }) },
    )
    return () => { active = false }
  }, [key])
  const watches = saved && saved.key === key ? saved.watches : empty
  const rows = useMemo(() => {
    const byOrder = new Map(watches.map(watch => [watch.orderId, [] as CanonicalFinancialEvent[]]))
    if (byOrder.size) for (const event of events) if (event.orderId) byOrder.get(event.orderId)?.push(event)
    const watchedOrders = new Map(orders?.filter(order => byOrder.has(order.orderId)).map(order => [order.orderId, order]))
    return watches.map(watch => {
      const order = watchedOrders.get(watch.orderId)
      const skus = order?.items?.length ? order.items.flatMap(item => item.sku ? [item.sku] : []) : order?.sku ? [order.sku] : []
      return { watch, refund: safeTRefund(watch, byOrder.get(watch.orderId) ?? [], skus, order?.items?.some(item => !item.sku)) }
    })
  }, [watches, events, orders])
  const unread = rows.filter(({ watch, refund }) => watch.status === 'WATCHING' && refund.ids.some(id => !watch.acknowledged?.includes(id)))
  async function update(change: (entries: readonly SafeTWatch[]) => readonly SafeTWatch[]) {
    if (!key || busy) return false
    setBusy(true)
    try {
      const entry = await inventoryStorage.get<SafeTWatch[]>(key)
      const watches = change(entry.value ?? empty)
      if (watches.length > 50) throw new Error('Keep up to 50 orders on the watchlist. Remove closed entries to add more.')
      await inventoryStorage.put(key, watches, entry.version)
      setSaved({ key, watches })
      setFailure(undefined)
      return true
    } catch (cause) {
      setFailure({ key, message: cause instanceof Error ? cause.message : 'Could not save the SAFE-T watchlist.' })
      return false
    } finally { setBusy(false) }
  }
  return { rows, unread, update, busy, enabled: Boolean(key), error: failure?.key === key ? failure?.message : undefined }
}
