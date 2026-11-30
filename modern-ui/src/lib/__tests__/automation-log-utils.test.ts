import { describe, it, expect } from 'vitest'
import {
  classifyLogLine,
  isErrorLogLine,
  countErrorLogLines,
  stripErrorLogLines,
  countFailedNodes,
  clearErrorTelemetry,
  clearErrorNodeIo,
} from '../automation-log-utils'
import type { NodeRunTelemetry } from '../automation-layout'
import type { NodeIoRecord } from '../automation-run-insights'

describe('automation-log-utils', () => {
  it('classifies error, warning, success, step, and normal log lines consistently', () => {
    expect(classifyLogLine('[10:00] ✖ Failed to connect')).toBe('error')
    expect(classifyLogLine('[10:00] Error: timeout exceeded')).toBe('error')
    expect(classifyLogLine('[10:00] ⚠ Retrying step 2/3')).toBe('warn')
    expect(classifyLogLine('[10:00] ✓ Completed successfully')).toBe('success')
    expect(classifyLogLine('[10:00] ▶ Running HTTP Request')).toBe('step')
    expect(classifyLogLine('[10:00] Regular message')).toBe('normal')
  })

  it('counts and strips error/warning lines while preserving normal and step logs', () => {
    const logs = [
      '[10:00] ▶ Step 1',
      '[10:01] ⚠ Retry 1',
      '[10:02] ✖ Error: connection refused',
      '[10:03] ✓ Done',
      '[10:04] Normal info',
    ]
    expect(isErrorLogLine(logs[1]!)).toBe(true)
    expect(isErrorLogLine(logs[2]!)).toBe(true)
    expect(countErrorLogLines(logs)).toBe(1)
    expect(stripErrorLogLines(logs)).toEqual([
      '[10:00] ▶ Step 1',
      '[10:03] ✓ Done',
      '[10:04] Normal info',
    ])
  })

  it('clears only failed nodes from telemetry & node I/O while keeping successful nodes', () => {
    const telemetry: Record<string, NodeRunTelemetry> = {
      okNode: { state: 'success', durationMs: 42, runCount: 1, updatedAt: 1000 },
      warnNode: { state: 'success', durationMs: 20, runCount: 2, lastError: 'old err', updatedAt: 1001 },
      badNode: { state: 'error', durationMs: 10, runCount: 1, lastError: 'boom', updatedAt: 1002 },
    }
    expect(countFailedNodes(telemetry)).toBe(1)
    const cleanedTel = clearErrorTelemetry(telemetry)
    expect(Object.keys(cleanedTel)).toEqual(['okNode', 'warnNode'])
    expect(cleanedTel.warnNode?.lastError).toBeUndefined()

    const nodeIo: Record<string, NodeIoRecord> = {
      okNode: { stepId: 'okNode', seqId: 's1', input: {}, output: { a: '1' }, startOffsetMs: 0, durationMs: 42, state: 'success' },
      badNode: { stepId: 'badNode', seqId: 's1', input: {}, output: {}, startOffsetMs: 42, durationMs: 10, state: 'error', error: 'boom' },
    }
    const cleanedIo = clearErrorNodeIo(nodeIo)
    expect(Object.keys(cleanedIo)).toEqual(['okNode'])
  })
})
