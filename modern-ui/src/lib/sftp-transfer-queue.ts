export type TransferDirection = 'upload' | 'download' | 'copy'
export type TransferStatus = 'queued' | 'running' | 'paused' | 'done' | 'error'
export type ConflictPolicy = 'ask' | 'overwrite' | 'skip' | 'keep-both' | 'newer-only'

export interface TransferQueueItem {
  id: string
  direction: TransferDirection
  name: string
  sourcePath: string
  destPath: string
  loaded: number
  total: number
  status: TransferStatus
  startedAt?: number
  finishedAt?: number
  error?: string
  /** Optional retry callback stored outside serialized snapshots */
  retry?: () => Promise<void>
}

export function computeTransferMetrics(item: TransferQueueItem, now = Date.now()): {
  percent: number
  bytesPerSec: number
  etaSec: number | null
} {
  const total = Math.max(0, item.total)
  const loaded = Math.min(total || item.loaded, Math.max(0, item.loaded))
  const percent = item.status === 'done' ? 100 : total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0
  const elapsedSec = item.startedAt ? Math.max(0.25, ((item.finishedAt ?? now) - item.startedAt) / 1000) : 0
  const bytesPerSec = elapsedSec > 0 ? Math.round(loaded / elapsedSec) : 0
  const remaining = Math.max(0, total - loaded)
  const etaSec =
    item.status === 'running' && bytesPerSec > 0 && remaining > 0
      ? Math.ceil(remaining / bytesPerSec)
      : null
  return { percent, bytesPerSec, etaSec }
}

export function formatSpeed(bytesPerSec: number): string {
  if (bytesPerSec <= 0) return '—'
  if (bytesPerSec < 1024) return `${bytesPerSec} B/s`
  if (bytesPerSec < 1024 * 1024) return `${(bytesPerSec / 1024).toFixed(1)} KB/s`
  return `${(bytesPerSec / (1024 * 1024)).toFixed(2)} MB/s`
}

export function resolveConflictPath(destPath: string, policy: ConflictPolicy): string | null {
  if (policy === 'skip') return null
  if (policy === 'keep-both') {
    const slash = destPath.lastIndexOf('/')
    const dir = slash >= 0 ? destPath.slice(0, slash + 1) : ''
    const file = slash >= 0 ? destPath.slice(slash + 1) : destPath
    const dot = file.lastIndexOf('.')
    const stamp = new Date().toISOString().slice(11, 19).replace(/:/g, '')
    return dot > 0
      ? `${dir}${file.slice(0, dot)}_${stamp}${file.slice(dot)}`
      : `${dir}${file}_${stamp}`
  }
  return destPath
}
