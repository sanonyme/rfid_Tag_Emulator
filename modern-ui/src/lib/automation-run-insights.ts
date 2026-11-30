import type { NodeRunState } from './automation-layout'
import type { AutomationEdge, AutomationStep } from './automation-types'

export interface NodeIoRecord {
  stepId: string
  seqId: string
  stepName?: string
  input: Record<string, string>
  output: Record<string, string>
  startOffsetMs: number
  durationMs: number
  state: NodeRunState
  error?: string
}

export type NodeStats = Record<string, number[]>

export const NODE_STATS_STORAGE_KEY = 'automation-node-stats'
export const MAX_NODE_STATS_SAMPLES = 20
export const MAX_NODE_STATS_NODES = 500
export const MAX_RUN_PATH_ENTRIES = 500

const TEMPLATE_VAR_RE = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g

function scanStrings(value: unknown, out: Set<string>): void {
  if (typeof value === 'string') {
    TEMPLATE_VAR_RE.lastIndex = 0
    let match: RegExpExecArray | null
    while ((match = TEMPLATE_VAR_RE.exec(value)) !== null) {
      if (match[1]) out.add(match[1])
    }
    return
  }
  if (Array.isArray(value)) {
    for (const item of value) scanStrings(item, out)
    return
  }
  if (value && typeof value === 'object') {
    for (const val of Object.values(value as Record<string, unknown>)) {
      scanStrings(val, out)
    }
  }
}

/**
 * Extract unique `{{varName}}` references from all params of a step.
 */
export function extractReferencedVars(step: AutomationStep): string[] {
  const found = new Set<string>()
  scanStrings(step.params, found)
  return Array.from(found)
}

/**
 * Pick referenced variable values from a variable snapshot.
 */
export function pickInputVars(
  step: AutomationStep,
  vars: Record<string, string>,
): Record<string, string> {
  const names = extractReferencedVars(step)
  const result: Record<string, string> = {}
  for (const name of names) {
    if (Object.prototype.hasOwnProperty.call(vars, name)) {
      result[name] = vars[name]!
    }
  }
  return result
}

/**
 * Compute variables that were added or changed between `before` and `after`.
 */
export function diffVars(
  before: Record<string, string>,
  after: Record<string, string>,
): Record<string, string> {
  const diff: Record<string, string> = {}
  for (const [k, v] of Object.entries(after)) {
    if (!Object.prototype.hasOwnProperty.call(before, k) || before[k] !== v) {
      diff[k] = v
    }
  }
  return diff
}

/**
 * Truncate string values in a record to at most `max` characters.
 */
export function truncateValues(
  rec: Record<string, string>,
  max: number,
): Record<string, string> {
  const limit = Math.max(0, Math.floor(max))
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(rec)) {
    const str = String(v ?? '')
    out[k] = str.length > limit ? `${str.slice(0, limit)}…` : str
  }
  return out
}

export function recordNodeStatDuration(
  stats: NodeStats,
  stepId: string,
  durationMs: number,
): NodeStats {
  if (!Number.isFinite(durationMs) || durationMs < 0) return stats
  const rounded = Math.round(durationMs * 100) / 100
  const existing = stats[stepId] ?? []
  const nextList = [...existing, rounded].slice(-MAX_NODE_STATS_SAMPLES)
  const next: NodeStats = { ...stats, [stepId]: nextList }
  const keys = Object.keys(next)
  if (keys.length > MAX_NODE_STATS_NODES) {
    const trimmed: NodeStats = {}
    for (const k of keys.slice(keys.length - MAX_NODE_STATS_NODES)) {
      trimmed[k] = next[k]!
    }
    return trimmed
  }
  return next
}

export function loadNodeStats(): NodeStats {
  try {
    const raw = localStorage.getItem(NODE_STATS_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const clean: NodeStats = {}
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (!Array.isArray(v)) continue
      const nums = v.filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0)
      if (nums.length > 0) clean[k] = nums.slice(-MAX_NODE_STATS_SAMPLES)
    }
    return clean
  } catch {
    return {}
  }
}

export function truncatePathForStorage(
  path: NodeIoRecord[],
  maxValLen = 500,
): NodeIoRecord[] {
  return path.slice(0, MAX_RUN_PATH_ENTRIES).map((entry) => ({
    ...entry,
    input: truncateValues(entry.input, maxValLen),
    output: truncateValues(entry.output, maxValLen),
    ...(entry.error ? { error: entry.error.slice(0, maxValLen) } : {}),
  }))
}

export function resolveReplayEdgeId(
  edges: AutomationEdge[],
  fromStepId: string,
  toStepId: string,
): string | undefined {
  return edges.find((e) => e.from === fromStepId && e.to === toStepId)?.id
}

export function saveNodeStats(stats: NodeStats): void {
  try {
    const keys = Object.keys(stats)
    const bounded =
      keys.length > MAX_NODE_STATS_NODES
        ? Object.fromEntries(keys.slice(keys.length - MAX_NODE_STATS_NODES).map((k) => [k, stats[k]]))
        : stats
    localStorage.setItem(NODE_STATS_STORAGE_KEY, JSON.stringify(bounded))
  } catch {
    // Best-effort persistence when storage is full or unavailable.
  }
}
