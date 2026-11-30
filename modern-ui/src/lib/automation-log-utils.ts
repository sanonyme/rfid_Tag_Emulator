import type { NodeRunTelemetry } from './automation-layout'
import type { NodeIoRecord } from './automation-run-insights'

export type LogLineKind = 'error' | 'warn' | 'success' | 'step' | 'normal'
export type LogFilter = 'all' | 'errors' | 'steps'
export type ExecutionInspectorTab = 'logs' | 'vars' | 'node-data' | 'runs'

/**
 * Unified log line classifier shared by both Sequence and Parallel studios.
 */
export function classifyLogLine(line: string): LogLineKind {
  if (/error|failed|✖|exception/i.test(line)) return 'error'
  if (/⚠|warn|retry|skipped|stopped|throttled/i.test(line)) return 'warn'
  if (/completed successfully|completed|succeeded|✓|success/i.test(line)) return 'success'
  if (/▶|◇|⌥|🎲|⚡|↳|↩|--- Run|--- Loop/i.test(line)) return 'step'
  return 'normal'
}

export function isErrorLogLine(line: string): boolean {
  const kind = classifyLogLine(line)
  return kind === 'error' || kind === 'warn'
}

export function countErrorLogLines(logs: string[]): number {
  let n = 0
  for (const line of logs) {
    if (classifyLogLine(line) === 'error') n++
  }
  return n
}

export function stripErrorLogLines(logs: string[]): string[] {
  return logs.filter((line) => !isErrorLogLine(line))
}

export function countFailedNodes(telemetry: Record<string, NodeRunTelemetry>): number {
  let n = 0
  for (const t of Object.values(telemetry)) {
    if (t.state === 'error') n++
  }
  return n
}

/**
 * Removes error-state telemetry entries (and clears lastError) without wiping
 * unrelated successful nodes.
 */
export function clearErrorTelemetry(
  telemetry: Record<string, NodeRunTelemetry>,
): Record<string, NodeRunTelemetry> {
  const next: Record<string, NodeRunTelemetry> = {}
  for (const [id, entry] of Object.entries(telemetry)) {
    if (entry.state === 'error') continue
    if (entry.lastError) {
      next[id] = { ...entry, lastError: undefined }
    } else {
      next[id] = entry
    }
  }
  return next
}

/**
 * Removes error-state records and error messages from node I/O snapshots.
 */
export function clearErrorNodeIo(
  nodeIo: Record<string, NodeIoRecord>,
): Record<string, NodeIoRecord> {
  const next: Record<string, NodeIoRecord> = {}
  for (const [id, rec] of Object.entries(nodeIo)) {
    if (rec.state === 'error') continue
    if (rec.error) {
      next[id] = { ...rec, error: undefined }
    } else {
      next[id] = rec
    }
  }
  return next
}
