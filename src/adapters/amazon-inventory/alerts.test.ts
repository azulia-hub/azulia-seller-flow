import { expect, it } from 'vitest'
import { updateStockAlerts } from './alerts'
import { fbmRecordsToCanonical } from './toCanonicalInventory'
import { parseFbmListingRecord } from './listingsInventoryParser'
import { initialInventoryState, type InventoryStorage } from './workspaceTypes'

it('alerts at fewer than five listed units without demand history and rearms after restocking', async () => {
  const account = 'a'.repeat(64)
  const data = new Map<string, unknown>()
  const storage: InventoryStorage = {
    async get<T>(key: string) { return { version: 0, value: (data.get(key) as T | undefined) ?? null } },
    async put(key, value) { data.set(key, value); return { version: 1 } },
  }
  const at = new Date().toISOString()
  const snapshot = { connectionKey: account, revision: 0, updatedAt: at, records: [], coverage: [] }
  async function check(quantity: number | null) {
    const listing = parseFbmListingRecord({ sku: 'SHELF', fulfillmentAvailability: [{ fulfillmentChannelCode: 'DEFAULT', quantity }] })!
    data.set(`inventory:${account}`, {
      ...initialInventoryState(account), items: fbmRecordsToCanonical([listing], { sellerAccount: account, observedAt: at }),
      sources: { listings: { lastSuccess: at, nextAttempt: at, error: null, complete: true } },
    })
    return updateStockAlerts(account, snapshot, storage)
  }
  expect(await check(5)).toEqual([])
  const [first] = await check(4)
  expect(first).toMatchObject({ status: 'FBM_LOW_STOCK', quantity: 4 })
  expect((await check(3))[0].id).toBe(first.id)
  await check(null)
  expect((await check(2))[0].id).toBe(first.id)
  expect(await check(5)).toEqual([])
  const [next] = await check(0)
  expect(next.quantity).toBe(0)
  expect(next.id).not.toBe(first.id)
})
