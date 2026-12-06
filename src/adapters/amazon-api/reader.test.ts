import { expect, it, vi } from 'vitest'
import { createActivityReader } from './reader'

it('requests an overlapping Finance window for a subsecond gap without changing its checkpoint', async () => {
  const request = vi.fn<typeof fetch>(async () => Response.json({ payload: { transactions: [] } }))
  const read = createActivityReader({}, request, 'test-token')
  const job = { id: 1, kind: 'history', from: '2026-12-04T14:53:49.528Z', to: '2026-12-04T14:53:49.925Z', orderId: null, nextToken: null, createdAt: 0 }
  await read(job, new AbortController().signal)
  const url = new URL(String(request.mock.calls[0][0]))
  expect(url.searchParams.get('postedAfter')).toBe('2026-12-04T14:48:49.925Z')
  expect(url.searchParams.get('postedBefore')).toBe(job.to)
  expect(job.from).toBe('2026-12-04T14:53:49.528Z')
})
