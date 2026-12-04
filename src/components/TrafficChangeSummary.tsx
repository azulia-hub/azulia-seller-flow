import type { trafficChange } from '../core/insights/trafficChange'
import { shiftDate } from '../core/analytics/timePeriods'

const number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 })
const change = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1, signDisplay: 'exceptZero' })

export function TrafficChangeSummary({ summary, end }: { summary: NonNullable<ReturnType<typeof trafficChange>>; end: string }) {
  return <div className="traffic-change-summary">
    <h3>Traffic versus conversion</h3>
    <p>{shiftDate(end, -13)} – {shiftDate(end, -7)} vs {shiftDate(end, -6)} – {end} · {summary.matched} matched ASIN{summary.matched === 1 ? '' : 's'}</p>
    <p><strong>{change.format(summary.units)} units ordered</strong> · {change.format(summary.sessionEffect)} from sessions · {change.format(summary.conversionEffect)} from conversion</p>
    <p>Units per session {number.format(summary.beforeRate)}% → {number.format(summary.afterRate)}%</p>
  </div>
}
