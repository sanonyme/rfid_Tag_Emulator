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
import { Input } from '../ui/input'
import { Label } from '../ui/label'
import {
  Search,
  Terminal,
  Pause,
  Play,
  Copy,
  Check,
  Trash2,
  HardDrive,
  RefreshCw,
  Link2,
  ArrowLeftRight,
  Loader2,
  Pencil,
  Send,
} from 'lucide-react'
import {
  buildSyncPlan,
  previewBatchRename,
  type SyncDirection,
  type SyncFileEntry,
  type SyncPlanItem,
} from '@/lib/sftp-sync'
import { formatSftpSize } from './sftp-column-format'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'

// --- 1. Search Inside Remote Files (grep over SSH) ---

export function SftpGrepDialog({
  open,
  onOpenChange,
  sessionId,
  baseDir,
  onOpenFile,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  sessionId: string
  baseDir: string
  onOpenFile: (remotePath: string) => void
}) {
  const [query, setQuery] = useState('')
  const [dir, setDir] = useState(baseDir || '/')
  const [regex, setRegex] = useState(false)
  const [caseSensitive, setCaseSensitive] = useState(false)
  const [loading, setLoading] = useState(false)
  const [matches, setMatches] = useState<Array<{ path: string; line: number; text: string }>>([])
  const [truncated, setTruncated] = useState(false)

  useEffect(() => {
    if (open) setDir(baseDir || '/')
  }, [open, baseDir])

  const runSearch = async () => {
    if (!query.trim() || !window.electronAPI?.sftpGrep) return
    setLoading(true)
    try {
      const res = await window.electronAPI.sftpGrep(sessionId, dir, query.trim(), {
        regex,
        caseSensitive,
        maxMatches: 300,
      })
      if (res.ok) {
        setMatches(res.matches)
        setTruncated(res.truncated)
      } else {
        toast.error(res.error)
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl max-h-[85vh] flex flex-col gap-0 p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-5 pb-3 pr-14 border-b border-border/50 shrink-0">
          <DialogTitle className="flex items-center gap-2 text-base">
            <Search className="h-4 w-4 text-primary" />
            Search Inside Remote Files (grep)
          </DialogTitle>
          <DialogDescription className="text-xs">
            Fast server-side content search over SSH. Click any match to open the file in the viewer.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2.5 border-b border-border/50 bg-muted/15 p-4 shrink-0">
          <div className="flex gap-2">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void runSearch()}
              placeholder="Text or regex to find inside files…"
              className="h-8 flex-1 font-mono text-xs"
              autoFocus
            />
            <Input
              value={dir}
              onChange={(e) => setDir(e.target.value)}
              placeholder="/var/log"
              className="h-8 w-44 font-mono text-xs"
            />
            <Button size="sm" className="h-8 gap-1.5" onClick={() => void runSearch()} disabled={loading || !query.trim()}>
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
              Search
            </Button>
          </div>
          <div className="flex items-center gap-4 text-xs text-muted-foreground">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={regex} onChange={(e) => setRegex(e.target.checked)} />
              Regex (-E)
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={caseSensitive} onChange={(e) => setCaseSensitive(e.target.checked)} />
              Case sensitive
            </label>
            {matches.length > 0 && (
              <span className="ml-auto font-mono text-[11px]">
                {matches.length} match{matches.length === 1 ? '' : 'es'}{truncated ? ' (capped)' : ''}
              </span>
            )}
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-border/40 p-2">
          {matches.length === 0 ? (
            <div className="py-12 text-center text-xs text-muted-foreground">
              {loading ? 'Searching remote files…' : 'Enter a query and press Search.'}
            </div>
          ) : (
            matches.map((m, i) => (
              <button
                key={`${m.path}:${m.line}:${i}`}
                type="button"
                onClick={() => {
                  onOpenFile(m.path)
                  onOpenChange(false)
                }}
                className="flex w-full flex-col gap-0.5 rounded-lg px-3 py-2 text-left hover:bg-accent/50"
              >
                <div className="flex items-center gap-2 font-mono text-[11px]">
                  <span className="truncate font-semibold text-primary">{m.path}</span>
                  <span className="shrink-0 rounded bg-muted px-1.5 py-px text-[10px] text-muted-foreground">
                    :{m.line}
                  </span>
                </div>
                <div className="truncate font-mono text-[11px] text-muted-foreground">{m.text}</div>
              </button>
            ))
          )}
        </div>

        <DialogFooter className="border-t border-border/50 px-6 py-3 shrink-0">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// --- 2. Live Remote Log Tail (tail -f) ---

export function SftpLogTailDialog({
  open,
  onOpenChange,
  sessionId,
  remotePath,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  sessionId: string
  remotePath: string | null
}) {
  const [lines, setLines] = useState<string[]>([])
  const [paused, setPaused] = useState(false)
  const [filter, setFilter] = useState('')
  const [active, setActive] = useState(false)
  const pausedRef = useRef(false)
  pausedRef.current = paused
  const tailIdRef = useRef<string>('')
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open || !remotePath || !window.electronAPI?.sftpTailStart) return
    const tailId = `tail-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    tailIdRef.current = tailId
    setLines([])
    setActive(true)

    const unsubData = window.electronAPI.onSftpTailData?.((payload) => {
      if (payload.tailId !== tailId || pausedRef.current) return
      const incoming = payload.chunk.split(/\r?\n/)
      setLines((prev) => {
        const next = prev.concat(incoming.filter((l, idx) => l.length > 0 || idx < incoming.length - 1))
        return next.length > 1500 ? next.slice(-1500) : next
      })
    })
    const unsubEnd = window.electronAPI.onSftpTailEnd?.((payload) => {
      if (payload.tailId !== tailId) return
      setActive(false)
    })

    void window.electronAPI.sftpTailStart(sessionId, tailId, remotePath, 150).then((res) => {
      if (!res.ok) {
        toast.error(res.error)
        setActive(false)
      }
    })

    return () => {
      unsubData?.()
      unsubEnd?.()
      void window.electronAPI?.sftpTailStop?.(tailId)
    }
  }, [open, remotePath, sessionId])

  useEffect(() => {
    if (!paused) endRef.current?.scrollIntoView({ block: 'nearest' })
  }, [lines.length, paused])

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase()
    if (!q) return lines
    return lines.filter((l) => l.toLowerCase().includes(q))
  }, [lines, filter])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl h-[82vh] flex flex-col gap-0 p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-5 pb-3 pr-14 border-b border-border/50 shrink-0">
          <DialogTitle className="flex items-center gap-2 text-base font-mono">
            <Terminal className="h-4 w-4 text-emerald-500" />
            <span className="truncate">tail -f {remotePath}</span>
            {active && !paused && (
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-sans text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                LIVE
              </span>
            )}
          </DialogTitle>
          <DialogDescription className="text-xs">
            Streaming live output from the remote file.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-2 border-b border-border/40 bg-muted/20 px-4 py-2 shrink-0">
          <Input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter lines…"
            className="h-7 flex-1 font-mono text-xs"
          />
          <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => setPaused((p) => !p)}>
            {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
            {paused ? 'Resume' : 'Pause'}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 gap-1 text-xs"
            onClick={() => {
              void navigator.clipboard.writeText(filtered.join('\n'))
              toast.success('Copied tail buffer')
            }}
          >
            <Copy className="h-3 w-3" />
            Copy
          </Button>
          <Button size="sm" variant="ghost" className="h-7 gap-1 text-xs" onClick={() => setLines([])}>
            <Trash2 className="h-3 w-3" />
            Clear
          </Button>
        </div>

        <div className="flex-1 min-h-0 overflow-auto bg-zinc-950/95 p-3 font-mono text-[11px] leading-relaxed text-zinc-200">
          {filtered.map((line, i) => (
            <div
              key={i}
              className={cn(
                'whitespace-pre-wrap break-all',
                /error|fatal|exception|fail/i.test(line) && 'text-rose-400',
                /warn/i.test(line) && 'text-amber-300',
              )}
            >
              {line}
            </div>
          ))}
          <div ref={endRef} />
        </div>

        <DialogFooter className="border-t border-border/50 px-6 py-3 shrink-0">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>Close &amp; Stop Tail</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// --- 3. Directory Sync / Mirror Preview Dialog ---

export function SftpSyncDialog({
  open,
  onOpenChange,
  localDir,
  remoteDir,
  localEntries,
  remoteEntries,
  onExecuteSync,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  localDir: string
  remoteDir: string
  localEntries: SyncFileEntry[]
  remoteEntries: SyncFileEntry[]
  onExecuteSync: (items: SyncPlanItem[]) => Promise<void>
}) {
  const [direction, setDirection] = useState<SyncDirection>('upload')
  const [deleteExtra, setDeleteExtra] = useState(false)
  const [excludesText, setExcludesText] = useState('.git, node_modules, *.tmp, .DS_Store')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [running, setRunning] = useState(false)

  const plan = useMemo(
    () =>
      buildSyncPlan(localEntries, remoteEntries, {
        direction,
        deleteExtraneous: deleteExtra,
        excludes: excludesText.split(','),
      }),
    [localEntries, remoteEntries, direction, deleteExtra, excludesText],
  )

  useEffect(() => {
    setSelectedIds(new Set(plan.filter((p) => p.selected).map((p) => p.id)))
  }, [plan])

  const actionable = plan.filter((p) => p.action !== 'same')
  const chosen = actionable.filter((p) => selectedIds.has(p.id))

  const handleRun = async () => {
    if (chosen.length === 0) return
    setRunning(true)
    try {
      await onExecuteSync(chosen)
      onOpenChange(false)
    } finally {
      setRunning(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl max-h-[85vh] flex flex-col gap-0 p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-5 pb-3 pr-14 border-b border-border/50 shrink-0">
          <DialogTitle className="flex items-center gap-2 text-base">
            <ArrowLeftRight className="h-4 w-4 text-primary" />
            Directory Sync Preview
          </DialogTitle>
          <DialogDescription className="text-xs font-mono truncate">
            Local: {localDir || '(select local folder)'} ↔ Remote: {remoteDir}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2.5 border-b border-border/50 bg-muted/15 p-4 shrink-0 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={direction}
              onChange={(e) => setDirection(e.target.value as SyncDirection)}
              className="h-8 rounded-lg border border-border/60 bg-background px-2 text-xs"
            >
              <option value="upload">Local → Remote (Upload)</option>
              <option value="download">Remote → Local (Download)</option>
              <option value="two-way">Two-Way (Newest wins)</option>
            </select>
            {direction === 'upload' && (
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={deleteExtra} onChange={(e) => setDeleteExtra(e.target.checked)} />
                Delete extraneous remote files
              </label>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Label className="shrink-0 text-xs text-muted-foreground">Excludes:</Label>
            <Input
              value={excludesText}
              onChange={(e) => setExcludesText(e.target.value)}
              className="h-7 flex-1 font-mono text-xs"
            />
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-border/40 p-2">
          {actionable.length === 0 ? (
            <div className="py-12 text-center text-xs text-muted-foreground">
              Directories are already in sync ({plan.length} matching files).
            </div>
          ) : (
            actionable.map((item) => {
              const checked = selectedIds.has(item.id)
              return (
                <label
                  key={item.id}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs hover:bg-muted/40 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => {
                      const next = new Set(selectedIds)
                      if (checked) next.delete(item.id)
                      else next.add(item.id)
                      setSelectedIds(next)
                    }}
                  />
                  <span
                    className={cn(
                      'w-28 shrink-0 rounded-full px-2 py-0.5 text-center text-[10px] font-semibold',
                      item.action.startsWith('upload') && 'bg-blue-500/15 text-blue-600 dark:text-blue-400',
                      item.action.startsWith('download') && 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
                      item.action === 'delete-remote' && 'bg-destructive/15 text-destructive',
                    )}
                  >
                    {item.action}
                  </span>
                  <span className="flex-1 truncate font-mono">{item.name}</span>
                  <span className="font-mono text-[10.5px] text-muted-foreground">
                    {item.localSize !== undefined ? formatSftpSize(item.localSize, false) : '—'} /{' '}
                    {item.remoteSize !== undefined ? formatSftpSize(item.remoteSize, false) : '—'}
                  </span>
                </label>
              )
            })
          )}
        </div>

        <DialogFooter className="border-t border-border/50 px-6 py-3 shrink-0">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button size="sm" onClick={() => void handleRun()} disabled={running || chosen.length === 0 || !localDir}>
            {running && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
            Sync {chosen.length} File{chosen.length === 1 ? '' : 's'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// --- 4. Disk Usage Analyzer Dialog ---

export function SftpDiskUsageDialog({
  open,
  onOpenChange,
  protocol,
  sessionId,
  dirPath,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  protocol: 'sftp' | 'ftp' | 'ftps' | 's3' | 's3compat'
  sessionId: string
  dirPath: string
}) {
  const [loading, setLoading] = useState(false)
  const [entries, setEntries] = useState<Array<{ name: string; path: string; bytes: number }>>([])
  const [total, setTotal] = useState(0)

  const run = async () => {
    setLoading(true)
    try {
      const res =
        protocol === 's3' || protocol === 's3compat'
          ? await window.electronAPI?.s3DiskUsage?.(sessionId, dirPath)
          : await window.electronAPI?.sftpDiskUsage?.(sessionId, dirPath)
      if (res?.ok) {
        setEntries(res.entries)
        setTotal(res.totalBytes)
      } else if (res && !res.ok) {
        toast.error(res.error)
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (open) void run()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, dirPath, sessionId])

  const maxBytes = Math.max(1, ...entries.map((e) => e.bytes))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[82vh] flex flex-col gap-0 p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-5 pb-3 pr-14 border-b border-border/50 shrink-0">
          <DialogTitle className="flex items-center gap-2 text-base">
            <HardDrive className="h-4 w-4 text-primary" />
            Disk Usage — <span className="font-mono text-sm">{dirPath}</span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            Total scanned: {formatSftpSize(total, false)} ({entries.length} top entries)
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Calculating folder sizes…
            </div>
          ) : entries.length === 0 ? (
            <div className="py-12 text-center text-xs text-muted-foreground">No entries found.</div>
          ) : (
            entries.map((e) => {
              const pct = Math.max(2, Math.round((e.bytes / maxBytes) * 100))
              return (
                <div key={e.path} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-mono font-medium">{e.name}</span>
                    <span className="shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums">
                      {formatSftpSize(e.bytes, false)} ({total > 0 ? Math.round((e.bytes / total) * 100) : 0}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-primary/80" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              )
            })
          )}
        </div>

        <DialogFooter className="border-t border-border/50 px-6 py-3 shrink-0">
          <Button size="sm" variant="ghost" onClick={() => void run()} disabled={loading} className="mr-auto gap-1.5">
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
            Rescan
          </Button>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// --- 5. Batch Rename Dialog ---

export function SftpBatchRenameDialog({
  open,
  onOpenChange,
  names,
  onApply,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  names: string[]
  onApply: (renames: Array<{ original: string; next: string }>) => Promise<void>
}) {
  const [find, setFind] = useState('')
  const [replace, setReplace] = useState('')
  const [useRegex, setUseRegex] = useState(false)
  const [caseSensitive, setCaseSensitive] = useState(false)
  const [prefix, setPrefix] = useState('')
  const [suffix, setSuffix] = useState('')
  const [startCounter, setStartCounter] = useState(1)
  const [busy, setBusy] = useState(false)

  const previews = useMemo(
    () =>
      previewBatchRename(names, {
        find,
        replace,
        useRegex,
        caseSensitive,
        prefix,
        suffix,
        startCounter,
      }),
    [names, find, replace, useRegex, caseSensitive, prefix, suffix, startCounter],
  )

  const changed = previews.filter((p) => p.changed)
  const hasConflict = previews.some((p) => p.conflict)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[85vh] flex flex-col gap-0 p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-5 pb-3 pr-14 border-b border-border/50 shrink-0">
          <DialogTitle className="flex items-center gap-2 text-base">
            <Pencil className="h-4 w-4 text-primary" />
            Batch Rename ({names.length} items)
          </DialogTitle>
          <DialogDescription className="text-xs">
            Supports regex find/replace plus <code className="font-mono">{'{n}'}</code> and <code className="font-mono">{'{nnn}'}</code> counters.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-2.5 border-b border-border/50 bg-muted/15 p-4 text-xs shrink-0">
          <div className="space-y-1">
            <Label className="text-xs">Find</Label>
            <Input value={find} onChange={(e) => setFind(e.target.value)} className="h-7 font-mono text-xs" placeholder="old_text" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Replace</Label>
            <Input value={replace} onChange={(e) => setReplace(e.target.value)} className="h-7 font-mono text-xs" placeholder="new_{nnn}" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Prefix</Label>
            <Input value={prefix} onChange={(e) => setPrefix(e.target.value)} className="h-7 font-mono text-xs" placeholder="2026_" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Suffix (before ext)</Label>
            <Input value={suffix} onChange={(e) => setSuffix(e.target.value)} className="h-7 font-mono text-xs" placeholder="_{n}" />
          </div>
          <div className="col-span-2 flex items-center gap-4 pt-1">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={useRegex} onChange={(e) => setUseRegex(e.target.checked)} />
              Regex
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={caseSensitive} onChange={(e) => setCaseSensitive(e.target.checked)} />
              Case sensitive
            </label>
            <label className="ml-auto flex items-center gap-1.5">
              Start #:
              <Input
                type="number"
                value={startCounter}
                onChange={(e) => setStartCounter(parseInt(e.target.value, 10) || 1)}
                className="h-6 w-16 font-mono text-xs"
              />
            </label>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-1 font-mono text-[11px]">
          {previews.map((p) => (
            <div
              key={p.original}
              className={cn(
                'flex items-center gap-2 rounded px-2 py-1',
                p.conflict ? 'bg-destructive/15 text-destructive' : p.changed ? 'bg-emerald-500/10' : 'text-muted-foreground',
              )}
            >
              <span className="flex-1 truncate">{p.original}</span>
              <span className="opacity-60">→</span>
              <span className="flex-1 truncate font-semibold">{p.next}</span>
            </div>
          ))}
        </div>

        <DialogFooter className="border-t border-border/50 px-6 py-3 shrink-0">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            size="sm"
            disabled={busy || changed.length === 0 || hasConflict}
            onClick={async () => {
              setBusy(true)
              try {
                await onApply(changed.map(({ original, next }) => ({ original, next })))
                onOpenChange(false)
              } finally {
                setBusy(false)
              }
            }}
          >
            {busy && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
            Rename {changed.length} File{changed.length === 1 ? '' : 's'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// --- 6. S3 Presigned Share Link Dialog ---

export function SftpPresignDialog({
  open,
  onOpenChange,
  sessionId,
  remotePath,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  sessionId: string
  remotePath: string | null
}) {
  const [expiry, setExpiry] = useState(3600)
  const [url, setUrl] = useState('')
  const [copied, setCopied] = useState(false)
  const [loading, setLoading] = useState(false)

  const generate = async (sec: number) => {
    if (!remotePath || !window.electronAPI?.s3PresignUrl) return
    setLoading(true)
    try {
      const res = await window.electronAPI.s3PresignUrl(sessionId, remotePath, sec)
      if (res.ok) setUrl(res.url)
      else toast.error(res.error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (open && remotePath) void generate(expiry)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, remotePath, expiry])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader className="pr-10">
          <DialogTitle className="flex items-center gap-2 text-base">
            <Link2 className="h-4 w-4 text-primary" />
            S3 Presigned Download Link
          </DialogTitle>
          <DialogDescription className="font-mono text-xs truncate">{remotePath}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2">
          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted-foreground">Expires in:</span>
            {[
              [900, '15 min'],
              [3600, '1 hour'],
              [86400, '24 hours'],
              [604800, '7 days'],
            ].map(([sec, label]) => (
              <Button
                key={sec}
                size="sm"
                variant={expiry === sec ? 'default' : 'outline'}
                className="h-7 px-2.5 text-xs"
                onClick={() => setExpiry(sec as number)}
              >
                {label}
              </Button>
            ))}
          </div>

          <textarea
            readOnly
            value={loading ? 'Generating AWS SigV4 presigned URL…' : url}
            rows={4}
            className="w-full rounded-xl border border-border/60 bg-muted/30 p-2.5 font-mono text-[11px] break-all focus:outline-none"
          />
        </div>

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>Close</Button>
          <Button
            size="sm"
            disabled={!url}
            onClick={() => {
              void navigator.clipboard.writeText(url)
              setCopied(true)
              toast.success('Presigned URL copied')
              window.setTimeout(() => setCopied(false), 1800)
            }}
            className="gap-1.5"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy Link'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// --- 7. Server-to-Server Copy Dialog ---

export interface OpenRemoteSessionInfo {
  tabId: string
  label: string
  protocol: 'sftp' | 'ftp' | 'ftps' | 's3' | 's3compat'
  sessionId: string
  currentDir: string
}

export function SftpCrossCopyDialog({
  open,
  onOpenChange,
  srcProtocol,
  srcSessionId,
  srcPath,
  otherSessions,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  srcProtocol: 'sftp' | 'ftp' | 'ftps' | 's3' | 's3compat'
  srcSessionId: string
  srcPath: string | null
  otherSessions: OpenRemoteSessionInfo[]
}) {
  const [targetIdx, setTargetIdx] = useState(0)
  const [destPath, setDestPath] = useState('')
  const [busy, setBusy] = useState(false)

  const target = otherSessions[targetIdx] ?? otherSessions[0]

  useEffect(() => {
    if (!open || !srcPath || !target) return
    const fileName = srcPath.split('/').pop() || 'file'
    const base = target.currentDir.endsWith('/') ? target.currentDir : `${target.currentDir}/`
    setDestPath(`${base}${fileName}`)
  }, [open, srcPath, target])

  const handleCopy = async () => {
    if (!srcPath || !target || !destPath.trim() || !window.electronAPI?.filesCrossCopy) return
    setBusy(true)
    try {
      const res = await window.electronAPI.filesCrossCopy({
        srcProtocol,
        srcSessionId,
        srcPath,
        dstProtocol: target.protocol,
        dstSessionId: target.sessionId,
        dstPath: destPath.trim(),
      })
      if (res.ok) {
        toast.success(`Copied to ${target.label}:${destPath}`)
        onOpenChange(false)
      } else {
        toast.error(res.error)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader className="pr-10">
          <DialogTitle className="flex items-center gap-2 text-base">
            <Send className="h-4 w-4 text-primary" />
            Copy to Another Open Connection
          </DialogTitle>
          <DialogDescription className="font-mono text-xs truncate">{srcPath}</DialogDescription>
        </DialogHeader>

        {otherSessions.length === 0 ? (
          <div className="py-6 text-center text-xs text-muted-foreground">
            Open and connect a second tab in the Files explorer first (e.g., another SFTP server or S3 bucket) to transfer directly between servers.
          </div>
        ) : (
          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <Label className="text-xs">Destination Connection Tab</Label>
              <select
                value={targetIdx}
                onChange={(e) => setTargetIdx(Number(e.target.value))}
                className="h-8 w-full rounded-lg border border-border/60 bg-background px-2 font-mono text-xs"
              >
                {otherSessions.map((s, idx) => (
                  <option key={s.tabId} value={idx}>
                    {s.label} ({s.protocol.toUpperCase()})
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Destination Path</Label>
              <Input
                value={destPath}
                onChange={(e) => setDestPath(e.target.value)}
                className="h-8 font-mono text-xs"
              />
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button size="sm" disabled={busy || otherSessions.length === 0 || !destPath.trim()} onClick={() => void handleCopy()}>
            {busy && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
            Transfer Now
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
