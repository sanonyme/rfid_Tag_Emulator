import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import {
  ArrowDown,
  ArrowUp,
  Braces,
  Check,
  CheckSquare,
  Copy,
  Eye,
  KeyRound,
  Link2,
  Loader2,
  Pencil,
  Square,
  Table2,
  Trash2,
  X,
} from 'lucide-react'
import { Skeleton } from '../ui/skeleton'
import { FlippedContextMenu, MenuItem, MenuSeparator } from './DbSurfaces'
import type { SortDir } from './db-tab-shared'

interface CellCtx {
  x: number
  y: number
  row: any
  rowIdx: number
  col: string
}

export interface DbDataGridProps {
  columns: string[]
  rows: any[]
  columnTypes: Record<string, string>
  primaryKeys: string[]
  pageStart: number
  loading: boolean
  canEdit: boolean
  tableSearch: string
  sortColumn: string | null
  sortDir: SortDir
  onSort: (col: string) => void
  selectedRowIdxs: Set<number>
  onToggleRowSelect: (idx: number) => void
  onToggleSelectAll: () => void
  editingCell: { rowIdx: number; col: string } | null
  editValue: string
  editSaving: boolean
  onStartEdit: (row: any, rowIdx: number, col: string, currentValue: any) => void
  onEditValueChange: (v: string) => void
  onSaveEdit: () => void
  onCancelEdit: () => void
  onDeleteRow: (row: any, idx: number) => void
  onInspectCell?: (row: any, rowIdx: number, col: string, value: any) => void
  foreignKeyCols?: Set<string>
  stagedCellKeys?: Set<string>
}

function GridSkeleton({ columns }: { columns: string[] }) {
  const colCount = Math.max(4, Math.min(columns.length || 5, 8))
  return (
    <div className="flex-1 space-y-2 overflow-hidden px-4 py-3" aria-busy>
      <div className="flex gap-2 pb-1.5">
        {Array.from({ length: colCount }).map((_, i) => (
          <Skeleton key={i} className="h-6 flex-1 rounded-lg opacity-80" />
        ))}
      </div>
      {Array.from({ length: 10 }).map((_, r) => (
        <div key={r} className="flex gap-2" style={{ opacity: Math.max(0.25, 1 - r * 0.08) }}>
          {Array.from({ length: colCount }).map((_, c) => (
            <Skeleton key={c} className="h-7 flex-1 rounded-lg" />
          ))}
        </div>
      ))}
    </div>
  )
}

export function DbDataGrid({
  columns,
  rows,
  columnTypes,
  primaryKeys,
  pageStart,
  loading,
  canEdit,
  tableSearch,
  sortColumn,
  sortDir,
  onSort,
  selectedRowIdxs,
  onToggleRowSelect,
  onToggleSelectAll,
  editingCell,
  editValue,
  editSaving,
  onStartEdit,
  onEditValueChange,
  onSaveEdit,
  onCancelEdit,
  onDeleteRow,
  onInspectCell,
  foreignKeyCols,
  stagedCellKeys,
}: DbDataGridProps) {
  const [cellCtx, setCellCtx] = useState<CellCtx | null>(null)

  useEffect(() => {
    if (!cellCtx) return
    const close = () => setCellCtx(null)
    window.addEventListener('click', close)
    window.addEventListener('keydown', close)
    return () => {
      window.removeEventListener('click', close)
      window.removeEventListener('keydown', close)
    }
  }, [cellCtx])

  if (loading) return <GridSkeleton columns={columns} />

  const copyText = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(`${what} copied`)
    } catch {
      toast.error('Could not copy to clipboard')
    }
  }

  const hasSelectCol = primaryKeys.length > 0
  const pkSet = new Set(primaryKeys)

  return (
    <div className="flex-1 overflow-auto bg-background/40">
      <table className="w-full border-collapse text-sm">
        <thead className="sticky top-0 z-10">
          <tr className="bg-muted/95 shadow-[0_1px_0_hsl(var(--border))] backdrop-blur-md">
            {hasSelectCol && (
              <th className="w-9 px-2.5 py-2.5 text-center">
                <button
                  onClick={onToggleSelectAll}
                  className="cursor-pointer align-middle text-muted-foreground transition-colors hover:text-foreground"
                  title={selectedRowIdxs.size === rows.length && rows.length > 0 ? 'Deselect all' : 'Select all rows on page'}
                >
                  {selectedRowIdxs.size === rows.length && rows.length > 0 ? (
                    <CheckSquare className="h-3.5 w-3.5 text-primary" />
                  ) : (
                    <Square className="h-3.5 w-3.5" />
                  )}
                </button>
              </th>
            )}
            <th className="w-12 px-3 py-2.5 text-left font-mono text-[11px] font-semibold text-muted-foreground">
              #
            </th>
            {columns.map((col) => {
              const isSorted = sortColumn === col && sortDir !== null
              return (
                <th
                  key={col}
                  onClick={() => onSort(col)}
                  className={cn(
                    'cursor-pointer select-none px-3 py-2 text-left text-xs font-semibold transition-colors hover:bg-accent/60 hover:text-foreground',
                    isSorted ? 'bg-primary/[0.06] text-primary' : 'text-foreground/85',
                  )}
                  title="Click to sort"
                >
                  <span className="flex items-center gap-1.5">
                    {pkSet.has(col) && <KeyRound className="h-3 w-3 shrink-0 text-amber-500" />}
                    <span className="truncate">{col}</span>
                    {sortColumn === col && sortDir === 'asc' && <ArrowUp className="h-3 w-3 shrink-0 text-primary" />}
                    {sortColumn === col && sortDir === 'desc' && <ArrowDown className="h-3 w-3 shrink-0 text-primary" />}
                  </span>
                  {columnTypes[col] && (
                    <span className="mt-0.5 block font-mono text-[9.5px] font-normal text-muted-foreground/75">
                      {columnTypes[col]}
                    </span>
                  )}
                </th>
              )
            })}
            {canEdit && <th className="w-9" />}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr
              key={i}
              className={cn(
                'db-data-row group border-b border-border/40 transition-colors even:bg-muted/[0.16] hover:bg-accent/45',
                selectedRowIdxs.has(i) && 'bg-primary/10 even:bg-primary/10 hover:bg-primary/15',
              )}
            >
              {hasSelectCol && (
                <td className="px-2.5 py-2 text-center">
                  <button
                    onClick={() => onToggleRowSelect(i)}
                    className="cursor-pointer align-middle text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {selectedRowIdxs.has(i) ? (
                      <CheckSquare className="h-3.5 w-3.5 text-primary" />
                    ) : (
                      <Square className="h-3.5 w-3.5" />
                    )}
                  </button>
                </td>
              )}
              <td className="px-3 py-2 font-mono text-[11px] tabular-nums text-muted-foreground/75">
                {pageStart + i}
              </td>
              {columns.map((col) => {
                const isEditing = editingCell?.rowIdx === i && editingCell?.col === col
                return (
                  <td
                    key={col}
                    className={cn(
                      'relative max-w-[300px] px-3 py-2 font-mono text-xs',
                      isEditing ? 'p-1' : 'truncate',
                      canEdit && !isEditing && 'cursor-pointer',
                    )}
                    title={isEditing ? undefined : String(row[col] ?? 'NULL')}
                    onDoubleClick={() => !isEditing && onStartEdit(row, i, col, row[col])}
                    onContextMenu={(e) => {
                      e.preventDefault()
                      setCellCtx({ x: e.clientX, y: e.clientY, row, rowIdx: i, col })
                    }}
                  >
                    {isEditing ? (
                      <div className="flex items-center gap-0.5 rounded-lg border border-primary/60 bg-background p-0.5 shadow-sm ring-2 ring-primary/20">
                        <input
                          autoFocus
                          value={editValue}
                          onChange={(e) => onEditValueChange(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') onSaveEdit()
                            if (e.key === 'Escape') onCancelEdit()
                            if (e.key === 'Tab') {
                              e.preventDefault()
                              onSaveEdit()
                            }
                          }}
                          disabled={editSaving}
                          className="w-full bg-transparent px-1.5 py-0.5 font-mono text-xs text-foreground focus:outline-none"
                        />
                        <button
                          onClick={() => onEditValueChange('')}
                          className="shrink-0 cursor-pointer rounded p-1 text-amber-600 hover:bg-amber-500/15 dark:text-amber-400"
                          title="Set NULL"
                        >
                          <span className="text-[9.5px] font-bold">∅</span>
                        </button>
                        <button
                          onClick={onSaveEdit}
                          disabled={editSaving}
                          className="shrink-0 cursor-pointer rounded p-1 text-emerald-600 hover:bg-emerald-500/15 dark:text-emerald-400"
                          title="Save (Enter)"
                        >
                          {editSaving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                        </button>
                        <button
                          onClick={onCancelEdit}
                          className="shrink-0 cursor-pointer rounded p-1 text-muted-foreground hover:bg-accent"
                          title="Cancel (Esc)"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ) : row[col] === null || row[col] === undefined ? (
                      <span className="inline-flex items-center rounded-md border border-border/60 bg-muted/60 px-1.5 py-px text-[10px] font-medium italic tracking-wide text-muted-foreground">
                        NULL
                      </span>
                    ) : (
                      <span
                        className={cn(
                          'inline-flex items-center gap-1',
                          stagedCellKeys?.has(`${i}:${col}`) &&
                            'rounded-md bg-amber-500/20 px-1.5 py-px text-amber-800 ring-1 ring-amber-500/45 dark:text-amber-200',
                        )}
                      >
                        <span>{String(row[col])}</span>
                        {foreignKeyCols?.has(col) && onInspectCell && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              onInspectCell(row, i, col, row[col])
                            }}
                            className="inline-flex shrink-0 cursor-pointer rounded p-0.5 text-primary/75 transition-colors hover:bg-primary/15 hover:text-primary"
                            title="Peek referenced foreign-key row"
                          >
                            <Link2 className="h-3 w-3" />
                          </button>
                        )}
                      </span>
                    )}
                  </td>
                )
              })}
              {canEdit && (
                <td className="px-1.5 py-2 text-center">
                  <button
                    onClick={() => onDeleteRow(row, i)}
                    className="cursor-pointer rounded-md p-1 text-muted-foreground opacity-0 transition-all hover:bg-destructive/15 hover:text-destructive group-hover:opacity-100"
                    title="Delete row"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </td>
              )}
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td
                colSpan={columns.length + 1 + (hasSelectCol ? 1 : 0) + (canEdit ? 1 : 0)}
                className="px-4 py-14"
              >
                <div className="flex flex-col items-center gap-2.5 text-muted-foreground">
                  <div className="grid h-11 w-11 place-items-center rounded-2xl border border-dashed border-border/80 bg-muted/30">
                    <Table2 className="h-5 w-5 opacity-45" />
                  </div>
                  <span className="text-xs font-medium">
                    {tableSearch ? 'No rows match your search' : 'Table is empty'}
                  </span>
                </div>
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {cellCtx &&
        createPortal(
          <FlippedContextMenu x={cellCtx.x} y={cellCtx.y} onClick={(e) => e.stopPropagation()}>
            {onInspectCell && (
              <MenuItem
                icon={Eye}
                onClick={() => {
                  setCellCtx(null)
                  onInspectCell(cellCtx.row, cellCtx.rowIdx, cellCtx.col, cellCtx.row[cellCtx.col])
                }}
              >
                Inspect cell / FK peek
              </MenuItem>
            )}
            <MenuItem
              icon={Copy}
              onClick={() => {
                setCellCtx(null)
                void copyText(cellCtx.row[cellCtx.col] === null ? 'NULL' : String(cellCtx.row[cellCtx.col]), 'Value')
              }}
            >
              Copy value
            </MenuItem>
            <MenuItem
              icon={Braces}
              onClick={() => {
                setCellCtx(null)
                const obj: Record<string, any> = {}
                columns.forEach((c) => {
                  obj[c] = cellCtx.row[c]
                })
                void copyText(JSON.stringify(obj, null, 2), 'Row JSON')
              }}
            >
              Copy row as JSON
            </MenuItem>
            {canEdit && (
              <>
                <MenuSeparator />
                <MenuItem
                  icon={Pencil}
                  onClick={() => {
                    setCellCtx(null)
                    onStartEdit(cellCtx.row, cellCtx.rowIdx, cellCtx.col, cellCtx.row[cellCtx.col])
                  }}
                >
                  Edit cell
                </MenuItem>
                <MenuItem
                  icon={Trash2}
                  destructive
                  onClick={() => {
                    setCellCtx(null)
                    onDeleteRow(cellCtx.row, cellCtx.rowIdx)
                  }}
                >
                  Delete row…
                </MenuItem>
              </>
            )}
          </FlippedContextMenu>,
          document.body,
        )}
    </div>
  )
}
