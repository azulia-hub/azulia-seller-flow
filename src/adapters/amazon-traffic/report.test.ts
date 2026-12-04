import { expect, it } from 'vitest'
import { compareTrafficReports, parseTrafficReport } from './report'

const header = '(Child) ASIN,Title,Sessions - Total,Page Views - Total,Featured Offer (Buy Box) Percentage,Unit Session Percentage,Units Ordered'
const old = header + '\nB000000001,Trolley,200,250,95%,10%,20\nB000000002,Shelf,90,95,99%,10%,9'
const current = header + '\nB000000001,Trolley,100,120,50%,5%,5'

it('reads child-ASIN reports and treats a missing product as missing data', () => {
  const [alert, ...rest] = compareTrafficReports(old, current)
  expect(alert.asin).toBe('B000000001')
  expect(alert.signals).toHaveLength(5)
  expect(rest).toEqual([])
  expect(() => compareTrafficReports(old, current + '\nB000000001,Duplicate,100,120,50%,5%,5')).toThrow('one row per child ASIN')
})

it('keeps product metrics without alerts and distinguishes zero from missing values', () => {
  const csv = header + '\nB000000001,Trolley,50,80,100%,120%,60\nB000000002,Shelf,0,0,,,0'
  const report = parseTrafficReport(csv)
  expect(compareTrafficReports(csv, csv)).toEqual([])
  expect(report.get('B000000001')).toMatchObject({ sessions: 50, pageViews: 80, conversion: 120 })
  expect(report.get('B000000002')).toMatchObject({ sessions: 0, pageViews: 0, conversion: null })
})
