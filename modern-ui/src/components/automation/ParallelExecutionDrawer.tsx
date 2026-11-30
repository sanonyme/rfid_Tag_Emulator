import { memo, useEffect, useMemo, useState } from 'react'
import {
  Play,
  Square,
  Clock,
  Bell,
  BellOff,
  SlidersHorizontal,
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
import { ExecutionInspectorTabs } from './ExecutionInspectorTabs'
import type { AutomationSequence, AutomationStep } from '@/lib/automation-types'
import type { AutomationVars } from '@/lib/automation-template'
import type { NodeIoRecord } from '@/lib/automation-run-insights'
import type { ExecutionRecord } from '@/lib/automation-executions'
import type { ExecutionInspectorTab } from '@/lib/automation-log-utils'
import {
  DEFAULT_PARALLEL_CONFIG,
  type ParallelRunMode,
  type ParallelWorkflowConfig,
  type ParallelWorkflowSummary,
} from '@/lib/automation-parallel-runtime'
import { cn } from '@/lib/utils'

export interface ParallelExecutionDrawerProps {
  sequence: AutomationSequence | null
  config: ParallelWorkflowConfig
  summary?: ParallelWorkflowSummary
  vars: AutomationVars
  logs: string[]
  failedNodeCount?: number
  inspectedStep: AutomationStep | null
  inspectedIo?: NodeIoRecord
  executions: ExecutionRecord[]
  onUpdateConfig: (patch: Partial<ParallelWorkflowConfig>) => void
  onToggleActive: (nextActive: boolean) => void
  onRunOnce: () => void
  onClearErrors: () => void
  onClearLogs: () => void
  onResetVars: () => void
  onPinOutput: (stepId: string, output: Record<string, string>) => void
  onUnpinOutput: (stepId: string) => void
  onExpandLogs?: () => void
  onExpandVars?: () => void
  onViewExecution?: (ex: ExecutionRecord) => void
  onReplayExecution?: (ex: ExecutionRecord) => void
  onClearFailedExecutions?: () => void
  onClearExecutions?: () => void
  activeTab?: ExecutionInspectorTab
  onTabChange?: (tab: ExecutionInspectorTab) => void
}

export const ParallelExecutionDrawer = memo(function ParallelExecutionDrawer({
  sequence,
  config,
  summary,
  vars,
  logs,
  failedNodeCount = 0,
  inspectedStep,
  inspectedIo,
  executions,
  onUpdateConfig,
  onToggleActive,
  onRunOnce,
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
  activeTab,
  onTabChange,
}: ParallelExecutionDrawerProps) {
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

  const seqExecutions = useMemo(() => {
    if (!sequence) return []
    const needle = `"${sequence.name}"`
    return executions.filter((ex) => ex.scope.includes(needle)).slice(0, 25)
  }, [executions, sequence])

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

      {/* Unified Inspector Tabs (Logs | Vars | Node | Runs) */}
      <ExecutionInspectorTabs
        scopeLabel={sequence.name}
        varsSubtitle="Isolated to this workflow"
        isRunning={isActive}
        logs={logs}
        vars={vars}
        inspectedStep={inspectedStep}
        inspectedIo={inspectedIo}
        executions={seqExecutions}
        lastError={summary?.lastError}
        failedNodeCount={failedNodeCount}
        onClearErrors={onClearErrors}
        onClearLogs={onClearLogs}
        onResetVars={onResetVars}
        onPinOutput={onPinOutput}
        onUnpinOutput={onUnpinOutput}
        onExpandLogs={onExpandLogs}
        onExpandVars={onExpandVars}
        onViewExecution={onViewExecution}
        onReplayExecution={onReplayExecution}
        onClearFailedExecutions={onClearFailedExecutions}
        onClearExecutions={onClearExecutions}
        activeTab={activeTab}
        onTabChange={onTabChange}
      />
    </div>
  )
})
