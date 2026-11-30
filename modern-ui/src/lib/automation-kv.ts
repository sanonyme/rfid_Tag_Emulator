import type { KvStoreOp } from './automation-types'

export const KV_STORAGE_KEY = 'automation-kv-store'

type KvStoreData = Record<string, Record<string, string>>

export function loadKvStore(): KvStoreData {
  try {
    const raw = localStorage.getItem(KV_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    return parsed as KvStoreData
  } catch {
    return {}
  }
}

export function saveKvStore(data: KvStoreData): void {
  try {
    localStorage.setItem(KV_STORAGE_KEY, JSON.stringify(data))
  } catch {
    // Best-effort storage
  }
}

export function runKvOp(opts: {
  op: KvStoreOp
  namespace?: string
  key?: string
  value?: string
}): { value: string; count?: number } {
  const ns = (opts.namespace || 'default').trim() || 'default'
  const key = (opts.key || '').trim()
  const store = loadKvStore()
  const bucket = store[ns] ? { ...store[ns] } : {}

  switch (opts.op) {
    case 'get': {
      if (!key) throw new Error('KV Store (get): key is required')
      return { value: bucket[key] ?? '' }
    }
    case 'set': {
      if (!key) throw new Error('KV Store (set): key is required')
      const val = opts.value ?? ''
      bucket[key] = val
      store[ns] = bucket
      saveKvStore(store)
      return { value: val }
    }
    case 'delete': {
      if (!key) throw new Error('KV Store (delete): key is required')
      const existed = Object.prototype.hasOwnProperty.call(bucket, key)
      delete bucket[key]
      store[ns] = bucket
      saveKvStore(store)
      return { value: existed ? 'true' : 'false' }
    }
    case 'incr': {
      if (!key) throw new Error('KV Store (incr): key is required')
      const delta = opts.value !== undefined && opts.value !== '' ? Number(opts.value) : 1
      const cur = Number(bucket[key] ?? '0')
      const next = (Number.isFinite(cur) ? cur : 0) + (Number.isFinite(delta) ? delta : 1)
      bucket[key] = String(next)
      store[ns] = bucket
      saveKvStore(store)
      return { value: String(next) }
    }
    case 'append': {
      if (!key) throw new Error('KV Store (append): key is required')
      const next = (bucket[key] ?? '') + (opts.value ?? '')
      bucket[key] = next
      store[ns] = bucket
      saveKvStore(store)
      return { value: next }
    }
    case 'listKeys': {
      const keys = Object.keys(bucket)
      return { value: JSON.stringify(keys), count: keys.length }
    }
    case 'clearNamespace': {
      const count = Object.keys(bucket).length
      delete store[ns]
      saveKvStore(store)
      return { value: String(count), count }
    }
  }
}

