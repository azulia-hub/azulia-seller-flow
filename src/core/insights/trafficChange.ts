import type { TrafficMetrics } from './trafficAlerts'

export function trafficChange(
  previous: Readonly<Record<string, TrafficMetrics>>,
  current: Readonly<Record<string, TrafficMetrics>>,
  ids: readonly string[] = Object.keys(current),
) {
  let beforeSessions = 0, afterSessions = 0, beforeUnits = 0, afterUnits = 0, matched = 0
  for (const id of new Set(ids)) {
    const before = previous[id], after = current[id]
    if (!before || !after || before.sessions === null || after.sessions === null || before.units === null || after.units === null) continue
    beforeSessions += before.sessions
    afterSessions += after.sessions
    beforeUnits += before.units
    afterUnits += after.units
    matched += 1
  }
  if (!matched || beforeSessions === 0 || afterSessions === 0) return null
  const beforeRate = beforeUnits / beforeSessions, afterRate = afterUnits / afterSessions
  return {
    matched,
    beforeRate: beforeRate * 100,
    afterRate: afterRate * 100,
    units: afterUnits - beforeUnits,
    // The midpoint gives both factors an equal share of the interaction.
    sessionEffect: (afterSessions - beforeSessions) * (beforeRate + afterRate) / 2,
    conversionEffect: (afterRate - beforeRate) * (beforeSessions + afterSessions) / 2,
  }
}
