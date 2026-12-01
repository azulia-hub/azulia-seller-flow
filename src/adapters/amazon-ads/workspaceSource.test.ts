import { expect, it } from 'vitest'
import { matchAdvertisingSkus } from './workspaceSource'

it('resolves only exact or unambiguous financial SKU aliases without merging ambiguous identities', () => {
  const normalize = (value: string) => value.replace(/-MFN$/, '')
  const result = matchAdvertisingSkus(['white-MFN', 'walnut', 'black', 'unknown'], ['white', 'walnut', 'walnut-MFN', 'black-MFN', 'black'], normalize)
  expect([...result.resolved]).toEqual([['white-MFN', 'white'], ['walnut', 'walnut'], ['black', 'black']])
  expect(matchAdvertisingSkus(['WHITE'], ['WHITE-1', 'WHITE-2'], () => 'same').ambiguous.has('WHITE')).toBe(true)
})
