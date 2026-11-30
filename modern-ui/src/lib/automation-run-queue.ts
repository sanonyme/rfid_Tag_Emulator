import type { TriggerOverlapPolicy } from './automation-types'

export interface QueuedRunRequest {
  id: string
  sequenceIds: string[]
  initialVars?: Record<string, string>
  label: string
  isErrorHandler?: boolean
  enqueuedAt: number
}

export interface ErrorWorkflowConfig {
  enabled: boolean
  sequenceId: string
}

export const ERROR_WORKFLOW_STORAGE_KEY = 'automation-error-workflow'
export const MAX_QUEUED_RUNS_STORAGE_KEY = 'automation-max-queued-runs'
export const DEFAULT_MAX_QUEUED_RUNS = 10

export function loadErrorWorkflowConfig(): ErrorWorkflowConfig {
  try {
    const raw = localStorage.getItem(ERROR_WORKFLOW_STORAGE_KEY)
    if (!raw) return { enabled: false, sequenceId: '' }
    const parsed = JSON.parse(raw)
    return {
      enabled: Boolean(parsed?.enabled),
      sequenceId: typeof parsed?.sequenceId === 'string' ? parsed.sequenceId : '',
    }
  } catch {
    return { enabled: false, sequenceId: '' }
  }
}

export function saveErrorWorkflowConfig(cfg: ErrorWorkflowConfig): void {
  try {
    localStorage.setItem(ERROR_WORKFLOW_STORAGE_KEY, JSON.stringify(cfg))
  } catch {
    // Best-effort storage
  }
}

export function clampMaxQueuedRuns(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_MAX_QUEUED_RUNS
  return Math.min(50, Math.max(1, Math.floor(value)))
}

export function loadMaxQueuedRuns(): number {
  try {
    const raw = localStorage.getItem(MAX_QUEUED_RUNS_STORAGE_KEY)
    if (!raw) return DEFAULT_MAX_QUEUED_RUNS
    return clampMaxQueuedRuns(Number(raw))
  } catch {
    return DEFAULT_MAX_QUEUED_RUNS
  }
}

export function saveMaxQueuedRuns(max: number): void {
  try {
    localStorage.setItem(MAX_QUEUED_RUNS_STORAGE_KEY, String(clampMaxQueuedRuns(max)))
  } catch {
    // Best-effort storage
  }
}

export function decideTriggerDispatch(opts: {
  policy?: TriggerOverlapPolicy
  isCurrentlyRunning: boolean
  queue: QueuedRunRequest[]
  maxQueue: number
  request: QueuedRunRequest
}): {
  action: 'run_now' | 'replace' | 'skip' | 'enqueue'
  nextQueue: QueuedRunRequest[]
  droppedOldest?: QueuedRunRequest
} {
  if (!opts.isCurrentlyRunning) {
    return { action: 'run_now', nextQueue: opts.queue }
  }
  const effectivePolicy: TriggerOverlapPolicy = opts.policy ?? 'replace'
  if (effectivePolicy === 'replace') {
    return { action: 'replace', nextQueue: opts.queue }
  }
  if (effectivePolicy === 'skip') {
    return { action: 'skip', nextQueue: opts.queue }
  }
  const cap = clampMaxQueuedRuns(opts.maxQueue)
  if (opts.queue.length >= cap) {
    const droppedOldest = opts.queue[0]
    return {
      action: 'enqueue',
      nextQueue: [...opts.queue.slice(1), opts.request],
      droppedOldest,
    }
  }
  return {
    action: 'enqueue',
    nextQueue: [...opts.queue, opts.request],
  }
}

