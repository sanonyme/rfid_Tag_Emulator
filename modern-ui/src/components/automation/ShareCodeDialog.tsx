import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Check, Copy, Share2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog'
import { Button } from '../ui/button'
import { Label } from '../ui/label'
import { Switch } from '../ui/switch'
import { Textarea } from '../ui/textarea'
import { countSensitiveStepParams, decodeShareCode, encodeShareCode } from '@/lib/automation-share'
import type { AutomationSequence } from '@/lib/automation-types'
import { cn } from '@/lib/utils'

export function ShareCodeDialog({
  open,
  onOpenChange,
  sequences,
  selectedSequenceId,
  onImportSequences,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  sequences: AutomationSequence[]
  selectedSequenceId?: string | null
  onImportSequences: (seqs: AutomationSequence[]) => void
}) {
  const [scope, setScope] = useState<'current' | 'all'>('all')
  const [stripSensitive, setStripSensitive] = useState(true)
  const [exportCode, setExportCode] = useState('')
  const [exportError, setExportError] = useState('')
  const [encoding, setEncoding] = useState(false)
  const [importCode, setImportCode] = useState('')
  const [copied, setCopied] = useState(false)

  const selectedSequence = useMemo(
    () => (selectedSequenceId ? sequences.find((s) => s.id === selectedSequenceId) ?? null : null),
    [sequences, selectedSequenceId],
  )
  const targetSequences = useMemo(
    () => (scope === 'current' && selectedSequence ? [selectedSequence] : sequences),
    [scope, selectedSequence, sequences],
  )
  const sensitiveCount = useMemo(() => countSensitiveStepParams(targetSequences), [targetSequences])

  useEffect(() => {
    if (!open) return
    if (targetSequences.length === 0) {
      setExportCode('')
      setExportError('')
      setEncoding(false)
      return
    }
    let cancelled = false
    setEncoding(true)
    setExportError('')
    void encodeShareCode(targetSequences, { stripSensitive })
      .then(({ code }) => {
        if (!cancelled) setExportCode(code)
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setExportCode('')
          setExportError((err as Error)?.message || 'Failed to generate share code')
        }
      })
      .finally(() => {
        if (!cancelled) setEncoding(false)
      })
    return () => { cancelled = true }
  }, [open, targetSequences, stripSensitive])

  const handleCopy = () => {
    if (!exportCode) return
    void navigator.clipboard?.writeText(exportCode)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
    toast.success('Share code copied')
  }

  const handleImport = async () => {
    try {
      const seqs = await decodeShareCode(importCode)
      onImportSequences(seqs)
      setImportCode('')
      onOpenChange(false)
      toast.success(`Imported ${seqs.length} sequence(s) from share code`)
    } catch (err: unknown) {
      toast.error((err as Error).message || 'Invalid share code')
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[85vh] flex flex-col p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-6 pt-5 pb-3.5 pr-14 border-b border-border/50 shrink-0">
          <DialogTitle className="flex items-center gap-2 text-base">
            <Share2 className="h-4 w-4 text-primary" />
            Workflow Share Code
          </DialogTitle>
          <DialogDescription className="text-xs">
            Copy a compact shareable string for your workflows or paste one from a teammate.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-6 py-4 space-y-4">
          <div className="space-y-2 rounded-xl border border-border/50 bg-muted/15 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Label className="text-xs font-semibold">Export Share Code</Label>
                {selectedSequence && sequences.length > 1 && (
                  <div className="inline-flex items-center rounded-md border border-border/60 bg-background/70 p-0.5 text-[10.5px]">
                    <button
                      type="button"
                      onClick={() => setScope('current')}
                      className={cn(
                        'rounded px-2 py-0.5 font-medium transition-colors',
                        scope === 'current'
                          ? 'bg-primary/15 text-primary'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      Current
                    </button>
                    <button
                      type="button"
                      onClick={() => setScope('all')}
                      className={cn(
                        'rounded px-2 py-0.5 font-medium transition-colors',
                        scope === 'all'
                          ? 'bg-primary/15 text-primary'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      All ({sequences.length})
                    </button>
                  </div>
                )}
              </div>
              <label className="flex items-center gap-1.5 text-xs">
                <Switch checked={stripSensitive} onCheckedChange={setStripSensitive} />
                <span>Strip secrets/passwords</span>
              </label>
            </div>
            {!stripSensitive && sensitiveCount > 0 && (
              <div className="flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                Warning: {sensitiveCount} password/token/secret field(s) will be included in plaintext!
              </div>
            )}
            {exportError && (
              <div className="rounded-md border border-destructive/40 bg-destructive/10 px-2.5 py-1.5 text-[11px] text-destructive">
                {exportError}
              </div>
            )}
            <Textarea
              readOnly
              value={exportCode}
              rows={3}
              placeholder={
                encoding
                  ? 'Generating share code…'
                  : targetSequences.length === 0
                    ? 'Create a workflow first to export a share code.'
                    : ''
              }
              className="font-mono text-[11px]"
            />
            <div className="flex items-center justify-between gap-2">
              <Button type="button" size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={handleCopy} disabled={!exportCode}>
                {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                {copied ? 'Copied' : 'Copy share code'}
              </Button>
              {exportCode && (
                <span className="font-mono text-[10.5px] text-muted-foreground">
                  {targetSequences.length} {targetSequences.length === 1 ? 'workflow' : 'workflows'} · {exportCode.length.toLocaleString()} chars
                </span>
              )}
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-border/50 bg-muted/15 p-3">
            <Label className="text-xs font-semibold">Import Share Code</Label>
            <Textarea
              value={importCode}
              onChange={(e) => setImportCode(e.target.value)}
              rows={3}
              placeholder="Paste ZEUS-WF1:… or ZEUS-WF0:… here"
              className="font-mono text-[11px]"
            />
            <Button type="button" size="sm" className="h-7 text-xs" disabled={!importCode.trim()} onClick={() => void handleImport()}>
              Import from share code
            </Button>
          </div>
        </div>

        <DialogFooter className="px-6 py-3.5 border-t border-border/50 shrink-0">
          <Button type="button" size="sm" variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

