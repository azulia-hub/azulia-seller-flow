import type { ProductCost } from '../costs/types'
import type { StoredImport } from '../imports/importHistory'
import type { ClassificationRule } from '../classification/types'

export const BACKUP_VERSION = 1
export interface BackupBundle { readonly product: 'SellerFlow'; readonly version: 1; readonly exportedAt: string; readonly imports: readonly StoredImport[]; readonly costs: readonly ProductCost[]; readonly classificationRules: readonly ClassificationRule[] }

export function buildBackupBundle(input: Omit<BackupBundle, 'product' | 'version' | 'exportedAt'>, exportedAt = new Date().toISOString()): BackupBundle {
  return { product: 'SellerFlow', version: BACKUP_VERSION, exportedAt, imports: input.imports, costs: input.costs, classificationRules: input.classificationRules }
}

export function parseBackupBundle(value: string): BackupBundle {
  let parsed: unknown
  try { parsed = JSON.parse(value) } catch { throw new Error('This is not a valid SellerFlow backup file.') }
  if (!parsed || typeof parsed !== 'object') throw new Error('This is not a valid SellerFlow backup file.')
  const item = parsed as Partial<BackupBundle>
  if (item.product !== 'SellerFlow' || item.version !== BACKUP_VERSION) throw new Error('This backup format is not supported by this version of SellerFlow.')
  if (!Array.isArray(item.imports) || !Array.isArray(item.costs) || !Array.isArray(item.classificationRules)) throw new Error('The backup is incomplete or damaged.')
  if (!item.imports.every((entry: StoredImport) => {
    const quality = entry?.dataset?.quality
    const profile = entry?.profile
    return entry && typeof entry.id === 'string' && entry.id.trim() &&
      typeof entry.fileName === 'string' && Number.isFinite(Date.parse(entry.importedAt)) &&
      typeof entry.dataset?.source === 'string' && Array.isArray(entry.dataset.events) &&
      entry.dataset.events.every(event => event && typeof event.id === 'string' &&
        typeof event.source === 'string' && typeof event.rawType === 'string' &&
        typeof event.amountType === 'string' && Number.isFinite(event.amount) &&
        (event.amountClass === 'OPERATING' || event.amountClass === 'SETTLEMENT') &&
        [event.date, event.orderId, event.sku].every(value => value === null || typeof value === 'string')) &&
      (entry.dataset.orders === undefined || (Array.isArray(entry.dataset.orders) &&
        entry.dataset.orders.every(order => order && typeof order.orderId === 'string' && typeof order.purchaseDate === 'string'))) &&
      quality && Number.isFinite(quality.sourceRowCount) && Number.isFinite(quality.unclassifiedEventCount) &&
      Array.isArray(quality.unknownTransactionTypes) && quality.missingKeys && quality.reconciliation &&
      profile && Number.isFinite(profile.orderCount) &&
      [profile.fromDate, profile.toDate].every(value => value === null || typeof value === 'string')
  })) throw new Error('The backup contains an invalid report.')
  if (new Set(item.imports.map(entry => entry.id)).size !== item.imports.length) throw new Error('The backup contains duplicate reports.')
  if (!item.costs.every(cost => cost && typeof cost.sku === 'string' && Number.isFinite(cost.unitCost) && typeof cost.updatedAt === 'string')) throw new Error('The backup contains an invalid product cost.')
  if (!item.classificationRules.every(rule => rule && typeof rule.id === 'string' && typeof rule.rawType === 'string' &&
    typeof rule.source === 'string' && ['SALE','REFUND','FEE','REIMBURSEMENT','TAX','SETTLEMENT','OTHER','UNKNOWN'].includes(rule.event) &&
    ['OPERATING','SETTLEMENT'].includes(rule.amountClass))) throw new Error('The backup contains an invalid classification rule.')
  return item as BackupBundle
}
