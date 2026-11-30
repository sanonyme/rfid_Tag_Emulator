import { useState } from 'react'
import { Filter, Plus, X } from 'lucide-react'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { cn } from '@/lib/utils'

export type VisualFilterOp =
  | '='
  | '!='
  | 'contains'
  | '>'
  | '<'
  | '>='
  | '<='
  | 'is_null'
  | 'is_not_null'

export interface VisualFilterChip {
  id: string
  column: string
  op: VisualFilterOp
  value: string
}

const OP_LABELS: Record<VisualFilterOp, string> = {
  '=': '=',
  '!=': '≠',
  contains: 'contains',
  '>': '>',
  '<': '<',
  '>=': '≥',
  '<=': '≤',
  is_null: 'IS NULL',
  is_not_null: 'IS NOT NULL',
}

export function applyVisualFiltersToRows(
  rows: Record<string, unknown>[],
  filters: VisualFilterChip[],
): Record<string, unknown>[] {
  if (filters.length === 0) return rows
  return rows.filter((row) =>
    filters.every((f) => {
      const raw = row[f.column]
      if (f.op === 'is_null') return raw === null || raw === undefined || raw === ''
      if (f.op === 'is_not_null') return raw !== null && raw !== undefined && raw !== ''
      const str = raw === null || raw === undefined ? '' : String(raw)
      const cmp = f.value
      if (f.op === '=') return str.toLowerCase() === cmp.toLowerCase()
      if (f.op === '!=') return str.toLowerCase() !== cmp.toLowerCase()
      if (f.op === 'contains') return str.toLowerCase().includes(cmp.toLowerCase())
      const nA = Number(raw)
      const nB = Number(cmp)
      const numeric = Number.isFinite(nA) && Number.isFinite(nB) && cmp.trim() !== ''
      if (f.op === '>') return numeric ? nA > nB : str > cmp
      if (f.op === '<') return numeric ? nA < nB : str < cmp
      if (f.op === '>=') return numeric ? nA >= nB : str >= cmp
      if (f.op === '<=') return numeric ? nA <= nB : str <= cmp
      return true
    }),
  )
}

export function buildVisualFilterSqlWhere(
  filters: VisualFilterChip[],
  engine: 'mysql' | 'postgres' = 'mysql',
): string {
  if (filters.length === 0) return ''
  const q = (c: string) =>
    engine === 'postgres' ? `"${c.replace(/"/g, '""')}"` : `\`${c.replace(/`/g, '``')}\``
  const esc = (v: string) => `'${v.replace(/'/g, "''")}'`
  return filters
    .map((f) => {
      const col = q(f.column)
      if (f.op === 'is_null') return `${col} IS NULL`
      if (f.op === 'is_not_null') return `${col} IS NOT NULL`
      if (f.op === 'contains') return `${col} LIKE ${esc(`%${f.value}%`)}`
      const num = Number(f.value)
      const val = f.value.trim() !== '' && Number.isFinite(num) ? String(num) : esc(f.value)
      return `${col} ${f.op} ${val}`
    })
    .join(' AND ')
}

export function DbVisualFilterBar({
  columns,
  filters,
  onChange,
  onRunAsSql,
  rightSlot,
  highlighted,
}: {
  columns: string[]
  filters: VisualFilterChip[]
  onChange: (next: VisualFilterChip[]) => void
  onRunAsSql?: (whereClause: string) => void
  rightSlot?: import('react').ReactNode
  highlighted?: boolean
}) {
  const [adding, setAdding] = useState(false)
  const [col, setCol] = useState(columns[0] ?? '')
  const [op, setOp] = useState<VisualFilterOp>('contains')
  const [val, setVal] = useState('')

  if (columns.length === 0 && !rightSlot) return null

  const needsValue = op !== 'is_null' && op !== 'is_not_null'

  const handleAdd = () => {
    const targetCol = col && columns.includes(col) ? col : columns[0]!
    if (needsValue && !val.trim()) return
    onChange([
      ...filters,
      {
        id: `vf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        column: targetCol,
        op,
        value: needsValue ? val.trim() : '',
      },
    ])
    setVal('')
    setAdding(false)
  }

  return (
    <div
      className={cn(
        'flex min-h-10 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/50 px-3.5 py-1.5 text-xs transition-colors',
        highlighted ? 'bg-amber-500/[0.07]' : 'bg-muted/15',
      )}
    >
      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
        {columns.length > 0 && (
          <>
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              <Filter className="h-3 w-3 text-primary/80" />
              WHERE
            </span>

            {filters.map((f) => (
              <span
                key={f.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-primary/35 bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-foreground shadow-2xs"
              >
                <code className="font-mono font-semibold text-primary">{f.column}</code>
                <span className="text-muted-foreground">{OP_LABELS[f.op]}</span>
                {f.op !== 'is_null' && f.op !== 'is_not_null' && (
                  <code className="max-w-[140px] truncate font-mono font-medium">{f.value}</code>
                )}
                <button
                  type="button"
                  onClick={() => onChange(filters.filter((x) => x.id !== f.id))}
                  className="ml-0.5 cursor-pointer rounded-full p-0.5 text-muted-foreground transition-colors hover:bg-destructive/15 hover:text-destructive"
                  aria-label={`Remove filter on ${f.column}`}
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            ))}

            {adding ? (
              <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-primary/35 bg-background p-1 shadow-xs">
                <select
                  value={col && columns.includes(col) ? col : columns[0]}
                  onChange={(e) => setCol(e.target.value)}
                  className="h-6 cursor-pointer rounded border border-border/60 bg-muted/40 px-1.5 font-mono text-[11px] text-foreground focus:outline-none"
                >
                  {columns.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <select
                  value={op}
                  onChange={(e) => setOp(e.target.value as VisualFilterOp)}
                  className="h-6 cursor-pointer rounded border border-border/60 bg-muted/40 px-1.5 text-[11px] text-foreground focus:outline-none"
                >
                  {(Object.keys(OP_LABELS) as VisualFilterOp[]).map((k) => (
                    <option key={k} value={k}>{OP_LABELS[k]}</option>
                  ))}
                </select>
                {needsValue && (
                  <Input
                    value={val}
                    onChange={(e) => setVal(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleAdd()
                      if (e.key === 'Escape') setAdding(false)
                    }}
                    placeholder="Value…"
                    className="h-6 w-32 rounded px-2 font-mono text-[11px]"
                    autoFocus
                  />
                )}
                <Button type="button" size="sm" className="h-6 rounded px-2 text-[10.5px] font-semibold" onClick={handleAdd}>
                  Add
                </Button>
                <button
                  type="button"
                  onClick={() => setAdding(false)}
                  className="cursor-pointer rounded p-0.5 text-muted-foreground hover:bg-muted"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (!col || !columns.includes(col)) setCol(columns[0] ?? '')
                  setAdding(true)
                }}
                className={cn(
                  'inline-flex h-6 cursor-pointer items-center gap-1 rounded-full border border-dashed border-border/80 bg-background/70 px-2.5 text-[11px] font-medium text-muted-foreground transition-all hover:border-primary/50 hover:bg-background hover:text-foreground',
                )}
              >
                <Plus className="h-3 w-3" />
                Add filter
              </button>
            )}

            {filters.length > 0 && (
              <div className="flex items-center gap-1">
                {onRunAsSql && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-6 rounded-md border-primary/35 px-2 text-[10.5px] font-semibold text-primary hover:bg-primary/10"
                    onClick={() => onRunAsSql(buildVisualFilterSqlWhere(filters))}
                  >
                    Query full table
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-6 rounded-md px-2 text-[10.5px] text-muted-foreground hover:text-foreground"
                  onClick={() => onChange([])}
                >
                  Clear
                </Button>
              </div>
            )}
          </>
        )}
      </div>

      {rightSlot && <div className="flex shrink-0 items-center gap-2">{rightSlot}</div>}
    </div>
  )
}
