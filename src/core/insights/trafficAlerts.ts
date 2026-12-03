export interface TrafficMetrics {
  readonly sessions: number | null
  readonly pageViews: number | null
  readonly conversion: number | null
  readonly featuredOffer: number | null
  readonly units: number | null
}

export const trafficIssue = {
  sessions: 'Product sessions dropped',
  pageViews: 'Product page views dropped',
  conversion: 'Listing conversion fell',
  featuredOffer: 'Featured Offer share fell',
  units: 'Units ordered dropped',
}

export function compareTraffic(before: TrafficMetrics, after: TrafficMetrics) {
  return (Object.keys(trafficIssue) as (keyof TrafficMetrics)[]).flatMap(metric => {
    const previous = before[metric], current = after[metric]
    if (previous === null || current === null || previous <= current) return []
    const drop = previous - current
    switch (metric) {
      case 'sessions':
      case 'pageViews':
        if (previous < 30 || drop / previous < 0.3) return []
        break
      case 'units':
        if (previous < 5 || drop / previous < 0.3) return []
        break
      case 'conversion':
        if (before.sessions === null || after.sessions === null || before.sessions < 30 || after.sessions < 30 ||
          drop < 2 || drop / previous < 0.25) return []
        break
      case 'featuredOffer':
        if (before.pageViews === null || after.pageViews === null || before.pageViews < 30 || after.pageViews < 30 || drop < 10) return []
    }
    return [{ metric, previous, current }]
  })
}
