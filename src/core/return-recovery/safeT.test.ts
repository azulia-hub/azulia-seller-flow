import { expect, it } from 'vitest'
import type { CanonicalFinancialEvent } from '../data/types'
import { safeTRefund } from './safeT'

const orderId = '403-0000000-0000001'
const event = (patch: Partial<CanonicalFinancialEvent> = {}): CanonicalFinancialEvent => ({
  orderId, source: 'fixture', sourceDatasetId: 'fixture', sourceRow: 1, raw: {}, rawType: '', rawDescription: null,
  id: 'shipment', date: '2026-11-30T11:33:55Z', sku: 'sku-a', amountClass: 'OPERATING',
  event: 'SALE', amountType: 'PRODUCT_REVENUE', amount: 2997.71, quantity: 1,
  state: null, city: null, status: null, classified: true, releaseState: 'PENDING',
  ...patch,
})
const fee = event({ id: 'shipping', event: 'FEE', amountType: 'SHIPPING_FEE', amount: -212.4, releaseState: 'RELEASED' })
const debit = event({ id: 'refund', sourceTransactionId: 'tx-1', event: 'REFUND', amount: -2000, releaseState: 'RELEASED' })

it('waits through the payment, shipping fee and deferred refund, then detects a released product refund', () => {
  const watch = { orderId, sku: '' }
  expect(safeTRefund(watch, [event(), fee, { ...debit, releaseState: 'PENDING' }]).ids).toEqual([])
  expect(safeTRefund(watch, [event(), fee, debit])).toEqual({ ids: ['tx-1'], amount: 2000, postedAt: debit.date, ambiguous: false })
  expect(safeTRefund(watch, [event(), { ...debit, orderId: 'other' }]).ids).toEqual([])
})

it('requires SKU evidence for a multi-item return and groups refund components by source transaction', () => {
  const evidence = [event(), debit, { ...debit, id: 'split', amount: -500 }]
  expect(safeTRefund({ orderId, sku: '' }, evidence, ['sku-a', 'sku-b'])).toMatchObject({ ids: [], ambiguous: true })
  expect(safeTRefund({ orderId, sku: 'sku-b' }, evidence).ids).toEqual([])
  expect(safeTRefund({ orderId, sku: 'sku-a' }, evidence, ['sku-a', 'sku-b'])).toMatchObject({ ids: ['tx-1'], amount: 2500 })
  expect(safeTRefund({ orderId, sku: 'sku-a' }, [{ ...debit, sku: null }], ['sku-a', 'sku-b']).ambiguous).toBe(true)
})
