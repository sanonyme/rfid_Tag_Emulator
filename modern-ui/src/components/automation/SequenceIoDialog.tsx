import { useEffect, useState } from 'react'
import { ArrowLeftRight, Plus, Trash2 } from 'lucide-react'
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
import { Switch } from '../ui/switch'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../ui/select'
import type { AutomationSequence, SequenceInputParam, SequenceInputType } from '@/lib/automation-types'
import { isValidVarName } from '@/lib/automation-template'
import { toast } from 'sonner'

export function SequenceIoDialog({
  open,
  onOpenChange,
  sequence,
  onSave,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  sequence: AutomationSequence | null
  onSave: (seqId: string, inputs: SequenceInputParam[], outputs: string[]) => void
}) {
  const [inputs, setInputs] = useState<SequenceInputParam[]>([])
  const [outputsText, setOutputsText] = useState('')

  useEffect(() => {
    if (open && sequence) {
      setInputs(sequence.inputs ? sequence.inputs.map((i) => ({ ...i })) : [])
      setOutputsText((sequence.outputs ?? []).join(', '))
    }
  }, [open, sequence])

  if (!sequence) return null

  const handleSave = () => {
    const cleanInputs: SequenceInputParam[] = []
    for (const inp of inputs) {
      const name = inp.name.trim()
      if (!name) continue
      if (!isValidVarName(name)) {
        toast.error(`Invalid input variable name "${name}"`)
        return
      }
      cleanInputs.push({
        name,
        type: inp.type,
        ...(inp.required ? { required: true } : {}),
        ...(inp.default !== undefined && inp.default !== '' ? { default: inp.default } : {}),
        ...(inp.description?.trim() ? { description: inp.description.trim() } : {}),
      })
    }

    const cleanOutputs = Array.from(
      new Set(
        outputsText
          .split(/[,\n]+/)
          .map((s) => s.trim())
          .filter(Boolean),
      ),
    )
    for (const out of cleanOutputs) {
      if (!isValidVarName(out)) {
        toast.error(`Invalid output variable name "${out}"`)
        return
      }
    }

    onSave(sequence.id, cleanInputs, cleanOutputs)
    toast.success(`Saved I/O contract for "${sequence.name}"`)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[85vh] flex flex-col p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-6 pt-5 pb-3.5 pr-14 border-b border-border/50 shrink-0">
          <DialogTitle className="flex items-center gap-2 text-base">
            <ArrowLeftRight className="h-4 w-4 text-primary" />
            Sub-workflow Inputs &amp; Outputs · {sequence.name}
          </DialogTitle>
          <DialogDescription className="text-xs">
            Declare typed parameters and output variables when calling this sequence via Call Sequence.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-6 py-4 space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Inputs ({inputs.length})
              </Label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 gap-1 text-xs"
                onClick={() =>
                  setInputs((prev) => [...prev, { name: '', type: 'string', required: false, default: '' }])
                }
              >
                <Plus className="h-3 w-3" /> Add input
              </Button>
            </div>
            {inputs.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border/60 py-5 text-center text-xs text-muted-foreground">
                No declared inputs. Callers can still share variables implicitly.
              </div>
            ) : (
              <div className="space-y-2">
                {inputs.map((inp, idx) => (
                  <div key={idx} className="space-y-1.5 rounded-lg border border-border/50 bg-muted/15 p-2.5">
                    <div className="flex items-center gap-1.5">
                      <Input
                        value={inp.name}
                        onChange={(e) =>
                          setInputs((prev) => prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))
                        }
                        placeholder="paramName"
                        className="h-7 flex-1 font-mono text-xs"
                      />
                      <Select
                        value={inp.type}
                        onValueChange={(v) =>
                          setInputs((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, type: v as SequenceInputType } : x)),
                          )
                        }
                      >
                        <SelectTrigger className="h-7 w-24 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="string">string</SelectItem>
                          <SelectItem value="number">number</SelectItem>
                          <SelectItem value="boolean">boolean</SelectItem>
                          <SelectItem value="json">json</SelectItem>
                        </SelectContent>
                      </Select>
                      <label className="flex items-center gap-1 text-[11px] text-muted-foreground">
                        <Switch
                          checked={Boolean(inp.required)}
                          onCheckedChange={(v) =>
                            setInputs((prev) => prev.map((x, i) => (i === idx ? { ...x, required: v } : x)))
                          }
                        />
                        Req
                      </label>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-destructive"
                        onClick={() => setInputs((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <Input
                        value={inp.default ?? ''}
                        onChange={(e) =>
                          setInputs((prev) => prev.map((x, i) => (i === idx ? { ...x, default: e.target.value } : x)))
                        }
                        placeholder="Default value (optional)"
                        className="h-7 font-mono text-[11px]"
                      />
                      <Input
                        value={inp.description ?? ''}
                        onChange={(e) =>
                          setInputs((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)),
                          )
                        }
                        placeholder="Description (optional)"
                        className="h-7 text-[11px]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Declared Outputs (comma or newline separated variable names)
            </Label>
            <Input
              value={outputsText}
              onChange={(e) => setOutputsText(e.target.value)}
              placeholder="result, statusCode, itemsCount"
              className="h-8 font-mono text-xs"
            />
            <p className="text-[11px] text-muted-foreground">
              When a caller specifies an output prefix (e.g. <code className="font-mono">sub_</code>), these variables are copied to <code className="font-mono">sub_&lt;name&gt;</code>.
            </p>
          </div>
        </div>

        <DialogFooter className="px-6 py-3.5 border-t border-border/50 shrink-0">
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" size="sm" onClick={handleSave}>
            Save I/O
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

