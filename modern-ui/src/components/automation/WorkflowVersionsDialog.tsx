import { useMemo, useState } from 'react'
import { History, Plus, RotateCcw, Trash2 } from 'lucide-react'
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
import { diffWorkflows, type WorkflowVersion } from '@/lib/automation-versions'
import type { AutomationSequence } from '@/lib/automation-types'
import { cn } from '@/lib/utils'

export function WorkflowVersionsDialog({
  open,
  onOpenChange,
  versions,
  currentSequences,
  onSaveSnapshot,
  onRestoreVersion,
  onDeleteVersion,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  versions: WorkflowVersion[]
  currentSequences: AutomationSequence[]
  onSaveSnapshot: (label: string) => void
  onRestoreVersion: (version: WorkflowVersion) => void
  onDeleteVersion: (id: string) => void
}) {
  const [label, setLabel] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(versions[0]?.id ?? null)

  const selected = versions.find((v) => v.id === selectedId) ?? versions[0] ?? null

  const diff = useMemo(() => {
    if (!selected) return null
    return diffWorkflows(selected.sequences, currentSequences)
  }, [selected, currentSequences])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl h-[80vh] max-h-[80vh] flex flex-col p-0 gap-0 overflow-hidden">
        <DialogHeader className="p-4 pr-12 border-b border-border/50 shrink-0">
          <DialogTitle className="flex items-center gap-2 text-base">
            <History className="h-4 w-4 text-primary" />
            Workflow Version History
          </DialogTitle>
          <DialogDescription className="text-xs">
            Automatic snapshots save after 2 minutes of idle edits (up to 30 versions). Compare against current or restore safely.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-2 border-b border-border/40 bg-muted/15 px-4 py-2 shrink-0">
          <Input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Optional version label (e.g. Before refactor)"
            className="h-8 flex-1 text-xs"
          />
          <Button
            type="button"
            size="sm"
            className="h-8 gap-1 text-xs"
            onClick={() => {
              onSaveSnapshot(label.trim() || 'Manual snapshot')
              setLabel('')
            }}
          >
            <Plus className="h-3.5 w-3.5" /> Save version
          </Button>
        </div>

        <div className="flex flex-1 min-h-0 overflow-hidden">
          <div className="w-64 shrink-0 border-r border-border/50 overflow-y-auto p-2 space-y-1 bg-muted/10">
            {versions.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground">No snapshots saved yet</div>
            ) : (
              versions.map((v) => (
                <div
                  key={v.id}
                  onClick={() => setSelectedId(v.id)}
                  className={cn(
                    'group flex items-start gap-2 rounded-lg border p-2 cursor-pointer transition-colors',
                    selected?.id === v.id
                      ? 'border-primary/40 bg-primary/10'
                      : 'border-transparent hover:bg-accent/50',
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-medium">
                      {v.label || (v.auto ? 'Auto snapshot' : 'Manual snapshot')}
                    </div>
                    <div className="text-[10px] text-muted-foreground">
                      {new Date(v.at).toLocaleString()} · {v.sequences.length} seq
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      onDeleteVersion(v.id)
                    }}
                    className="opacity-0 group-hover:opacity-100 rounded p-1 text-muted-foreground hover:text-destructive"
                    title="Delete snapshot"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {!selected || !diff ? (
              <div className="py-12 text-center text-xs text-muted-foreground">Select a snapshot to compare with current</div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-border/40">
                  <div>
                    <div className="text-sm font-semibold">
                      {selected.label || (selected.auto ? 'Auto snapshot' : 'Manual snapshot')}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Saved {new Date(selected.at).toLocaleString()} · Diff shows changes from snapshot → current
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 gap-1.5 text-xs"
                    onClick={() => {
                      onRestoreVersion(selected)
                      onOpenChange(false)
                    }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Restore
                  </Button>
                </div>

                {diff.addedSequences.length === 0 &&
                diff.removedSequences.length === 0 &&
                diff.modifiedSequences.length === 0 ? (
                  <div className="rounded-lg border border-border/50 bg-muted/15 p-4 text-center text-xs text-muted-foreground">
                    Identical to the current workflow.
                  </div>
                ) : (
                  <div className="space-y-2 text-xs">
                    {diff.addedSequences.map((name) => (
                      <div key={`add-${name}`} className="rounded-md bg-emerald-500/10 px-2.5 py-1.5 text-emerald-700 dark:text-emerald-300">
                        + Sequence added in current: <strong>{name}</strong>
                      </div>
                    ))}
                    {diff.removedSequences.map((name) => (
                      <div key={`rem-${name}`} className="rounded-md bg-rose-500/10 px-2.5 py-1.5 text-rose-700 dark:text-rose-300">
                        − Sequence present in snapshot: <strong>{name}</strong>
                      </div>
                    ))}
                    {diff.modifiedSequences.map((m) => (
                      <div key={m.seqName} className="rounded-lg border border-border/50 bg-muted/15 p-2.5 space-y-1">
                        <div className="font-semibold">{m.seqName}</div>
                        {m.addedSteps.map((s) => (
                          <div key={`sa-${s}`} className="text-emerald-600 dark:text-emerald-400">+ Added node: {s}</div>
                        ))}
                        {m.removedSteps.map((s) => (
                          <div key={`sr-${s}`} className="text-rose-600 dark:text-rose-400">− Snapshot node: {s}</div>
                        ))}
                        {m.changedSteps.map((c) => (
                          <div key={`sc-${c.name}`} className="text-amber-600 dark:text-amber-400">
                            ~ Changed node &quot;{c.name}&quot;: {c.changedParams.join(', ')}
                          </div>
                        ))}
                        {m.edgeDelta !== 0 && (
                          <div className="text-muted-foreground">
                            Links delta: {m.edgeDelta > 0 ? `+${m.edgeDelta}` : m.edgeDelta}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        <DialogFooter className="p-3 border-t border-border/50 bg-muted/10 shrink-0">
          <Button type="button" size="sm" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

