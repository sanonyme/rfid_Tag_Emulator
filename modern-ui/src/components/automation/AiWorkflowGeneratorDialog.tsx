import { useEffect, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog'
import { Button } from '../ui/button'
import { Textarea } from '../ui/textarea'
import { Label } from '../ui/label'
import { Sparkles, Loader2, Wand2, ArrowRight } from 'lucide-react'
import {
  buildWorkflowFromPromptOffline,
  parseAiWorkflowJson,
} from '@/lib/automation-ai-builder'
import { executeAiPrompt } from '@/lib/automation-extra-blocks'
import { loadAllCredentials, type AutomationCredential } from '@/lib/automation-credentials'
import { NODE_VISUAL_STYLES } from '@/lib/automation-node-styles'
import { defaultParamsForType, type AutomationSequence } from '@/lib/automation-types'
import { toast } from 'sonner'

const EXAMPLE_PROMPTS = [
  'Every 5 minutes query MySQL orders, deduplicate by id, filter active, sort by amount desc, sum total, and notify Slack',
  'Watch /incoming folder for CSV files, convert CSV to JSON, upload to S3 bucket, and email a PDF report',
  'On incoming webhook fetch REST API items, summarize with AI, and notify desktop toast',
  'Run SSH health check, inspect Docker containers, and alert Discord if needed',
]

export function AiWorkflowGeneratorDialog({
  open,
  onOpenChange,
  onInsertSequence,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onInsertSequence: (seq: AutomationSequence) => void
}) {
  const [prompt, setPrompt] = useState('')
  const [aiCredId, setAiCredId] = useState('')
  const [aiCreds, setAiCreds] = useState<AutomationCredential[]>([])
  const [loading, setLoading] = useState(false)
  const [preview, setPreview] = useState<AutomationSequence | null>(null)

  useEffect(() => {
    if (!open) return
    const list = loadAllCredentials().filter((c) => c.kind === 'ai_api')
    setAiCreds(list)
    if (list.length > 0 && !aiCredId) setAiCredId(list[0]!.id)
  }, [open, aiCredId])

  const handleGenerate = async () => {
    if (!prompt.trim()) return
    setLoading(true)
    try {
      const cred = aiCreds.find((c) => c.id === aiCredId)
      if (cred) {
        try {
          const providerRaw = (cred.data.provider || 'openai').toLowerCase()
          const provider: 'gemini' | 'openai' | 'ollama' | 'openaiCompatible' =
            providerRaw === 'gemini' || providerRaw === 'ollama' || providerRaw === 'openai'
              ? providerRaw
              : 'openaiCompatible'
          const vars: Record<string, string> = {}
          await executeAiPrompt(
            {
              id: 'ai-gen',
              type: 'AI_PROMPT',
              name: 'Generate Workflow',
              params: {
                ...defaultParamsForType('AI_PROMPT'),
                aiProvider: provider,
                aiModel: cred.data.model || (provider === 'gemini' ? 'gemini-2.5-flash' : 'gpt-4o-mini'),
                aiApiKey: cred.data.apiKey ?? '',
                aiBaseUrl: cred.data.baseUrl ?? '',
                aiSystem:
                  'You are a workflow graph generator. Reply ONLY with JSON: {"name":"...","steps":[{"id":"s1","type":"TRIGGER_CRON|TRIGGER_MANUAL|TRIGGER_WEBHOOK|TRIGGER_FILE_WATCH|DB_QUERY|HTTP_REQUEST|SFTP_TRANSFER|S3_OBJECT|DATA_SPLIT|DATA_FILTER|DATA_SORT|DATA_AGGREGATE|DATA_DEDUPLICATE|DATA_MERGE|CSV_JSON|AI_PROMPT|CONDITION|SSH_EXEC|DOCKER|GIT|SPREADSHEET|REPORT|EMAIL|WEBHOOK_SEND|NOTIFY","name":"...","params":{}}],"edges":[{"from":"s1","to":"s2","sourceHandle":"out"}]}',
                aiPrompt: `Build a workflow for: ${prompt.trim()}`,
                aiJsonMode: true,
                aiTemperature: 0.2,
                aiMaxTokens: 1600,
                aiSaveAs: 'generatedGraph',
              },
            },
            vars,
            () => {},
          )
          if (vars.generatedGraph) {
            const parsed = parseAiWorkflowJson(vars.generatedGraph, prompt)
            if (parsed) {
              setPreview(parsed)
              toast.success(`Generated ${parsed.steps.length}-node workflow via AI`)
              return
            }
          }
        } catch {
          // Fall back seamlessly to local deterministic NL builder below
        }
      }
      // Always fall back seamlessly to deterministic local NL graph generator!
      const localSeq = buildWorkflowFromPromptOffline(prompt.trim())
      setPreview(localSeq)
      toast.success(`Built ${localSeq.steps.length}-node workflow`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[85vh] flex flex-col gap-0 p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-5 pb-3 pr-14 border-b border-border/50 shrink-0">
          <DialogTitle className="flex items-center gap-2 text-base">
            <Sparkles className="h-4 w-4 text-primary" />
            AI Workflow Generator (Text → Graph)
          </DialogTitle>
          <DialogDescription className="text-xs">
            Describe what you want to automate in plain English. Generates wired trigger, data, cloud file, and notification nodes automatically.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-xs">Describe your workflow</Label>
              <select
                value={aiCredId}
                onChange={(e) => setAiCredId(e.target.value)}
                className="h-6 rounded border border-border/60 bg-background px-2 text-[11px]"
              >
                <option value="">Instant Local NL Builder (Offline)</option>
                {aiCreds.map((c) => (
                  <option key={c.id} value={c.id}>
                    AI Credential: {c.name}
                  </option>
                ))}
              </select>
            </div>
            <Textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={3}
              placeholder="e.g. Every hour query MySQL orders, filter active, sort by total desc, upload CSV to S3, and alert Slack"
              className="text-xs"
              autoFocus
            />
          </div>

          <div className="space-y-1.5">
            <span className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
              Quick Templates
            </span>
            <div className="flex flex-wrap gap-1.5">
              {EXAMPLE_PROMPTS.map((ex, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setPrompt(ex)}
                  className="rounded-lg border border-border/60 bg-muted/25 px-2.5 py-1 text-left text-[11px] text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors"
                >
                  {ex.slice(0, 68)}…
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <Button size="sm" className="gap-1.5" onClick={() => void handleGenerate()} disabled={loading || !prompt.trim()}>
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
              Generate Graph Preview
            </Button>
          </div>

          {preview && (
            <div className="rounded-xl border border-primary/35 bg-primary/5 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold">{preview.name}</span>
                <span className="font-mono text-[10.5px] text-muted-foreground">
                  {preview.steps.length} nodes · {preview.edges?.length ?? 0} edges
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {preview.steps.map((s, idx) => {
                  const style = NODE_VISUAL_STYLES[s.type]
                  const Icon = style.Icon
                  return (
                    <div key={s.id} className="flex items-center gap-1.5">
                      <div className="flex items-center gap-1.5 rounded-lg border border-border/60 bg-background px-2 py-1 text-[11px]">
                        <Icon className={`h-3 w-3 ${style.iconText}`} />
                        <span className="font-medium">{s.name}</span>
                      </div>
                      {idx < preview.steps.length - 1 && (
                        <ArrowRight className="h-3 w-3 text-muted-foreground shrink-0" />
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="border-t border-border/50 px-6 py-3 shrink-0">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            size="sm"
            disabled={!preview}
            onClick={() => {
              if (!preview) return
              onInsertSequence(preview)
              setPreview(null)
              setPrompt('')
              onOpenChange(false)
            }}
          >
            Insert Workflow into Studio
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
