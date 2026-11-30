import { useMemo } from 'react'
import { BarChart3 } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog'
import { Button } from '../ui/button'
import { aggregateRunStats } from '@/lib/automation-run-stats'
import { formatDuration, type ExecutionRecord } from '@/lib/automation-executions'
import type { NodeStats } from '@/lib/automation-run-insights'
import type { AutomationSequence } from '@/lib/automation-types'

export function RunStatsDialog({
  open,
  onOpenChange,
  executions,
  nodeStats,
  sequences,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  executions: ExecutionRecord[]
  nodeStats: NodeStats
  sequences: AutomationSequence[]
}) {
  const stats = useMemo(
    () => aggregateRunStats(executions, nodeStats, sequences),
    [executions, nodeStats, sequences],
  )

  const maxDayTotal = Math.max(
    1,
    ...stats.dailyBuckets.map((b) => b.success + b.error + b.stopped),
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col p-0 gap-0 overflow-hidden">
        <DialogHeader className="p-4 pr-12 border-b border-border/50 shrink-0">
          <DialogTitle className="flex items-center gap-2 text-base">
            <BarChart3 className="h-4 w-4 text-primary" />
            Run Statistics
          </DialogTitle>
          <DialogDescription className="text-xs">
            Summary across {stats.totalRuns} recorded run{stats.totalRuns === 1 ? '' : 's'} and historical node durations.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl border border-border/50 bg-muted/15 p-3">
              <div className="text-[11px] text-muted-foreground">Recorded Runs</div>
              <div className="mt-1 text-xl font-bold tabular-nums">{stats.totalRuns}</div>
            </div>
            <div className="rounded-xl border border-border/50 bg-muted/15 p-3">
              <div className="text-[11px] text-muted-foreground">Success Rate</div>
              <div className="mt-1 text-xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {stats.successRatePct}%
              </div>
            </div>
            <div className="rounded-xl border border-border/50 bg-muted/15 p-3">
              <div className="text-[11px] text-muted-foreground">Avg Duration</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums">
                {formatDuration(stats.avgDurationMs)}
              </div>
            </div>
            <div className="rounded-xl border border-border/50 bg-muted/15 p-3">
              <div className="text-[11px] text-muted-foreground">Last Failure</div>
              <div className="mt-1 truncate text-xs font-medium text-destructive">
                {stats.lastFailure
                  ? `${new Date(stats.lastFailure.at).toLocaleDateString()} · ${stats.lastFailure.scope}`
                  : 'None'}
              </div>
            </div>
          </div>

          {/* 14-day stacked bar chart */}
          <div className="rounded-xl border border-border/50 bg-muted/10 p-3 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
              <span>Last 14 Days</span>
              <span className="flex items-center gap-3 text-[10px] font-normal">
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-emerald-500" /> Success</span>
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-destructive" /> Failed</span>
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-slate-400" /> Stopped</span>
              </span>
            </div>
            <div className="flex h-28 items-end gap-1.5 pt-2">
              {stats.dailyBuckets.map((b) => {
                const total = b.success + b.error + b.stopped
                const sH = (b.success / maxDayTotal) * 100
                const eH = (b.error / maxDayTotal) * 100
                const stH = (b.stopped / maxDayTotal) * 100
                return (
                  <div
                    key={b.dateKey}
                    className="flex flex-1 flex-col items-center gap-1 h-full justify-end"
                    title={`${b.dateKey}: ${b.success} ok, ${b.error} failed, ${b.stopped} stopped`}
                  >
                    <div className="flex w-full flex-col justify-end flex-1 rounded-t bg-muted/30 overflow-hidden">
                      {total > 0 && (
                        <>
                          {stH > 0 && <div className="w-full bg-slate-400" style={{ height: `${stH}%` }} />}
                          {eH > 0 && <div className="w-full bg-destructive" style={{ height: `${eH}%` }} />}
                          {sH > 0 && <div className="w-full bg-emerald-500" style={{ height: `${sH}%` }} />}
                        </>
                      )}
                    </div>
                    <span className="text-[9px] font-mono text-muted-foreground">{b.label}</span>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-border/50 bg-muted/10 p-3 space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Slowest Nodes (avg)
              </div>
              {stats.slowestNodes.length === 0 ? (
                <div className="py-4 text-center text-xs text-muted-foreground">No timing samples yet</div>
              ) : (
                <div className="space-y-1 text-xs">
                  {stats.slowestNodes.map((n) => (
                    <div key={n.stepId} className="flex items-center justify-between gap-2 rounded bg-background/60 px-2 py-1">
                      <span className="truncate font-medium">{n.name}</span>
                      <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                        {formatDuration(n.avgMs)} ({n.samples}×)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-border/50 bg-muted/10 p-3 space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Most Failing Nodes
              </div>
              {stats.mostFailingNodes.length === 0 ? (
                <div className="py-4 text-center text-xs text-muted-foreground">No node failures recorded</div>
              ) : (
                <div className="space-y-1 text-xs">
                  {stats.mostFailingNodes.map((n) => (
                    <div key={n.stepId} className="flex items-center justify-between gap-2 rounded bg-background/60 px-2 py-1">
                      <span className="truncate font-medium">{n.name}</span>
                      <span className="shrink-0 font-mono text-[11px] text-destructive">
                        {n.failures} fail{n.failures === 1 ? '' : 's'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <DialogFooter className="p-3 border-t border-border/50 bg-muted/10 shrink-0">
          <Button type="button" size="sm" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

