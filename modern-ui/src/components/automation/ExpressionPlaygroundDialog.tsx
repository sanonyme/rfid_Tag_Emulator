import { useMemo, useState } from 'react'
import { Braces } from 'lucide-react'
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
import { Textarea } from '../ui/textarea'
import { applyTemplate, type AutomationVars } from '@/lib/automation-template'
import { VariableAutocompleteInput } from './VariableAutocompleteInput'

export function ExpressionPlaygroundDialog({
  open,
  onOpenChange,
  vars,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  vars: AutomationVars
}) {
  const [template, setTemplate] = useState('Hello {{env.API_BASE_URL}} — profile={{env_profile}}')
  const [overridesText, setOverridesText] = useState('{}')

  const { mergedVars, overridesError } = useMemo(() => {
    try {
      const parsed = overridesText.trim() ? JSON.parse(overridesText) : {}
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { mergedVars: vars, overridesError: 'Overrides must be a JSON object' }
      }
      const flat: Record<string, string> = {}
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        flat[k] = typeof v === 'string' ? v : JSON.stringify(v)
      }
      return { mergedVars: { ...vars, ...flat }, overridesError: null }
    } catch (e: unknown) {
      return { mergedVars: vars, overridesError: (e as Error).message }
    }
  }, [vars, overridesText])

  const output = useMemo(() => applyTemplate(template, mergedVars), [template, mergedVars])

  const unresolved = useMemo(() => {
    const names = new Set<string>()
    const re = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g
    let m: RegExpExecArray | null
    while ((m = re.exec(template)) !== null) {
      const key = m[1]!
      if (!Object.prototype.hasOwnProperty.call(mergedVars, key)) {
        names.add(key)
      }
    }
    return Array.from(names)
  }, [template, mergedVars])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-6 pt-5 pb-3.5 pr-14 border-b border-border/50 shrink-0">
          <DialogTitle className="flex items-center gap-2 text-base">
            <Braces className="h-4 w-4 text-primary" />
            Expression Playground
          </DialogTitle>
          <DialogDescription className="text-xs">
            Test <code className="font-mono">{'{{variable}}'}</code> templates live against your vault, last run variables, and custom JSON overrides.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-6 py-4 space-y-3">
          <div className="space-y-1.5">
            <Label className="text-xs">Template Expression</Label>
            <VariableAutocompleteInput
              multiline
              rows={3}
              value={template}
              onChange={setTemplate}
              upstreamVariables={Object.keys(mergedVars)}
              placeholder="Type {{ to autocomplete variables…"
              className="font-mono text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Mock Overrides (JSON object)</Label>
            <Textarea
              value={overridesText}
              onChange={(e) => setOverridesText(e.target.value)}
              rows={3}
              className="font-mono text-xs"
              placeholder='{"itemId":"42"}'
            />
            {overridesError && (
              <p className="text-[11px] text-destructive">{overridesError}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-xs">Evaluated Result</Label>
              {unresolved.length > 0 && (
                <span className="text-[11px] text-amber-600 dark:text-amber-400">
                  Unresolved: {unresolved.map((u) => `{{${u}}}`).join(', ')}
                </span>
              )}
            </div>
            <pre className="max-h-40 overflow-auto rounded-lg border border-border/50 bg-muted/30 p-3 font-mono text-xs whitespace-pre-wrap break-words">
              {output || '(empty)'}
            </pre>
          </div>
        </div>

        <DialogFooter className="px-6 py-3.5 border-t border-border/50 shrink-0">
          <Button type="button" size="sm" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
