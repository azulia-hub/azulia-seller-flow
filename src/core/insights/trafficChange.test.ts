import { expect, it } from 'vitest'
import { trafficChange } from './trafficChange'

const metrics = (sessions: number | null, units: number | null) =>
  ({ sessions, units, pageViews: null, conversion: null, featuredOffer: null })

it('weights ASINs by sessions and attributes the observed unit delta across matched evidence', () => {
  const before = { A: metrics(100, 10), B: metrics(10, 5), C: metrics(null, 1) }
  const after = { A: metrics(80, 16), B: metrics(20, 4), C: metrics(20, 2), D: metrics(900, 900) }
  const result = trafficChange(before, after)!
  expect(result.matched).toBe(2)
  expect(result.beforeRate).toBeCloseTo(100 * 15 / 110)
  expect(result.afterRate).toBe(20)
  expect(result.sessionEffect).toBeLessThan(0)
  expect(result.conversionEffect + result.sessionEffect).toBeCloseTo(result.units)
  expect(trafficChange(before, after, ['C'])).toBeNull()
  expect(trafficChange({ A: metrics(0, 0) }, after)).toBeNull()
})
