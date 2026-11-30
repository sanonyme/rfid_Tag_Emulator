import type { NodeRunTelemetry } from './automation-layout'
import type { NodeIoRecord } from './automation-run-insights'
import type { AutomationVars } from './automation-template'

export type AutomationStudioSection = 'sequence' | 'parallel'

export type ParallelRunMode = 'once' | 'loops' | 'interval' | 'continuous'

export interface ParallelWorkflowConfig {
  mode: ParallelRunMode
  /** Number of iterations when mode === 'loops' */
  loops: number
  /** Seconds between runs when mode === 'interval' */
  intervalSec: number
  /** Minimum delay in ms between iterations in 'loops' / 'continuous' modes */
  cooldownMs: number
  /** Silence NOTIFY toasts from this workflow (still logged) */
  muteToasts: boolean
}

export type ParallelWorkflowStatus = 'idle' | 'running' | 'waiting' | 'success' | 'error' | 'stopped'

export interface ParallelWorkflowRuntime {
  seqId: string
  status: ParallelWorkflowStatus
  active: boolean
  currentStepId: string | null
  startedAt: number | null
  lastFinishedAt: number | null
  lastDurationMs: number | null
  nextRunAt: number | null
  iterations: number
  stepsRun: number
  lastError?: string
  telemetry: Record<string, NodeRunTelemetry>
  nodeIo: Record<string, NodeIoRecord>
  edgePulse: Record<string, { at: number; kind: 'ok' | 'error' }>
  vars: AutomationVars
  logs: string[]
  runPath: NodeIoRecord[]
}

export interface ParallelWorkflowSummary {
  seqId: string
  status: ParallelWorkflowStatus
  active: boolean
  startedAt: number | null
  lastFinishedAt: number | null
  lastDurationMs: number | null
  nextRunAt: number | null
  iterations: number
  stepsRun: number
  lastError?: string
  lastLogLine?: string
}

export const MIN_LOOP_YIELD_MS = 50
export const MAX_PARALLEL_WORKFLOW_LOGS = 600

export const STUDIO_SECTION_STORAGE_KEY = 'automation-studio-section'
export const PARALLEL_CONFIGS_STORAGE_KEY = 'automation-parallel-configs'

export const DEFAULT_PARALLEL_CONFIG: ParallelWorkflowConfig = {
  mode: 'once',
  loops: 5,
  intervalSec: 5,
  cooldownMs: 250,
  muteToasts: false,
}

const VALID_MODES: ReadonlySet<string> = new Set(['once', 'loops', 'interval', 'continuous'])

export function normalizeParallelConfig(
  partial?: Partial<ParallelWorkflowConfig> | null,
): ParallelWorkflowConfig {
  const mode: ParallelRunMode =
    partial?.mode && VALID_MODES.has(partial.mode) ? partial.mode : DEFAULT_PARALLEL_CONFIG.mode
  const rawLoops = Number(partial?.loops)
  const loops = Number.isFinite(rawLoops)
    ? Math.min(999_999, Math.max(1, Math.floor(rawLoops)))
    : DEFAULT_PARALLEL_CONFIG.loops
  const rawInterval = Number(partial?.intervalSec)
  const intervalSec = Number.isFinite(rawInterval)
    ? Math.min(86_400, Math.max(1, Math.floor(rawInterval)))
    : DEFAULT_PARALLEL_CONFIG.intervalSec
  const rawCooldown = Number(partial?.cooldownMs)
  const cooldownMs = Number.isFinite(rawCooldown)
    ? Math.min(60_000, Math.max(MIN_LOOP_YIELD_MS, Math.floor(rawCooldown)))
    : DEFAULT_PARALLEL_CONFIG.cooldownMs
  return {
    mode,
    loops,
    intervalSec,
    cooldownMs,
    muteToasts: Boolean(partial?.muteToasts),
  }
}

export function loadStudioSection(): AutomationStudioSection {
  try {
    const raw = localStorage.getItem(STUDIO_SECTION_STORAGE_KEY)
    return raw === 'parallel' ? 'parallel' : 'sequence'
  } catch {
    return 'sequence'
  }
}

export function saveStudioSection(section: AutomationStudioSection): void {
  try {
    localStorage.setItem(STUDIO_SECTION_STORAGE_KEY, section)
  } catch {
    /* ignore storage quota errors */
  }
}

export function loadParallelConfigs(): Record<string, ParallelWorkflowConfig> {
  try {
    const raw = localStorage.getItem(PARALLEL_CONFIGS_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const out: Record<string, ParallelWorkflowConfig> = {}
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (v && typeof v === 'object') {
        out[k] = normalizeParallelConfig(v as Partial<ParallelWorkflowConfig>)
      }
    }
    return out
  } catch {
    return {}
  }
}

export function saveParallelConfigs(configs: Record<string, ParallelWorkflowConfig>): void {
  try {
    localStorage.setItem(PARALLEL_CONFIGS_STORAGE_KEY, JSON.stringify(configs))
  } catch {
    /* ignore storage quota errors */
  }
}

export function createEmptyParallelRuntime(seqId: string): ParallelWorkflowRuntime {
  return {
    seqId,
    status: 'idle',
    active: false,
    currentStepId: null,
    startedAt: null,
    lastFinishedAt: null,
    lastDurationMs: null,
    nextRunAt: null,
    iterations: 0,
    stepsRun: 0,
    telemetry: {},
    nodeIo: {},
    edgePulse: {},
    vars: {},
    logs: [],
    runPath: [],
  }
}

export function summarizeParallelRuntime(rt: ParallelWorkflowRuntime): ParallelWorkflowSummary {
  return {
    seqId: rt.seqId,
    status: rt.status,
    active: rt.active,
    startedAt: rt.startedAt,
    lastFinishedAt: rt.lastFinishedAt,
    lastDurationMs: rt.lastDurationMs,
    nextRunAt: rt.nextRunAt,
    iterations: rt.iterations,
    stepsRun: rt.stepsRun,
    lastError: rt.lastError,
    lastLogLine: rt.logs.length > 0 ? rt.logs[rt.logs.length - 1] : undefined,
  }
}

export function formatParallelModeShort(cfg: ParallelWorkflowConfig): string {
  switch (cfg.mode) {
    case 'once':
      return 'Once'
    case 'loops':
      return `${cfg.loops}×`
    case 'interval':
      return `Every ${cfg.intervalSec}s`
    case 'continuous':
      return 'Continuous'
  }
}

export function abortableSleep(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.reject(new Error('Aborted'))
  if (ms <= 0) return Promise.resolve()
  return new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer)
      reject(new Error('Aborted'))
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

export interface ToastRateLimiterOptions {
  /** Minimum interval before the same (scopeId, key) toast can fire again */
  perKeyCooldownMs?: number
  /** Rolling window for the global burst cap */
  globalWindowMs?: number
  /** Maximum automation toasts allowed across all workflows within globalWindowMs */
  maxGlobalPerWindow?: number
}

/**
 * Prevents toast spamming when fast or looping background workflows emit
 * repeated NOTIFY or error toasts.
 */
export class ToastRateLimiter {
  private readonly perKeyCooldownMs: number
  private readonly globalWindowMs: number
  private readonly maxGlobalPerWindow: number
  private readonly lastByKey = new Map<string, number>()
  private globalTimestamps: number[] = []

  constructor(opts: ToastRateLimiterOptions = {}) {
    this.perKeyCooldownMs = opts.perKeyCooldownMs ?? 2500
    this.globalWindowMs = opts.globalWindowMs ?? 3000
    this.maxGlobalPerWindow = opts.maxGlobalPerWindow ?? 3
  }

  shouldEmit(
    scopeId: string,
    key: string,
    opts?: { muted?: boolean; now?: number },
  ): boolean {
    if (opts?.muted) return false
    const now = opts?.now ?? Date.now()
    const composite = `${scopeId}::${key}`

    const last = this.lastByKey.get(composite)
    if (last !== undefined && now - last < this.perKeyCooldownMs) {
      return false
    }

    const cutoff = now - this.globalWindowMs
    this.globalTimestamps = this.globalTimestamps.filter((ts) => ts > cutoff)
    if (this.globalTimestamps.length >= this.maxGlobalPerWindow) {
      return false
    }

    this.lastByKey.set(composite, now)
    this.globalTimestamps.push(now)

    // Keep map bounded during very long sessions
    if (this.lastByKey.size > 400) {
      for (const [k, ts] of this.lastByKey) {
        if (now - ts >= this.perKeyCooldownMs) this.lastByKey.delete(k)
      }
    }

    return true
  }

  reset(scopeId?: string): void {
    if (!scopeId) {
      this.lastByKey.clear()
      this.globalTimestamps = []
      return
    }
    const prefix = `${scopeId}::`
    for (const k of this.lastByKey.keys()) {
      if (k.startsWith(prefix)) this.lastByKey.delete(k)
    }
  }
}
