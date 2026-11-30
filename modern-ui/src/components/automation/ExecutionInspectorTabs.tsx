import { memo, useEffect, useMemo, useRef, useState } from 'react'
import {
  Terminal,
  Braces,
  Boxes,
  History,
  Copy,
  Check,
  Trash2,
  RotateCcw,
  Maximize2,
  ChevronDown,
  CheckCircle2,
  XCircle,
  Loader2,
  CircleSlash,
  Play,
  AlertCircle,
  Clock,
  Eye,
} from 'lucide-react'
import { Button } from '../ui/button'
import { Switch } from '../ui/switch'
import { NodeDataInspector } from './NodeDataInspector'
import { RunTimelinePanel } from './RunTimelinePanel'
import type { AutomationStep } from '@/lib/automation-types'
import type { AutomationVars } from '@/lib/automation-template'
import { STANDARD_AUTOMATION_VARS } from '@/lib/automation-template'
import type { NodeIoRecord } from '@/lib/automation-run-insights'
import {
  formatDuration,
  formatRelativeTime,
  type ExecutionRecord,
} from '@/lib/automation-executions'
import {
  classifyLogLine,
  countErrorLogLines,
  type ExecutionInspectorTab,
  type LogFilter,
} from '@/lib/automation-log-utils'
import { cn } from '@/lib/utils'

const STANDARD_VAR_NAMES = new Set(STANDARD_AUTOMATION_VARS.map((v) => v.name))

export interface ExecutionInspectorTabsProps {
  /** Scope label for empty states, e.g. workflow name or "this sequence" */
  scopeLabel: string
  /** Subtitle inside Vars tab header, e.g. "Isolated to this workflow" or "Shared sequence runtime" */
  varsSubtitle?: string
  isRunning: boolean
  logs: string[]
  vars: AutomationVars
  inspectedStep: AutomationStep | null
  inspectedIo?: NodeIoRecord
  executions: ExecutionRecord[]
  /** Optional active error summary string (e.g. summary.lastError or runVars.lastError) */
  lastError?: string
  /** Number of nodes currently in error state on canvas */
  failedNodeCount?: number
  /** Optional execution timeline entries (Sequence mode) */
  runPath?: NodeIoRecord[]
  onSelectTimelineStep?: (stepId: string) => void
  /** Optional Detail logging toggle (Sequence mode) */
  fullActivityLog?: boolean
  onToggleFullActivityLog?: (enabled: boolean) => void
  /** Clear ONLY errors (error lines, lastError, failed canvas node badges & failed status) */
  onClearErrors: () => void
  /** Clear ALL logs (and idle error banner) */
  onClearLogs: () => void
  onResetVars: () => void
  onPinOutput: (stepId: string, output: Record<string, string>) => void
  onUnpinOutput: (stepId: string) => void
  /** Optional handlers for expanded modals and run history management */
  onExpandLogs?: () => void
  onExpandVars?: () => void
  onViewExecution?: (ex: ExecutionRecord) => void
  onReplayExecution?: (ex: ExecutionRecord) => void
  onClearFailedExecutions?: () => void
  onClearExecutions?: () => void
  activeTab?: ExecutionInspectorTab
  onTabChange?: (tab: ExecutionInspectorTab) => void
}

export const ExecutionInspectorTabs = memo(function ExecutionInspectorTabs({
  scopeLabel,
  varsSubtitle = 'Runtime variables',
  isRunning,
  logs,
  vars,
  inspectedStep,
  inspectedIo,
  executions,
  lastError,
  failedNodeCount = 0,
  runPath = [],
  onSelectTimelineStep,
  fullActivityLog = true,
  onToggleFullActivityLog,
  onClearErrors,
  onClearLogs,
  onResetVars,
  onPinOutput,
  onUnpinOutput,
  onExpandLogs,
  onExpandVars,
  onViewExecution,
  onReplayExecution,
  onClearFailedExecutions,
  onClearExecutions,
  activeTab: controlledTab,
  onTabChange,
}: ExecutionInspectorTabsProps) {
  const [internalTab, setInternalTab] = useState<ExecutionInspectorTab>('logs')
  const tab = controlledTab ?? internalTab
  const setTab = (t: ExecutionInspectorTab) => {
    setInternalTab(t)
    onTabChange?.(t)
  }

  const [logFilter, setLogFilter] = useState<LogFilter>('all')
  const [logSubView, setLogSubView] = useState<'log' | 'timeline'>('log')
  const [copied, setCopied] = useState(false)
  const [expandedExecId, setExpandedExecId] = useState<string | null>(null)
  const logEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (tab === 'logs' && logSubView === 'log') {
      logEndRef.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [logs.length, tab, logSubView])

  const errorLineCount = useMemo(() => countErrorLogLines(logs), [logs])
  const hasErrors = Boolean(lastError || errorLineCount > 0 || failedNodeCount > 0)
  const failedExecCount = useMemo(
    () => executions.filter((e) => e.status === 'error').length,
    [executions],
  )

  const filteredLogs = useMemo(() => {
    if (logFilter === 'all') return logs
    if (logFilter === 'errors') {
      return logs.filter((l) => {
        const c = classifyLogLine(l)
        return c === 'error' || c === 'warn'
      })
    }
    return logs.filter((l) => {
      const c = classifyLogLine(l)
      return c === 'step' || c === 'success' || c === 'error'
    })
  }, [logs, logFilter])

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

  return (
    <div className="flex flex-1 min-h-0 flex-col overflow-hidden">
      {/* Unified Active Error Banner (Sequence & Parallel) */}
      {hasErrors && (
        <div className="shrink-0 flex items-start gap-2 border-b border-destructive/30 bg-destructive/10 px-3 py-2 text-[11px] text-destructive">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="font-semibold leading-tight">
              {failedNodeCount > 0
                ? `${failedNodeCount} failed ${failedNodeCount === 1 ? 'node' : 'nodes'}`
                : errorLineCount > 0
                  ? `${errorLineCount} ${errorLineCount === 1 ? 'error' : 'errors'} logged`
                  : 'Execution error'}
            </div>
            {lastError && (
              <p className="mt-0.5 line-clamp-2 break-words font-mono text-[10.5px] opacity-90" title={lastError}>
                {lastError}
              </p>
            )}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClearErrors}
            className="h-6 shrink-0 gap-1 rounded-md border border-destructive/30 bg-background/70 px-2 text-[10px] font-semibold text-destructive hover:bg-destructive hover:text-destructive-foreground"
            title="Clear error status, failed node badges, and error log lines"
          >
            <XCircle className="h-3 w-3" />
            Clear Errors
          </Button>
        </div>
      )}

      {/* Unified 4-Tab Bar (Logs | Vars | Node | Runs) */}
      <div className="grid shrink-0 grid-cols-4 gap-0.5 border-b border-border/50 bg-muted/20 p-1">
        {([
          { id: 'logs', label: 'Logs', icon: Terminal, count: logs.length, hasAlert: hasErrors },
          { id: 'vars', label: 'Vars', icon: Braces, count: varEntries.length, hasAlert: false },
          {
            id: 'node-data',
            label: 'Node',
            icon: Boxes,
            count: inspectedIo ? Object.keys(inspectedIo.output).length : 0,
            hasAlert: Boolean(inspectedIo?.error),
          },
          { id: 'runs', label: 'Runs', icon: History, count: executions.length, hasAlert: false },
        ] as const).map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                'relative flex items-center justify-center gap-1 rounded-md py-1.5 text-[10.5px] font-semibold transition-all',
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
              {item.hasAlert && (
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-destructive" />
              )}
            </button>
          )
        })}
      </div>

      {/* Tab Body */}
      <div className="flex flex-1 min-h-0 flex-col overflow-hidden">
        {tab === 'logs' && (
          <div className="flex flex-1 min-h-0 flex-col">
            {/* Logs Filter & Clear Controls */}
            <div className="flex flex-wrap items-center justify-between gap-1 border-b border-border/40 px-2.5 py-1.5 shrink-0">
              <div className="flex items-center gap-0.5">
                {(['all', 'steps', 'errors'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => {
                      setLogSubView('log')
                      setLogFilter(f)
                    }}
                    className={cn(
                      'rounded px-2 py-0.5 text-[10px] font-medium capitalize transition-colors',
                      logSubView === 'log' && logFilter === f
                        ? f === 'errors' && errorLineCount > 0
                          ? 'bg-destructive/15 text-destructive'
                          : 'bg-primary/15 text-primary'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {f}
                    {f === 'errors' && errorLineCount > 0 && (
                      <span className="ml-1 font-mono text-[9.5px] font-bold">{errorLineCount}</span>
                    )}
                  </button>
                ))}
                {runPath.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setLogSubView((v) => (v === 'timeline' ? 'log' : 'timeline'))}
                    className={cn(
                      'ml-0.5 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors',
                      logSubView === 'timeline'
                        ? 'bg-primary/15 text-primary'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                    title="View execution timeline"
                  >
                    <Clock className="h-2.5 w-2.5" />
                    Timeline
                  </button>
                )}
              </div>

              <div className="flex items-center gap-0.5">
                {onToggleFullActivityLog && (
                  <label
                    className="mr-0.5 flex cursor-pointer items-center gap-1 rounded border border-border/50 bg-background/60 px-1.5 py-0.5"
                    title="Record detailed step logs"
                  >
                    <Switch
                      checked={fullActivityLog}
                      onCheckedChange={onToggleFullActivityLog}
                      className="h-3.5 w-6 [&>span]:h-2.5 [&>span]:w-2.5 [&>span]:data-[state=checked]:translate-x-2.5"
                    />
                    <span className="text-[9.5px] font-medium text-muted-foreground">Detail</span>
                  </label>
                )}
                {hasErrors && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 gap-1 px-1.5 text-[10px] text-destructive hover:bg-destructive/10 hover:text-destructive"
                    onClick={onClearErrors}
                    title="Clear errors & failed node states"
                  >
                    <XCircle className="h-3 w-3" />
                    <span className="hidden sm:inline">Errors</span>
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 gap-1 px-1.5 text-[10px] text-muted-foreground hover:text-foreground"
                  onClick={onClearLogs}
                  disabled={logs.length === 0 && !hasErrors && runPath.length === 0}
                  title="Clear all logs"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Clear</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  onClick={() => void handleCopyLogs()}
                  disabled={logs.length === 0}
                  title="Copy logs"
                >
                  {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                </Button>
                {onExpandLogs && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    onClick={onExpandLogs}
                    title="Expand logs"
                  >
                    <Maximize2 className="h-3 w-3" />
                  </Button>
                )}
              </div>
            </div>

            {logSubView === 'timeline' && runPath.length > 0 ? (
              <div className="flex-1 min-h-0 overflow-y-auto">
                <RunTimelinePanel
                  path={runPath}
                  onSelectStep={(stepId) => onSelectTimelineStep?.(stepId)}
                />
              </div>
            ) : (
              <div className="flex-1 min-h-0 overflow-y-auto px-2.5 py-2 font-mono text-[11px] leading-relaxed">
                {filteredLogs.length === 0 ? (
                  <p className="py-8 text-center font-sans text-xs text-muted-foreground">
                    {logs.length === 0
                      ? !fullActivityLog
                        ? 'Detail logging is off — enable Detail to record runs.'
                        : `No logs for "${scopeLabel}" yet.`
                      : `No ${logFilter} lines match the current filter.`}
                  </p>
                ) : (
                  <div className="space-y-0.5">
                    {filteredLogs.map((line, i) => {
                      const kind = classifyLogLine(line)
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
            )}
          </div>
        )}

        {tab === 'vars' && (
          <div className="flex flex-1 min-h-0 flex-col">
            <div className="flex items-center justify-between border-b border-border/40 px-3 py-1.5 shrink-0">
              <span className="text-[10.5px] text-muted-foreground">{varsSubtitle}</span>
              <div className="flex items-center gap-1">
                {onExpandVars && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    onClick={onExpandVars}
                    title="Expand variables"
                  >
                    <Maximize2 className="h-3 w-3" />
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 gap-1 px-2 text-[10.5px]"
                  disabled={isRunning}
                  onClick={onResetVars}
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </Button>
              </div>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto px-2 py-2 space-y-0.5">
              {varEntries.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  Run to inspect runtime variables.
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
          <div className="flex flex-1 min-h-0 flex-col">
            <div className="flex items-center justify-between gap-1 border-b border-border/40 px-2.5 py-1.5 shrink-0">
              <span className="text-[10.5px] text-muted-foreground">
                {executions.length} {executions.length === 1 ? 'run' : 'runs'}
                {failedExecCount > 0 && (
                  <span className="ml-1 font-medium text-destructive">· {failedExecCount} failed</span>
                )}
              </span>
              <div className="flex items-center gap-0.5">
                {failedExecCount > 0 && onClearFailedExecutions && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 gap-1 px-1.5 text-[10px] text-destructive hover:bg-destructive/10 hover:text-destructive"
                    disabled={isRunning}
                    onClick={onClearFailedExecutions}
                    title="Remove failed runs from history"
                  >
                    <XCircle className="h-3 w-3" />
                    Clear Failed
                  </Button>
                )}
                {executions.length > 0 && onClearExecutions && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 gap-1 px-1.5 text-[10px] text-muted-foreground hover:text-foreground"
                    disabled={isRunning}
                    onClick={onClearExecutions}
                    title="Clear all run history"
                  >
                    <Trash2 className="h-3 w-3" />
                    Clear
                  </Button>
                )}
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1.5">
              {executions.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  No execution history for &ldquo;{scopeLabel}&rdquo; yet.
                </p>
              ) : (
                executions.map((ex) => {
                  const open = expandedExecId === ex.id
                  const dur = ex.finishedAt ? formatDuration(ex.finishedAt - ex.startedAt) : 'running'
                  const canReplay = Boolean(ex.path && ex.path.length > 0 && !isRunning && onReplayExecution)
                  return (
                    <div
                      key={ex.id}
                      className="rounded-xl border border-border/50 bg-muted/15 overflow-hidden"
                    >
                      <div className="flex items-center">
                        <button
                          type="button"
                          onClick={() => setExpandedExecId(open ? null : ex.id)}
                          className="flex min-w-0 flex-1 items-center gap-2 px-2.5 py-2 text-left text-xs hover:bg-muted/35"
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
                              <span className="truncate font-medium">{ex.scope}</span>
                              <span className="shrink-0 font-mono text-[10px] text-muted-foreground tabular-nums">
                                {dur} · {ex.stepsRun}s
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
                        {onViewExecution && (
                          <button
                            type="button"
                            onClick={() => onViewExecution(ex)}
                            title="Open full execution detail"
                            className="shrink-0 rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                          >
                            <Eye className="h-3 w-3" />
                          </button>
                        )}
                        {canReplay && (
                          <button
                            type="button"
                            onClick={() => onReplayExecution?.(ex)}
                            title="Replay this run on the canvas"
                            className="mr-1.5 shrink-0 rounded p-1 text-muted-foreground hover:bg-primary/15 hover:text-primary"
                          >
                            <Play className="h-3 w-3" />
                          </button>
                        )}
                      </div>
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
                              ex.log.slice(-80).map((l, idx) => {
                                const k = classifyLogLine(l)
                                return (
                                  <div
                                    key={idx}
                                    className={cn(
                                      'break-words',
                                      k === 'error' && 'text-destructive',
                                      k === 'warn' && 'text-amber-600 dark:text-amber-400',
                                      k === 'success' && 'text-emerald-600 dark:text-emerald-400',
                                    )}
                                  >
                                    {l}
                                  </div>
                                )
                              })
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
})
