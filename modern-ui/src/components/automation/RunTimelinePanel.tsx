import type { NodeIoRecord } from '@/lib/automation-run-insights'
import { cn } from '@/lib/utils'

function formatMs(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`
  return `${(ms / 1000).toFixed(ms >= 10000 ? 1 : 2)}s`
}

export function RunTimelinePanel({
  path,
  onSelectStep,
}: {
  path: NodeIoRecord[]
  onSelectStep?: (stepId: string) => void
}) {
  if (path.length === 0) {
    return (
      <div className="py-6 text-center text-[11px] text-muted-foreground">
        Run a workflow to see the execution Gantt timeline.
      </div>
    )
  }

  let totalEndMs = 1
  for (const item of path) {
    totalEndMs = Math.max(totalEndMs, item.startOffsetMs + Math.max(1, item.durationMs))
  }

  return (
    <div className="space-y-1.5 p-2.5">
      <div className="flex items-center justify-between text-[10px] font-mono text-muted-foreground">
        <span>0ms</span>
        <span>Total span: {formatMs(totalEndMs)}</span>
      </div>
      <div className="space-y-1">
        {path.map((entry, idx) => {
          const leftPct = Math.min(99, Math.max(0, (entry.startOffsetMs / totalEndMs) * 100))
          const rawWidthPct = (Math.max(1, entry.durationMs) / totalEndMs) * 100
          const widthPct = Math.min(100 - leftPct, Math.max(1.5, rawWidthPct))
          const barColor =
            entry.state === 'error'
              ? 'bg-destructive'
              : entry.state === 'skipped'
                ? 'bg-slate-400/70'
                : entry.state === 'paused'
                  ? 'bg-amber-500'
                  : 'bg-emerald-500'

          return (
            <button
              key={`${entry.stepId}-${idx}`}
              type="button"
              onClick={() => onSelectStep?.(entry.stepId)}
              title={`${entry.stepName ?? entry.stepId} · start +${formatMs(entry.startOffsetMs)} · duration ${formatMs(entry.durationMs)} (${entry.state})`}
              className="group flex w-full items-center gap-2 rounded px-1 py-0.5 text-left hover:bg-accent/40 transition-colors"
            >
              <span className="w-24 shrink-0 truncate text-[10.5px] font-medium text-foreground/90">
                {entry.stepName ?? entry.stepId}
              </span>
              <div className="relative h-3.5 flex-1 rounded bg-muted/60 overflow-hidden">
                <div
                  className={cn('absolute top-0.5 bottom-0.5 rounded-sm transition-all', barColor)}
                  style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                />
              </div>
              <span className="w-12 shrink-0 text-right font-mono text-[10px] tabular-nums text-muted-foreground">
                {formatMs(entry.durationMs)}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
