import { useEffect, useState } from 'react'
import { inventoryStorage, inventoryVersion } from '../adapters/amazon-inventory/storage'
import { trafficView, type SavedTraffic } from '../adapters/amazon-traffic/sync'

export function useAmazonTraffic(account: string | null) {
  const [result, setResult] = useState<{ account: string; value: ReturnType<typeof trafficView>; error?: string }>()
  useEffect(() => {
    if (!account) return
    let active = true, reading = false, version = -1
    const load = async () => {
      if (reading || document.visibilityState !== 'visible') return
      reading = true
      try {
        if (version >= 0 && await inventoryVersion(`traffic-comparison:${account}`) === version) return
        const entry = await inventoryStorage.get<SavedTraffic>(`traffic-comparison:${account}`)
        const value = trafficView(entry.value)
        if (active) {
          setResult({ account, value })
          version = entry.version
        }
      } catch {
        if (active) setResult({ account, value: null, error: 'Saved traffic data could not be opened.' })
      } finally { reading = false }
    }
    void load()
    const timer = setInterval(load, 15000)
    document.addEventListener('visibilitychange', load)
    return () => {
      active = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', load)
    }
  }, [account])
  return result?.account === account ? result : undefined
}
