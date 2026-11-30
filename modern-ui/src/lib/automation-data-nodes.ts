import type { ActionType, AutomationStep } from './automation-types'
import { findCredentialById } from './automation-credentials'

function getPathValue(obj: unknown, fieldPath?: string): unknown {
  if (!fieldPath || !fieldPath.trim()) return obj
  const parts = fieldPath.trim().split('.')
  let cur: unknown = obj
  for (const part of parts) {
    if (cur === null || cur === undefined || typeof cur !== 'object') return undefined
    cur = (cur as Record<string, unknown>)[part]
  }
  return cur
}

export function parseJsonInput(raw: string): unknown {
  const trimmed = (raw ?? '').trim()
  if (!trimmed) return []
  try {
    return JSON.parse(trimmed)
  } catch {
    // Allow newline-separated or comma-separated plain lists as fallback
    if (trimmed.includes('\n')) {
      return trimmed.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
    }
    if (trimmed.includes(',')) {
      return trimmed.split(',').map((s) => s.trim()).filter(Boolean)
    }
    return trimmed
  }
}

function asArray(val: unknown): unknown[] {
  if (Array.isArray(val)) return val
  if (val === null || val === undefined || val === '') return []
  return [val]
}

export function runDataSplitNode(params: {
  input: string
  field?: string
  limit?: number
}): { items: unknown[]; count: number } {
  const parsed = parseJsonInput(params.input)
  let extracted: unknown = parsed
  if (params.field?.trim()) {
    if (Array.isArray(parsed)) {
      extracted = parsed.flatMap((row) => {
        const v = getPathValue(row, params.field)
        return Array.isArray(v) ? v : v !== undefined ? [v] : []
      })
    } else {
      extracted = getPathValue(parsed, params.field)
    }
  }
  let items = asArray(extracted)
  if (params.limit && params.limit > 0) {
    items = items.slice(0, params.limit)
  }
  return { items, count: items.length }
}

export function runDataFilterNode(params: {
  input: string
  field?: string
  operator?:
    | 'eq'
    | 'neq'
    | 'contains'
    | 'notContains'
    | 'gt'
    | 'gte'
    | 'lt'
    | 'lte'
    | 'regex'
    | 'truthy'
    | 'empty'
  value?: string
}): { items: unknown[]; matched: number; removed: number } {
  const arr = asArray(parseJsonInput(params.input))
  const op = params.operator ?? 'eq'
  const expected = params.value ?? ''
  const expectedNum = Number(expected)
  const items = arr.filter((entry) => {
    const val = getPathValue(entry, params.field)
    const str = val === null || val === undefined ? '' : String(val)
    switch (op) {
      case 'eq':
        return str === expected
      case 'neq':
        return str !== expected
      case 'contains':
        return str.toLowerCase().includes(expected.toLowerCase())
      case 'notContains':
        return !str.toLowerCase().includes(expected.toLowerCase())
      case 'gt':
        return !Number.isNaN(Number(val)) && !Number.isNaN(expectedNum) && Number(val) > expectedNum
      case 'gte':
        return !Number.isNaN(Number(val)) && !Number.isNaN(expectedNum) && Number(val) >= expectedNum
      case 'lt':
        return !Number.isNaN(Number(val)) && !Number.isNaN(expectedNum) && Number(val) < expectedNum
      case 'lte':
        return !Number.isNaN(Number(val)) && !Number.isNaN(expectedNum) && Number(val) <= expectedNum
      case 'regex':
        try {
          return new RegExp(expected, 'i').test(str)
        } catch {
          return false
        }
      case 'truthy':
        return Boolean(val) && str.toLowerCase() !== 'false' && str !== '0'
      case 'empty':
        return val === null || val === undefined || str.trim() === ''
      default:
        return true
    }
  })
  return { items, matched: items.length, removed: arr.length - items.length }
}

export function runDataSortNode(params: {
  input: string
  field?: string
  dir?: 'asc' | 'desc'
  numeric?: boolean
}): { items: unknown[]; count: number } {
  const arr = [...asArray(parseJsonInput(params.input))]
  const mul = params.dir === 'desc' ? -1 : 1
  arr.sort((a, b) => {
    const va = getPathValue(a, params.field)
    const vb = getPathValue(b, params.field)
    if (params.numeric) {
      const na = Number(va ?? 0)
      const nb = Number(vb ?? 0)
      return (na - nb) * mul
    }
    return String(va ?? '').localeCompare(String(vb ?? ''), undefined, { numeric: true }) * mul
  })
  return { items: arr, count: arr.length }
}

export function runDataAggregateNode(params: {
  input: string
  field?: string
  op?: 'count' | 'sum' | 'avg' | 'min' | 'max' | 'groupCount' | 'unique' | 'join'
  groupBy?: string
  delimiter?: string
}): { result: unknown } {
  const arr = asArray(parseJsonInput(params.input))
  const op = params.op ?? 'count'

  if (op === 'groupCount' || params.groupBy?.trim()) {
    const keyField = params.groupBy?.trim() || params.field?.trim() || ''
    const groups: Record<string, unknown[]> = {}
    for (const row of arr) {
      const k = String(getPathValue(row, keyField) ?? '(none)')
      if (!groups[k]) groups[k] = []
      groups[k].push(row)
    }
    if (op === 'groupCount' || op === 'count') {
      const counts: Record<string, number> = {}
      for (const [k, list] of Object.entries(groups)) counts[k] = list.length
      return { result: counts }
    }
    const grouped: Record<string, number> = {}
    for (const [k, list] of Object.entries(groups)) {
      const nums = list.map((x) => Number(getPathValue(x, params.field))).filter((n) => !Number.isNaN(n))
      if (op === 'sum') grouped[k] = nums.reduce((a, b) => a + b, 0)
      else if (op === 'avg') grouped[k] = nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0
      else if (op === 'min') grouped[k] = nums.length ? Math.min(...nums) : 0
      else if (op === 'max') grouped[k] = nums.length ? Math.max(...nums) : 0
    }
    return { result: grouped }
  }

  if (op === 'count') return { result: arr.length }
  const values = arr.map((row) => getPathValue(row, params.field))
  if (op === 'unique') {
    const seen = new Set<string>()
    const out: unknown[] = []
    for (const v of values) {
      const key = typeof v === 'object' ? JSON.stringify(v) : String(v)
      if (!seen.has(key)) {
        seen.add(key)
        out.push(v)
      }
    }
    return { result: out }
  }
  if (op === 'join') {
    return { result: values.map((v) => String(v ?? '')).join(params.delimiter ?? ', ') }
  }
  const nums = values.map((v) => Number(v)).filter((n) => !Number.isNaN(n))
  if (nums.length === 0) return { result: 0 }
  if (op === 'sum') return { result: nums.reduce((a, b) => a + b, 0) }
  if (op === 'avg') return { result: nums.reduce((a, b) => a + b, 0) / nums.length }
  if (op === 'min') return { result: Math.min(...nums) }
  if (op === 'max') return { result: Math.max(...nums) }
  return { result: arr.length }
}

export function runDataDeduplicateNode(params: {
  input: string
  field?: string
}): { items: unknown[]; kept: number; removed: number } {
  const arr = asArray(parseJsonInput(params.input))
  const seen = new Set<string>()
  const out: unknown[] = []
  for (const row of arr) {
    const keyVal = params.field?.trim() ? getPathValue(row, params.field) : row
    const key = typeof keyVal === 'object' ? JSON.stringify(keyVal) : String(keyVal)
    if (!seen.has(key)) {
      seen.add(key)
      out.push(row)
    }
  }
  return { items: out, kept: out.length, removed: arr.length - out.length }
}

export function runDataMergeNode(params: {
  inputA: string
  inputB: string
  mode?: 'append' | 'zip' | 'joinByKey' | 'shallowObject'
  joinKey?: string
}): { result: unknown; count: number } {
  const a = parseJsonInput(params.inputA)
  const b = parseJsonInput(params.inputB)
  const mode = params.mode ?? 'append'

  if (mode === 'shallowObject') {
    const objA = a && typeof a === 'object' && !Array.isArray(a) ? (a as Record<string, unknown>) : {}
    const objB = b && typeof b === 'object' && !Array.isArray(b) ? (b as Record<string, unknown>) : {}
    const merged = { ...objA, ...objB }
    return { result: merged, count: Object.keys(merged).length }
  }

  const arrA = asArray(a)
  const arrB = asArray(b)

  if (mode === 'append') {
    const res = [...arrA, ...arrB]
    return { result: res, count: res.length }
  }

  if (mode === 'zip') {
    const len = Math.max(arrA.length, arrB.length)
    const res: unknown[] = []
    for (let i = 0; i < len; i++) {
      const ia = arrA[i]
      const ib = arrB[i]
      if (ia && typeof ia === 'object' && !Array.isArray(ia) && ib && typeof ib === 'object' && !Array.isArray(ib)) {
        res.push({ ...(ia as Record<string, unknown>), ...(ib as Record<string, unknown>) })
      } else {
        res.push({ a: ia, b: ib })
      }
    }
    return { result: res, count: res.length }
  }

  // joinByKey
  const key = params.joinKey?.trim() || 'id'
  const bMap = new Map<string, Record<string, unknown>>()
  for (const row of arrB) {
    if (row && typeof row === 'object' && !Array.isArray(row)) {
      const k = String(getPathValue(row, key) ?? '')
      if (k) bMap.set(k, row as Record<string, unknown>)
    }
  }
  const res = arrA.map((row) => {
    if (row && typeof row === 'object' && !Array.isArray(row)) {
      const k = String(getPathValue(row, key) ?? '')
      const match = bMap.get(k)
      return match ? { ...(row as Record<string, unknown>), ...match } : row
    }
    return row
  })
  return { result: res, count: res.length }
}

/**
 * Resolves a node's selected `credentialId` from the Central Credentials Store
 * (including live-synced DB Tab and Files Tab saved profiles) and fills any empty
 * connection parameters on the step before execution.
 */
export function resolveCredentialParams(
  type: ActionType,
  params: AutomationStep['params'],
): AutomationStep['params'] {
  if (!params.credentialId) return params
  const cred = findCredentialById(params.credentialId)
  if (!cred) return params
  const d = cred.data
  const next = { ...params }

  if (type === 'SFTP_TRANSFER') {
    next.sftpHost = next.sftpHost || d.host || ''
    next.sftpPort = next.sftpPort || parseInt(d.port || '22', 10) || 22
    next.sftpUser = next.sftpUser || d.username || ''
    next.sftpPass = next.sftpPass || d.password || ''
    next.sftpPrivateKeyPath = next.sftpPrivateKeyPath || d.privateKeyPath || ''
  } else if (type === 'S3_OBJECT') {
    next.s3Bucket = next.s3Bucket || d.bucket || ''
    next.s3Region = next.s3Region || d.region || 'eu-west-1'
    next.s3AccessKeyId = next.s3AccessKeyId || d.accessKeyId || ''
    next.s3SecretAccessKey = next.s3SecretAccessKey || d.secretAccessKey || ''
    next.s3SessionToken = next.s3SessionToken || d.sessionToken || ''
    next.s3Endpoint = next.s3Endpoint || d.endpoint || ''
  } else if (type === 'SSH_EXEC') {
    next.sshHost = next.sshHost || d.host || ''
    next.sshPort = next.sshPort || d.port || '22'
    next.sshUser = next.sshUser || d.username || ''
    next.sshPassword = next.sshPassword || d.password || ''
    next.sshPrivateKeyPath = next.sshPrivateKeyPath || d.privateKeyPath || ''
  } else if (type === 'DB_QUERY' || type === 'DB_EXEC') {
    if (!next.dbDatabase && d.database) next.dbDatabase = d.database
  } else if (type === 'EMAIL') {
    next.emailHost = next.emailHost || d.host || ''
    next.emailPort = next.emailPort || parseInt(d.port || '587', 10) || 587
    next.emailUser = next.emailUser || d.user || d.username || ''
    next.emailPass = next.emailPass || d.pass || d.password || ''
    if (d.from && !next.emailFrom) next.emailFrom = d.from
  } else if (type === 'AI_PROMPT') {
    if (d.provider) next.aiProvider = d.provider as typeof next.aiProvider
    if (d.apiKey) next.aiApiKey = d.apiKey
    if (d.baseUrl && !next.aiBaseUrl) next.aiBaseUrl = d.baseUrl
    if (d.model && !next.aiModel) next.aiModel = d.model
  } else if (type === 'MQTT') {
    next.mqttUrl = next.mqttUrl || d.url || ''
    next.mqttUsername = next.mqttUsername || d.username || ''
    next.mqttPassword = next.mqttPassword || d.password || ''
  } else if (type === 'REDIS') {
    next.redisUrl = next.redisUrl || d.url || ''
  } else if (type === 'KAFKA') {
    next.kafkaBrokers = next.kafkaBrokers || d.brokers || ''
    next.kafkaClientId = next.kafkaClientId || d.clientId || ''
  } else if (type === 'HTTP_REQUEST') {
    if (d.authType) next.httpAuthType = d.authType as typeof next.httpAuthType
    if (d.token) next.httpAuthToken = d.token
    if (d.username) next.httpAuthUser = d.username
    if (d.password) next.httpAuthPass = d.password
    if (d.headerName) next.httpAuthHeaderName = d.headerName
  }

  return next
}
