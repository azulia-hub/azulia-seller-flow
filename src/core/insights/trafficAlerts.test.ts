import { expect, it } from 'vitest'
import { compareTraffic } from './trafficAlerts'

it('reports meaningful drops and ignores missing data or thin rate samples', () => {
  const previous = { sessions: 100, pageViews: 150, conversion: 10, featuredOffer: 90, units: 10 }
  expect(compareTraffic(previous, { sessions: 60, pageViews: 90, conversion: 5, featuredOffer: 60, units: 3 }).map(alert => alert.metric))
    .toEqual(['sessions', 'pageViews', 'conversion', 'featuredOffer', 'units'])
  expect(compareTraffic(previous, { sessions: 10, pageViews: 10, conversion: 0, featuredOffer: 0, units: null }).map(alert => alert.metric))
    .toEqual(['sessions', 'pageViews'])
})
