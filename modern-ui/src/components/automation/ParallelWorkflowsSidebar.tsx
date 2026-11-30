import { memo, useEffect, useMemo, useState } from 'react'
import {
  Workflow,
  Boxes,
  LayoutTemplate,
  Plus,
  Search,
  Sparkles,
  Upload,
  Download,
  Copy,
  Trash2,
  ArrowLeftRight,
  AlertTriangle,
  Play,
  Square,
  LayoutGrid,
  GitBranch,
  Clock,
  CheckCircle2,
  XCircle,
} from 'lucide-react'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Switch } from '../ui/switch'
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip'
import { NodeLibraryDrawer, WorkflowTemplatesDrawer } from './NodeLibrarySidebar'
import type { ActionType, AutomationSequence } from '@/lib/automation-types'
import type { AutomationSnippet } from '@/lib/automation-snippets'
import {
  DEFAULT_PARALLEL_CONFIG,
  formatParallelModeShort,
  type ParallelWorkflowConfig,
  type ParallelWorkflowSummary,
} from '@/lib/automation-parallel-runtime'
import { cn } from '@/lib/utils'

type StatusFilter = 'all' | 'active' | 'error'

export interface ParallelWorkflowsSidebarProps {
  sequences: AutomationSequence[]
  selectedSequenceId: string | null
  onSelectSequence: (seqId: string) => void
  viewMode: 'canvas' | 'overview'
  onChangeViewMode: (mode: 'canvas' | 'overview') => void
  leftTab: 'sequences' | 'nodes' | 'templates'
  onChangeLeftTab: (tab: 'sequences' | 'nodes' | 'templates') => void
  configs: Record<string, ParallelWorkflowConfig>
  summaries: Record<string, ParallelWorkflowSummary>
  issuesCountBySeqId: Map<string, { errors: number; warnings: number }>
  editingSeqId: string | null
  editingSeqName: string
  onStartRename: (seq: AutomationSequence) => void
  onChangeEditName: (name: string) => void
  onCommitRename: (seqId: string, name: string) => void
  onCancelRename: () => void
  onToggleWorkflowActive: (seqId: string, nextActive: boolean) => void
  onRunOnceWorkflow: (seqId: string) => void
  onStopAll: () => void
  onAddSequence: () => void
  onCloneSequence: (seqId: string) => void
  onDeleteSequence: (seqId: string) => void
  onOpenIo: (seqId: string) => void
  onLoadDemo: () => void
  onTriggerImport: () => void
  onExportWorkflow: () => void
  onAddNode: (type: ActionType) => void
  onInsertTemplate: (seqs: AutomationSequence[], name: string) => void
  snippets: AutomationSnippet[]
  onInsertSnippet: (snippet: AutomationSnippet) => void
  onDeleteSnippet: (id: string) => void
}

export const ParallelWorkflowsSidebar = memo(function ParallelWorkflowsSidebar({
  sequences,
  selectedSequenceId,
  onSelectSequence,
  viewMode,
  onChangeViewMode,
  leftTab,
  onChangeLeftTab,
  configs,
  summaries,
  issuesCountBySeqId,
  editingSeqId,
  editingSeqName,
  onStartRename,
  onChangeEditName,
  onCommitRename,
  onCancelRename,
  onToggleWorkflowActive,
  onRunOnceWorkflow,
  onStopAll,
  onAddSequence,
  onCloneSequence,
  onDeleteSequence,
  onOpenIo,
  onLoadDemo,
  onTriggerImport,
  onExportWorkflow,
  onAddNode,
  onInsertTemplate,
  snippets,
  onInsertSnippet,
  onDeleteSnippet,
}: ParallelWorkflowsSidebarProps) {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [folderFilter, setFolderFilter] = useState<string>('all')

  const folders = useMemo(() => {
    const set = new Set<string>()
    for (const s of sequences) {
      if (s.folder?.trim()) set.add(s.folder.trim())
    }
    return Array.from(set).sort()
  }, [sequences])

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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return sequences.filter((s) => {
      if (folderFilter !== 'all' && (s.folder?.trim() || '') !== folderFilter) return false
      if (q) {
        const hay = `${s.name} ${s.folder ?? ''} ${(s.tags ?? []).join(' ')}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      const sum = summaries[s.id]
      if (statusFilter === 'active' && !sum?.active) return false
      if (statusFilter === 'error' && sum?.status !== 'error') return false
      return true
    })
  }, [sequences, search, statusFilter, folderFilter, summaries])

  return (
    <div className="flex h-full min-h-0 flex-col bg-card/70">
      {/* Top Segmented Switcher */}
      <div className="grid grid-cols-3 gap-1 border-b border-border/50 bg-muted/20 p-1.5">
        <button
          type="button"
          onClick={() => onChangeLeftTab('sequences')}
          className={cn(
            'flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold transition-all',
            leftTab === 'sequences'
              ? 'bg-background text-foreground shadow-sm ring-1 ring-border/60'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <Workflow className="h-3.5 w-3.5" />
          <span>Workflows</span>
          {activeCount > 0 && (
            <span className="rounded-full bg-emerald-500/20 px-1.5 py-px font-mono text-[9.5px] font-bold text-emerald-600 dark:text-emerald-400">
              {activeCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => onChangeLeftTab('nodes')}
          className={cn(
            'flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold transition-all',
            leftTab === 'nodes'
              ? 'bg-background text-foreground shadow-sm ring-1 ring-border/60'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <Boxes className="h-3.5 w-3.5" />
          Nodes
        </button>
        <button
          type="button"
          onClick={() => onChangeLeftTab('templates')}
          className={cn(
            'flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold transition-all',
            leftTab === 'templates'
              ? 'bg-background text-foreground shadow-sm ring-1 ring-border/60'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <LayoutTemplate className="h-3.5 w-3.5" />
          Templates
        </button>
      </div>

      {leftTab === 'sequences' && (
        <>
          {/* n8n View Toggle (Canvas / Dashboard) + Toolbar */}
          <div className="space-y-2 border-b border-border/50 px-2.5 py-2">
            <div className="flex items-center justify-between gap-1">
              <div className="inline-flex items-center rounded-lg border border-border/60 bg-muted/35 p-0.5">
                <button
                  type="button"
                  onClick={() => onChangeViewMode('canvas')}
                  className={cn(
                    'flex items-center gap-1 rounded-md px-2 py-1 text-[10.5px] font-semibold transition-colors',
                    viewMode === 'canvas'
                      ? 'bg-background text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <GitBranch className="h-3 w-3" />
                  Editor
                </button>
                <button
                  type="button"
                  onClick={() => onChangeViewMode('overview')}
                  className={cn(
                    'flex items-center gap-1 rounded-md px-2 py-1 text-[10.5px] font-semibold transition-colors',
                    viewMode === 'overview'
                      ? 'bg-background text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <LayoutGrid className="h-3 w-3" />
                  All ({sequences.length})
                </button>
              </div>

              <div className="flex items-center gap-0.5">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-6 w-6 text-primary" onClick={onLoadDemo}>
                      <Sparkles className="h-3.5 w-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">Load demo workflows</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-6 w-6" onClick={onTriggerImport}>
                      <Upload className="h-3.5 w-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">Import workflow JSON</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-6 w-6" onClick={onExportWorkflow} disabled={sequences.length === 0}>
                      <Download className="h-3.5 w-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">Export workflow JSON</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-6 w-6" onClick={onAddSequence}>
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">New independent workflow</TooltipContent>
                </Tooltip>
              </div>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search workflows…"
                className="h-7 pl-8 text-xs"
              />
            </div>

            <div className="flex items-center gap-1">
              {(['all', 'active', 'error'] as const).map((tab) => {
                const count =
                  tab === 'all' ? sequences.length : tab === 'active' ? activeCount : errorCount
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setStatusFilter(tab)}
                    className={cn(
                      'flex-1 rounded-md px-2 py-0.5 text-[10px] font-semibold capitalize transition-colors',
                      statusFilter === tab
                        ? 'bg-primary/15 text-primary'
                        : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                    )}
                  >
                    {tab}
                    {count > 0 && <span className="ml-1 font-mono opacity-75">{count}</span>}
                  </button>
                )
              })}
            </div>

            {folders.length > 0 && (
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => setFolderFilter('all')}
                  className={cn(
                    'shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium border transition-colors',
                    folderFilter === 'all'
                      ? 'border-primary/50 bg-primary/15 text-primary'
                      : 'border-border/50 text-muted-foreground hover:text-foreground',
                  )}
                >
                  All folders
                </button>
                {folders.map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFolderFilter(f)}
                    className={cn(
                      'shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium border transition-colors',
                      folderFilter === f
                        ? 'border-primary/50 bg-primary/15 text-primary'
                        : 'border-border/50 text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {f}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Workflow Cards List */}
          <div className="flex-1 min-h-0 overflow-y-auto px-2 py-2 space-y-1.5">
            {filtered.length === 0 ? (
              <div className="px-3 py-8 text-center">
                <p className="mb-3 text-xs text-muted-foreground">
                  {sequences.length === 0 ? 'No workflows yet' : 'No matching workflows'}
                </p>
                {sequences.length === 0 && (
                  <Button variant="outline" size="sm" onClick={onAddSequence} className="w-full">
                    <Plus className="mr-1.5 h-3.5 w-3.5" />
                    Create Workflow
                  </Button>
                )}
              </div>
            ) : (
              filtered.map((seq) => {
                const cfg = configs[seq.id] ?? DEFAULT_PARALLEL_CONFIG
                const sum = summaries[seq.id]
                const isSelected = selectedSequenceId === seq.id && viewMode === 'canvas'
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
                    onClick={() => {
                      if (editingSeqId !== seq.id) {
                        onSelectSequence(seq.id)
                        if (viewMode !== 'canvas') onChangeViewMode('canvas')
                      }
                    }}
                    onDoubleClick={() => onStartRename(seq)}
                    className={cn(
                      'group relative flex flex-col gap-1.5 rounded-xl border p-2.5 cursor-pointer transition-all duration-150',
                      isSelected
                        ? 'border-primary/45 bg-primary/8 shadow-xs'
                        : 'border-border/50 bg-background/55 hover:border-border hover:bg-muted/40',
                      isActive && 'ring-1 ring-emerald-500/45',
                      isError && !isActive && 'border-destructive/35',
                    )}
                  >
                    {/* Left Accent Bar */}
                    <span
                      className={cn(
                        'pointer-events-none absolute inset-y-2 left-0 w-0.5 rounded-full transition-colors',
                        isRunning
                          ? 'bg-emerald-500'
                          : isWaiting
                            ? 'bg-amber-500'
                            : isError
                              ? 'bg-destructive'
                              : isSelected
                                ? 'bg-primary'
                                : 'bg-transparent',
                      )}
                    />

                    {/* Row 1: Title + n8n Active Switch */}
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="flex min-w-0 flex-1 items-center gap-1.5">
                        {isRunning ? (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500 animate-pulse" title="Running" />
                        ) : isWaiting ? (
                          <Clock className="h-3 w-3 shrink-0 text-amber-500" />
                        ) : isError ? (
                          <XCircle className="h-3 w-3 shrink-0 text-destructive" />
                        ) : isSuccess ? (
                          <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-500/80" />
                        ) : (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-muted-foreground/30" />
                        )}

                        {editingSeqId === seq.id ? (
                          <Input
                            value={editingSeqName}
                            onChange={(e) => onChangeEditName(e.target.value)}
                            onBlur={() => onCommitRename(seq.id, editingSeqName)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') onCommitRename(seq.id, editingSeqName)
                              if (e.key === 'Escape') onCancelRename()
                            }}
                            className="h-6 flex-1 min-w-0 text-xs"
                            onClick={(e) => e.stopPropagation()}
                            autoFocus
                          />
                        ) : (
                          <div className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-semibold text-foreground">{seq.name}</span>
                            {(seq.folder || (seq.tags && seq.tags.length > 0)) && (
                              <div className="mt-0.5 flex flex-wrap items-center gap-1">
                                {seq.folder && (
                                  <span className="rounded bg-muted px-1 py-px text-[9px] font-medium text-muted-foreground">
                                    {seq.folder}
                                  </span>
                                )}
                                {(seq.tags ?? []).slice(0, 3).map((tag) => (
                                  <span key={tag} className="rounded bg-primary/10 px-1 py-px font-mono text-[9px] text-primary">
                                    #{tag}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* n8n Active Toggle */}
                      <div
                        className="flex shrink-0 items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                        title={
                          seq.steps.length === 0
                            ? 'Add nodes before running'
                            : isActive
                              ? `Stop "${seq.name}"`
                              : `Activate "${seq.name}" (${formatParallelModeShort(cfg)})`
                        }
                      >
                        <Switch
                          checked={isActive}
                          disabled={seq.steps.length === 0}
                          onCheckedChange={(checked) => onToggleWorkflowActive(seq.id, checked)}
                          className="h-4 w-7 data-[state=checked]:bg-emerald-500 [&>span]:h-3 [&>span]:w-3 [&>span]:data-[state=checked]:translate-x-3"
                          aria-label={`Toggle ${seq.name}`}
                        />
                      </div>
                    </div>

                    {/* Row 2: Metadata & Hover Actions */}
                    <div className="flex items-center justify-between gap-1 text-[10px] text-muted-foreground">
                      <div className="flex min-w-0 items-center gap-1.5 truncate">
                        <span className="rounded bg-muted/80 px-1.5 py-px font-mono text-[9.5px]">
                          {seq.steps.length} {seq.steps.length === 1 ? 'node' : 'nodes'}
                        </span>
                        <span className="rounded bg-muted/60 px-1.5 py-px font-medium">
                          {formatParallelModeShort(cfg)}
                        </span>
                        {isWaiting && waitSec !== null ? (
                          <span className="font-mono text-amber-600 dark:text-amber-400 tabular-nums">
                            next {waitSec}s
                          </span>
                        ) : sum && sum.iterations > 0 ? (
                          <span className="font-mono tabular-nums text-foreground/75">
                            #{sum.iterations}
                          </span>
                        ) : null}
                        {issues && (
                          <span
                            className={cn(
                              'shrink-0',
                              issues.errors > 0 ? 'text-destructive' : 'text-amber-500',
                            )}
                            title={`${issues.errors} error(s), ${issues.warnings} warning(s)`}
                          >
                            <AlertTriangle className="h-3 w-3" />
                          </span>
                        )}
                      </div>

                      <div
                        className={cn(
                          'flex shrink-0 items-center gap-0.5 transition-opacity',
                          isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100',
                        )}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {!isActive && (
                          <button
                            type="button"
                            disabled={seq.steps.length === 0}
                            className="rounded p-0.5 text-emerald-600 hover:bg-emerald-500/15 dark:text-emerald-400 disabled:opacity-30"
                            title={`Run "${seq.name}" once`}
                            onClick={() => onRunOnceWorkflow(seq.id)}
                          >
                            <Play className="h-3 w-3 fill-current" />
                          </button>
                        )}
                        <button
                          type="button"
                          className="rounded p-0.5 hover:bg-muted"
                          title="Configure inputs & outputs"
                          onClick={() => onOpenIo(seq.id)}
                        >
                          <ArrowLeftRight className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          className="rounded p-0.5 hover:bg-muted"
                          title="Duplicate workflow"
                          onClick={() => onCloneSequence(seq.id)}
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          className="rounded p-0.5 text-destructive hover:bg-destructive/15"
                          title="Delete workflow"
                          onClick={() => onDeleteSequence(seq.id)}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>

          {/* Sticky Bottom Active Summary Bar */}
          {activeCount > 0 && (
            <div className="flex items-center justify-between gap-2 border-t border-border/50 bg-emerald-500/8 px-3 py-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                {activeCount} of {sequences.length} active
              </div>
              <Button
                size="sm"
                variant="destructive"
                className="h-6 gap-1 rounded-md px-2 text-[10.5px]"
                onClick={onStopAll}
              >
                <Square className="h-2.5 w-2.5 fill-current" />
                Stop All
              </Button>
            </div>
          )}
        </>
      )}

      {leftTab === 'nodes' && (
        <NodeLibraryDrawer
          disabled={!selectedSequenceId}
          onAddNode={onAddNode}
        />
      )}

      {leftTab === 'templates' && (
        <WorkflowTemplatesDrawer
          onInsertSequences={onInsertTemplate}
          onLoadFullDemo={onLoadDemo}
          snippets={snippets}
          onInsertSnippet={onInsertSnippet}
          onDeleteSnippet={onDeleteSnippet}
        />
      )}
    </div>
  )
})
