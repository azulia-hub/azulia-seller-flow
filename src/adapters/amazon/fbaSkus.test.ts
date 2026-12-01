import { expect, it } from 'vitest'
import { findFbaSkus } from './fbaSkus'

it('tags exact SKUs from explicit Amazon fulfillment in transactions and order items', () => {
  const skus = findFbaSkus([
    { sku: 'report-fba', fulfillmentType: ' Amazon ' },
    { sku: 'report-fba', fulfillmentType: 'MFN' },
    { sku: 'REPORT-FBA', fulfillmentType: 'Merchant' },
    { sku: 'unknown', fulfillmentType: null },
    { sku: null, fulfillmentType: 'FBA' },
  ], [
    { fulfillmentType: 'AFN', items: [{ sku: 'connected-fba' }, { sku: 'second-item' }] },
    { fulfillmentType: 'FBA', items: [{ sku: 'explicit-fba' }] },
    { fulfillmentType: 'MFN', items: [{ sku: 'connected-fbm' }] },
    { fulfillmentType: 'AFN' },
  ])

  expect(skus).toEqual(new Set(['report-fba', 'connected-fba', 'second-item', 'explicit-fba']))
})
