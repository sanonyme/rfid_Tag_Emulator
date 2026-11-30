import { describe, it, expect } from 'vitest'
import { decodeShareCode, encodeShareCode } from '../automation-share'
import { diffWorkflows, MAX_VERSIONS, pruneVersions, type WorkflowVersion } from '../automation-versions'
import { buildScheduleCalendarWeek, startOfWeekMonday } from '../automation-schedule-calendar'
import { aggregateRunStats } from '../automation-run-stats'
import type { AutomationSequence, AutomationTrigger } from '../automation-types'
import type { ExecutionRecord } from '../automation-executions'

function makeSeq(id: string, name: string): AutomationSequence {
  return {
    id,
    name,
    order: 0,
    steps: [
      { id: 'st1', type: 'HTTP_REQUEST', name: 'Call API', params: { httpUrl: 'https://example.com', httpAuthToken: 'tok123' } },
      { id: 'st2', type: 'SSH_EXEC', name: 'SSH', params: { sshHost: '10.0.0.2', sshPassword: 'pw!' } },
    ],
    edges: [{ id: 'e1', from: 'st1', to: 'st2', sourceHandle: 'out' }],
  }
}

describe('Phase 4: share codes', () => {
  it('round-trips sequences and strips sensitive params when requested', async () => {
    const seqs = [makeSeq('s1', 'Main')]
    const { code, strippedCount } = await encodeShareCode(seqs, { stripSensitive: true })
    expect(strippedCount).toBe(2)
    expect(code.startsWith('ZEUS-WF1:') || code.startsWith('ZEUS-WF0:')).toBe(true)

    const decoded = await decodeShareCode(code)
    expect(decoded).toHaveLength(1)
    expect(decoded[0]!.name).toBe('Main')
    expect(decoded[0]!.steps[0]!.params.httpAuthToken).toBeUndefined()
    expect(decoded[0]!.steps[1]!.params.sshPassword).toBeUndefined()
  })

  it('rejects invalid share code prefixes', async () => {
    await expect(decodeShareCode('BAD:abc')).rejects.toThrow(/Invalid share code/)
  })
})

describe('Phase 4: version diff and pruning', () => {
  it('computes sequence, step, param, and edge diffs', () => {
    const older: AutomationSequence[] = [makeSeq('s1', 'Main'), makeSeq('s2', 'OldSeq')]
    const newer: AutomationSequence[] = [
      {
        id: 's1',
        name: 'Main',
        order: 0,
        steps: [
          { id: 'st1', type: 'HTTP_REQUEST', name: 'Call API', params: { httpUrl: 'https://changed.example.com' } },
          { id: 'st3', type: 'DELAY', name: 'Wait', params: { duration: 500 } },
        ],
        edges: [],
      },
      makeSeq('s3', 'NewSeq'),
    ]

    const diff = diffWorkflows(older, newer)
    expect(diff.addedSequences).toEqual(['NewSeq'])
    expect(diff.removedSequences).toEqual(['OldSeq'])
    expect(diff.modifiedSequences).toHaveLength(1)
    expect(diff.modifiedSequences[0]!.addedSteps).toEqual(['Wait'])
    expect(diff.modifiedSequences[0]!.removedSteps).toEqual(['SSH'])
    expect(diff.modifiedSequences[0]!.changedSteps[0]!.changedParams).toContain('httpUrl')
    expect(diff.modifiedSequences[0]!.edgeDelta).toBe(-1)
  })

  it('prunes oldest auto versions first when exceeding MAX_VERSIONS', () => {
    const versions: WorkflowVersion[] = []
    for (let i = 0; i < MAX_VERSIONS + 5; i++) {
      versions.push({
        id: `v${i}`,
        at: i * 1000,
        auto: i < 10,
        label: i >= 10 ? `Manual ${i}` : undefined,
        sequences: [],
      })
    }
    const pruned = pruneVersions(versions)
    expect(pruned).toHaveLength(MAX_VERSIONS)
    // Manual versions should all remain; oldest 5 auto versions (v0..v4) dropped
    expect(pruned.some((v) => v.id === 'v0')).toBe(false)
    expect(pruned.some((v) => v.id === 'v10')).toBe(true)
  })
})

describe('Phase 4: schedule calendar & run stats', () => {
  it('generates weekly cron occurrences and classifies frequent intervals', () => {
    const weekStart = startOfWeekMonday(new Date(2026, 10, 25))
    const triggers: AutomationTrigger[] = [
      { id: 't1', name: 'Hourly', type: 'cron', enabled: true, targetSequenceId: 's1', cronExpression: '0 * * * *' },
      { id: 't2', name: 'FastPoll', type: 'interval', enabled: true, targetSequenceId: 's1', intervalSeconds: 30 },
      { id: 't3', name: 'Disabled', type: 'cron', enabled: false, targetSequenceId: 's1', cronExpression: '* * * * *' },
    ]
    const cal = buildScheduleCalendarWeek(triggers, weekStart, new Date(2026, 10, 23, 10, 0))
    expect(cal.occurrences).toHaveLength(168) // 24 * 7 hours
    expect(cal.frequentIntervals.map((t) => t.id)).toEqual(['t2'])
    expect(cal.nextTenRuns.length).toBeGreaterThan(0)
  })

  it('aggregates success rate, slowest nodes, and failing nodes', () => {
    const now = new Date(2026, 10, 29, 12, 0)
    const executions: ExecutionRecord[] = [
      {
        id: 'e1',
        startedAt: now.getTime() - 5000,
        finishedAt: now.getTime() - 4000,
        status: 'success',
        scope: 'Main',
        stepsRun: 2,
        log: [],
        logTruncated: false,
      },
      {
        id: 'e2',
        startedAt: now.getTime() - 2000,
        finishedAt: now.getTime(),
        status: 'error',
        scope: 'Main',
        stepsRun: 1,
        error: 'Boom',
        log: [],
        logTruncated: false,
        path: [
          { stepId: 'st1', seqId: 's1', stepName: 'Call API', input: {}, output: {}, startOffsetMs: 0, durationMs: 200, state: 'error', error: 'Boom' },
        ],
      },
    ]
    const summary = aggregateRunStats(executions, { st1: [200, 400], st2: [50] }, [makeSeq('s1', 'Main')], now)
    expect(summary.totalRuns).toBe(2)
    expect(summary.successRatePct).toBe(50)
    expect(summary.avgDurationMs).toBe(1500)
    expect(summary.slowestNodes[0]!.stepId).toBe('st1')
    expect(summary.slowestNodes[0]!.avgMs).toBe(300)
    expect(summary.mostFailingNodes[0]!.failures).toBe(1)
    expect(summary.dailyBuckets).toHaveLength(14)
  })
})

