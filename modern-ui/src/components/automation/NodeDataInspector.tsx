import { AlertCircle, Pin, PinOff, FolderOpen, Activity } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { nodeSupportsErrorPolicy, type AutomationStep } from '@/lib/automation-types'
import type { NodeIoRecord } from '@/lib/automation-run-insights'
import { JsonTree } from './JsonTree'
import { crossTabBridge } from '@/lib/cross-tab-bridge'
import { cn } from '@/lib/utils'

function formatMs(ms?: number): string {
  if (ms === undefined) return ''
  if (ms < 1000) return `${Math.round(ms)}ms`
  return `${(ms / 1000).toFixed(ms >= 10000 ? 1 : 2)}s`
}

export function NodeDataInspector({
  step,
  io,
  onPinOutput,
  onUnpinOutput,
}: {
  step: AutomationStep | null
  io?: NodeIoRecord
  onPinOutput: (stepId: string, output: Record<string, string>) => void
  onUnpinOutput: (stepId: string) => void
}) {
  if (!step) {
    return (
      <div className="px-3 py-6 text-center text-[11px] text-muted-foreground">
        Select a node on the canvas to inspect its input and output data.
      </div>
    )
  }

  const canPin = nodeSupportsErrorPolicy(step.type)
  const pinned = step.params.pinnedOutput
  const hasPinned = Boolean(pinned && Object.keys(pinned).length > 0)
  const outputEntries = io?.output ?? {}
  const hasOutput = Object.keys(outputEntries).length > 0

  return (
    <div className="space-y-2.5 p-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-xs font-semibold text-foreground">{step.name}</div>
          <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
            <span className="font-mono">{step.type}</span>
            {io && (
              <>
                <span>·</span>
                <span
                  className={cn(
                    'font-medium capitalize',
                    io.state === 'success' && 'text-emerald-600 dark:text-emerald-400',
                    io.state === 'error' && 'text-destructive',
                    io.state === 'paused' && 'text-amber-600 dark:text-amber-400',
                  )}
                >
                  {io.state}
                </span>
                <span>·</span>
                <span className="font-mono tabular-nums">{formatMs(io.durationMs)}</span>
              </>
            )}
          </div>
        </div>
        {canPin && (
          <div className="flex shrink-0 items-center gap-1">
            {hasPinned ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-6 gap-1 px-2 text-[10px] border-amber-500/40 text-amber-600 dark:text-amber-400"
                onClick={() => onUnpinOutput(step.id)}
              >
                <PinOff className="h-3 w-3" /> Unpin
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-6 gap-1 px-2 text-[10px]"
                disabled={!hasOutput}
                onClick={() => onPinOutput(step.id, outputEntries)}
                title={
                  hasOutput
                    ? 'Freeze this output so future runs reuse it without executing the node'
                    : 'Run this node once to capture output you can pin'
                }
              >
                <Pin className="h-3 w-3" /> Pin output
              </Button>
            )}
          </div>
        )}
      </div>

      {hasPinned && pinned && (
        <div className="space-y-1 rounded-lg border border-amber-500/35 bg-amber-500/10 p-2">
          <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
            <span className="inline-flex items-center gap-1">
              <Pin className="h-3 w-3" /> Pinned output ({Object.keys(pinned).length})
            </span>
          </div>
          <JsonTree data={pinned} emptyLabel="Empty pinned object" />
        </div>
      )}

      {io?.error && (
        <div className="flex items-start gap-1.5 rounded-lg border border-destructive/40 bg-destructive/10 p-2 text-[11px] text-destructive">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="break-words font-mono">{io.error}</span>
        </div>
      )}

      <div className="space-y-1">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Input ({io ? Object.keys(io.input).length : 0})
        </div>
        <JsonTree
          data={io?.input ?? {}}
          emptyLabel={io ? 'No template variables referenced' : 'Not run yet'}
        />
      </div>

      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Output ({io ? Object.keys(io.output).length : 0})
          </div>
          {hasOutput && (() => {
            const values = Object.values(outputEntries)
            const pathMatch = values.find((v) => /^\/[^\s\n]{2,}$/.test(v.trim()))
            const combinedText = values.join('\n')
            const looksAnalyzable = combinedText.length > 20
            return (
              <div className="flex items-center gap-1">
                {pathMatch && (
                  <button
                    type="button"
                    onClick={() =>
                      crossTabBridge.dispatch({
                        kind: 'open-files-path',
                        path: pathMatch.trim(),
                      })
                    }
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-primary hover:bg-primary/15"
                    title={`Open ${pathMatch.trim()} in Files tab`}
                  >
                    <FolderOpen className="h-3 w-3" />
                    Files
                  </button>
                )}
                {looksAnalyzable && (
                  <button
                    type="button"
                    onClick={() =>
                      crossTabBridge.dispatch({
                        kind: 'open-log-analyzer',
                        fileName: `${step.name || step.type}.log`,
                        content: combinedText,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-primary hover:bg-primary/15"
                    title="Inspect this node's output in Log Analyzer"
                  >
                    <Activity className="h-3 w-3" />
                    Logs
                  </button>
                )}
              </div>
            )
          })()}
        </div>
        <JsonTree
          data={io?.output ?? {}}
          emptyLabel={io ? 'No variables added or changed' : 'Not run yet'}
        />
      </div>
    </div>
  )
}
