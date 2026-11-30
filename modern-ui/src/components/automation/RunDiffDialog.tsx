import { useEffect, useMemo, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog'
import { Button } from '../ui/button'
import { GitCompare, CheckCircle2, XCircle, Clock } from 'lucide-react'
import type { ExecutionRecord } from '@/lib/automation-executions'
import { cn } from '@/lib/utils'

function durationOf(rec?: ExecutionRecord): number {
  if (!rec || !rec.finishedAt) return 0
  return Math.max(0, rec.finishedAt - rec.startedAt)
}

function formatRunOption(rec: ExecutionRecord): string {
  const ts = new Date(rec.startedAt).toLocaleTimeString()
  return `[${rec.status.toUpperCase()}] ${rec.scope} · ${ts} (${durationOf(rec)}ms)`
}

export function RunDiffDialog({
  open,
  onOpenChange,
  executions,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  executions: ExecutionRecord[]
}) {
  const [leftId, setLeftId] = useState('')
  const [rightId, setRightId] = useState('')
  const [tab, setTab] = useState<'nodes' | 'logs'>('nodes')

  useEffect(() => {
    if (!open || executions.length === 0) return
    setRightId((prev) => prev || executions[0]!.id)
    setLeftId((prev) => prev || (executions[1]?.id ?? executions[0]!.id))
  }, [open, executions])

  const left = useMemo(() => executions.find((e) => e.id === leftId), [executions, leftId])
  const right = useMemo(() => executions.find((e) => e.id === rightId), [executions, rightId])

  const nodeDiffs = useMemo(() => {
    const leftPath = left?.path ?? []
    const rightPath = right?.path ?? []
    const maxLen = Math.max(leftPath.length, rightPath.length)
    const rows: Array<{
      index: number
      left?: (typeof leftPath)[number]
      right?: (typeof rightPath)[number]
      changed: boolean
    }> = []
    for (let i = 0; i < maxLen; i++) {
      const l = leftPath[i]
      const r = rightPath[i]
      const changed =
        !l ||
        !r ||
        l.stepId !== r.stepId ||
        l.state !== r.state ||
        l.error !== r.error ||
        JSON.stringify(l.output) !== JSON.stringify(r.output)
      rows.push({ index: i, left: l, right: r, changed })
    }
    return rows
  }, [left, right])

  const leftLogs = left?.log ?? []
  const rightLogs = right?.log ?? []
  const maxLogs = Math.max(leftLogs.length, rightLogs.length)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-5xl h-[85vh] flex flex-col gap-0 p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-5 pb-3 pr-14 border-b border-border/50 shrink-0">
          <DialogTitle className="flex items-center gap-2 text-base">
            <GitCompare className="h-4 w-4 text-primary" />
            Run-to-Run Diff Inspector
          </DialogTitle>
          <DialogDescription className="text-xs">
            Compare any two past workflow executions side-by-side — inspect timing regressions, changed node outputs, and log differences.
          </DialogDescription>
        </DialogHeader>

        {executions.length === 0 ? (
          <div className="flex-1 flex items-center justify-center text-xs text-muted-foreground">
            Run a workflow at least once to compare executions here.
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-b border-border/50 bg-muted/15 px-5 py-3 text-xs shrink-0">
              <div className="space-y-1">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Baseline Run (A)
                </span>
                <select
                  value={leftId}
                  onChange={(e) => setLeftId(e.target.value)}
                  className="h-8 w-full rounded-md border border-border/60 bg-background px-2 font-mono text-[11px]"
                >
                  {executions.map((e) => (
                    <option key={e.id} value={e.id}>
                      {formatRunOption(e)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Target Run (B)
                </span>
                <select
                  value={rightId}
                  onChange={(e) => setRightId(e.target.value)}
                  className="h-8 w-full rounded-md border border-border/60 bg-background px-2 font-mono text-[11px]"
                >
                  {executions.map((e) => (
                    <option key={e.id} value={e.id}>
                      {formatRunOption(e)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {left && right && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/40 px-5 py-2 text-xs bg-muted/10 shrink-0">
                <div className="flex items-center gap-4">
                  <span className="flex items-center gap-1.5">
                    Status:
                    <strong className={left.status === 'success' ? 'text-emerald-500' : 'text-destructive'}>
                      {left.status}
                    </strong>
                    →
                    <strong className={right.status === 'success' ? 'text-emerald-500' : 'text-destructive'}>
                      {right.status}
                    </strong>
                  </span>
                  <span className="flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    {durationOf(left)}ms → {durationOf(right)}ms (
                    {durationOf(right) - durationOf(left) >= 0 ? '+' : ''}
                    {durationOf(right) - durationOf(left)}ms)
                  </span>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    Steps: {left.stepsRun} → {right.stepsRun}
                  </span>
                </div>
                <div className="flex items-center rounded-md border border-border/50 p-0.5">
                  <button
                    type="button"
                    onClick={() => setTab('nodes')}
                    className={cn(
                      'rounded px-2.5 py-0.5 text-[11px] font-medium',
                      tab === 'nodes' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    Node Outputs ({nodeDiffs.filter((n) => n.changed).length} changed)
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('logs')}
                    className={cn(
                      'rounded px-2.5 py-0.5 text-[11px] font-medium',
                      tab === 'logs' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    Activity Logs ({maxLogs})
                  </button>
                </div>
              </div>
            )}

            <div className="flex-1 min-h-0 overflow-auto p-4">
              {tab === 'nodes' ? (
                nodeDiffs.length === 0 ? (
                  <div className="py-12 text-center text-xs text-muted-foreground">
                    No per-node I/O snapshots recorded for these runs. Switch to Activity Logs.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {nodeDiffs.map((row) => (
                      <div
                        key={row.index}
                        className={cn(
                          'grid grid-cols-1 md:grid-cols-2 gap-3 rounded-xl border p-3 text-xs',
                          row.changed ? 'border-amber-500/45 bg-amber-500/5' : 'border-border/50 bg-card/60',
                        )}
                      >
                        {[row.left, row.right].map((item, side) => (
                          <div key={side} className="space-y-1.5 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold truncate">
                                #{row.index + 1} {item ? item.stepName : '— (not executed)'}
                              </span>
                              {item && (
                                <span className="flex items-center gap-1 font-mono text-[10px] text-muted-foreground shrink-0">
                                  {item.state === 'success' ? (
                                    <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                                  ) : (
                                    <XCircle className="h-3 w-3 text-destructive" />
                                  )}
                                  {item.durationMs}ms
                                </span>
                              )}
                            </div>
                            {item?.error && (
                              <div className="rounded bg-destructive/10 px-2 py-1 font-mono text-[10.5px] text-destructive">
                                {item.error}
                              </div>
                            )}
                            {item && Object.keys(item.output).length > 0 && (
                              <pre className="max-h-32 overflow-auto rounded-lg border border-border/40 bg-muted/25 p-2 font-mono text-[10.5px]">
                                {JSON.stringify(item.output, null, 2)}
                              </pre>
                            )}
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                )
              ) : (
                <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                  {Array.from({ length: maxLogs }).map((_, i) => {
                    const l = leftLogs[i] ?? ''
                    const r = rightLogs[i] ?? ''
                    const diff = l !== r
                    return (
                      <div key={i} className="contents">
                        <div
                          className={cn(
                            'rounded px-2 py-0.5 break-all',
                            diff ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300' : 'text-muted-foreground',
                          )}
                        >
                          {l || ' '}
                        </div>
                        <div
                          className={cn(
                            'rounded px-2 py-0.5 break-all',
                            diff ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'text-muted-foreground',
                          )}
                        >
                          {r || ' '}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </>
        )}

        <DialogFooter className="border-t border-border/50 px-6 py-3 shrink-0">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
