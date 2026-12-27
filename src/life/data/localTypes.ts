export interface DeviceFlags {
  name: 'flags'
  legacyIdsMigrated?: boolean
  v5KeysMigrated?: boolean
  lastIntegrityAt?: string
  lastBackupAt?: string
}

export interface BalanceCacheRow {
  accountId: string
  balance: number
  updatedAt: string
}

export interface CaptureTiming {
  name: string
  medianMs?: number
  samples: number[]
}
