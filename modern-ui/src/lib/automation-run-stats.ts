import type { ExecutionRecord } from './automation-executions'
import type { NodeStats } from './automation-run-insights'
import type { AutomationSequence } from './automation-types'

export interface DailyRunBucket {
  dateKey: string // YYYY-MM-DD
  label: string
  success: number
  error: number
  stopped: number
}

export interface NodeRankRow {
  stepId: string
  name: string
  avgMs: number
  samples: number
  failures: number
}

export interface RunStatsSummary {
  totalRuns: number
  successCount: number
  errorCount: number
  stoppedCount: number
  successRatePct: number
  avgDurationMs: number
  lastFailure?: { at: number; scope: string; error?: string }
  dailyBuckets: DailyRunBucket[]
  slowestNodes: NodeRankRow[]
  mostFailingNodes: NodeRankRow[]
}

function dayKey(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function aggregateRunStats(
  executions: ExecutionRecord[],
  nodeStats: NodeStats,
  sequences: AutomationSequence[],
  now: Date = new Date(),
): RunStatsSummary {
  const stepNameById = new Map<string, string>()
  for (const seq of sequences) {
    for (const st of seq.steps) {
      stepNameById.set(st.id, st.name)
    }
  }

  let successCount = 0
  let errorCount = 0
  let stoppedCount = 0
  let totalDur = 0
  let durCount = 0
  let lastFailure: RunStatsSummary['lastFailure']

  const bucketMap = new Map<string, DailyRunBucket>()
  const dailyBuckets: DailyRunBucket[] = []
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)
    const key = dayKey(d)
    const bucket: DailyRunBucket = {
      dateKey: key,
      label: `${d.getMonth() + 1}/${d.getDate()}`,
      success: 0,
      error: 0,
      stopped: 0,
    }
    bucketMap.set(key, bucket)
    dailyBuckets.push(bucket)
  }

  const failureCountByStep = new Map<string, { count: number; name?: string }>()

  for (const ex of executions) {
    if (ex.status === 'success') successCount++
    else if (ex.status === 'error') {
      errorCount++
      if (!lastFailure || ex.startedAt > lastFailure.at) {
        lastFailure = { at: ex.startedAt, scope: ex.scope, error: ex.error }
      }
    } else if (ex.status === 'stopped') {
      stoppedCount++
    }

    if (ex.finishedAt !== undefined && ex.finishedAt >= ex.startedAt) {
      totalDur += ex.finishedAt - ex.startedAt
      durCount++
    }

    const bKey = dayKey(new Date(ex.startedAt))
    const bucket = bucketMap.get(bKey)
    if (bucket) {
      if (ex.status === 'success') bucket.success++
      else if (ex.status === 'error') bucket.error++
      else if (ex.status === 'stopped') bucket.stopped++
    }

    if (ex.path) {
      for (const p of ex.path) {
        if (p.state === 'error') {
          const cur = failureCountByStep.get(p.stepId)
          failureCountByStep.set(p.stepId, {
            count: (cur?.count ?? 0) + 1,
            name: cur?.name ?? p.stepName,
          })
        }
      }
    }
  }

  const completed = successCount + errorCount + stoppedCount
  const successRatePct = completed > 0 ? Math.round((successCount / completed) * 100) : 0
  const avgDurationMs = durCount > 0 ? Math.round(totalDur / durCount) : 0

  const slowestNodes: NodeRankRow[] = Object.entries(nodeStats)
    .filter(([, samples]) => samples.length > 0)
    .map(([stepId, samples]) => {
      const avgMs = Math.round(samples.reduce((a, b) => a + b, 0) / samples.length)
      return {
        stepId,
        name: stepNameById.get(stepId) ?? stepId,
        avgMs,
        samples: samples.length,
        failures: failureCountByStep.get(stepId)?.count ?? 0,
      }
    })
    .sort((a, b) => b.avgMs - a.avgMs)
    .slice(0, 8)

  const mostFailingNodes: NodeRankRow[] = Array.from(failureCountByStep.entries())
    .map(([stepId, info]) => {
      const samples = nodeStats[stepId] ?? []
      const avgMs = samples.length > 0 ? Math.round(samples.reduce((a, b) => a + b, 0) / samples.length) : 0
      return {
        stepId,
        name: stepNameById.get(stepId) ?? info.name ?? stepId,
        avgMs,
        samples: samples.length,
        failures: info.count,
      }
    })
    .sort((a, b) => b.failures - a.failures)
    .slice(0, 8)

  return {
    totalRuns: executions.length,
    successCount,
    errorCount,
    stoppedCount,
    successRatePct,
    avgDurationMs,
    lastFailure,
    dailyBuckets,
    slowestNodes,
    mostFailingNodes,
  }
}

