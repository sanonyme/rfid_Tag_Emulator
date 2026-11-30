import { memo, useEffect, useMemo, useRef, useState } from 'react'
import {
  Play,
  Square,
  RotateCcw,
  Terminal,
  Braces,
  History,
  Copy,
  Check,
  Trash2,
  Clock,
  CheckCircle2,
  XCircle,
  Loader2,
  CircleSlash,
  Bell,
  BellOff,
  SlidersHorizontal,
  Boxes,
  ChevronDown,
} from 'lucide-react'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Label } from '../ui/label'
import { Switch } from '../ui/switch'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../ui/select'
import { NodeDataInspector } from './NodeDataInspector'
import type { AutomationSequence, AutomationStep } from '@/lib/automation-types'
import type { AutomationVars } from '@/lib/automation-template'
import { STANDARD_AUTOMATION_VARS } from '@/lib/automation-template'
import type { NodeIoRecord } from '@/lib/automation-run-insights'
import {
  formatDuration,
  formatRelativeTime,
  type ExecutionRecord,
} from '@/lib/automation-executions'
import {
  DEFAULT_PARALLEL_CONFIG,
  type ParallelRunMode,
  type ParallelWorkflowConfig,
  type ParallelWorkflowSummary,
} from '@/lib/automation-parallel-runtime'
import { cn } from '@/lib/utils'

type InspectorTab = 'logs' | 'vars' | 'node-data' | 'runs'
type LogFilter = 'all' | 'errors' | 'steps'

const STANDARD_VAR_NAMES = new Set(STANDARD_AUTOMATION_VARS.map((v) => v.name))

function classifyLine(line: string): 'error' | 'warn' | 'success' | 'step' | 'normal' {
  if (/error|failed|✖|exception/i.test(line)) return 'error'
  if (/⚠|warn|retry|skipped|stopped|throttled/i.test(line)) return 'warn'
  if (/completed|succeeded|✓|success/i.test(line)) return 'success'
  if (/▶|◇|⌥|🎲|⚡|↳|↩|--- Run|--- Loop/i.test(line)) return 'step'
  return 'normal'
}

export interface ParallelExecutionDrawerProps {
  sequence: AutomationSequence | null
  config: ParallelWorkflowConfig
  summary?: ParallelWorkflowSummary
  vars: AutomationVars
  logs: string[]
  inspectedStep: AutomationStep | null
  inspectedIo?: NodeIoRecord
  executions: ExecutionRecord[]
  onUpdateConfig: (patch: Partial<ParallelWorkflowConfig>) => void
  onToggleActive: (nextActive: boolean) => void
  onRunOnce: () => void
  onClearLogs: () => void
  onResetVars: () => void
  onPinOutput: (stepId: string, output: Record<string, string>) => void
  onUnpinOutput: (stepId: string) => void
  activeTab?: InspectorTab
  onTabChange?: (tab: InspectorTab) => void
}

export const ParallelExecutionDrawer = memo(function ParallelExecutionDrawer({
  sequence,
  config,
  summary,
  vars,
  logs,
  inspectedStep,
  inspectedIo,
  executions,
  onUpdateConfig,
  onToggleActive,
  onRunOnce,
  onClearLogs,
  onResetVars,
  onPinOutput,
  onUnpinOutput,
  activeTab: controlledTab,
  onTabChange,
}: ParallelExecutionDrawerProps) {
  const [internalTab, setInternalTab] = useState<InspectorTab>('logs')
  const tab = controlledTab ?? internalTab
  const setTab = (t: InspectorTab) => {
    setInternalTab(t)
    onTabChange?.(t)
  }

  const [logFilter, setLogFilter] = useState<LogFilter>('all')
  const [copied, setCopied] = useState(false)
  const [expandedExecId, setExpandedExecId] = useState<string | null>(null)
  const logEndRef = useRef<HTMLDivElement>(null)

  const cfg = config ?? DEFAULT_PARALLEL_CONFIG
  const isActive = Boolean(summary?.active)
  const isRunning = summary?.status === 'running'
  const isWaiting = summary?.status === 'waiting'
  const isError = summary?.status === 'error'
  const isSuccess = summary?.status === 'success'

  const [nowMs, setNowMs] = useState(() => Date.now())
  useEffect(() => {
    if (!isWaiting || !summary?.nextRunAt) return
    setNowMs(Date.now())
    const t = window.setInterval(() => setNowMs(Date.now()), 500)
    return () => window.clearInterval(t)
  }, [isWaiting, summary?.nextRunAt])

  const waitSec =
    isWaiting && summary?.nextRunAt
      ? Math.max(0, Math.ceil((summary.nextRunAt - nowMs) / 1000))
      : null

  useEffect(() => {
    if (tab === 'logs') {
      logEndRef.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [logs.length, tab])

  const filteredLogs = useMemo(() => {
    if (logFilter === 'all') return logs
    if (logFilter === 'errors') {
      return logs.filter((l) => {
        const c = classifyLine(l)
        return c === 'error' || c === 'warn'
      })
    }
    return logs.filter((l) => {
      const c = classifyLine(l)
      return c === 'step' || c === 'success' || c === 'error'
    })
  }, [logs, logFilter])

  const seqExecutions = useMemo(() => {
    if (!sequence) return []
    const needle = `"${sequence.name}"`
    return executions.filter((ex) => ex.scope.includes(needle)).slice(0, 25)
  }, [executions, sequence])

  const varEntries = useMemo(() => Object.entries(vars), [vars])
  const standardVars = useMemo(
    () => varEntries.filter(([k]) => STANDARD_VAR_NAMES.has(k)).sort((a, b) => a[0].localeCompare(b[0])),
    [varEntries],
  )
  const customVars = useMemo(
    () => varEntries.filter(([k]) => !STANDARD_VAR_NAMES.has(k)).sort((a, b) => a[0].localeCompare(b[0])),
    [varEntries],
  )

  const handleCopyLogs = async () => {
    if (logs.length === 0) return
    try {
      await navigator.clipboard.writeText(logs.join('\n'))
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      /* ignore clipboard error */
    }
  }

  if (!sequence) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-6 text-center text-xs text-muted-foreground">
        Select a workflow on the left to configure its independent runner and inspect its live data.
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-card">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-border/50 px-3.5 py-3 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[#ff6d5a]" />
            <h3 className="truncate text-xs font-semibold text-foreground">{sequence.name}</h3>
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-muted-foreground">
            {isRunning ? (
              <span className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Running
              </span>
            ) : isWaiting ? (
              <span className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400 tabular-nums">
                <Clock className="h-3 w-3" />
                Waiting ({waitSec ?? cfg.intervalSec}s)
              </span>
            ) : isError ? (
              <span className="font-medium text-destructive">Failed</span>
            ) : isSuccess ? (
              <span className="font-medium text-emerald-600 dark:text-emerald-400">Succeeded</span>
            ) : (
              <span>Idle</span>
            )}
            {summary && summary.iterations > 0 && (
              <>
                <span>·</span>
                <span className="font-mono tabular-nums">#{summary.iterations}</span>
              </>
            )}
            {summary && summary.stepsRun > 0 && (
              <>
                <span>·</span>
                <span className="font-mono tabular-nums">{summary.stepsRun} steps</span>
              </>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <span
            className={cn(
              'text-[10.5px] font-semibold',
              isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground',
            )}
          >
            {isActive ? 'Active' : 'Inactive'}
          </span>
          <Switch
            checked={isActive}
            disabled={sequence.steps.length === 0}
            onCheckedChange={onToggleActive}
            className="data-[state=checked]:bg-emerald-500"
            aria-label="Toggle workflow active"
          />
        </div>
      </div>

      {/* Per-Workflow Independent Runner Settings */}
      <div className="shrink-0 space-y-2.5 border-b border-border/50 bg-muted/15 p-3">
        <div className="flex items-center gap-2">
          <Label className="w-16 shrink-0 text-[11px] text-muted-foreground">Schedule</Label>
          <Select
            value={cfg.mode}
            onValueChange={(v) => onUpdateConfig({ mode: v as ParallelRunMode })}
            disabled={isActive}
          >
            <SelectTrigger className="h-7 flex-1 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="once">Run Once</SelectItem>
              <SelectItem value="loops">Loop N times</SelectItem>
              <SelectItem value="interval">Interval (Every Ns)</SelectItem>
              <SelectItem value="continuous">Continuous (∞)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {cfg.mode === 'loops' && (
          <div className="grid grid-cols-2 gap-2">
            <div className="flex items-center gap-1.5">
              <Label className="shrink-0 text-[11px] text-muted-foreground">Runs</Label>
              <Input
                type="number"
                min={1}
                max={999999}
                disabled={isActive}
                value={cfg.loops}
                onChange={(e) =>
                  onUpdateConfig({ loops: Math.max(1, parseInt(e.target.value, 10) || 1) })
                }
                className="h-7 font-mono text-xs"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <Label className="shrink-0 text-[11px] text-muted-foreground">Gap ms</Label>
              <Input
                type="number"
                min={50}
                max={60000}
                step={50}
                disabled={isActive}
                value={cfg.cooldownMs}
                onChange={(e) =>
                  onUpdateConfig({ cooldownMs: Math.max(50, parseInt(e.target.value, 10) || 250) })
                }
                className="h-7 font-mono text-xs"
              />
            </div>
          </div>
        )}

        {cfg.mode === 'interval' && (
          <div className="flex items-center gap-2">
            <Label className="w-16 shrink-0 text-[11px] text-muted-foreground">Every</Label>
            <Input
              type="number"
              min={1}
              max={86400}
              disabled={isActive}
              value={cfg.intervalSec}
              onChange={(e) =>
                onUpdateConfig({ intervalSec: Math.max(1, parseInt(e.target.value, 10) || 5) })
              }
              className="h-7 flex-1 font-mono text-xs"
            />
            <span className="text-[11px] text-muted-foreground">sec</span>
          </div>
        )}

        {cfg.mode === 'continuous' && (
          <div className="flex items-center gap-2">
            <Label className="w-16 shrink-0 text-[11px] text-muted-foreground">Cooldown</Label>
            <Input
              type="number"
              min={50}
              max={60000}
              step={50}
              disabled={isActive}
              value={cfg.cooldownMs}
              onChange={(e) =>
                onUpdateConfig({ cooldownMs: Math.max(50, parseInt(e.target.value, 10) || 250) })
              }
              className="h-7 flex-1 font-mono text-xs"
            />
            <span className="text-[11px] text-muted-foreground">ms</span>
          </div>
        )}

        <div className="flex items-center justify-between pt-0.5">
          <button
            type="button"
            onClick={() => onUpdateConfig({ muteToasts: !cfg.muteToasts })}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] transition-colors',
              cfg.muteToasts
                ? 'bg-amber-500/15 font-medium text-amber-600 dark:text-amber-400'
                : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
            )}
          >
            {cfg.muteToasts ? <BellOff className="h-3.5 w-3.5" /> : <Bell className="h-3.5 w-3.5" />}
            {cfg.muteToasts ? 'Toasts muted' : 'Toasts enabled'}
          </button>

          <div className="flex items-center gap-1.5">
            {isActive ? (
              <Button
                size="sm"
                variant="destructive"
                className="h-7 gap-1 px-2.5 text-xs"
                onClick={() => onToggleActive(false)}
              >
                <Square className="h-3 w-3 fill-current" />
                Stop
              </Button>
            ) : (
              <>
                {cfg.mode !== 'once' && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 gap-1 px-2 text-xs"
                    disabled={sequence.steps.length === 0}
                    onClick={onRunOnce}
                  >
                    Test 1×
                  </Button>
                )}
                <Button
                  size="sm"
                  className="h-7 gap-1 bg-[#ff6d5a] px-2.5 text-xs text-white hover:bg-[#f25844]"
                  disabled={sequence.steps.length === 0}
                  onClick={() => onToggleActive(true)}
                >
                  <Play className="h-3 w-3 fill-current" />
                  {cfg.mode === 'once' ? 'Execute' : 'Activate'}
                </Button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Isolated Inspector Tabs */}
      <div className="grid shrink-0 grid-cols-4 gap-0.5 border-b border-border/50 bg-muted/20 p-1">
        {([
          { id: 'logs', label: 'Logs', icon: Terminal, count: logs.length },
          { id: 'vars', label: 'Vars', icon: Braces, count: varEntries.length },
          { id: 'node-data', label: 'Node', icon: Boxes, count: inspectedIo ? Object.keys(inspectedIo.output).length : 0 },
          { id: 'runs', label: 'Runs', icon: History, count: seqExecutions.length },
        ] as const).map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                'flex items-center justify-center gap-1 rounded-md py-1.5 text-[10.5px] font-semibold transition-all',
                tab === item.id
                  ? 'bg-background text-foreground shadow-xs ring-1 ring-border/60'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Icon className="h-3 w-3 shrink-0" />
              <span>{item.label}</span>
              {item.count > 0 && (
                <span className="font-mono text-[9.5px] opacity-70">{item.count}</span>
              )}
            </button>
          )
        })}
      </div>

      {/* Tab Body */}
      <div className="flex flex-1 min-h-0 flex-col overflow-hidden">
        {tab === 'logs' && (
          <div className="flex flex-1 min-h-0 flex-col">
            <div className="flex items-center justify-between gap-1 border-b border-border/40 px-2.5 py-1.5 shrink-0">
              <div className="flex items-center gap-0.5">
                {(['all', 'steps', 'errors'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setLogFilter(f)}
                    className={cn(
                      'rounded px-2 py-0.5 text-[10px] font-medium capitalize transition-colors',
                      logFilter === f
                        ? 'bg-primary/15 text-primary'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {f}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-0.5">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  onClick={handleCopyLogs}
                  disabled={logs.length === 0}
                  title="Copy workflow logs"
                >
                  {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  onClick={onClearLogs}
                  disabled={logs.length === 0}
                  title="Clear workflow logs"
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto px-2.5 py-2 font-mono text-[11px] leading-relaxed">
              {filteredLogs.length === 0 ? (
                <p className="py-8 text-center font-sans text-xs text-muted-foreground">
                  {logs.length === 0
                    ? `No logs for "${sequence.name}" yet.`
                    : 'No log lines match the selected filter.'}
                </p>
              ) : (
                <div className="space-y-0.5">
                  {filteredLogs.map((line, i) => {
                    const kind = classifyLine(line)
                    return (
                      <div
                        key={i}
                        className={cn(
                          'break-words rounded px-1.5 py-0.5',
                          kind === 'error' && 'bg-destructive/10 text-destructive',
                          kind === 'warn' && 'text-amber-600 dark:text-amber-400',
                          kind === 'success' && 'text-emerald-600 dark:text-emerald-400',
                          kind === 'step' && 'text-foreground',
                          kind === 'normal' && 'text-muted-foreground',
                        )}
                      >
                        {line}
                      </div>
                    )
                  })}
                  <div ref={logEndRef} />
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'vars' && (
          <div className="flex flex-1 min-h-0 flex-col">
            <div className="flex items-center justify-between border-b border-border/40 px-3 py-1.5 shrink-0">
              <span className="text-[10.5px] text-muted-foreground">
                Isolated to this workflow
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="h-6 gap-1 px-2 text-[10.5px]"
                disabled={isActive}
                onClick={onResetVars}
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </Button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto px-2 py-2 space-y-0.5">
              {varEntries.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  Run this workflow to inspect its isolated runtime variables.
                </p>
              ) : (
                <>
                  {standardVars.map(([name, value]) => (
                    <div key={name} className="flex items-start gap-2 rounded px-2 py-1 hover:bg-accent/40">
                      <code className="max-w-[44%] shrink-0 truncate font-mono text-[11px] font-semibold text-primary">
                        {name}
                      </code>
                      <span className="min-w-0 flex-1 break-words font-mono text-[11px] text-foreground/80">
                        {value === '' ? <span className="italic text-muted-foreground/60">empty</span> : value}
                      </span>
                    </div>
                  ))}
                  {standardVars.length > 0 && customVars.length > 0 && (
                    <div className="my-1 border-t border-border/50" />
                  )}
                  {customVars.map(([name, value]) => {
                    const isSecret = name.startsWith('secret.')
                    const shown = isSecret ? (value ? '••••••••' : '') : value
                    return (
                      <div key={name} className="flex items-start gap-2 rounded px-2 py-1 hover:bg-accent/40">
                        <code className="max-w-[44%] shrink-0 truncate font-mono text-[11px] font-semibold text-primary">
                          {name}
                        </code>
                        <span className="min-w-0 flex-1 break-words font-mono text-[11px] text-foreground/80">
                          {shown === '' ? <span className="italic text-muted-foreground/60">empty</span> : shown}
                        </span>
                      </div>
                    )
                  })}
                </>
              )}
            </div>
          </div>
        )}

        {tab === 'node-data' && (
          <div className="flex-1 min-h-0 overflow-y-auto">
            <NodeDataInspector
              step={inspectedStep}
              io={inspectedIo}
              onPinOutput={onPinOutput}
              onUnpinOutput={onUnpinOutput}
            />
          </div>
        )}

        {tab === 'runs' && (
          <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1.5">
            {seqExecutions.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                No execution history for &ldquo;{sequence.name}&rdquo; yet.
              </p>
            ) : (
              seqExecutions.map((ex) => {
                const open = expandedExecId === ex.id
                const dur = ex.finishedAt ? formatDuration(ex.finishedAt - ex.startedAt) : 'running'
                return (
                  <div
                    key={ex.id}
                    className="rounded-xl border border-border/50 bg-muted/15 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedExecId(open ? null : ex.id)}
                      className="flex w-full items-center gap-2 px-2.5 py-2 text-left text-xs hover:bg-muted/35"
                    >
                      {ex.status === 'running' ? (
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-primary" />
                      ) : ex.status === 'success' ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                      ) : ex.status === 'error' ? (
                        <XCircle className="h-3.5 w-3.5 shrink-0 text-destructive" />
                      ) : (
                        <CircleSlash className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-medium capitalize">{ex.status}</span>
                          <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                            {dur} · {ex.stepsRun} steps
                          </span>
                        </div>
                        <div className="text-[10px] text-muted-foreground">
                          {formatRelativeTime(ex.startedAt)}
                        </div>
                      </div>
                      <ChevronDown
                        className={cn(
                          'h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform',
                          open && 'rotate-180',
                        )}
                      />
                    </button>
                    {open && (
                      <div className="border-t border-border/40 bg-background/50 p-2 font-mono text-[10.5px]">
                        {ex.error && (
                          <div className="mb-1.5 rounded bg-destructive/10 px-2 py-1 text-destructive">
                            {ex.error}
                          </div>
                        )}
                        <div className="max-h-40 overflow-y-auto space-y-0.5 text-muted-foreground">
                          {ex.log.length === 0 ? (
                            <span className="italic">No captured log lines</span>
                          ) : (
                            ex.log.slice(-80).map((l, idx) => (
                              <div key={idx} className="break-words">
                                {l}
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>
        )}
      </div>
    </div>
  )
})
