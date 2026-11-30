import { memo, useEffect, useMemo, useState } from 'react'
import {
  Workflow,
  Play,
  Square,
  Plus,
  Search,
  Copy,
  Trash2,
  Clock,
  CheckCircle2,
  XCircle,
  Bell,
  BellOff,
  ArrowUpRight,
  AlertTriangle,
  Activity,
} from 'lucide-react'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Switch } from '../ui/switch'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../ui/select'
import type { AutomationSequence } from '@/lib/automation-types'
import { formatDuration, formatRelativeTime } from '@/lib/automation-executions'
import {
  DEFAULT_PARALLEL_CONFIG,
  type ParallelRunMode,
  type ParallelWorkflowConfig,
  type ParallelWorkflowSummary,
} from '@/lib/automation-parallel-runtime'
import { cn } from '@/lib/utils'

export interface ParallelOverviewGridProps {
  sequences: AutomationSequence[]
  configs: Record<string, ParallelWorkflowConfig>
  summaries: Record<string, ParallelWorkflowSummary>
  issuesCountBySeqId: Map<string, { errors: number; warnings: number }>
  onUpdateConfig: (seqId: string, patch: Partial<ParallelWorkflowConfig>) => void
  onToggleActive: (seqId: string, active: boolean) => void
  onRunOnce: (seqId: string) => void
  onStartAll: () => void
  onStopAll: () => void
  onOpenCanvas: (seqId: string) => void
  onAddSequence: () => void
  onCloneSequence: (seqId: string) => void
  onDeleteSequence: (seqId: string) => void
  onClearErrors?: (seqId: string) => void
  onClearAllErrors?: () => void
}

export const ParallelOverviewGrid = memo(function ParallelOverviewGrid({
  sequences,
  configs,
  summaries,
  issuesCountBySeqId,
  onUpdateConfig,
  onToggleActive,
  onRunOnce,
  onStartAll,
  onStopAll,
  onOpenCanvas,
  onAddSequence,
  onCloneSequence,
  onDeleteSequence,
  onClearErrors,
  onClearAllErrors,
}: ParallelOverviewGridProps) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<'all' | 'active' | 'idle' | 'error'>('all')

  const activeCount = useMemo(
    () => sequences.filter((s) => summaries[s.id]?.active).length,
    [sequences, summaries],
  )
  const errorCount = useMemo(
    () => sequences.filter((s) => summaries[s.id]?.status === 'error').length,
    [sequences, summaries],
  )
  const hasWaiting = useMemo(
    () => sequences.some((s) => summaries[s.id]?.status === 'waiting' && summaries[s.id]?.nextRunAt),
    [sequences, summaries],
  )
  const [nowMs, setNowMs] = useState(() => Date.now())
  useEffect(() => {
    if (!hasWaiting) return
    setNowMs(Date.now())
    const t = window.setInterval(() => setNowMs(Date.now()), 500)
    return () => window.clearInterval(t)
  }, [hasWaiting])

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return sequences.filter((seq) => {
      if (q) {
        const hay = `${seq.name} ${seq.folder ?? ''} ${(seq.tags ?? []).join(' ')}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      const sum = summaries[seq.id]
      if (filter === 'active') return Boolean(sum?.active)
      if (filter === 'idle') return !sum?.active && sum?.status !== 'error'
      if (filter === 'error') return sum?.status === 'error'
      return true
    })
  }, [sequences, search, filter, summaries])

  return (
    <div className="flex flex-1 min-h-0 flex-col overflow-hidden bg-background/40">
      {/* Dashboard Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/50 bg-card/50 px-5 py-3.5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#ff6d5a]/15 text-[#ff6d5a] ring-1 ring-[#ff6d5a]/25">
            <Workflow className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-foreground">
              Parallel Workflows
            </h2>
            <p className="text-[11px] text-muted-foreground">
              Every automation runs independently with its own variables, schedule, and logs
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-48">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter workflows…"
              className="h-8 pl-8 text-xs"
            />
          </div>

          <div className="flex items-center rounded-lg border border-border/60 bg-muted/30 p-0.5 text-[11px]">
            {([
              ['all', `All (${sequences.length})`],
              ['active', `Active (${activeCount})`],
              ['idle', 'Idle'],
              ['error', `Errors (${errorCount})`],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={cn(
                  'rounded-md px-2 py-1 font-medium transition-colors',
                  filter === key
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {errorCount > 0 && onClearAllErrors && (
            <Button
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive hover:text-destructive-foreground"
              onClick={onClearAllErrors}
            >
              <XCircle className="h-3.5 w-3.5" />
              Clear Errors ({errorCount})
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            className="h-8 gap-1.5 border-emerald-500/40 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
            onClick={onStartAll}
            disabled={sequences.every((s) => s.steps.length === 0)}
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            Activate All
          </Button>
          {activeCount > 0 && (
            <Button size="sm" variant="destructive" className="h-8 gap-1.5" onClick={onStopAll}>
              <Square className="h-3.5 w-3.5 fill-current" />
              Stop All ({activeCount})
            </Button>
          )}
          <Button size="sm" className="h-8 gap-1.5 bg-[#ff6d5a] text-white hover:bg-[#f25844]" onClick={onAddSequence}>
            <Plus className="h-3.5 w-3.5" />
            New Workflow
          </Button>
        </div>
      </div>

      {/* Cards Grid */}
      <div className="flex-1 min-h-0 overflow-y-auto p-5">
        {visible.length === 0 ? (
          <div className="mx-auto flex max-w-sm flex-col items-center gap-3 rounded-2xl border border-dashed border-border/70 bg-card/60 p-8 text-center">
            <Workflow className="h-8 w-8 text-muted-foreground/60" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-foreground">
                {sequences.length === 0 ? 'No workflows created yet' : 'No matching workflows'}
              </p>
              <p className="text-xs text-muted-foreground">
                Create independent automations that run concurrently without interfering with each other.
              </p>
            </div>
            {sequences.length === 0 && (
              <Button size="sm" onClick={onAddSequence} className="gap-1.5">
                <Plus className="h-3.5 w-3.5" />
                Create First Workflow
              </Button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3">
            {visible.map((seq) => {
              const cfg = configs[seq.id] ?? DEFAULT_PARALLEL_CONFIG
              const sum = summaries[seq.id]
              const isActive = Boolean(sum?.active)
              const isRunning = sum?.status === 'running'
              const isWaiting = sum?.status === 'waiting'
              const isError = sum?.status === 'error'
              const isSuccess = sum?.status === 'success'
              const issues = issuesCountBySeqId.get(seq.id)
              const waitSec =
                isWaiting && sum?.nextRunAt
                  ? Math.max(0, Math.ceil((sum.nextRunAt - nowMs) / 1000))
                  : null

              return (
                <div
                  key={seq.id}
                  className={cn(
                    'flex flex-col justify-between gap-3 rounded-2xl border bg-card/85 p-4 shadow-sm transition-all hover:shadow-md',
                    isActive
                      ? 'border-emerald-500/45 ring-1 ring-emerald-500/20'
                      : isError
                        ? 'border-destructive/40'
                        : 'border-border/60 hover:border-border',
                  )}
                >
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenCanvas(seq.id)}
                          className="truncate text-left text-sm font-semibold text-foreground hover:text-primary transition-colors"
                        >
                          {seq.name}
                        </button>
                        {issues && (
                          <span
                            className={cn(
                              'shrink-0',
                              issues.errors > 0 ? 'text-destructive' : 'text-amber-500',
                            )}
                            title={`${issues.errors} error(s), ${issues.warnings} warning(s)`}
                          >
                            <AlertTriangle className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10.5px] text-muted-foreground">
                        {isRunning ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-600 dark:text-emerald-400">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            Running
                          </span>
                        ) : isWaiting ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                            <Clock className="h-3 w-3" />
                            Next in {waitSec ?? cfg.intervalSec}s
                          </span>
                        ) : isError ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-destructive/15 px-2 py-0.5 font-semibold text-destructive">
                            <XCircle className="h-3 w-3" />
                            Failed
                          </span>
                        ) : isSuccess ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 font-medium text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="h-3 w-3" />
                            Succeeded
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 font-medium">
                            Inactive
                          </span>
                        )}

                        <span className="font-mono">
                          {seq.steps.length} {seq.steps.length === 1 ? 'node' : 'nodes'}
                        </span>
                        {seq.folder && (
                          <span className="rounded bg-muted px-1.5 py-px text-[10px] font-medium text-foreground/80">
                            {seq.folder}
                          </span>
                        )}
                        {(seq.tags ?? []).slice(0, 3).map((tag) => (
                          <span key={tag} className="rounded bg-primary/10 px-1.5 py-px font-mono text-[10px] text-primary">
                            #{tag}
                          </span>
                        ))}
                        {sum && sum.iterations > 0 && (
                          <>
                            <span>·</span>
                            <span className="font-mono tabular-nums">
                              {sum.iterations} {sum.iterations === 1 ? 'run' : 'runs'}
                            </span>
                          </>
                        )}
                        {sum?.lastDurationMs !== null && sum?.lastDurationMs !== undefined && (
                          <>
                            <span>·</span>
                            <span className="font-mono tabular-nums">
                              {formatDuration(sum.lastDurationMs)}
                            </span>
                          </>
                        )}
                        {sum?.lastFinishedAt && !isActive && (
                          <>
                            <span>·</span>
                            <span>{formatRelativeTime(sum.lastFinishedAt)}</span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* n8n Active Switch */}
                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={cn(
                          'text-[10.5px] font-semibold',
                          isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground',
                        )}
                      >
                        {isActive ? 'Active' : 'Off'}
                      </span>
                      <Switch
                        checked={isActive}
                        disabled={seq.steps.length === 0}
                        onCheckedChange={(checked) => onToggleActive(seq.id, checked)}
                        className="data-[state=checked]:bg-emerald-500"
                        aria-label={`Activate ${seq.name}`}
                      />
                    </div>
                  </div>

                  {/* Per-Workflow Execution Mode Config */}
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border/50 bg-muted/20 p-2">
                    <Select
                      value={cfg.mode}
                      onValueChange={(v) => onUpdateConfig(seq.id, { mode: v as ParallelRunMode })}
                      disabled={isActive}
                    >
                      <SelectTrigger className="h-7 w-[142px] text-[11px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="once">Run Once</SelectItem>
                        <SelectItem value="loops">Loop N times</SelectItem>
                        <SelectItem value="interval">Every N seconds</SelectItem>
                        <SelectItem value="continuous">Continuous (∞)</SelectItem>
                      </SelectContent>
                    </Select>

                    {cfg.mode === 'loops' && (
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          min={1}
                          max={999999}
                          disabled={isActive}
                          value={cfg.loops}
                          onChange={(e) =>
                            onUpdateConfig(seq.id, { loops: Math.max(1, parseInt(e.target.value, 10) || 1) })
                          }
                          className="h-7 w-16 font-mono text-[11px]"
                        />
                        <span className="text-[10.5px] text-muted-foreground">times</span>
                      </div>
                    )}

                    {cfg.mode === 'interval' && (
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          min={1}
                          max={86400}
                          disabled={isActive}
                          value={cfg.intervalSec}
                          onChange={(e) =>
                            onUpdateConfig(seq.id, { intervalSec: Math.max(1, parseInt(e.target.value, 10) || 5) })
                          }
                          className="h-7 w-16 font-mono text-[11px]"
                        />
                        <span className="text-[10.5px] text-muted-foreground">sec</span>
                      </div>
                    )}

                    {(cfg.mode === 'continuous' || cfg.mode === 'loops') && (
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          min={50}
                          max={60000}
                          step={50}
                          disabled={isActive}
                          value={cfg.cooldownMs}
                          onChange={(e) =>
                            onUpdateConfig(seq.id, { cooldownMs: Math.max(50, parseInt(e.target.value, 10) || 250) })
                          }
                          className="h-7 w-16 font-mono text-[11px]"
                          title="Minimum delay between iterations (ms)"
                        />
                        <span className="text-[10.5px] text-muted-foreground">ms gap</span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => onUpdateConfig(seq.id, { muteToasts: !cfg.muteToasts })}
                      className={cn(
                        'ml-auto flex h-7 w-7 items-center justify-center rounded-md border transition-colors',
                        cfg.muteToasts
                          ? 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                          : 'border-transparent text-muted-foreground hover:bg-muted hover:text-foreground',
                      )}
                      title={cfg.muteToasts ? 'Toasts muted for this workflow (click to unmute)' : 'Mute NOTIFY toasts for this workflow'}
                    >
                      {cfg.muteToasts ? <BellOff className="h-3.5 w-3.5" /> : <Bell className="h-3.5 w-3.5" />}
                    </button>
                  </div>

                  {/* Last Activity / Error Line */}
                  <div
                    className={cn(
                      'flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-mono text-[10.5px] min-w-0',
                      sum?.lastError
                        ? 'bg-destructive/10 text-destructive'
                        : 'bg-muted/35 text-muted-foreground',
                    )}
                    title={sum?.lastError || sum?.lastLogLine || 'No runs yet'}
                  >
                    <Activity className="h-3 w-3 shrink-0 opacity-70" />
                    <span className="min-w-0 flex-1 truncate">
                      {sum?.lastError || sum?.lastLogLine || 'Ready — toggle Active or click Run Once'}
                    </span>
                    {sum?.lastError && onClearErrors && (
                      <button
                        type="button"
                        onClick={() => onClearErrors(seq.id)}
                        className="shrink-0 rounded px-1.5 py-0.5 font-sans text-[10px] font-semibold text-destructive hover:bg-destructive hover:text-destructive-foreground transition-colors"
                        title="Clear error state and error logs for this workflow"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  {/* Footer Actions */}
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <Button
                      size="sm"
                      variant="secondary"
                      className="h-7 gap-1 px-2.5 text-xs"
                      onClick={() => onOpenCanvas(seq.id)}
                    >
                      Open Editor
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Button>

                    <div className="flex items-center gap-1">
                      {isActive ? (
                        <Button
                          size="sm"
                          variant="destructive"
                          className="h-7 gap-1 px-2.5 text-xs"
                          onClick={() => onToggleActive(seq.id, false)}
                        >
                          <Square className="h-3 w-3 fill-current" />
                          Stop
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 gap-1 px-2.5 text-xs border-emerald-500/40 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300"
                          disabled={seq.steps.length === 0}
                          onClick={() => onRunOnce(seq.id)}
                        >
                          <Play className="h-3 w-3 fill-current" />
                          Run Once
                        </Button>
                      )}
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        title="Duplicate workflow"
                        onClick={() => onCloneSequence(seq.id)}
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-destructive hover:bg-destructive/15 hover:text-destructive"
                        title="Delete workflow"
                        onClick={() => onDeleteSequence(seq.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
})
