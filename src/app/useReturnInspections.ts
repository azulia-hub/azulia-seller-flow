import { useEffect, useState } from 'react'
import { inventoryStorage } from '../adapters/amazon-inventory/storage'
import { stableRecoveryKey, type ReturnInspectionRecord } from '../core/return-recovery'

const empty: Record<string, ReturnInspectionRecord> = {}

export function useReturnInspections(account: string) {
  const key = `recovery-inspections:${account}`
  const [saved, setSaved] = useState<{ key: string; records: Record<string, ReturnInspectionRecord> }>()
  const [error, setError] = useState<{ key: string; message: string }>()
  useEffect(() => {
    let active = true
    void inventoryStorage.get<Record<string, ReturnInspectionRecord>>(key).then(
      entry => { if (active) setSaved({ key, records: entry.value ?? empty }) },
      () => { if (active) setError({ key, message: 'Saved return inspections could not be opened.' }) },
    )
    return () => { active = false }
  }, [key])

  async function save(record: ReturnInspectionRecord) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const entry = await inventoryStorage.get<Record<string, ReturnInspectionRecord>>(key)
        const records = { ...entry.value, [stableRecoveryKey(record.identity)]: record }
        await inventoryStorage.put(key, records, entry.version)
        setSaved({ key, records })
        setError(undefined)
        return true
      } catch (cause) {
        if ((cause as { status?: number }).status !== 409 || attempt === 2) break
      }
    }
    setError({ key, message: 'Could not save the inspection. Try again.' })
    return false
  }

  return { records: saved?.key === key ? saved.records : empty, error: error?.key === key ? error.message : undefined, save }
}
