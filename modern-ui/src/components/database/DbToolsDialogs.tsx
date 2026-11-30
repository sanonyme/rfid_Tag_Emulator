import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog'
import { Button } from '../ui/button'
import {
  Activity,
  HardDrive,
  RefreshCw,
  Square,
  GitCompare,
  Copy,
  Download,
  Upload,
  Play,
  Loader2,
  Database,
} from 'lucide-react'
import { diffSchemas, type TableDiffResult } from '@/lib/db-schema-diff'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'

function formatBytes(b: number): string {
  if (b < 1024) return `${b} B`
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`
  if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(2)} MB`
  return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

// --- 1. Live Server Monitor & Disk Usage Dialog ---

export function DbServerMonitorDialog({
  open,
  onOpenChange,
  selectedDb,
  sessionId,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  selectedDb: string
  sessionId?: string
}) {
  const [tab, setTab] = useState<'processes' | 'disk'>('processes')
  const [loading, setLoading] = useState(false)
  const [autoRefresh, setAutoRefresh] = useState(true)
  const [processes, setProcesses] = useState<
    Array<{ id: number | string; user: string; host: string; database: string; command: string; timeSec: number; state: string; info: string }>
  >([])
  const [diskTables, setDiskTables] = useState<
    Array<{ database: string; table: string; rows: number; dataBytes: number; indexBytes: number; totalBytes: number }>
  >([])
  const [totalBytes, setTotalBytes] = useState(0)

  const refresh = async () => {
    setLoading(true)
    try {
      if (tab === 'processes') {
        const res = await window.electronAPI?.dbGetProcesslist?.(sessionId)
        if (res?.ok) setProcesses(res.processes)
        else if (res && !res.ok) toast.error(res.error)
      } else {
        const res = await window.electronAPI?.dbGetDiskUsage?.(selectedDb || undefined, sessionId)
        if (res?.ok) {
          setDiskTables(res.tables)
          setTotalBytes(res.totalBytes)
        } else if (res && !res.ok) toast.error(res.error)
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!open) return
    void refresh()
    if (!autoRefresh || tab !== 'processes') return
    const t = window.setInterval(() => { void refresh() }, 3000)
    return () => window.clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tab, autoRefresh, selectedDb, sessionId])

  const handleKill = async (pid: number | string) => {
    const res = await window.electronAPI?.dbKillQuery?.(pid, sessionId)
    if (res?.ok) {
      toast.success(`Cancelled query #${pid}`)
      void refresh()
    } else if (res && !res.ok) {
      toast.error(res.error)
    }
  }

  const maxTableBytes = Math.max(1, ...diskTables.map((t) => t.totalBytes))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl max-h-[85vh] flex flex-col gap-0 p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-5 pb-3 pr-14 border-b border-border/50 shrink-0">
          <DialogTitle className="flex items-center gap-2 text-base">
            <Activity className="h-4 w-4 text-primary" />
            Database Server Monitor
          </DialogTitle>
          <DialogDescription className="text-xs">
            Live active queries with 1-click cancellation and table storage breakdown.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center justify-between gap-2 border-b border-border/50 bg-muted/20 px-5 py-2 shrink-0">
          <div className="inline-flex rounded-lg border border-border/60 bg-background/60 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setTab('processes')}
              className={cn(
                'flex items-center gap-1.5 rounded-md px-3 py-1 font-medium',
                tab === 'processes' ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Activity className="h-3.5 w-3.5" />
              Active Queries ({processes.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('disk')}
              className={cn(
                'flex items-center gap-1.5 rounded-md px-3 py-1 font-medium',
                tab === 'disk' ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <HardDrive className="h-3.5 w-3.5" />
              Disk Usage {totalBytes > 0 ? `(${formatBytes(totalBytes)})` : ''}
            </button>
          </div>

          <div className="flex items-center gap-2">
            {tab === 'processes' && (
              <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoRefresh}
                  onChange={(e) => setAutoRefresh(e.target.checked)}
                />
                Auto-refresh (3s)
              </label>
            )}
            <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => void refresh()} disabled={loading}>
              <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
              Refresh
            </Button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-auto p-4">
          {tab === 'processes' ? (
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-border/60 text-[10.5px] uppercase tracking-wider text-muted-foreground">
                  <th className="py-1.5 pr-3">PID</th>
                  <th className="py-1.5 pr-3">User / Host</th>
                  <th className="py-1.5 pr-3">DB</th>
                  <th className="py-1.5 pr-3">Time</th>
                  <th className="py-1.5 pr-3">State</th>
                  <th className="py-1.5 pr-3">Query</th>
                  <th className="py-1.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40 font-mono text-[11px]">
                {processes.map((p) => (
                  <tr key={String(p.id)} className="hover:bg-muted/30">
                    <td className="py-2 pr-3 font-semibold">{p.id}</td>
                    <td className="py-2 pr-3 text-muted-foreground">{p.user}@{p.host}</td>
                    <td className="py-2 pr-3">{p.database || '—'}</td>
                    <td className={cn('py-2 pr-3 tabular-nums', p.timeSec >= 5 && 'text-amber-500 font-semibold')}>
                      {p.timeSec}s
                    </td>
                    <td className="py-2 pr-3 max-w-[120px] truncate text-muted-foreground">{p.state || p.command}</td>
                    <td className="py-2 pr-3 max-w-[300px] truncate" title={p.info}>
                      {p.info || '—'}
                    </td>
                    <td className="py-2 text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 gap-1 px-2 text-[10.5px] text-destructive hover:bg-destructive/15"
                        onClick={() => void handleKill(p.id)}
                      >
                        <Square className="h-2.5 w-2.5 fill-current" />
                        Kill
                      </Button>
                    </td>
                  </tr>
                ))}
                {processes.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-10 text-center font-sans text-muted-foreground">
                      No active processes returned.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          ) : (
            <div className="space-y-2">
              {diskTables.map((t) => {
                const pct = Math.max(2, Math.round((t.totalBytes / maxTableBytes) * 100))
                return (
                  <div key={`${t.database}.${t.table}`} className="rounded-xl border border-border/50 bg-card/60 p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-semibold text-foreground">
                        {t.database}.{t.table}
                      </span>
                      <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                        {formatBytes(t.totalBytes)} · Data {formatBytes(t.dataBytes)} · Index {formatBytes(t.indexBytes)} · ~{t.rows.toLocaleString()} rows
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-primary/80" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                )
              })}
              {diskTables.length === 0 && (
                <div className="py-10 text-center text-xs text-muted-foreground">No table size data available.</div>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="border-t border-border/50 px-6 py-3 shrink-0">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// --- 2. Schema Diff & Migration Generator Dialog ---

export function DbSchemaDiffDialog({
  open,
  onOpenChange,
  databases,
  selectedDb,
  sessionId,
  onRunMigrationSql,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  databases: string[]
  selectedDb: string
  sessionId?: string
  onRunMigrationSql: (sql: string) => void
}) {
  const [sourceDb, setSourceDb] = useState(selectedDb || databases[0] || '')
  const [targetDb, setTargetDb] = useState(databases[1] || databases[0] || '')
  const [comparing, setComparing] = useState(false)
  const [diffs, setDiffs] = useState<TableDiffResult[]>([])

  useEffect(() => {
    if (open) {
      if (!sourceDb && selectedDb) setSourceDb(selectedDb)
      if (!targetDb && databases.length > 0) setTargetDb(databases.find((d) => d !== selectedDb) ?? databases[0]!)
    }
  }, [open, selectedDb, databases, sourceDb, targetDb])

  const allMigrationSql = useMemo(
    () => diffs.flatMap((d) => d.migrationSql).join('\n'),
    [diffs],
  )

  const handleCompare = async () => {
    if (!sourceDb || !targetDb) return
    setComparing(true)
    try {
      const [srcRes, tgtRes] = await Promise.all([
        window.electronAPI?.dbGetFullSchemaDiff?.(sourceDb, sessionId),
        window.electronAPI?.dbGetFullSchemaDiff?.(targetDb, sessionId),
      ])
      if (!srcRes?.ok) { toast.error(srcRes ? srcRes.error : 'Not supported'); return }
      if (!tgtRes?.ok) { toast.error(tgtRes ? tgtRes.error : 'Not supported'); return }
      const result = diffSchemas(srcRes.tables, tgtRes.tables, tgtRes.engine)
      setDiffs(result)
    } finally {
      setComparing(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl max-h-[85vh] flex flex-col gap-0 p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-5 pb-3 pr-14 border-b border-border/50 shrink-0">
          <DialogTitle className="flex items-center gap-2 text-base">
            <GitCompare className="h-4 w-4 text-primary" />
            Schema Diff &amp; Migration Generator
          </DialogTitle>
          <DialogDescription className="text-xs">
            Compare a Source schema (desired) against a Target schema and generate ALTER TABLE migration SQL.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-3 border-b border-border/50 bg-muted/20 px-5 py-3 shrink-0 text-xs">
          <label className="flex items-center gap-1.5">
            <span className="text-muted-foreground font-medium">Source (desired):</span>
            <select
              value={sourceDb}
              onChange={(e) => setSourceDb(e.target.value)}
              className="h-8 rounded-lg border border-border/60 bg-background px-2 font-mono text-xs"
            >
              {databases.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-1.5">
            <span className="text-muted-foreground font-medium">Target (update):</span>
            <select
              value={targetDb}
              onChange={(e) => setTargetDb(e.target.value)}
              className="h-8 rounded-lg border border-border/60 bg-background px-2 font-mono text-xs"
            >
              {databases.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
          <Button size="sm" className="h-8 gap-1.5" onClick={() => void handleCompare()} disabled={comparing || !sourceDb || !targetDb}>
            {comparing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <GitCompare className="h-3.5 w-3.5" />}
            Compare
          </Button>
        </div>

        <div className="flex-1 min-h-0 overflow-auto p-4 space-y-3">
          {diffs.length === 0 ? (
            <div className="py-12 text-center text-xs text-muted-foreground">
              Select two databases/schemas above and click Compare.
            </div>
          ) : (
            <>
              <div className="space-y-2">
                {diffs.filter((d) => d.status !== 'identical').map((d) => (
                  <div key={d.tableName} className="rounded-xl border border-border/60 bg-card/70 p-3 space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-semibold">
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-[10px] uppercase',
                          d.status === 'added' && 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
                          d.status === 'removed' && 'bg-destructive/15 text-destructive',
                          d.status === 'modified' && 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
                        )}
                      >
                        {d.status}
                      </span>
                      <span className="font-mono">{d.tableName}</span>
                    </div>
                    <div className="space-y-0.5 pl-1 font-mono text-[11px]">
                      {d.columnDiffs.filter((c) => c.kind !== 'unchanged').map((c) => (
                        <div
                          key={c.name}
                          className={cn(
                            c.kind === 'added' && 'text-emerald-600 dark:text-emerald-400',
                            c.kind === 'removed' && 'text-destructive',
                            c.kind === 'modified' && 'text-amber-600 dark:text-amber-400',
                          )}
                        >
                          {c.kind === 'added' ? '+' : c.kind === 'removed' ? '-' : '~'} {c.name}: {c.changes.join(', ')}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
                {diffs.every((d) => d.status === 'identical') && (
                  <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 text-center text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    Both schemas are identical ({diffs.length} tables checked).
                  </div>
                )}
              </div>

              {allMigrationSql && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">Generated Migration SQL</span>
                    <div className="flex gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 gap-1 text-xs"
                        onClick={() => {
                          void navigator.clipboard.writeText(allMigrationSql)
                          toast.success('Migration SQL copied')
                        }}
                      >
                        <Copy className="h-3 w-3" />
                        Copy SQL
                      </Button>
                      <Button
                        size="sm"
                        className="h-7 gap-1 text-xs"
                        onClick={() => {
                          onRunMigrationSql(allMigrationSql)
                          onOpenChange(false)
                        }}
                      >
                        <Play className="h-3 w-3 fill-current" />
                        Load in SQL Editor
                      </Button>
                    </div>
                  </div>
                  <pre className="max-h-56 overflow-auto rounded-xl border border-border/50 bg-muted/30 p-3 font-mono text-[11px]">
                    {allMigrationSql}
                  </pre>
                </div>
              )}
            </>
          )}
        </div>

        <DialogFooter className="border-t border-border/50 px-6 py-3 shrink-0">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// --- 3. Backup / Dump & Restore Wizard ---

export function DbDumpRestoreDialog({
  open,
  onOpenChange,
  selectedDb,
  tables,
  sessionId,
  onRestored,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  selectedDb: string
  tables: string[]
  sessionId?: string
  onRestored?: () => void
}) {
  const [mode, setMode] = useState<'dump' | 'restore'>('dump')
  const [selectedTables, setSelectedTables] = useState<Set<string>>(() => new Set(tables))
  const [includeSchema, setIncludeSchema] = useState(true)
  const [includeData, setIncludeData] = useState(true)
  const [busy, setBusy] = useState(false)
  const [restoreSql, setRestoreSql] = useState('')
  const [restoreName, setRestoreName] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) setSelectedTables(new Set(tables))
  }, [open, tables])

  const handleDump = async () => {
    if (!selectedDb || selectedTables.size === 0) return
    setBusy(true)
    try {
      const res = await window.electronAPI?.dbDumpTablesSql?.(
        selectedDb,
        [...selectedTables],
        { includeSchema, includeData },
        sessionId,
      )
      if (!res?.ok) {
        toast.error(res ? res.error : 'Dump not available')
        return
      }
      const blob = new Blob([res.sql], { type: 'application/sql;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${selectedDb}-dump-${new Date().toISOString().slice(0, 10)}.sql`
      a.click()
      URL.revokeObjectURL(url)
      toast.success(`Exported ${res.tableCount} tables (${res.rowCount.toLocaleString()} rows)`)
    } finally {
      setBusy(false)
    }
  }

  const handleRestore = async () => {
    if (!selectedDb || !restoreSql.trim()) return
    setBusy(true)
    try {
      const res = await window.electronAPI?.dbRestoreSqlContent?.(selectedDb, restoreSql, sessionId)
      if (!res?.ok) {
        toast.error(res ? res.error : 'Restore failed')
        return
      }
      toast.success(`Restored ${res.statementsRun} SQL statement(s) into "${selectedDb}"`)
      onRestored?.()
      onOpenChange(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[85vh] flex flex-col gap-0 p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-5 pb-3 pr-14 border-b border-border/50 shrink-0">
          <DialogTitle className="flex items-center gap-2 text-base">
            <Database className="h-4 w-4 text-primary" />
            Database Backup &amp; Restore ({selectedDb || 'no DB selected'})
          </DialogTitle>
          <DialogDescription className="text-xs">
            Export selected tables to a portable .sql dump or restore a .sql script atomically.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-1 border-b border-border/50 bg-muted/20 px-5 py-2 shrink-0">
          <button
            type="button"
            onClick={() => setMode('dump')}
            className={cn(
              'flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold',
              mode === 'dump' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground',
            )}
          >
            <Download className="h-3.5 w-3.5" />
            Dump (.sql)
          </button>
          <button
            type="button"
            onClick={() => setMode('restore')}
            className={cn(
              'flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold',
              mode === 'restore' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground',
            )}
          >
            <Upload className="h-3.5 w-3.5" />
            Restore (.sql)
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-auto p-5 space-y-3">
          {mode === 'dump' ? (
            <>
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={includeSchema} onChange={(e) => setIncludeSchema(e.target.checked)} />
                  Include DDL (CREATE TABLE)
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={includeData} onChange={(e) => setIncludeData(e.target.checked)} />
                  Include Data (INSERT INTO)
                </label>
                <div className="ml-auto flex gap-2">
                  <button type="button" className="text-primary hover:underline" onClick={() => setSelectedTables(new Set(tables))}>
                    Select all
                  </button>
                  <button type="button" className="text-muted-foreground hover:underline" onClick={() => setSelectedTables(new Set())}>
                    None
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-60 overflow-y-auto rounded-xl border border-border/50 bg-muted/15 p-2.5">
                {tables.map((t) => {
                  const checked = selectedTables.has(t)
                  return (
                    <label key={t} className="flex items-center gap-1.5 rounded px-2 py-1 text-xs font-mono hover:bg-muted/50 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          const next = new Set(selectedTables)
                          if (checked) next.delete(t)
                          else next.add(t)
                          setSelectedTables(next)
                        }}
                      />
                      <span className="truncate">{t}</span>
                    </label>
                  )
                })}
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <input
                ref={fileRef}
                type="file"
                accept=".sql,.txt"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (!file) return
                  setRestoreName(file.name)
                  const reader = new FileReader()
                  reader.onload = () => setRestoreSql(String(reader.result ?? ''))
                  reader.readAsText(file, 'UTF-8')
                  e.target.value = ''
                }}
              />
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()} className="gap-1.5 text-xs">
                  <Upload className="h-3.5 w-3.5" />
                  Choose .sql File
                </Button>
                {restoreName && <span className="font-mono text-xs text-muted-foreground">{restoreName}</span>}
              </div>
              <textarea
                value={restoreSql}
                onChange={(e) => setRestoreSql(e.target.value)}
                rows={10}
                placeholder="Or paste SQL statements here to execute atomically…"
                className="w-full rounded-xl border border-border/60 bg-background p-3 font-mono text-xs focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
          )}
        </div>

        <DialogFooter className="border-t border-border/50 px-6 py-3 shrink-0">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>Close</Button>
          {mode === 'dump' ? (
            <Button size="sm" onClick={() => void handleDump()} disabled={busy || selectedTables.size === 0 || !selectedDb}>
              {busy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Download className="mr-1.5 h-3.5 w-3.5" />}
              Download Dump ({selectedTables.size})
            </Button>
          ) : (
            <Button size="sm" onClick={() => void handleRestore()} disabled={busy || !restoreSql.trim() || !selectedDb}>
              {busy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Play className="mr-1.5 h-3.5 w-3.5 fill-current" />}
              Restore into {selectedDb}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
