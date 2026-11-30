import { describe, it, expect, beforeEach } from 'vitest'
import {
  diffVars,
  extractReferencedVars,
  loadNodeStats,
  MAX_NODE_STATS_SAMPLES,
  NODE_STATS_STORAGE_KEY,
  pickInputVars,
  recordNodeStatDuration,
  resolveReplayEdgeId,
  saveNodeStats,
  truncatePathForStorage,
  truncateValues,
  type NodeStats,
} from '../automation-run-insights'
import { DebugController } from '../automation-debugger'
import type { AutomationStep } from '../automation-types'

function makeStep(params: Partial<AutomationStep['params']>): AutomationStep {
  return {
    id: 'step-1',
    type: 'HTTP_REQUEST',
    name: 'Test Step',
    params,
  }
}

describe('automation-run-insights', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('extractReferencedVars scans nested params and deduplicates', () => {
    const step = makeStep({
      httpUrl: 'http://{{host}}:{{alePort}}/items/{{itemId}}',
      httpBody: '{"host":"{{host}}","token":"{{secret.API_KEY}}"}',
      edgeParams: { a: '{{env.BASE}}', b: '{{itemId}}' },
      switchCases: [{ value: '{{caseVal}}', label: 'A' }],
    })
    const refs = extractReferencedVars(step)
    expect(refs).toEqual(['host', 'alePort', 'itemId', 'secret.API_KEY', 'env.BASE', 'caseVal'])
  })

  it('pickInputVars selects only existing referenced variables', () => {
    const step = makeStep({ httpUrl: 'http://{{host}}/{{missing}}' })
    expect(pickInputVars(step, { host: '10.0.0.1', other: 'x' })).toEqual({ host: '10.0.0.1' })
  })

  it('diffVars returns added and modified keys only', () => {
    const before = { a: '1', b: '2', c: '3' }
    const after = { a: '1', b: 'changed', d: 'new' }
    expect(diffVars(before, after)).toEqual({ b: 'changed', d: 'new' })
  })

  it('truncateValues caps string length with ellipsis', () => {
    expect(truncateValues({ short: 'abc', long: 'abcdefghij' }, 5)).toEqual({
      short: 'abc',
      long: 'abcde…',
    })
  })

  it('recordNodeStatDuration caps samples per node and persists cleanly', () => {
    let stats: NodeStats = {}
    for (let i = 0; i < MAX_NODE_STATS_SAMPLES + 5; i++) {
      stats = recordNodeStatDuration(stats, 'n1', i + 1.234)
    }
    expect(stats['n1']).toHaveLength(MAX_NODE_STATS_SAMPLES)
    expect(stats['n1']![0]).toBe(6.23)
    saveNodeStats(stats)
    expect(localStorage.getItem(NODE_STATS_STORAGE_KEY)).toBeTruthy()
    expect(loadNodeStats()).toEqual(stats)
  })

  it('resolveReplayEdgeId and truncatePathForStorage work cleanly', () => {
    const edgeId = resolveReplayEdgeId(
      [
        { id: 'e1', from: 'a', to: 'b' },
        { id: 'e2', from: 'b', to: 'c' },
      ],
      'b',
      'c',
    )
    expect(edgeId).toBe('e2')
    expect(resolveReplayEdgeId([], 'a', 'b')).toBeUndefined()

    const truncated = truncatePathForStorage(
      [
        {
          stepId: 's1',
          seqId: 'q1',
          input: { x: 'a'.repeat(600) },
          output: { y: 'b'.repeat(600) },
          startOffsetMs: 10,
          durationMs: 25,
          state: 'success',
        },
      ],
      500,
    )
    expect(truncated[0]!.input.x).toHaveLength(501)
    expect(truncated[0]!.output.y).toHaveLength(501)
  })
})

describe('DebugController', () => {
  it('passes immediately in run mode when node has no breakpoint', async () => {
    const dbg = new DebugController()
    const ctrl = new AbortController()
    await dbg.gate(makeStep({ breakpoint: false }), ctrl.signal)
    expect(dbg.paused).toBeNull()
  })

  it('pauses on breakpoint and resumes with continueRun()', async () => {
    const dbg = new DebugController()
    const ctrl = new AbortController()
    let pausedNotified = false
    const p = dbg.gate(makeStep({ breakpoint: true }), ctrl.signal, () => {
      pausedNotified = true
    })
    expect(pausedNotified).toBe(true)
    expect(dbg.paused).toEqual({ stepId: 'step-1', stepName: 'Test Step' })
    dbg.continueRun()
    await p
    expect(dbg.paused).toBeNull()
    expect(dbg.mode).toBe('run')
  })

  it('pauses every node in step mode and advances one step with stepOnce()', async () => {
    const dbg = new DebugController()
    dbg.reset('step')
    const ctrl = new AbortController()

    const p1 = dbg.gate(makeStep({ breakpoint: false }), ctrl.signal)
    expect(dbg.paused?.stepId).toBe('step-1')
    dbg.stepOnce()
    await p1
    expect(dbg.mode).toBe('step')

    const p2 = dbg.gate({ id: 'step-2', type: 'DELAY', name: 'Wait', params: {} }, ctrl.signal)
    expect(dbg.paused?.stepId).toBe('step-2')
    dbg.continueRun()
    await p2
    expect(dbg.mode).toBe('run')
  })

  it('rejects with Aborted when signal aborts while paused', async () => {
    const dbg = new DebugController()
    const ctrl = new AbortController()
    const p = dbg.gate(makeStep({ breakpoint: true }), ctrl.signal)
    expect(dbg.paused).not.toBeNull()
    ctrl.abort()
    await expect(p).rejects.toThrow('Aborted')
    expect(dbg.paused).toBeNull()
  })
})
