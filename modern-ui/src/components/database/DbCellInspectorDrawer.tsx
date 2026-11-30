import { useEffect, useMemo, useState } from 'react'
import { X, Copy, Check, Save, Link2, ArrowUpRight, Loader2, Braces, Clock } from 'lucide-react'
import { Button } from '../ui/button'
import { Textarea } from '../ui/textarea'
import { JsonTree } from '../automation/JsonTree'
import type { DbSchemaForeignKey } from '@/lib/db-schema-types'
import { cn } from '@/lib/utils'

export interface InspectedDbCell {
  database: string
  table: string
  rowIndex: number
  column: string
  columnType?: string
  value: unknown
  row: Record<string, unknown>
}

export function DbCellInspectorDrawer({
  cell,
  canEdit,
  foreignKey,
  sessionId,
  onClose,
  onSaveCell,
  onJumpToTable,
}: {
  cell: InspectedDbCell | null
  canEdit: boolean
  foreignKey?: DbSchemaForeignKey | null
  sessionId?: string
  onClose: () => void
  onSaveCell: (newValue: string) => Promise<void> | void
  onJumpToTable?: (table: string, filterCol: string, filterVal: string) => void
}) {
  const [draft, setDraft] = useState('')
  const [copied, setCopied] = useState(false)
  const [saving, setSaving] = useState(false)
  const [view, setView] = useState<'raw' | 'json' | 'meta'>('raw')
  const [fkLoading, setFkLoading] = useState(false)
  const [fkRow, setFkRow] = useState<Record<string, unknown> | null>(null)
  const [fkError, setFkError] = useState('')

  const strValue = cell?.value === null || cell?.value === undefined ? '' : String(cell.value)

  const parsedJson = useMemo(() => {
    const trimmed = strValue.trim()
    if (!trimmed || (!trimmed.startsWith('{') && !trimmed.startsWith('['))) return null
    try {
      return JSON.parse(trimmed)
    } catch {
      return null
    }
  }, [strValue])

  const parsedTimestamp = useMemo(() => {
    const trimmed = strValue.trim()
    if (!/^\d{10,13}$/.test(trimmed)) return null
    const num = Number(trimmed)
    const ms = trimmed.length === 10 ? num * 1000 : num
    const d = new Date(ms)
    if (Number.isNaN(d.getTime()) || d.getFullYear() < 1990 || d.getFullYear() > 2100) return null
    return { iso: d.toISOString(), local: d.toLocaleString() }
  }, [strValue])

  useEffect(() => {
    if (!cell) return
    setDraft(cell.value === null || cell.value === undefined ? '' : String(cell.value))
    setView(parsedJson !== null ? 'json' : 'raw')
  }, [cell, parsedJson])

  useEffect(() => {
    if (!cell || !foreignKey || cell.value === null || cell.value === undefined) {
      setFkRow(null)
      setFkError('')
      return
    }
    const fetchFk = window.electronAPI?.dbFetchForeignRow
    if (!fetchFk) return
    let cancelled = false
    setFkLoading(true)
    setFkError('')
    const refTable = foreignKey.parentTable
    const refCol = foreignKey.parentColumns[0]
    if (!refTable || !refCol) return
    void fetchFk(cell.database, refTable, refCol, cell.value, sessionId)
      .then((res) => {
        if (cancelled) return
        if (res.ok) setFkRow(res.row)
        else setFkError(res.error)
      })
      .finally(() => {
        if (!cancelled) setFkLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [cell, foreignKey, sessionId])

  if (!cell) return null

  const dirty = draft !== strValue

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(strValue)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      /* ignore */
    }
  }

  const handleFormatJson = () => {
    if (parsedJson !== null) {
      setDraft(JSON.stringify(parsedJson, null, 2))
      setView('raw')
    }
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      await onSaveCell(draft)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex h-full w-80 shrink-0 flex-col border-l border-border/60 bg-card/85">
      <div className="flex items-center justify-between gap-2 border-b border-border/50 px-3.5 py-2.5">
        <div className="min-w-0">
          <div className="truncate font-mono text-xs font-semibold text-foreground">{cell.column}</div>
          <div className="truncate text-[10.5px] text-muted-foreground">
            {cell.table} · row #{cell.rowIndex + 1}
            {cell.columnType ? ` · ${cell.columnType}` : ''}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button variant="ghost" size="icon" className="h-7 w-7 rounded-lg" onClick={handleCopy} title="Copy value">
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
          </Button>
          <Button variant="ghost" size="icon" className="h-7 w-7 rounded-lg" onClick={onClose} title="Close inspector">
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Mode tabs */}
      <div className="flex items-center gap-1 border-b border-border/50 bg-muted/15 px-3 py-1.5 text-[11px]">
        <div className="inline-flex items-center rounded-lg border border-border/60 bg-background/80 p-0.5">
          <button
            type="button"
            onClick={() => setView('raw')}
            className={cn(
              'cursor-pointer rounded-md px-2 py-0.5 font-medium transition-colors',
              view === 'raw' ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            Editor
          </button>
          {parsedJson !== null && (
            <button
              type="button"
              onClick={() => setView('json')}
              className={cn(
                'inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-0.5 font-medium transition-colors',
                view === 'json' ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Braces className="h-3 w-3" />
              JSON
            </button>
          )}
          <button
            type="button"
            onClick={() => setView('meta')}
            className={cn(
              'cursor-pointer rounded-md px-2 py-0.5 font-medium transition-colors',
              view === 'meta' ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            Details
          </button>
        </div>
        {parsedJson !== null && view === 'raw' && (
          <button
            type="button"
            onClick={handleFormatJson}
            className="ml-auto cursor-pointer rounded-lg px-2 py-0.5 text-[10.5px] font-semibold text-primary hover:bg-primary/10"
          >
            Pretty JSON
          </button>
        )}
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5">
        {parsedTimestamp && (
          <div className="flex items-start gap-2.5 rounded-xl border border-blue-500/35 bg-blue-500/[0.08] px-3 py-2.5 text-[11px]">
            <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
            <div className="min-w-0">
              <div className="font-semibold text-foreground">Unix Timestamp</div>
              <div className="font-mono text-[10.5px] text-muted-foreground">{parsedTimestamp.iso}</div>
              <div className="text-[10.5px] text-muted-foreground">{parsedTimestamp.local}</div>
            </div>
          </div>
        )}

        {view === 'json' && parsedJson !== null ? (
          <div className="rounded-xl border border-border/70 bg-muted/20 p-2.5 text-xs">
            <JsonTree data={parsedJson} />
          </div>
        ) : view === 'meta' ? (
          <div className="space-y-3 text-xs">
            <div className="space-y-1.5 rounded-xl border border-border/70 bg-muted/20 p-3">
              <div className="flex justify-between">
                <span className="text-muted-foreground">NULL</span>
                <span className="font-mono font-semibold text-foreground">{cell.value === null ? 'Yes' : 'No'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Length</span>
                <span className="font-mono font-semibold text-foreground">{strValue.length.toLocaleString()} chars</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Bytes (UTF-8)</span>
                <span className="font-mono font-semibold text-foreground">
                  {new TextEncoder().encode(strValue).length.toLocaleString()} B
                </span>
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                Full Row Snapshot
              </div>
              <div className="space-y-1 rounded-xl border border-border/70 bg-muted/20 p-2.5 font-mono text-[11px]">
                {Object.entries(cell.row).map(([k, v]) => (
                  <div key={k} className="flex gap-2">
                    <span className="w-24 shrink-0 truncate font-semibold text-primary">{k}</span>
                    <span className="min-w-0 flex-1 break-all text-foreground/90">
                      {v === null ? 'NULL' : String(v)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            readOnly={!canEdit}
            rows={10}
            className="rounded-xl font-mono text-xs leading-relaxed"
            placeholder={cell.value === null ? 'NULL' : ''}
          />
        )}

        {/* Foreign Key Peek Card */}
        {foreignKey && (
          <div className="space-y-2 rounded-xl border border-primary/35 bg-primary/[0.06] p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-primary">
                <Link2 className="h-3.5 w-3.5" />
                <span>
                  FK → {foreignKey.parentTable}.{foreignKey.parentColumns[0] ?? 'id'}
                </span>
              </div>
              {onJumpToTable && cell.value !== null && cell.value !== undefined && (
                <button
                  type="button"
                  onClick={() =>
                    onJumpToTable(
                      foreignKey.parentTable,
                      foreignKey.parentColumns[0] ?? 'id',
                      String(cell.value),
                    )
                  }
                  className="inline-flex cursor-pointer items-center gap-0.5 rounded-lg px-2 py-0.5 text-[10.5px] font-semibold text-primary hover:bg-primary/15"
                >
                  Open
                  <ArrowUpRight className="h-3 w-3" />
                </button>
              )}
            </div>
            {fkLoading ? (
              <div className="flex items-center gap-1.5 py-2 text-[11px] text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Fetching referenced row…
              </div>
            ) : fkError ? (
              <div className="text-[11px] text-destructive">{fkError}</div>
            ) : fkRow ? (
              <div className="max-h-44 space-y-0.5 overflow-y-auto rounded-lg border border-border/65 bg-background/90 p-2 font-mono text-[10.5px]">
                {Object.entries(fkRow).map(([k, v]) => (
                  <div key={k} className="flex gap-2">
                    <span className="w-24 shrink-0 truncate font-semibold text-primary">{k}</span>
                    <span className="min-w-0 flex-1 break-words text-foreground/90">
                      {v === null ? 'NULL' : String(v)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-[11px] text-muted-foreground">No matching referenced row found.</div>
            )}
          </div>
        )}
      </div>

      {canEdit && view === 'raw' && (
        <div className="flex items-center justify-between gap-2 border-t border-border/65 bg-muted/20 px-3.5 py-2.5">
          <Button
            size="sm"
            variant="ghost"
            className="h-7 rounded-lg text-xs"
            disabled={!dirty}
            onClick={() => setDraft(strValue)}
          >
            Reset
          </Button>
          <Button
            size="sm"
            className="h-7 gap-1.5 rounded-lg text-xs font-semibold"
            disabled={!dirty || saving}
            onClick={() => void handleSave()}
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving…' : 'Apply Cell'}
          </Button>
        </div>
      )}
    </div>
  )
}
