import { expect, it } from 'vitest'
import { isImmediateStockAlert, updateStockAlerts } from './alerts'
import { fbaRecordsToCanonical, fbmRecordsToCanonical } from './toCanonicalInventory'
import { parseFbaInventoryPage } from './fbaInventoryParser'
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
  async function check(quantity: number | null, available = 0, asin = 'B000000001') {
    const listing = parseFbmListingRecord({ sku: 'SHELF', asin: 'B000000001', fulfillmentAvailability: [{ fulfillmentChannelCode: 'DEFAULT', quantity }] })!
    const fba = parseFbaInventoryPage({ payload: { inventorySummaries: [
      { sellerSku: 'SHELF-FBA', asin, inventoryDetails: { fulfillableQuantity: available } },
    ] } })
    const context = { sellerAccount: account, observedAt: at }
    const source = { lastSuccess: at, nextAttempt: at, error: null, complete: true }
    data.set(`inventory:${account}`, {
      ...initialInventoryState(account),
      items: [...fbmRecordsToCanonical([listing], context), ...fbaRecordsToCanonical(fba.items, context)],
      sources: { listings: source, fba: source },
    })
    return (await updateStockAlerts(account, snapshot, storage)).filter(alert => alert.status === 'FBM_LOW_STOCK')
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
  expect(await check(0, 8)).toEqual([])
  expect(await check(0, 8, 'B000000002')).toHaveLength(1)
  expect(await check(0, 8)).toEqual([])
  const [uncovered] = await check(0)
  expect(uncovered).toMatchObject({ sku: 'SHELF', quantity: 0 })
  expect(uncovered.id).not.toBe(next.id)
  expect((await check(0))[0].id).toBe(uncovered.id)
  const [lowAgain] = await check(4)
  expect(isImmediateStockAlert(lowAgain)).toBe(false)
  const [emptyAgain] = await check(0)
  expect(isImmediateStockAlert(emptyAgain)).toBe(true)
  expect(emptyAgain.id).not.toBe(uncovered.id)
  expect(await check(4, 8)).toHaveLength(1)
})
