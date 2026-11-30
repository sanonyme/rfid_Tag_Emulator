import { useEffect, useState, type ReactNode } from 'react'
import { Button } from '../ui/button'
import { cn } from '@/lib/utils'
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Columns,
  Download,
  Hash,
  KeyRound,
  Loader2,
  Lock,
  MoreHorizontal,
  Network,
  Pencil,
  Plus,
  PlusCircle,
  Search,
  Sparkles,
  Table2,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { IconAction, MenuItem, MenuLabel, MenuSeparator, ToolbarSep } from './DbSurfaces'
import { PAGE_SIZES, type ExportFormat, type SchemaData, type TableView } from './db-tab-shared'

/* ------------------------------------------------------------------ */
/* View switcher                                                       */
/* ------------------------------------------------------------------ */

const VIEWS: { value: TableView; label: string; icon: typeof Table2; hint: string }[] = [
  { value: 'data', label: 'Data', icon: Table2, hint: 'Browse and edit rows' },
  { value: 'structure', label: 'Structure', icon: Columns, hint: 'Columns, types and keys' },
  { value: 'schema', label: 'Schema', icon: Network, hint: 'Tables and foreign keys graph' },
]

function ViewSwitcher({ view, onChange }: { view: TableView; onChange: (v: TableView) => void }) {
  return (
    <div className="inline-flex shrink-0 items-center rounded-lg border border-border/60 bg-background/80 p-0.5 text-[10.5px]">
      {VIEWS.map(({ value, label, icon: Icon, hint }) => (
        <button
          key={value}
          type="button"
          onClick={() => onChange(value)}
          title={hint}
          className={cn(
            'inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-0.5 font-medium transition-colors',
            view === value
              ? 'bg-primary/15 text-primary'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <Icon className="h-3 w-3" />
          <span className="hidden sm:inline">{label}</span>
        </button>
      ))}
    </div>
  )
}

function ExportMenuItems({
  selectedCount,
  tableTotal,
  onExportPage,
  onExportSelected,
  onExportAll,
}: {
  selectedCount: number
  tableTotal: number
  onExportPage: (f: ExportFormat) => void
  onExportSelected: (f: ExportFormat) => void
  onExportAll: (f: ExportFormat) => void
}) {
  return (
    <>
      {selectedCount > 0 && (
        <>
          <MenuLabel>Selected ({selectedCount})</MenuLabel>
          <MenuItem onClick={() => onExportSelected('csv')}>CSV</MenuItem>
          <MenuItem onClick={() => onExportSelected('json')}>JSON</MenuItem>
          <MenuItem onClick={() => onExportSelected('sql')}>SQL INSERT</MenuItem>
          <MenuSeparator />
        </>
      )}
      <MenuLabel>Current page</MenuLabel>
      <MenuItem onClick={() => onExportPage('csv')}>CSV</MenuItem>
      <MenuItem onClick={() => onExportPage('json')}>JSON</MenuItem>
      <MenuItem onClick={() => onExportPage('sql')}>SQL INSERT</MenuItem>
      <MenuSeparator />
      <MenuLabel>All rows ({tableTotal.toLocaleString()})</MenuLabel>
      <MenuItem onClick={() => onExportAll('csv')}>Export all as CSV…</MenuItem>
      <MenuItem onClick={() => onExportAll('json')}>Export all as JSON</MenuItem>
      <MenuItem onClick={() => onExportAll('sql')}>Export all as SQL…</MenuItem>
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Header toolbar                                                      */
/* ------------------------------------------------------------------ */

export interface DbTableToolbarProps {
  selectedDb: string
  selectedTable: string
  tableView: TableView
  onViewChange: (v: TableView) => void
  tableTotal: number
  hasPrimaryKey: boolean
  readOnly: boolean
  canEdit: boolean
  schemaData: SchemaData | null
  showInsertRow: boolean
  onToggleInsertRow: () => void
  onImportPick: () => void
  exporting: boolean
  showExportMenu: boolean
  onToggleExportMenu: () => void
  selectedCount: number
  onExportPage: (f: ExportFormat) => void
  onExportSelected: (f: ExportFormat) => void
  onExportAll: (f: ExportFormat) => void
  tableSearch: string
  onTableSearchChange: (v: string) => void
}

export function DbTableToolbar({
  selectedDb,
  selectedTable,
  tableView,
  onViewChange,
  tableTotal,
  hasPrimaryKey,
  readOnly,
  canEdit,
  schemaData,
  showInsertRow,
  onToggleInsertRow,
  onImportPick,
  exporting,
  showExportMenu,
  onToggleExportMenu,
  selectedCount,
  onExportPage,
  onExportSelected,
  onExportAll,
  tableSearch,
  onTableSearchChange,
}: DbTableToolbarProps) {
  const [showActionsMenu, setShowActionsMenu] = useState(false)

  useEffect(() => {
    if (!showActionsMenu) return
    const close = () => setShowActionsMenu(false)
    const timer = setTimeout(() => window.addEventListener('click', close), 0)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('click', close)
    }
  }, [showActionsMenu])

  const exportMenuProps = {
    selectedCount,
    tableTotal,
    onExportPage,
    onExportSelected,
    onExportAll,
  }

  return (
    <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-border/50 bg-card/70 px-3.5">
      {/* Title / breadcrumb */}
      <div className="flex min-w-0 items-center gap-2">
        {tableView === 'schema' ? (
          <>
            <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary/12 text-primary">
              <Network className="h-3.5 w-3.5" />
            </div>
            <span className="truncate text-xs font-semibold">
              <span className="font-normal text-muted-foreground">{selectedDb}</span>
              <span className="text-muted-foreground/65"> · schema</span>
            </span>
            {schemaData && (
              <span className="hidden shrink-0 items-center rounded-full bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-flex">
                {schemaData.tables.length} tables
                {schemaData.foreignKeys.length > 0 && ` · ${schemaData.foreignKeys.length} FK`}
              </span>
            )}
          </>
        ) : (
          <>
            <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary/12 text-primary">
              <Table2 className="h-3.5 w-3.5" />
            </div>
            <span className="truncate text-xs font-semibold text-foreground">
              <span className="font-normal text-muted-foreground">{selectedDb}</span>
              <span className="mx-1 text-muted-foreground/50">/</span>
              {selectedTable}
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground tabular-nums">
              <Hash className="h-2.5 w-2.5 opacity-70" />
              {tableTotal.toLocaleString()}
            </span>
            {hasPrimaryKey && (
              <span
                className={cn(
                  'hidden shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium md:inline-flex',
                  readOnly
                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                    : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
                )}
                title={readOnly ? 'Read-only mode is on' : 'Double-click a cell to edit'}
              >
                {readOnly ? <Lock className="h-2.5 w-2.5" /> : <Pencil className="h-2.5 w-2.5" />}
                {readOnly ? 'read-only' : 'editable'}
              </span>
            )}
            {!hasPrimaryKey && (
              <span
                className="hidden shrink-0 items-center gap-1 rounded-full border border-border/60 bg-muted/40 px-2 py-0.5 text-[10px] font-medium text-muted-foreground md:inline-flex"
                title="No primary key — rows cannot be edited or deleted from the grid"
              >
                <KeyRound className="h-2.5 w-2.5" />
                no PK
              </span>
            )}
          </>
        )}
      </div>

      {/* Actions */}
      <div className="flex shrink-0 items-center gap-1.5">
        {tableView === 'data' && (
          <>
            {/* Wide: individual import / export buttons */}
            <div className="hidden items-center gap-0.5 lg:flex">
              {canEdit && (
                <IconAction
                  icon={PlusCircle}
                  label="Insert row"
                  active={showInsertRow}
                  activeClassName="text-emerald-600 dark:text-emerald-400 bg-emerald-500/15"
                  onClick={onToggleInsertRow}
                />
              )}
              <IconAction
                icon={Upload}
                label={readOnly ? 'Import (disabled in read-only mode)' : 'Import rows from CSV or JSON'}
                disabled={readOnly}
                onClick={onImportPick}
              />
              <div className="relative">
                <IconAction
                  icon={Download}
                  label="Export…"
                  spinning={exporting}
                  onClick={(e) => {
                    e.stopPropagation()
                    setShowActionsMenu(false)
                    onToggleExportMenu()
                  }}
                />
                {showExportMenu && (
                  <div className="absolute right-0 top-full z-50 mt-1.5 min-w-[200px] rounded-xl border border-border/75 bg-popover/98 p-1 shadow-2xl backdrop-blur-sm animate-in fade-in-0 zoom-in-95 duration-100">
                    <ExportMenuItems {...exportMenuProps} />
                  </div>
                )}
              </div>
            </div>

            {/* Narrow: collapse import/export into Actions */}
            <div className="relative lg:hidden">
              <IconAction
                icon={MoreHorizontal}
                label="Actions"
                spinning={exporting}
                active={showActionsMenu || showExportMenu}
                onClick={(e) => {
                  e.stopPropagation()
                  setShowActionsMenu((v) => !v)
                }}
              />
              {showActionsMenu && (
                <div
                  className="absolute right-0 top-full z-50 mt-1.5 min-w-[205px] rounded-xl border border-border/75 bg-popover/98 p-1 shadow-2xl backdrop-blur-sm animate-in fade-in-0 zoom-in-95 duration-100"
                  onClick={(e) => e.stopPropagation()}
                >
                  {canEdit && (
                    <MenuItem
                      icon={PlusCircle}
                      iconClassName="text-emerald-500"
                      onClick={() => {
                        setShowActionsMenu(false)
                        onToggleInsertRow()
                      }}
                    >
                      {showInsertRow ? 'Hide insert form' : 'Insert row'}
                    </MenuItem>
                  )}
                  <MenuItem
                    icon={Upload}
                    disabled={readOnly}
                    onClick={() => {
                      setShowActionsMenu(false)
                      onImportPick()
                    }}
                  >
                    Import CSV / JSON…
                  </MenuItem>
                  <MenuSeparator />
                  <MenuLabel>Export</MenuLabel>
                  <ExportMenuItems {...exportMenuProps} />
                </div>
              )}
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={tableSearch}
                onChange={(e) => onTableSearchChange(e.target.value)}
                placeholder="Search table…"
                className="h-7 w-32 rounded-lg border border-border/60 bg-background pl-8 pr-6 text-xs text-foreground outline-none transition-shadow focus:border-primary focus:ring-1 focus:ring-primary/35 sm:w-40"
              />
              {tableSearch && (
                <button
                  onClick={() => onTableSearchChange('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
            <ToolbarSep />
          </>
        )}
        <ViewSwitcher view={tableView} onChange={onViewChange} />
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Insert-row form                                                     */
/* ------------------------------------------------------------------ */

export function DbInsertRowForm({
  columns,
  columnTypes,
  values,
  saving,
  onValueChange,
  onSubmit,
  onCancel,
}: {
  columns: string[]
  columnTypes: Record<string, string>
  values: Record<string, string>
  saving: boolean
  onValueChange: (col: string, v: string) => void
  onSubmit: () => void
  onCancel: () => void
}) {
  return (
    <div className="shrink-0 border-b border-emerald-500/30 bg-emerald-500/[0.06] px-4 py-3">
      <div className="mb-2.5 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
          <PlusCircle className="h-3.5 w-3.5" />
          Insert new row
        </span>
        <span className="text-[11px] text-muted-foreground">
          Empty fields use column defaults; type <code className="font-mono font-semibold">NULL</code> for SQL NULL.
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 lg:grid-cols-4">
        {columns.map((col) => (
          <div key={col} className="flex flex-col gap-1">
            <label className="flex items-center gap-1 truncate text-[10.5px] font-semibold text-foreground">
              <span className="truncate font-mono">{col}</span>
              {columnTypes[col] && (
                <span className="truncate font-mono text-[9.5px] font-normal text-muted-foreground">
                  ({columnTypes[col]})
                </span>
              )}
            </label>
            <input
              value={values[col] || ''}
              onChange={(e) => onValueChange(col, e.target.value)}
              placeholder="NULL"
              className="h-8 rounded-lg border border-border/75 bg-background px-2.5 font-mono text-xs text-foreground outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>
        ))}
      </div>
      <div className="mt-3 flex justify-end gap-2">
        <Button variant="outline" size="sm" className="h-7 rounded-lg px-3 text-xs" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="sm" className="h-7 gap-1 rounded-lg px-3.5 text-xs font-semibold" onClick={onSubmit} disabled={saving}>
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
          Insert row
        </Button>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Pagination footer                                                   */
/* ------------------------------------------------------------------ */

export function DbPaginationBar({
  tableTotal,
  pageStart,
  pageEnd,
  pageSize,
  currentPage,
  totalPages,
  onPageSizeChange,
  onPageChange,
}: {
  tableTotal: number
  pageStart: number
  pageEnd: number
  pageSize: number
  currentPage: number
  totalPages: number
  onPageSizeChange: (size: number) => void
  onPageChange: (page: number) => void
}) {
  return (
    <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-t border-border/50 bg-card/70 px-3.5">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <span className="font-mono text-[11px] tabular-nums">
          {tableTotal > 0 ? `${pageStart.toLocaleString()}–${pageEnd.toLocaleString()}` : '0'} of{' '}
          <span className="font-medium text-foreground">{tableTotal.toLocaleString()}</span>
        </span>
        <select
          value={pageSize}
          onChange={(e) => onPageSizeChange(Number(e.target.value))}
          className="h-6 cursor-pointer rounded-md border border-border/60 bg-background px-1.5 text-[10.5px] text-foreground outline-none focus:border-primary"
        >
          {PAGE_SIZES.map((s) => (
            <option key={s} value={s}>
              {s} / page
            </option>
          ))}
        </select>
      </div>
      <div className="inline-flex items-center gap-0.5">
        <IconAction icon={ChevronsLeft} label="First page" side="top" disabled={currentPage === 0} onClick={() => onPageChange(0)} />
        <IconAction icon={ChevronLeft} label="Previous page" side="top" disabled={currentPage === 0} onClick={() => onPageChange(currentPage - 1)} />
        <span className="px-2 font-mono text-[11px] tabular-nums text-muted-foreground">
          {currentPage + 1} / {totalPages}
        </span>
        <IconAction icon={ChevronRight} label="Next page" side="top" disabled={currentPage >= totalPages - 1} onClick={() => onPageChange(currentPage + 1)} />
        <IconAction icon={ChevronsRight} label="Last page" side="top" disabled={currentPage >= totalPages - 1} onClick={() => onPageChange(totalPages - 1)} />
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Floating bulk-selection bar                                         */
/* ------------------------------------------------------------------ */

export function DbBulkActionBar({
  count,
  canEdit,
  onExportCsv,
  onDelete,
  onClear,
}: {
  count: number
  canEdit: boolean
  onExportCsv: () => void
  onDelete: () => void
  onClear: () => void
}) {
  return (
    <div className="absolute bottom-14 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 rounded-2xl border border-primary/35 bg-popover/98 px-4 py-2 shadow-2xl backdrop-blur-sm animate-in fade-in-0 slide-in-from-bottom-2 duration-150">
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums text-foreground">
        <span className="h-2 w-2 rounded-full bg-primary" />
        {count} row{count > 1 ? 's' : ''} selected
      </span>
      <Button variant="outline" size="sm" className="h-7 gap-1.5 rounded-lg px-3 text-[11px] font-semibold" onClick={onExportCsv}>
        <Download className="h-3 w-3" /> Export
      </Button>
      {canEdit && (
        <Button variant="destructive" size="sm" className="h-7 gap-1.5 rounded-lg px-3 text-[11px] font-semibold" onClick={onDelete}>
          <Trash2 className="h-3 w-3" /> Delete
        </Button>
      )}
      <button onClick={onClear} className="cursor-pointer text-xs font-medium text-muted-foreground transition-colors hover:text-foreground">
        Clear
      </button>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Empty placeholder (no table picked)                                 */
/* ------------------------------------------------------------------ */

export function DbNoTablePlaceholder({ children }: { children?: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center text-muted-foreground">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-primary/20 bg-primary/[0.08] text-primary shadow-xs">
        <Table2 className="h-7 w-7" />
      </div>
      <div className="space-y-1">
        <p className="text-sm font-bold text-foreground">Select a table to explore</p>
        <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
          Expand any database in the left sidebar to browse rows, inspect column definitions, or visualize foreign-key relationships.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2 text-[11px]">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-muted/35 px-3 py-1">
          <Table2 className="h-3 w-3 text-sky-500" />
          Browse &amp; filter data
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-muted/35 px-3 py-1">
          <Columns className="h-3 w-3 text-amber-500" />
          Inspect structure
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-muted/35 px-3 py-1">
          <Sparkles className="h-3 w-3 text-primary" />
          Run SQL below
        </span>
      </div>
      {children}
    </div>
  )
}
