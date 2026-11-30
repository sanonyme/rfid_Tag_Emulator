import { useState, type MouseEvent as ReactMouseEvent, type RefObject } from 'react'
import { Button } from '../ui/button'
import { cn } from '@/lib/utils'
import {
  AlertCircle,
  BarChart3,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Database,
  Download,
  FileSearch,
  History,
  Loader2,
  Package,
  Play,
  Plus,
  Search,
  Table2,
  Terminal,
  Wand2,
  Workflow,
  X,
} from 'lucide-react'
import { PortaledAnchoredMenu } from '../ui/portaled-anchored-menu'
import { IconAction, ToolbarSep } from './DbSurfaces'
import { DbResultChart } from './DbResultChart'
import type { QueryHistoryEntry, QueryTab } from './db-tab-shared'
import { BUILTIN_QUERIES, type BuiltinQueryId } from './db-builtin-queries'

export interface SqlMultiResultSet {
  sql: string
  columns: string[]
  rows: Record<string, unknown>[]
  affectedRows: number
  message: string
  durationMs: number
  error?: string
}

export interface DbSqlPanelProps {
  height: number
  collapsed: boolean
  onToggleCollapsed: () => void
  editorRef: RefObject<HTMLDivElement>
  queryTabs: QueryTab[]
  activeTabId: string
  onSwitchTab: (id: string) => void
  onAddTab: () => void
  onRemoveTab: (id: string) => void
  selectedDb: string
  queryTime: number
  queryRunning: boolean
  showQueryResults: boolean
  queryColumns: string[]
  queryRows: any[]
  queryMessage: string
  queryError: string
  queryHistory: QueryHistoryEntry[]
  showHistory: boolean
  historyBtnRef: RefObject<HTMLButtonElement>
  onToggleHistory: (e: ReactMouseEvent<HTMLButtonElement>) => void
  onClearHistory: () => void
  onPickHistory: (sql: string) => void
  showBuiltinQueries: boolean
  builtinBtnRef: RefObject<HTMLButtonElement>
  onToggleBuiltinQueries: (e: ReactMouseEvent<HTMLButtonElement>) => void
  onPickBuiltinQuery: (id: BuiltinQueryId) => void
  packingOpen: boolean
  onOpenPackingLookup: () => void
  onExportResultsCsv: () => void
  onClearResults: () => void
  onPrettify: () => void
  onExplain: () => void
  onRun: () => void
  onOpenSavedQueries?: () => void
  onAutomateQuery?: () => void
  multiResults?: SqlMultiResultSet[]
}

export function DbSqlPanel({
  height,
  collapsed,
  onToggleCollapsed,
  editorRef,
  queryTabs,
  activeTabId,
  onSwitchTab,
  onAddTab,
  onRemoveTab,
  selectedDb,
  queryTime,
  queryRunning,
  showQueryResults,
  queryColumns,
  queryRows,
  queryMessage,
  queryError,
  queryHistory,
  showHistory,
  historyBtnRef,
  onToggleHistory,
  onClearHistory,
  onPickHistory,
  showBuiltinQueries,
  builtinBtnRef,
  onToggleBuiltinQueries,
  onPickBuiltinQuery,
  packingOpen,
  onOpenPackingLookup,
  onExportResultsCsv,
  onClearResults,
  onPrettify,
  onExplain,
  onRun,
  onOpenSavedQueries,
  onAutomateQuery,
  multiResults,
}: DbSqlPanelProps) {
  const [resultView, setResultView] = useState<'table' | 'chart'>('table')
  const [activeMultiIdx, setActiveMultiIdx] = useState(0)
  const effectiveMulti = multiResults && multiResults.length > 1 ? multiResults : null
  const activeMultiSet = effectiveMulti ? (effectiveMulti[activeMultiIdx] ?? effectiveMulti[0]) : null
  const displayColumns = activeMultiSet ? activeMultiSet.columns : queryColumns
  const displayRows = activeMultiSet ? activeMultiSet.rows : queryRows
  const displayMessage = activeMultiSet ? activeMultiSet.message : queryMessage
  const displayError = activeMultiSet ? (activeMultiSet.error ?? '') : queryError
  const showResultGrid = showQueryResults && displayColumns.length > 0
  const showResultBanner = showQueryResults && (displayError || (displayMessage && displayColumns.length === 0))
  const activeTab = queryTabs.find((t) => t.id === activeTabId)

  return (
    <div
      className={cn(
        'flex shrink-0 flex-col overflow-hidden border-t border-border/60 bg-card/60',
        collapsed && 'h-auto',
      )}
      style={collapsed ? undefined : { height }}
      data-tour="tour-db-sql-panel"
    >
      {/* Docked Console Header (exact h-10 = 40px) */}
      <div className={cn('flex h-10 shrink-0 items-center bg-muted/15', !collapsed && 'border-b border-border/50')}>
        {collapsed ? (
          <button
            type="button"
            onClick={onToggleCollapsed}
            className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-2 px-3.5 text-left text-xs transition-colors hover:bg-accent/40"
            title="Expand SQL panel"
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-background/80 ring-1 ring-border/50">
              <Terminal className="h-3.5 w-3.5 text-primary" />
            </span>
            <span className="shrink-0 font-semibold text-foreground">SQL Console</span>
            {activeTab && <span className="truncate font-mono text-muted-foreground">{activeTab.name}</span>}
            {selectedDb && (
              <span className="ml-auto flex shrink-0 items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground">
                <Database className="h-2.5 w-2.5 text-amber-500" />
                {selectedDb}
              </span>
            )}
          </button>
        ) : (
          <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto px-2.5 py-1.5">
            {queryTabs.map((tab) => {
              const isAct = activeTabId === tab.id
              return (
                <button
                  key={tab.id}
                  onClick={() => onSwitchTab(tab.id)}
                  className={cn(
                    'flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                    isAct
                      ? 'bg-primary/15 text-primary font-semibold'
                      : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                  )}
                >
                  <Terminal className={cn('h-3 w-3 shrink-0', isAct ? 'text-primary' : 'opacity-60')} />
                  <span>{tab.name}</span>
                  {queryTabs.length > 1 && (
                    <span
                      onClick={(e) => {
                        e.stopPropagation()
                        onRemoveTab(tab.id)
                      }}
                      className="rounded p-0.5 transition-colors hover:bg-destructive/15 hover:text-destructive"
                    >
                      <X className="h-3 w-3" />
                    </span>
                  )}
                </button>
              )
            })}
            <button
              onClick={onAddTab}
              className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              title="New query tab"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="flex shrink-0 items-center gap-1 px-2.5">
          {!collapsed && (
            <>
              {queryTime > 0 && (
                <span className="mr-1 inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 font-mono text-[10px] tabular-nums text-muted-foreground">
                  <Clock className="h-2.5 w-2.5" />
                  {queryTime}ms
                </span>
              )}
              {selectedDb && (
                <span className="mr-1 hidden items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground sm:inline-flex">
                  <Database className="h-2.5 w-2.5 text-amber-500" />
                  {selectedDb}
                </span>
              )}

              <div className="inline-flex items-center gap-0.5">
                <IconAction
                  icon={Search}
                  label="Built-in lookups"
                  active={showBuiltinQueries}
                  buttonRef={builtinBtnRef}
                  onClick={onToggleBuiltinQueries}
                />
                <IconAction
                  icon={Package}
                  label="Order / carton packing list"
                  active={packingOpen}
                  onClick={(e) => {
                    e.stopPropagation()
                    onOpenPackingLookup()
                  }}
                />
                <PortaledAnchoredMenu
                  anchorRef={builtinBtnRef}
                  open={showBuiltinQueries}
                  className="w-80 rounded-xl border border-border/75 bg-popover/98 shadow-2xl backdrop-blur-sm"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="sticky top-0 border-b border-border/60 bg-popover/98 px-3.5 py-2 text-xs font-bold backdrop-blur-sm">
                    Built-in lookups
                  </div>
                  {BUILTIN_QUERIES.map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => onPickBuiltinQuery(q.id)}
                      className="w-full cursor-pointer border-b border-border/40 px-3.5 py-2.5 text-left transition-colors last:border-0 hover:bg-accent/60"
                    >
                      <div className="text-xs font-semibold text-foreground">{q.label}</div>
                      <div className="mt-0.5 text-[10.5px] text-muted-foreground">{q.description}</div>
                    </button>
                  ))}
                </PortaledAnchoredMenu>

                <IconAction
                  icon={History}
                  label="Query history"
                  active={showHistory}
                  buttonRef={historyBtnRef}
                  onClick={onToggleHistory}
                />
                <PortaledAnchoredMenu
                  anchorRef={historyBtnRef}
                  open={showHistory}
                  className="w-80 rounded-xl border border-border/75 bg-popover/98 shadow-2xl backdrop-blur-sm"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="sticky top-0 flex items-center justify-between border-b border-border/60 bg-popover/98 px-3.5 py-2 text-xs font-bold backdrop-blur-sm">
                    <span>Query History</span>
                    {queryHistory.length > 0 && (
                      <button
                        onClick={onClearHistory}
                        className="cursor-pointer text-[10.5px] font-semibold text-muted-foreground transition-colors hover:text-destructive"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  {queryHistory.length === 0 ? (
                    <div className="px-3.5 py-6 text-center text-xs text-muted-foreground">No queries yet</div>
                  ) : (
                    queryHistory.map((h, i) => (
                      <button
                        key={i}
                        onClick={() => onPickHistory(h.sql)}
                        className="w-full cursor-pointer border-b border-border/40 px-3.5 py-2 text-left transition-colors last:border-0 hover:bg-accent/60"
                      >
                        <div className="truncate font-mono text-[11px] text-foreground">{h.sql}</div>
                        <div className="mt-0.5 flex items-center gap-2 text-[9.5px] text-muted-foreground">
                          <span>{new Date(h.timestamp).toLocaleString()}</span>
                          {h.database && (
                            <span className="rounded bg-muted px-1.5 py-px font-mono font-medium">{h.database}</span>
                          )}
                        </div>
                      </button>
                    ))
                  )}
                </PortaledAnchoredMenu>

                {onOpenSavedQueries && (
                  <IconAction icon={Bookmark} label="Saved parameterized queries" onClick={onOpenSavedQueries} />
                )}
                {onAutomateQuery && (
                  <IconAction icon={Workflow} label="Send SQL query to Automation Tab" onClick={onAutomateQuery} />
                )}
                {showResultGrid && (
                  <IconAction icon={Download} label="Export results as CSV" onClick={onExportResultsCsv} />
                )}
                {showQueryResults && <IconAction icon={X} label="Clear results" onClick={onClearResults} />}
                <IconAction icon={Wand2} label="Prettify SQL" onClick={onPrettify} />
                <IconAction icon={FileSearch} label="Explain query (EXPLAIN …)" disabled={queryRunning} onClick={onExplain} />
              </div>

              <ToolbarSep />
              <Button size="sm" className="h-7 gap-1.5 rounded-lg px-2.5 text-[11px]" onClick={onRun} disabled={queryRunning}>
                {queryRunning ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
                Run
                <kbd className="hidden text-[9px] opacity-70 sm:inline">Ctrl+↵</kbd>
              </Button>
              <ToolbarSep />
            </>
          )}
          <IconAction
            icon={collapsed ? ChevronUp : ChevronDown}
            label={collapsed ? 'Expand SQL panel' : 'Collapse SQL panel'}
            onClick={onToggleCollapsed}
          />
        </div>
      </div>

      {/* Editor + results — keep mounted when collapsed so CodeMirror survives */}
      <div className={cn('flex min-h-0 flex-1 flex-col', collapsed && 'hidden')}>
        <div
          ref={editorRef}
          className={cn(
            'min-h-[5rem] overflow-hidden border-b border-border/50 [&_.cm-editor]:h-full [&_.cm-editor]:outline-none',
            showResultGrid ? 'min-h-0 flex-[2] shrink' : 'min-h-0 flex-1',
          )}
        />
        {showResultBanner &&
          (displayError ? (
            <div className="flex shrink-0 items-center gap-2 border-t border-destructive/25 bg-destructive/10 px-4 py-2.5 text-sm text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span className="break-all font-mono text-xs">{displayError}</span>
            </div>
          ) : (
            <div className="flex shrink-0 items-center gap-2 border-t border-emerald-500/25 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span className="font-mono text-xs">{displayMessage}</span>
            </div>
          ))}
        {showResultGrid && (
          <div className="flex min-h-0 flex-[3] flex-col">
            <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border/55 bg-muted/30 px-3.5 py-1.5 text-xs text-muted-foreground">
              {effectiveMulti && (
                <div className="mr-1 flex items-center gap-1">
                  {effectiveMulti.map((rs, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setActiveMultiIdx(idx)}
                      className={cn(
                        'cursor-pointer rounded-lg border px-2 py-0.5 font-mono text-[10.5px] font-semibold transition-all',
                        activeMultiIdx === idx
                          ? 'border-primary/40 bg-primary/12 text-primary'
                          : 'border-transparent text-muted-foreground hover:bg-muted hover:text-foreground',
                      )}
                      title={rs.sql}
                    >
                      Result #{idx + 1} ({rs.rows.length})
                    </button>
                  ))}
                </div>
              )}
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
              <span className="truncate font-medium text-foreground">{displayMessage}</span>

              <div className="ml-auto inline-flex items-center rounded-lg border border-border/60 bg-background/80 p-0.5 text-[10.5px]">
                <button
                  type="button"
                  onClick={() => setResultView('table')}
                  className={cn(
                    'flex cursor-pointer items-center gap-1 rounded-md px-2 py-0.5 font-medium transition-colors',
                    resultView === 'table'
                      ? 'bg-primary/15 text-primary'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Table2 className="h-3 w-3" />
                  Table
                </button>
                <button
                  type="button"
                  onClick={() => setResultView('chart')}
                  className={cn(
                    'flex cursor-pointer items-center gap-1 rounded-md px-2 py-0.5 font-medium transition-colors',
                    resultView === 'chart'
                      ? 'bg-primary/15 text-primary'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <BarChart3 className="h-3 w-3" />
                  Chart
                </button>
              </div>
            </div>

            {resultView === 'chart' ? (
              <div className="min-h-0 flex-1 overflow-hidden">
                <DbResultChart columns={displayColumns} rows={displayRows} />
              </div>
            ) : (
              <div className="flex-1 overflow-auto bg-background/40">
                <table className="w-full border-collapse text-sm">
                  <thead className="sticky top-0 z-10">
                    <tr className="bg-muted/95 shadow-[0_1px_0_hsl(var(--border))] backdrop-blur-md">
                      {displayColumns.map((col) => (
                        <th key={col} className="px-3.5 py-2 text-left text-xs font-semibold text-foreground/85">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {displayRows.map((row, i) => (
                      <tr key={i} className="border-b border-border/40 transition-colors even:bg-muted/[0.16] hover:bg-accent/45">
                        {displayColumns.map((col) => (
                          <td key={col} className="max-w-[300px] truncate px-3.5 py-1.5 font-mono text-xs">
                            {row[col] === null || row[col] === undefined ? (
                              <span className="inline-flex items-center rounded-md border border-border/60 bg-muted/60 px-1.5 py-px text-[10px] font-medium italic tracking-wide text-muted-foreground">
                                NULL
                              </span>
                            ) : (
                              String(row[col])
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
