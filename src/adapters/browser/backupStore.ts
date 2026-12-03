import { buildBackupBundle } from '../../core/backup/backupBundle'
import type { ProductCost } from '../../core/costs/types'
import type { StoredImport } from '../../core/imports/importHistory'
import type { ClassificationRule } from '../../core/classification/types'

export function downloadBackup(input: { imports: readonly StoredImport[]; costs: readonly ProductCost[]; classificationRules: readonly ClassificationRule[] }) {
  const bundle = buildBackupBundle(input)
  const blob = new Blob([JSON.stringify(bundle)], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `azulia-seller-flow-backup-${bundle.exportedAt.slice(0, 10)}.json`
  link.click()
  URL.revokeObjectURL(url)
}
