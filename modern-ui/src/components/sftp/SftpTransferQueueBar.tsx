import { useState } from 'react'
import {
  ChevronDown,
  ChevronUp,
  Upload,
  Download,
  Copy,
  CheckCircle2,
  XCircle,
  Loader2,
  RotateCcw,
  Trash2,
  Pause,
  Play,
} from 'lucide-react'
import { Button } from '../ui/button'
import {
  computeTransferMetrics,
  formatSpeed,
  type ConflictPolicy,
  type TransferQueueItem,
} from '@/lib/sftp-transfer-queue'
import { formatSftpSize } from './sftp-column-format'
import { cn } from '@/lib/utils'

export function SftpTransferQueueBar({
  items,
  paused,
  conflictPolicy,
  onTogglePaused,
  onChangeConflictPolicy,
  onRetryItem,
  onClearDone,
  onRemoveItem,
}: {
  items: TransferQueueItem[]
  paused: boolean
  conflictPolicy: ConflictPolicy
  onTogglePaused: () => void
  onChangeConflictPolicy: (p: ConflictPolicy) => void
  onRetryItem: (id: string) => void
  onClearDone: () => void
  onRemoveItem: (id: string) => void
}) {
  const [expanded, setExpanded] = useState(false)
  if (items.length === 0) return null

  const active = items.filter((i) => i.status === 'running' || i.status === 'queued')
  const failed = items.filter((i) => i.status === 'error')
  const done = items.filter((i) => i.status === 'done')

  return (
    <div className="shrink-0 rounded-xl border border-border/60 bg-card/90 shadow-sm overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 text-xs bg-muted/25">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-2 font-medium text-foreground hover:text-primary"
        >
          {active.length > 0 && !paused ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
          ) : failed.length > 0 ? (
            <XCircle className="h-3.5 w-3.5 text-destructive" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
          )}
          <span>Transfer Queue</span>
          <span className="font-mono text-[10.5px] text-muted-foreground">
            {active.length} active · {done.length} done{failed.length > 0 ? ` · ${failed.length} failed` : ''}
          </span>
          {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
        </button>

        <div className="flex items-center gap-1.5">
          <label className="hidden sm:flex items-center gap-1 text-[10.5px] text-muted-foreground">
            Conflicts:
            <select
              value={conflictPolicy}
              onChange={(e) => onChangeConflictPolicy(e.target.value as ConflictPolicy)}
              className="h-6 rounded border border-border/60 bg-background px-1.5 text-[10.5px] text-foreground"
            >
              <option value="overwrite">Overwrite</option>
              <option value="skip">Skip existing</option>
              <option value="keep-both">Keep both</option>
              <option value="newer-only">Newer only</option>
              <option value="ask">Ask</option>
            </select>
          </label>
          <Button size="sm" variant="ghost" className="h-6 gap-1 px-2 text-[10.5px]" onClick={onTogglePaused}>
            {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
            {paused ? 'Resume' : 'Pause'}
          </Button>
          {done.length > 0 && (
            <Button size="sm" variant="ghost" className="h-6 gap-1 px-2 text-[10.5px]" onClick={onClearDone}>
              <Trash2 className="h-3 w-3" />
              Clear done
            </Button>
          )}
        </div>
      </div>

      {expanded && (
        <div className="max-h-48 overflow-y-auto divide-y divide-border/40 border-t border-border/40">
          {items.map((item) => {
            const { percent, bytesPerSec, etaSec } = computeTransferMetrics(item)
            const DirIcon =
              item.direction === 'upload' ? Upload : item.direction === 'download' ? Download : Copy
            return (
              <div key={item.id} className="flex items-center gap-2.5 px-3 py-1.5 text-xs">
                <DirIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-mono text-[11px] font-medium" title={`${item.sourcePath} → ${item.destPath}`}>
                      {item.name}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-muted-foreground tabular-nums">
                      {item.status === 'error'
                        ? item.error || 'Failed'
                        : item.status === 'done'
                          ? formatSftpSize(item.total || item.loaded, false)
                          : `${percent}% · ${formatSpeed(bytesPerSec)}${etaSec !== null ? ` · ~${etaSec}s` : ''}`}
                    </span>
                  </div>
                  <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all',
                        item.status === 'error'
                          ? 'bg-destructive'
                          : item.status === 'done'
                            ? 'bg-emerald-500'
                            : 'bg-primary',
                      )}
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                </div>
                {item.status === 'error' && item.retry && (
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-6 w-6 text-primary"
                    title="Retry transfer"
                    onClick={() => onRetryItem(item.id)}
                  >
                    <RotateCcw className="h-3 w-3" />
                  </Button>
                )}
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-6 w-6 text-muted-foreground hover:text-destructive"
                  title="Dismiss"
                  onClick={() => onRemoveItem(item.id)}
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
