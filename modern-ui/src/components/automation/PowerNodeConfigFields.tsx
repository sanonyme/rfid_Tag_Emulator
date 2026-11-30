import { Plus, Trash2, FolderOpen } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Label } from '../ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select'
import { Switch } from '../ui/switch'
import { Textarea } from '../ui/textarea'
import { VariableAutocompleteInput } from './VariableAutocompleteInput'
import {
  CONDITION_OPS,
  CRYPTO_OPS,
  CSV_JSON_OPS,
  DATETIME_OPS,
  WEBHOOK_PRESETS,
  type AggregateOp,
  type AutomationStep,
  type ConditionOp,
  type CryptoOp,
  type CsvJsonOp,
  type DateTimeOp,
  type DateTimeUnit,
  type ParallelBranchItem,
  type ParallelWaitMode,
  type ProbeMode,
  type PromptInputMode,
  type WebhookPreset,
  type KvStoreOp,
  type RateLimitMode,
  type RateLimitOnExceed,
  type WaitEventMode,
  type CompareMode,
  type AiProvider,
  type ReportFormat,
  type SystemInfoMetric,
  type GitOp,
  type DockerOp,
  type ScreenshotMode,
  type SpreadsheetBackend,
  type ExcelOp,
  type GSheetsOp,
  type ArchiveOp,
  type EmailMode,
  type MqttOp,
  type RedisOp,
  type KafkaOp,
} from '@/lib/automation-types'

interface PowerNodeConfigFieldsProps {
  step: AutomationStep
  patchParams: (updates: Partial<AutomationStep['params']>) => void
  upstreamVariables: string[]
  host: string
}

export function PowerNodeConfigFields({
  step,
  patchParams,
  upstreamVariables,
  host,
}: PowerNodeConfigFieldsProps) {
  switch (step.type) {
    case 'SSH_EXEC':
      return (
        <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
          <div className="grid grid-cols-[1fr_90px_130px] gap-2">
            <div className="space-y-1">
              <Label className="text-xs">SSH Host</Label>
              <VariableAutocompleteInput
                value={step.params.sshHost || ''}
                onChange={(v) => patchParams({ sshHost: v })}
                upstreamVariables={upstreamVariables}
                placeholder={host || '{{host}}'}
                className="h-9 font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Port</Label>
              <Input
                value={step.params.sshPort || '22'}
                onChange={(e) => patchParams({ sshPort: e.target.value })}
                className="h-9 font-mono text-xs"
                placeholder="22"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Username</Label>
              <VariableAutocompleteInput
                value={step.params.sshUser || ''}
                onChange={(v) => patchParams({ sshUser: v })}
                upstreamVariables={upstreamVariables}
                placeholder="root"
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Password (or {'{{secret.SSH_PASS}}'})</Label>
              <VariableAutocompleteInput
                value={step.params.sshPassword || ''}
                onChange={(v) => patchParams({ sshPassword: v })}
                upstreamVariables={upstreamVariables}
                placeholder="{{secret.SSH_PASS}}"
                className="h-9 font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Private Key Path (optional)</Label>
              <div className="flex items-center gap-1">
                <Input
                  value={step.params.sshPrivateKeyPath || ''}
                  onChange={(e) => patchParams({ sshPrivateKeyPath: e.target.value })}
                  placeholder="C:\Users\...\id_ed25519"
                  className="h-9 font-mono text-xs flex-1"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  className="h-9 w-9 shrink-0"
                  title="Browse key file"
                  onClick={async () => {
                    const res = await window.electronAPI?.localPickFile?.({ title: 'Select SSH Private Key' })
                    if (!res) {
                      toast.info('File picker requires Electron desktop build')
                      return
                    }
                    if (res.ok && res.path) patchParams({ sshPrivateKeyPath: res.path })
                  }}
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Remote Command</Label>
            <VariableAutocompleteInput
              multiline
              rows={4}
              value={step.params.sshCommand || ''}
              onChange={(v) => patchParams({ sshCommand: v })}
              upstreamVariables={upstreamVariables}
              placeholder="systemctl restart edge && systemctl is-active edge"
              className="font-mono text-xs"
            />
          </div>

          <div className="grid grid-cols-4 gap-2">
            <div className="space-y-1">
              <Label className="text-[11px]">Stdout var</Label>
              <Input
                value={step.params.sshSaveStdoutAs || ''}
                onChange={(e) => patchParams({ sshSaveStdoutAs: e.target.value })}
                placeholder="sshOut"
                className="h-8 font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px]">Stderr var</Label>
              <Input
                value={step.params.sshSaveStderrAs || ''}
                onChange={(e) => patchParams({ sshSaveStderrAs: e.target.value })}
                placeholder="sshErr"
                className="h-8 font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px]">Exit code var</Label>
              <Input
                value={step.params.sshSaveExitCodeAs || ''}
                onChange={(e) => patchParams({ sshSaveExitCodeAs: e.target.value })}
                placeholder="sshCode"
                className="h-8 font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px]">Timeout (ms)</Label>
              <Input
                type="number"
                value={step.params.sshTimeoutMs ?? 15000}
                onChange={(e) => patchParams({ sshTimeoutMs: parseInt(e.target.value, 10) || 15000 })}
                className="h-8 font-mono text-xs"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <Switch
              checked={step.params.sshFailOnNonZero !== false}
              onCheckedChange={(v) => patchParams({ sshFailOnNonZero: v })}
            />
            <Label className="text-xs">Fail step when exit code is non-zero</Label>
          </div>
        </div>
      )

    case 'PING_PORT': {
      const mode: ProbeMode = step.params.probeMode ?? 'tcp'
      return (
        <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Probe Mode</Label>
              <Select value={mode} onValueChange={(v) => patchParams({ probeMode: v as ProbeMode })}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="tcp">TCP Port Reachability</SelectItem>
                  <SelectItem value="http">HTTP Endpoint Health</SelectItem>
                  <SelectItem value="dns">DNS Host Resolution</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Timeout (ms)</Label>
              <Input
                type="number"
                min={200}
                value={step.params.probeTimeoutMs ?? 4000}
                onChange={(e) => patchParams({ probeTimeoutMs: parseInt(e.target.value, 10) || 4000 })}
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>

          {mode === 'http' ? (
            <div className="grid grid-cols-[1fr_115px] gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Health URL</Label>
                <VariableAutocompleteInput
                  value={step.params.probeUrl || ''}
                  onChange={(v) => patchParams({ probeUrl: v })}
                  upstreamVariables={upstreamVariables}
                  placeholder="http://{{host}}:8080/health"
                  className="h-9 font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Expected Status</Label>
                <Input
                  type="number"
                  value={step.params.probeExpectedStatus ?? 200}
                  onChange={(e) => patchParams({ probeExpectedStatus: parseInt(e.target.value, 10) || 0 })}
                  className="h-9 font-mono text-xs"
                />
              </div>
            </div>
          ) : (
            <div className={mode === 'tcp' ? 'grid grid-cols-[1fr_110px] gap-2' : 'space-y-1'}>
              <div className="space-y-1">
                <Label className="text-xs">Host / Domain</Label>
                <VariableAutocompleteInput
                  value={step.params.probeHost || ''}
                  onChange={(v) => patchParams({ probeHost: v })}
                  upstreamVariables={upstreamVariables}
                  placeholder="{{host}}"
                  className="h-9 font-mono text-xs"
                />
              </div>
              {mode === 'tcp' && (
                <div className="space-y-1">
                  <Label className="text-xs">TCP Port</Label>
                  <VariableAutocompleteInput
                    value={step.params.probePort || ''}
                    onChange={(v) => patchParams({ probePort: v })}
                    upstreamVariables={upstreamVariables}
                    placeholder="80"
                    className="h-9 font-mono text-xs"
                  />
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Save alive (`true`/`false`) as</Label>
              <Input
                value={step.params.probeSaveAliveAs || ''}
                onChange={(e) => patchParams({ probeSaveAliveAs: e.target.value })}
                placeholder="isAlive"
                className="h-9 font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Save latency (ms) as</Label>
              <Input
                value={step.params.probeSaveLatencyAs || ''}
                onChange={(e) => patchParams({ probeSaveLatencyAs: e.target.value })}
                placeholder="latencyMs"
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <Switch
              checked={step.params.probeFailIfDown === true}
              onCheckedChange={(v) => patchParams({ probeFailIfDown: v })}
            />
            <Label className="text-xs">Fail step when target is unreachable / down</Label>
          </div>
        </div>
      )
    }

    case 'WEBSOCKET':
      return (
        <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
          <div className="space-y-1">
            <Label className="text-xs">WebSocket URL (`ws://` or `wss://`)</Label>
            <VariableAutocompleteInput
              value={step.params.wsUrl || ''}
              onChange={(v) => patchParams({ wsUrl: v })}
              upstreamVariables={upstreamVariables}
              placeholder="wss://example.com/ws"
              className="h-9 font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Headers (optional, `Key: Value` per line)</Label>
            <Textarea
              value={step.params.wsHeaders || ''}
              onChange={(e) => patchParams({ wsHeaders: e.target.value })}
              rows={2}
              className="font-mono text-xs"
              placeholder="Authorization: Bearer {{secret.WS_TOKEN}}"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Payload to Send (optional)</Label>
            <VariableAutocompleteInput
              multiline
              rows={3}
              value={step.params.wsSendMessage || ''}
              onChange={(v) => patchParams({ wsSendMessage: v })}
              upstreamVariables={upstreamVariables}
              placeholder='{"subscribe":"events"}'
              className="font-mono text-xs"
            />
          </div>
          <div className="flex items-center gap-2">
            <Switch
              checked={step.params.wsWaitForMessage !== false}
              onCheckedChange={(v) => patchParams({ wsWaitForMessage: v })}
            />
            <Label className="text-xs">Wait for an incoming message before closing</Label>
          </div>
          {step.params.wsWaitForMessage !== false && (
            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <Label className="text-[11px]">Match regex (opt)</Label>
                <Input
                  value={step.params.wsMatchRegex || ''}
                  onChange={(e) => patchParams({ wsMatchRegex: e.target.value })}
                  placeholder="status.*ok"
                  className="h-8 font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Save reply as</Label>
                <Input
                  value={step.params.wsSaveAs || ''}
                  onChange={(e) => patchParams({ wsSaveAs: e.target.value })}
                  placeholder="wsMessage"
                  className="h-8 font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Timeout (ms)</Label>
                <Input
                  type="number"
                  value={step.params.wsTimeoutMs ?? 8000}
                  onChange={(e) => patchParams({ wsTimeoutMs: parseInt(e.target.value, 10) || 8000 })}
                  className="h-8 font-mono text-xs"
                />
              </div>
            </div>
          )}
        </div>
      )

    case 'WEBHOOK_SEND': {
      const preset: WebhookPreset = step.params.webhookPreset ?? 'slack'
      const presetMeta = WEBHOOK_PRESETS.find((w) => w.value === preset)
      return (
        <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Platform Preset</Label>
              <Select value={preset} onValueChange={(v) => patchParams({ webhookPreset: v as WebhookPreset })}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {WEBHOOK_PRESETS.map((p) => (
                    <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Accent Color (Hex)</Label>
              <Input
                value={step.params.webhookColor || '#10b981'}
                onChange={(e) => patchParams({ webhookColor: e.target.value })}
                className="h-9 font-mono text-xs"
                placeholder="#10b981"
              />
            </div>
          </div>
          {presetMeta && <p className="text-[11px] text-muted-foreground">{presetMeta.hint}</p>}
          <div className="space-y-1">
            <Label className="text-xs">Webhook URL</Label>
            <VariableAutocompleteInput
              value={step.params.webhookUrl || ''}
              onChange={(v) => patchParams({ webhookUrl: v })}
              upstreamVariables={upstreamVariables}
              placeholder="{{secret.SLACK_WEBHOOK}}"
              className="h-9 font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Title (optional)</Label>
            <VariableAutocompleteInput
              value={step.params.webhookTitle || ''}
              onChange={(v) => patchParams({ webhookTitle: v })}
              upstreamVariables={upstreamVariables}
              placeholder="Deployment Status"
              className="h-9 font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Message / JSON Payload</Label>
            <VariableAutocompleteInput
              multiline
              rows={4}
              value={step.params.webhookMessage || ''}
              onChange={(v) => patchParams({ webhookMessage: v })}
              upstreamVariables={upstreamVariables}
              placeholder="Build finished in {{latencyMs}}ms"
              className="font-mono text-xs"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 items-center">
            <div className="space-y-1">
              <Label className="text-xs">Save HTTP status as (optional)</Label>
              <Input
                value={step.params.webhookSaveStatusAs || ''}
                onChange={(e) => patchParams({ webhookSaveStatusAs: e.target.value })}
                placeholder="webhookStatus"
                className="h-8 font-mono text-xs"
              />
            </div>
            <div className="flex items-center gap-2 pt-4">
              <Switch
                checked={step.params.webhookFailOnError !== false}
                onCheckedChange={(v) => patchParams({ webhookFailOnError: v })}
              />
              <Label className="text-xs">Fail on non-2xx</Label>
            </div>
          </div>
        </div>
      )
    }

    case 'CSV_JSON': {
      const op: CsvJsonOp = step.params.csvJsonOp ?? 'csvToJson'
      const opMeta = CSV_JSON_OPS.find((o) => o.value === op)
      return (
        <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Operation</Label>
              <Select value={op} onValueChange={(v) => patchParams({ csvJsonOp: v as CsvJsonOp })}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CSV_JSON_OPS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Save result as</Label>
              <Input
                value={step.params.csvJsonSaveAs || ''}
                onChange={(e) => patchParams({ csvJsonSaveAs: e.target.value })}
                placeholder="rows"
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>
          {opMeta && <p className="text-[11px] text-muted-foreground">{opMeta.hint}</p>}

          <div className="space-y-1">
            <Label className="text-xs">Input Data (CSV text or JSON array)</Label>
            <VariableAutocompleteInput
              multiline
              rows={3}
              value={step.params.csvJsonInput || ''}
              onChange={(v) => patchParams({ csvJsonInput: v })}
              upstreamVariables={upstreamVariables}
              placeholder="{{fileContent}}"
              className="font-mono text-xs"
            />
          </div>

          {(op === 'csvToJson' || op === 'jsonToCsv') && (
            <div className="grid grid-cols-2 gap-2 items-center">
              <div className="space-y-1">
                <Label className="text-xs">Delimiter</Label>
                <Input
                  value={step.params.csvDelimiter || ','}
                  onChange={(e) => patchParams({ csvDelimiter: e.target.value })}
                  className="h-8 font-mono text-xs w-24"
                />
              </div>
              {op === 'csvToJson' && (
                <div className="flex items-center gap-2 pt-4">
                  <Switch
                    checked={step.params.csvHasHeader !== false}
                    onCheckedChange={(v) => patchParams({ csvHasHeader: v })}
                  />
                  <Label className="text-xs">First row is header</Label>
                </div>
              )}
            </div>
          )}

          {op === 'filterArray' && (
            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <Label className="text-[11px]">Field path</Label>
                <Input
                  value={step.params.csvFilterField || ''}
                  onChange={(e) => patchParams({ csvFilterField: e.target.value })}
                  placeholder="status"
                  className="h-8 font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Operator</Label>
                <Select
                  value={step.params.csvFilterOp ?? 'eq'}
                  onValueChange={(v) => patchParams({ csvFilterOp: v as ConditionOp })}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CONDITION_OPS.map((o) => (
                      <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Compare value</Label>
                <VariableAutocompleteInput
                  value={step.params.csvFilterValue || ''}
                  onChange={(v) => patchParams({ csvFilterValue: v })}
                  upstreamVariables={upstreamVariables}
                  placeholder="active"
                  className="h-8 font-mono text-xs"
                />
              </div>
            </div>
          )}

          {op === 'mapField' && (
            <div className="space-y-1">
              <Label className="text-xs">Property path to extract from each item</Label>
              <Input
                value={step.params.csvMapField || ''}
                onChange={(e) => patchParams({ csvMapField: e.target.value })}
                placeholder="email"
                className="h-9 font-mono text-xs"
              />
            </div>
          )}

          {op === 'sortArray' && (
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Sort by field (optional)</Label>
                <Input
                  value={step.params.csvSortField || ''}
                  onChange={(e) => patchParams({ csvSortField: e.target.value })}
                  placeholder="price"
                  className="h-9 font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Direction</Label>
                <Select
                  value={step.params.csvSortDir ?? 'asc'}
                  onValueChange={(v) => patchParams({ csvSortDir: v as 'asc' | 'desc' })}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="asc">Ascending (A→Z / 0→9)</SelectItem>
                    <SelectItem value="desc">Descending (Z→A / 9→0)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          {op === 'aggregate' && (
            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <Label className="text-[11px]">Aggregation</Label>
                <Select
                  value={step.params.csvAggOp ?? 'sum'}
                  onValueChange={(v) => patchParams({ csvAggOp: v as AggregateOp })}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="count">Count items</SelectItem>
                    <SelectItem value="sum">Sum</SelectItem>
                    <SelectItem value="avg">Average</SelectItem>
                    <SelectItem value="min">Minimum</SelectItem>
                    <SelectItem value="max">Maximum</SelectItem>
                    <SelectItem value="unique">Unique values</SelectItem>
                    <SelectItem value="join">Join strings</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Field path (opt)</Label>
                <Input
                  value={step.params.csvMapField || ''}
                  onChange={(e) => patchParams({ csvMapField: e.target.value })}
                  placeholder="amount"
                  className="h-8 font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Join sep (if join)</Label>
                <Input
                  value={step.params.csvJoinSeparator ?? ', '}
                  onChange={(e) => patchParams({ csvJoinSeparator: e.target.value })}
                  className="h-8 font-mono text-xs"
                />
              </div>
            </div>
          )}

          {op === 'mergeJson' && (
            <div className="space-y-1">
              <Label className="text-xs">Second JSON Object / Array</Label>
              <VariableAutocompleteInput
                multiline
                rows={2}
                value={step.params.csvJsonInput2 || ''}
                onChange={(v) => patchParams({ csvJsonInput2: v })}
                upstreamVariables={upstreamVariables}
                placeholder='{"extra": true}'
                className="font-mono text-xs"
              />
            </div>
          )}
        </div>
      )
    }

    case 'CRYPTO_HASH': {
      const op: CryptoOp = step.params.cryptoOp ?? 'sha256'
      const opMeta = CRYPTO_OPS.find((c) => c.value === op)
      return (
        <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Operation</Label>
              <Select value={op} onValueChange={(v) => patchParams({ cryptoOp: v as CryptoOp })}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CRYPTO_OPS.map((c) => (
                    <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Save output as</Label>
              <Input
                value={step.params.cryptoSaveAs || ''}
                onChange={(e) => patchParams({ cryptoSaveAs: e.target.value })}
                placeholder="hash"
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>
          {opMeta && <p className="text-[11px] text-muted-foreground">{opMeta.hint}</p>}

          {op === 'randomToken' ? (
            <div className="space-y-1">
              <Label className="text-xs">Entropy Bytes (4–256)</Label>
              <Input
                type="number"
                min={4}
                max={256}
                value={step.params.cryptoByteLength ?? 24}
                onChange={(e) => patchParams({ cryptoByteLength: parseInt(e.target.value, 10) || 24 })}
                className="h-9 font-mono text-xs w-32"
              />
            </div>
          ) : (
            <div className="space-y-1">
              <Label className="text-xs">{op === 'jwtDecode' ? 'JWT Token' : 'Input Payload'}</Label>
              <VariableAutocompleteInput
                multiline
                rows={3}
                value={step.params.cryptoInput || ''}
                onChange={(v) => patchParams({ cryptoInput: v })}
                upstreamVariables={upstreamVariables}
                placeholder="{{httpBody}}"
                className="font-mono text-xs"
              />
            </div>
          )}

          {(op === 'hmacSha256' || op === 'hmacSha512') && (
            <div className="space-y-1">
              <Label className="text-xs">HMAC Secret Key</Label>
              <VariableAutocompleteInput
                value={step.params.cryptoSecret || ''}
                onChange={(v) => patchParams({ cryptoSecret: v })}
                upstreamVariables={upstreamVariables}
                placeholder="{{secret.API_SECRET}}"
                className="h-9 font-mono text-xs"
              />
            </div>
          )}
        </div>
      )
    }

    case 'DATETIME': {
      const op: DateTimeOp = step.params.dtOp ?? 'now'
      const opMeta = DATETIME_OPS.find((d) => d.value === op)
      return (
        <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Operation</Label>
              <Select value={op} onValueChange={(v) => patchParams({ dtOp: v as DateTimeOp })}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DATETIME_OPS.map((d) => (
                    <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Save result as</Label>
              <Input
                value={step.params.dtSaveAs || ''}
                onChange={(e) => patchParams({ dtSaveAs: e.target.value })}
                placeholder="now"
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>
          {opMeta && <p className="text-[11px] text-muted-foreground">{opMeta.hint}</p>}

          {op !== 'now' && (
            <div className="space-y-1">
              <Label className="text-xs">{op === 'diff' ? 'Start Date / Epoch' : 'Input Date / Epoch (empty = now)'}</Label>
              <VariableAutocompleteInput
                value={step.params.dtInput || ''}
                onChange={(v) => patchParams({ dtInput: v })}
                upstreamVariables={upstreamVariables}
                placeholder="ISO date, unix ms, or empty for now"
                className="h-9 font-mono text-xs"
              />
            </div>
          )}

          {op === 'diff' && (
            <div className="space-y-1">
              <Label className="text-xs">End Date / Epoch</Label>
              <VariableAutocompleteInput
                value={step.params.dtInput2 || ''}
                onChange={(v) => patchParams({ dtInput2: v })}
                upstreamVariables={upstreamVariables}
                placeholder="Empty = now"
                className="h-9 font-mono text-xs"
              />
            </div>
          )}

          {(op === 'add' || op === 'diff') && (
            <div className={op === 'add' ? 'grid grid-cols-2 gap-2' : 'space-y-1'}>
              {op === 'add' && (
                <div className="space-y-1">
                  <Label className="text-xs">Amount (±)</Label>
                  <Input
                    type="number"
                    value={step.params.dtAmount ?? 1}
                    onChange={(e) => patchParams({ dtAmount: parseFloat(e.target.value) || 0 })}
                    className="h-9 font-mono text-xs"
                  />
                </div>
              )}
              <div className="space-y-1">
                <Label className="text-xs">Unit</Label>
                <Select
                  value={step.params.dtUnit ?? 'hours'}
                  onValueChange={(v) => patchParams({ dtUnit: v as DateTimeUnit })}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="seconds">Seconds</SelectItem>
                    <SelectItem value="minutes">Minutes</SelectItem>
                    <SelectItem value="hours">Hours</SelectItem>
                    <SelectItem value="days">Days</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          {op !== 'diff' && (
            <div className="space-y-1.5">
              <Label className="text-xs">Output Format</Label>
              <Input
                value={step.params.dtFormat || 'ISO'}
                onChange={(e) => patchParams({ dtFormat: e.target.value })}
                className="h-9 font-mono text-xs"
                placeholder="ISO | YYYY-MM-DD HH:mm:ss | unixSec | unixMs"
              />
              <div className="flex flex-wrap gap-1">
                {['ISO', 'YYYY-MM-DD', 'YYYY-MM-DD HH:mm:ss', 'YYYYMMDD_HHmmss', 'unixSec', 'unixMs'].map((fmt) => (
                  <Button
                    key={fmt}
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-6 px-2 font-mono text-[10px]"
                    onClick={() => patchParams({ dtFormat: fmt })}
                  >
                    {fmt}
                  </Button>
                ))}
              </div>
            </div>
          )}
        </div>
      )
    }

    case 'CLIPBOARD': {
      const mode = step.params.clipboardMode ?? 'write'
      return (
        <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
          <div className="space-y-1">
            <Label className="text-xs">Mode</Label>
            <Select value={mode} onValueChange={(v) => patchParams({ clipboardMode: v as 'read' | 'write' })}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="write">Write text to OS Clipboard</SelectItem>
                <SelectItem value="read">Read text from OS Clipboard</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {mode === 'write' ? (
            <div className="space-y-1">
              <Label className="text-xs">Text / Template to Copy</Label>
              <VariableAutocompleteInput
                multiline
                rows={4}
                value={step.params.clipboardText || ''}
                onChange={(v) => patchParams({ clipboardText: v })}
                upstreamVariables={upstreamVariables}
                placeholder="{{epcs}}"
                className="font-mono text-xs"
              />
            </div>
          ) : (
            <div className="space-y-1">
              <Label className="text-xs">Save clipboard contents as</Label>
              <Input
                value={step.params.clipboardSaveAs || 'clipboardText'}
                onChange={(e) => patchParams({ clipboardSaveAs: e.target.value })}
                className="h-9 font-mono text-xs"
              />
            </div>
          )}
        </div>
      )
    }

    case 'OPEN_APP': {
      const mode = step.params.openMode ?? 'url'
      return (
        <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
          <div className="space-y-1">
            <Label className="text-xs">Action</Label>
            <Select value={mode} onValueChange={(v) => patchParams({ openMode: v as 'url' | 'file' | 'reveal' })}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="url">Open URL in Default Browser</SelectItem>
                <SelectItem value="file">Open File / Folder with Default App</SelectItem>
                <SelectItem value="reveal">Reveal File in Explorer / Finder</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">{mode === 'url' ? 'URL' : 'File / Folder Path'}</Label>
            <VariableAutocompleteInput
              value={step.params.openTarget || ''}
              onChange={(v) => patchParams({ openTarget: v })}
              upstreamVariables={upstreamVariables}
              placeholder={mode === 'url' ? 'https://example.com' : 'C:\\export\\report.csv'}
              className="h-9 font-mono text-xs"
            />
          </div>
        </div>
      )
    }

    case 'PROMPT_INPUT': {
      const mode: PromptInputMode = step.params.promptMode ?? 'text'
      return (
        <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Prompt Type</Label>
              <Select value={mode} onValueChange={(v) => patchParams({ promptMode: v as PromptInputMode })}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="text">Text Input</SelectItem>
                  <SelectItem value="select">Dropdown Choice</SelectItem>
                  <SelectItem value="confirm">Yes / No Confirmation</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Save response as</Label>
              <Input
                value={step.params.promptSaveAs || 'userInput'}
                onChange={(e) => patchParams({ promptSaveAs: e.target.value })}
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Dialog Title</Label>
            <VariableAutocompleteInput
              value={step.params.promptTitle || ''}
              onChange={(v) => patchParams({ promptTitle: v })}
              upstreamVariables={upstreamVariables}
              placeholder="Input Required"
              className="h-9 text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Message Shown to User</Label>
            <VariableAutocompleteInput
              multiline
              rows={2}
              value={step.params.promptMessage || ''}
              onChange={(v) => patchParams({ promptMessage: v })}
              upstreamVariables={upstreamVariables}
              placeholder="Approve deploy to {{host}}?"
              className="text-xs"
            />
          </div>

          {mode === 'select' && (
            <div className="space-y-1">
              <Label className="text-xs">Options (comma or newline separated)</Label>
              <Textarea
                value={step.params.promptOptions || ''}
                onChange={(e) => patchParams({ promptOptions: e.target.value })}
                rows={2}
                placeholder="Staging, Production, QA"
                className="font-mono text-xs"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Default value (optional)</Label>
              <Input
                value={step.params.promptDefault || ''}
                onChange={(e) => patchParams({ promptDefault: e.target.value })}
                className="h-8 font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">If user cancels</Label>
              <Select
                value={step.params.promptCancelBehavior ?? 'abort'}
                onValueChange={(v) => patchParams({ promptCancelBehavior: v as 'abort' | 'empty' })}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="abort">Fail / Abort step</SelectItem>
                  <SelectItem value="empty">Continue with empty / false</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      )
    }

    case 'PARALLEL_BRANCH': {
      const branches: ParallelBranchItem[] = step.params.parallelBranches ?? [
        { label: 'Branch A' },
        { label: 'Branch B' },
      ]
      const updateBranches = (next: ParallelBranchItem[]) => patchParams({ parallelBranches: next })
      return (
        <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
          <p className="text-xs text-muted-foreground">
            Runs all wired branch paths concurrently, then continues through the green{' '}
            <span className="font-semibold text-emerald-500">AFTER ALL</span> port.
          </p>
          <div className="space-y-1">
            <Label className="text-xs">Join Mode</Label>
            <Select
              value={step.params.parallelWaitMode ?? 'all'}
              onValueChange={(v) => patchParams({ parallelWaitMode: v as ParallelWaitMode })}
            >
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Wait for all — fail if any branch fails</SelectItem>
                <SelectItem value="allSettled">Wait for all — continue even if a branch fails</SelectItem>
                <SelectItem value="race">Race — continue as soon as first branch finishes</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label className="text-xs">Concurrent Branches ({branches.length})</Label>
            {branches.map((b, i) => (
              <div key={i} className="flex items-center gap-1.5">
                <span className="w-20 shrink-0 rounded bg-cyan-500/15 px-1.5 py-1 text-center font-mono text-[10px] font-semibold text-cyan-600 dark:text-cyan-400">
                  branch {i + 1}
                </span>
                <Input
                  value={b.label ?? ''}
                  onChange={(e) =>
                    updateBranches(branches.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))
                  }
                  placeholder={`Branch ${i + 1}`}
                  className="h-8 text-xs flex-1"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={branches.length <= 2}
                  className="h-8 w-8 shrink-0 text-destructive disabled:opacity-30"
                  onClick={() => updateBranches(branches.filter((_, j) => j !== i))}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
            {branches.length < 6 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 gap-1 text-xs"
                onClick={() => updateBranches([...branches, { label: `Branch ${branches.length + 1}` }])}
              >
                <Plus className="h-3 w-3" /> Add Branch
              </Button>
            )}
          </div>
        </div>
      )
    }

    case 'KV_STORE': {
      const op = step.params.kvOp ?? 'get'
      const needsKey = op !== 'listKeys' && op !== 'clearNamespace'
      const needsVal = op === 'set' || op === 'incr' || op === 'append'
      return (
        <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Operation</Label>
              <Select value={op} onValueChange={(v) => patchParams({ kvOp: v as KvStoreOp })}>
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="get">Get</SelectItem>
                  <SelectItem value="set">Set</SelectItem>
                  <SelectItem value="delete">Delete</SelectItem>
                  <SelectItem value="incr">Increment (+delta)</SelectItem>
                  <SelectItem value="append">Append text</SelectItem>
                  <SelectItem value="listKeys">List Keys (JSON)</SelectItem>
                  <SelectItem value="clearNamespace">Clear Namespace</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Namespace</Label>
              <VariableAutocompleteInput
                value={step.params.kvNamespace ?? 'default'}
                onChange={(v) => patchParams({ kvNamespace: v })}
                upstreamVariables={upstreamVariables}
                placeholder="default"
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {needsKey && (
              <div className="space-y-1">
                <Label className="text-xs">Key</Label>
                <VariableAutocompleteInput
                  value={step.params.kvKey ?? ''}
                  onChange={(v) => patchParams({ kvKey: v })}
                  upstreamVariables={upstreamVariables}
                  placeholder="counter"
                  className="h-9 font-mono text-xs"
                />
              </div>
            )}
            <div className="space-y-1">
              <Label className="text-xs">Save result to variable</Label>
              <Input
                value={step.params.kvSaveAs ?? 'kvValue'}
                onChange={(e) => patchParams({ kvSaveAs: e.target.value })}
                placeholder="kvValue"
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>
          {needsVal && (
            <div className="space-y-1">
              <Label className="text-xs">{op === 'incr' ? 'Delta (default 1)' : 'Value'}</Label>
              <Textarea
                value={step.params.kvValue ?? ''}
                onChange={(e) => patchParams({ kvValue: e.target.value })}
                placeholder={op === 'incr' ? '1' : '{{result}}'}
                rows={3}
                className="font-mono text-xs"
              />
            </div>
          )}
        </div>
      )
    }

    case 'RATE_LIMIT': {
      const mode = step.params.rlMode ?? 'rateLimit'
      return (
        <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Mode</Label>
              <Select value={mode} onValueChange={(v) => patchParams({ rlMode: v as RateLimitMode })}>
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="rateLimit">Rate Limit (sliding window)</SelectItem>
                  <SelectItem value="debounce">Debounce (cooldown)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Bucket Key</Label>
              <VariableAutocompleteInput
                value={step.params.rlKey ?? ''}
                onChange={(v) => patchParams({ rlKey: v })}
                upstreamVariables={upstreamVariables}
                placeholder="alert"
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {mode === 'rateLimit' && (
              <div className="space-y-1">
                <Label className="text-xs">Max hits</Label>
                <Input
                  type="number"
                  min={1}
                  value={step.params.rlMaxHits ?? 1}
                  onChange={(e) => patchParams({ rlMaxHits: Math.max(1, parseInt(e.target.value, 10) || 1) })}
                  className="h-9 font-mono text-xs"
                />
              </div>
            )}
            <div className="space-y-1">
              <Label className="text-xs">Window (seconds)</Label>
              <Input
                type="number"
                min={1}
                value={step.params.rlWindowSec ?? 60}
                onChange={(e) => patchParams({ rlWindowSec: Math.max(1, parseInt(e.target.value, 10) || 1) })}
                className="h-9 font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">When exceeded</Label>
              <Select
                value={step.params.rlOnExceed ?? 'stopSequence'}
                onValueChange={(v) => patchParams({ rlOnExceed: v as RateLimitOnExceed })}
              >
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="stopSequence">Stop Sequence</SelectItem>
                  <SelectItem value="wait">Wait until allowed</SelectItem>
                  <SelectItem value="setVar">Continue (set var=true)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Save exceeded flag as</Label>
            <Input
              value={step.params.rlSaveAs ?? 'rateLimited'}
              onChange={(e) => patchParams({ rlSaveAs: e.target.value })}
              placeholder="rateLimited"
              className="h-9 font-mono text-xs"
            />
          </div>
        </div>
      )
    }

    case 'WAIT_EVENT': {
      const mode = step.params.waitEventMode ?? 'manual'
      return (
        <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Wait For</Label>
              <Select value={mode} onValueChange={(v) => patchParams({ waitEventMode: v as WaitEventMode })}>
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="manual">Manual Resume Button</SelectItem>
                  <SelectItem value="webhook">Incoming Webhook Request</SelectItem>
                  <SelectItem value="file">File Watcher Event</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Timeout (ms, 0 = none)</Label>
              <Input
                type="number"
                min={0}
                value={step.params.waitTimeoutMs ?? 30000}
                onChange={(e) => patchParams({ waitTimeoutMs: Math.max(0, parseInt(e.target.value, 10) || 0) })}
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>
          {mode === 'manual' && (
            <div className="space-y-1">
              <Label className="text-xs">Resume prompt message</Label>
              <VariableAutocompleteInput
                value={step.params.waitManualMessage ?? ''}
                onChange={(v) => patchParams({ waitManualMessage: v })}
                upstreamVariables={upstreamVariables}
                placeholder="Paused — click Resume to continue"
                className="h-9 text-xs"
              />
            </div>
          )}
          {mode === 'webhook' && (
            <div className="grid grid-cols-[1fr_100px] gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Webhook Path</Label>
                <VariableAutocompleteInput
                  value={step.params.waitWebhookPath ?? '/wait/resume'}
                  onChange={(v) => patchParams({ waitWebhookPath: v })}
                  upstreamVariables={upstreamVariables}
                  placeholder="/wait/resume"
                  className="h-9 font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Port</Label>
                <Input
                  type="number"
                  min={1}
                  max={65535}
                  value={step.params.waitWebhookPort ?? 8989}
                  onChange={(e) => patchParams({ waitWebhookPort: parseInt(e.target.value, 10) || 8989 })}
                  className="h-9 font-mono text-xs"
                />
              </div>
            </div>
          )}
          {mode === 'file' && (
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Directory to Watch</Label>
                <VariableAutocompleteInput
                  value={step.params.waitFileDir ?? ''}
                  onChange={(v) => patchParams({ waitFileDir: v })}
                  upstreamVariables={upstreamVariables}
                  placeholder="C:\inbox"
                  className="h-9 font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Filename Pattern</Label>
                <Input
                  value={step.params.waitFilePattern ?? '*'}
                  onChange={(e) => patchParams({ waitFilePattern: e.target.value })}
                  placeholder="*.csv"
                  className="h-9 font-mono text-xs"
                />
              </div>
            </div>
          )}
          <div className="space-y-1">
            <Label className="text-xs">Output Variable Prefix</Label>
            <Input
              value={step.params.waitSavePrefix ?? 'event'}
              onChange={(e) => patchParams({ waitSavePrefix: e.target.value })}
              placeholder="event"
              className="h-9 font-mono text-xs"
            />
          </div>
        </div>
      )
    }

    case 'SPEAK':
      return (
        <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
          <div className="space-y-1">
            <Label className="text-xs">Speech Text (supports {'{{vars}}'})</Label>
            <Textarea
              value={step.params.speakText ?? ''}
              onChange={(e) => patchParams({ speakText: e.target.value })}
              placeholder="Scan complete: {{tagCount}} tags"
              rows={3}
              className="text-xs"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Voice filter (optional)</Label>
              <Input
                value={step.params.speakVoice ?? ''}
                onChange={(e) => patchParams({ speakVoice: e.target.value })}
                placeholder="e.g. Zira, Alex"
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Rate (0.5–2.0)</Label>
              <Input
                type="number"
                step="0.1"
                min={0.5}
                max={2}
                value={step.params.speakRate ?? 1}
                onChange={(e) => patchParams({ speakRate: parseFloat(e.target.value) || 1 })}
                className="h-8 font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Pitch (0.5–2.0)</Label>
              <Input
                type="number"
                step="0.1"
                min={0.5}
                max={2}
                value={step.params.speakPitch ?? 1}
                onChange={(e) => patchParams({ speakPitch: parseFloat(e.target.value) || 1 })}
                className="h-8 font-mono text-xs"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs">
            <Switch
              checked={step.params.speakWait ?? true}
              onCheckedChange={(v) => patchParams({ speakWait: v })}
            />
            Wait for speech to finish before next step
          </label>
        </div>
      )

    case 'COMPARE': {
      const mode = step.params.compareMode ?? 'text'
      return (
        <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Compare Mode</Label>
              <Select value={mode} onValueChange={(v) => patchParams({ compareMode: v as CompareMode })}>
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="text">Text (line-by-line)</SelectItem>
                  <SelectItem value="json">JSON (structural diff)</SelectItem>
                  <SelectItem value="files">Local Files (compare paths)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Save Diff Summary To</Label>
              <Input
                value={step.params.compareSaveAs ?? 'diffResult'}
                onChange={(e) => patchParams({ compareSaveAs: e.target.value })}
                placeholder="diffResult"
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">{mode === 'files' ? 'Left File Path' : 'Left Input'}</Label>
              <Textarea
                value={step.params.compareLeft ?? ''}
                onChange={(e) => patchParams({ compareLeft: e.target.value })}
                placeholder={mode === 'files' ? 'C:\\a.txt' : '{{prevOutput}}'}
                rows={4}
                className="font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">{mode === 'files' ? 'Right File Path' : 'Right Input'}</Label>
              <Textarea
                value={step.params.compareRight ?? ''}
                onChange={(e) => patchParams({ compareRight: e.target.value })}
                placeholder={mode === 'files' ? 'C:\\b.txt' : '{{currOutput}}'}
                rows={4}
                className="font-mono text-xs"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs">
            <Switch
              checked={Boolean(step.params.compareFailIfDiff)}
              onCheckedChange={(v) => patchParams({ compareFailIfDiff: v })}
            />
            Fail step if inputs differ
          </label>
          <p className="text-[11px] text-muted-foreground">
            Sets <code className="font-mono">{'{{' + (step.params.compareSaveAs || 'diffResult') + '_equal}}'}</code>, <code className="font-mono">{'{{' + (step.params.compareSaveAs || 'diffResult') + '_added}}'}</code>, <code className="font-mono">{'{{' + (step.params.compareSaveAs || 'diffResult') + '_removed}}'}</code>, and <code className="font-mono">{'{{' + (step.params.compareSaveAs || 'diffResult') + '_diff}}'}</code>.
          </p>
        </div>
      )
    }

    case 'AI_PROMPT': {
      const provider = step.params.aiProvider ?? 'gemini'
      return (
        <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Provider</Label>
              <Select
                value={provider}
                onValueChange={(v) => {
                  const p = v as AiProvider
                  const nextModel = p === 'gemini' ? 'gemini-3.8-flash' : p === 'openai' ? 'gpt-4o-mini' : p === 'ollama' ? 'llama3.2' : 'gpt-4o-mini'
                  patchParams({ aiProvider: p, aiModel: nextModel })
                }}
              >
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="gemini">Google Gemini</SelectItem>
                  <SelectItem value="openai">OpenAI</SelectItem>
                  <SelectItem value="ollama">Ollama (local)</SelectItem>
                  <SelectItem value="openaiCompatible">OpenAI-Compatible</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Model</Label>
              <VariableAutocompleteInput
                value={step.params.aiModel ?? 'gemini-3.8-flash'}
                onChange={(v) => patchParams({ aiModel: v })}
                upstreamVariables={upstreamVariables}
                placeholder="gemini-3.8-flash"
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>
          {provider !== 'ollama' && (
            <div className="space-y-1">
              <Label className="text-xs">API Key (prefer Vault {'{{secret.*}}'})</Label>
              <VariableAutocompleteInput
                value={step.params.aiApiKey ?? '{{secret.GEMINI_API_KEY}}'}
                onChange={(v) => patchParams({ aiApiKey: v })}
                upstreamVariables={upstreamVariables}
                placeholder="{{secret.GEMINI_API_KEY}}"
                className="h-9 font-mono text-xs"
              />
            </div>
          )}
          {(provider === 'ollama' || provider === 'openaiCompatible') && (
            <div className="space-y-1">
              <Label className="text-xs">Base URL</Label>
              <VariableAutocompleteInput
                value={step.params.aiBaseUrl ?? (provider === 'ollama' ? 'http://localhost:11434' : '')}
                onChange={(v) => patchParams({ aiBaseUrl: v })}
                upstreamVariables={upstreamVariables}
                placeholder={provider === 'ollama' ? 'http://localhost:11434' : 'https://api.example.com/v1'}
                className="h-9 font-mono text-xs"
              />
            </div>
          )}
          <div className="space-y-1">
            <Label className="text-xs">System Instruction (optional)</Label>
            <Textarea
              value={step.params.aiSystem ?? ''}
              onChange={(e) => patchParams({ aiSystem: e.target.value })}
              placeholder="You are a concise assistant..."
              rows={2}
              className="text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Prompt</Label>
            <Textarea
              value={step.params.aiPrompt ?? ''}
              onChange={(e) => patchParams({ aiPrompt: e.target.value })}
              placeholder="Summarize: {{inputData}}"
              rows={4}
              className="text-xs"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Save response to</Label>
              <Input
                value={step.params.aiSaveAs ?? 'aiResponse'}
                onChange={(e) => patchParams({ aiSaveAs: e.target.value })}
                placeholder="aiResponse"
                className="h-8 font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Temperature</Label>
              <Input
                type="number"
                step="0.1"
                min={0}
                max={2}
                value={step.params.aiTemperature ?? 0.4}
                onChange={(e) => patchParams({ aiTemperature: parseFloat(e.target.value) || 0 })}
                className="h-8 font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Max Tokens</Label>
              <Input
                type="number"
                min={1}
                value={step.params.aiMaxTokens ?? 1024}
                onChange={(e) => patchParams({ aiMaxTokens: Math.max(1, parseInt(e.target.value, 10) || 1024) })}
                className="h-8 font-mono text-xs"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs">
            <Switch
              checked={Boolean(step.params.aiJsonMode)}
              onCheckedChange={(v) => patchParams({ aiJsonMode: v })}
            />
            Request structured JSON output
          </label>
        </div>
      )
    }

    case 'REPORT':
      return (
        <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
          <div className="grid grid-cols-[1fr_110px] gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Report Title</Label>
              <VariableAutocompleteInput
                value={step.params.reportTitle ?? 'Automation Report'}
                onChange={(v) => patchParams({ reportTitle: v })}
                upstreamVariables={upstreamVariables}
                placeholder="Daily Report"
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Format</Label>
              <Select
                value={step.params.reportFormat ?? 'html'}
                onValueChange={(v) => patchParams({ reportFormat: v as ReportFormat })}
              >
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="html">HTML</SelectItem>
                  <SelectItem value="pdf">PDF (Electron)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Subtitle</Label>
            <VariableAutocompleteInput
              value={step.params.reportSubtitle ?? ''}
              onChange={(v) => patchParams({ reportSubtitle: v })}
              upstreamVariables={upstreamVariables}
              placeholder="Generated on {{timestamp}}"
              className="h-9 text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Sections (lines, use # Heading or body text)</Label>
            <Textarea
              value={step.params.reportSections ?? ''}
              onChange={(e) => patchParams({ reportSections: e.target.value })}
              placeholder={'Summary\n{{aiResponse}}'}
              rows={4}
              className="text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Table Data (JSON array of objects, optional)</Label>
            <Textarea
              value={step.params.reportTableJson ?? ''}
              onChange={(e) => patchParams({ reportTableJson: e.target.value })}
              placeholder="{{tableRows}}"
              rows={2}
              className="font-mono text-xs"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Output File Path</Label>
              <VariableAutocompleteInput
                value={step.params.reportOutputPath ?? ''}
                onChange={(v) => patchParams({ reportOutputPath: v })}
                upstreamVariables={upstreamVariables}
                placeholder="C:\\reports\\report.html"
                className="h-9 font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Save Output Path To</Label>
              <Input
                value={step.params.reportSavePathAs ?? 'reportPath'}
                onChange={(e) => patchParams({ reportSavePathAs: e.target.value })}
                placeholder="reportPath"
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>
        </div>
      )

    case 'SYSTEM_INFO': {
      const metric = step.params.sysInfoMetric ?? 'summary'
      return (
        <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Metric</Label>
              <Select value={metric} onValueChange={(v) => patchParams({ sysInfoMetric: v as SystemInfoMetric })}>
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="summary">Full Summary (CPU, RAM, Disk, Net)</SelectItem>
                  <SelectItem value="cpu">CPU Usage (500ms sample)</SelectItem>
                  <SelectItem value="memory">RAM / Memory</SelectItem>
                  <SelectItem value="disk">Disk Space</SelectItem>
                  <SelectItem value="processes">Top Processes</SelectItem>
                  <SelectItem value="network">Network Interfaces</SelectItem>
                  <SelectItem value="publicIp">Public IP (ipify.org)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Save Prefix</Label>
              <Input
                value={step.params.sysInfoSaveAs ?? 'sysInfo'}
                onChange={(e) => patchParams({ sysInfoSaveAs: e.target.value })}
                placeholder="sysInfo"
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>
          {(metric === 'disk' || metric === 'summary') && (
            <div className="space-y-1">
              <Label className="text-xs">Disk Path (optional, default C:\ or /)</Label>
              <VariableAutocompleteInput
                value={step.params.sysInfoDiskPath ?? ''}
                onChange={(v) => patchParams({ sysInfoDiskPath: v })}
                upstreamVariables={upstreamVariables}
                placeholder="C:\\"
                className="h-9 font-mono text-xs"
              />
            </div>
          )}
          <p className="text-[11px] text-muted-foreground">
            Sets <code className="font-mono">{'{{' + (step.params.sysInfoSaveAs || 'sysInfo') + '}}'}</code> (JSON) plus subfields like <code className="font-mono">_cpuPercent</code>, <code className="font-mono">_memUsedPercent</code>, <code className="font-mono">_diskFreeGb</code>, <code className="font-mono">_publicIp</code>.
          </p>
        </div>
      )
    }

    case 'GIT': {
      const op = step.params.gitOp ?? 'status'
      return (
        <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
          <div className="grid grid-cols-[150px_1fr] gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Operation</Label>
              <Select value={op} onValueChange={(v) => patchParams({ gitOp: v as GitOp })}>
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="status">status (--porcelain)</SelectItem>
                  <SelectItem value="pull">pull</SelectItem>
                  <SelectItem value="push">push</SelectItem>
                  <SelectItem value="commit">commit (-m)</SelectItem>
                  <SelectItem value="checkout">checkout branch</SelectItem>
                  <SelectItem value="log">log (last 20)</SelectItem>
                  <SelectItem value="diff">diff --stat</SelectItem>
                  <SelectItem value="custom">Custom git args</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Repository Path</Label>
              <VariableAutocompleteInput
                value={step.params.gitRepoPath ?? ''}
                onChange={(v) => patchParams({ gitRepoPath: v })}
                upstreamVariables={upstreamVariables}
                placeholder="C:\\projects\\my-repo"
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>
          {(op === 'pull' || op === 'push' || op === 'checkout') && (
            <div className="space-y-1">
              <Label className="text-xs">Branch {op === 'checkout' ? '(required)' : '(optional)'}</Label>
              <VariableAutocompleteInput
                value={step.params.gitBranch ?? ''}
                onChange={(v) => patchParams({ gitBranch: v })}
                upstreamVariables={upstreamVariables}
                placeholder="main"
                className="h-9 font-mono text-xs"
              />
            </div>
          )}
          {op === 'commit' && (
            <div className="space-y-1">
              <Label className="text-xs">Commit Message</Label>
              <VariableAutocompleteInput
                value={step.params.gitMessage ?? ''}
                onChange={(v) => patchParams({ gitMessage: v })}
                upstreamVariables={upstreamVariables}
                placeholder="Automated checkpoint"
                className="h-9 text-xs"
              />
            </div>
          )}
          {op === 'custom' && (
            <div className="space-y-1">
              <Label className="text-xs">Arguments (no shell interpolation)</Label>
              <VariableAutocompleteInput
                value={step.params.gitArgs ?? ''}
                onChange={(v) => patchParams({ gitArgs: v })}
                upstreamVariables={upstreamVariables}
                placeholder="add -A"
                className="h-9 font-mono text-xs"
              />
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Save output to</Label>
              <Input
                value={step.params.gitSaveAs ?? 'gitOutput'}
                onChange={(e) => patchParams({ gitSaveAs: e.target.value })}
                placeholder="gitOutput"
                className="h-8 font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Timeout (ms)</Label>
              <Input
                type="number"
                min={1000}
                value={step.params.gitTimeoutMs ?? 30000}
                onChange={(e) => patchParams({ gitTimeoutMs: parseInt(e.target.value, 10) || 30000 })}
                className="h-8 font-mono text-xs"
              />
            </div>
          </div>
        </div>
      )
    }

    case 'DOCKER': {
      const op = step.params.dockerOp ?? 'ps'
      const needsContainer = op === 'logs' || op === 'start' || op === 'stop' || op === 'restart' || op === 'exec'
      return (
        <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Operation</Label>
              <Select value={op} onValueChange={(v) => patchParams({ dockerOp: v as DockerOp })}>
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="ps">ps -a (list containers JSON)</SelectItem>
                  <SelectItem value="logs">logs (--tail)</SelectItem>
                  <SelectItem value="start">start</SelectItem>
                  <SelectItem value="stop">stop</SelectItem>
                  <SelectItem value="restart">restart</SelectItem>
                  <SelectItem value="exec">exec command</SelectItem>
                  <SelectItem value="stats">stats (--no-stream JSON)</SelectItem>
                  <SelectItem value="custom">Custom docker args</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {(needsContainer || op === 'stats') && (
              <div className="space-y-1">
                <Label className="text-xs">Container {op === 'stats' ? '(optional)' : '(required)'}</Label>
                <VariableAutocompleteInput
                  value={step.params.dockerContainer ?? ''}
                  onChange={(v) => patchParams({ dockerContainer: v })}
                  upstreamVariables={upstreamVariables}
                  placeholder="my-container"
                  className="h-9 font-mono text-xs"
                />
              </div>
            )}
          </div>
          {op === 'logs' && (
            <div className="space-y-1">
              <Label className="text-xs">Tail Lines</Label>
              <Input
                type="number"
                min={1}
                value={step.params.dockerTail ?? 100}
                onChange={(e) => patchParams({ dockerTail: Math.max(1, parseInt(e.target.value, 10) || 100) })}
                className="h-8 font-mono text-xs"
              />
            </div>
          )}
          {op === 'exec' && (
            <div className="space-y-1">
              <Label className="text-xs">Exec Command</Label>
              <VariableAutocompleteInput
                value={step.params.dockerCommand ?? ''}
                onChange={(v) => patchParams({ dockerCommand: v })}
                upstreamVariables={upstreamVariables}
                placeholder="ls -la /app"
                className="h-9 font-mono text-xs"
              />
            </div>
          )}
          {op === 'custom' && (
            <div className="space-y-1">
              <Label className="text-xs">Docker Arguments</Label>
              <VariableAutocompleteInput
                value={step.params.dockerArgs ?? ''}
                onChange={(v) => patchParams({ dockerArgs: v })}
                upstreamVariables={upstreamVariables}
                placeholder="images --digests"
                className="h-9 font-mono text-xs"
              />
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Save output to</Label>
              <Input
                value={step.params.dockerSaveAs ?? 'dockerOutput'}
                onChange={(e) => patchParams({ dockerSaveAs: e.target.value })}
                placeholder="dockerOutput"
                className="h-8 font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Timeout (ms)</Label>
              <Input
                type="number"
                min={1000}
                value={step.params.dockerTimeoutMs ?? 30000}
                onChange={(e) => patchParams({ dockerTimeoutMs: parseInt(e.target.value, 10) || 30000 })}
                className="h-8 font-mono text-xs"
              />
            </div>
          </div>
        </div>
      )
    }

    case 'SCREENSHOT': {
      const mode = step.params.screenshotMode ?? 'screenshot'
      return (
        <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Capture Mode</Label>
              <Select value={mode} onValueChange={(v) => patchParams({ screenshotMode: v as ScreenshotMode })}>
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="screenshot">Screenshot (PNG)</SelectItem>
                  <SelectItem value="record">Screen Record (WebM)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Display Index</Label>
              <Input
                type="number"
                min={0}
                value={step.params.screenshotDisplayIndex ?? 0}
                onChange={(e) => patchParams({ screenshotDisplayIndex: Math.max(0, parseInt(e.target.value, 10) || 0) })}
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>
          {mode === 'record' && (
            <div className="space-y-1">
              <Label className="text-xs">Recording Duration (seconds, 1–120)</Label>
              <Input
                type="number"
                min={1}
                max={120}
                value={step.params.screenshotDurationSec ?? 5}
                onChange={(e) => patchParams({ screenshotDurationSec: Math.min(120, Math.max(1, parseInt(e.target.value, 10) || 5)) })}
                className="h-8 font-mono text-xs"
              />
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Output Path (blank = Pictures/Videos)</Label>
              <VariableAutocompleteInput
                value={step.params.screenshotOutputPath ?? ''}
                onChange={(v) => patchParams({ screenshotOutputPath: v })}
                upstreamVariables={upstreamVariables}
                placeholder={mode === 'record' ? 'clip.webm' : 'shot.png'}
                className="h-9 font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Save File Path To</Label>
              <Input
                value={step.params.screenshotSaveAs ?? 'screenshotPath'}
                onChange={(e) => patchParams({ screenshotSaveAs: e.target.value })}
                placeholder="screenshotPath"
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>
        </div>
      )
    }

    case 'BROWSER':
      return (
        <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
          <div className="space-y-1">
            <Label className="text-xs">Initial URL</Label>
            <VariableAutocompleteInput
              value={step.params.browserUrl ?? ''}
              onChange={(v) => patchParams({ browserUrl: v })}
              upstreamVariables={upstreamVariables}
              placeholder="https://example.com"
              className="h-9 font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Action Script (one command per line)</Label>
            <Textarea
              value={step.params.browserScript ?? ''}
              onChange={(e) => patchParams({ browserScript: e.target.value })}
              placeholder={'wait 500\ntype #search "RFID"\nclick button[type=submit]\nextract .result -> resultText\nscreenshot C:\\tmp\\page.png'}
              rows={6}
              className="font-mono text-xs"
            />
            <p className="text-[11px] text-muted-foreground">
              Commands: <code className="font-mono">goto URL</code>, <code className="font-mono">click SEL</code>, <code className="font-mono">type SEL TEXT</code>, <code className="font-mono">wait MS|SEL</code>, <code className="font-mono">extract SEL -&gt; var</code>, <code className="font-mono">extractAttr SEL ATTR -&gt; var</code>, <code className="font-mono">eval JS -&gt; var</code>, <code className="font-mono">screenshot PATH</code>.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Variable Prefix</Label>
              <Input
                value={step.params.browserSaveAs ?? 'browser'}
                onChange={(e) => patchParams({ browserSaveAs: e.target.value })}
                placeholder="browser"
                className="h-8 font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Timeout (ms)</Label>
              <Input
                type="number"
                min={1000}
                value={step.params.browserTimeoutMs ?? 30000}
                onChange={(e) => patchParams({ browserTimeoutMs: parseInt(e.target.value, 10) || 30000 })}
                className="h-8 font-mono text-xs"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs">
            <Switch
              checked={step.params.browserHeadless !== false}
              onCheckedChange={(v) => patchParams({ browserHeadless: v })}
            />
            Run hidden (headless Electron BrowserWindow)
          </label>
        </div>
      )

    case 'SPREADSHEET': {
      const backend = step.params.sheetBackend ?? 'excel'
      return (
        <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Backend</Label>
              <Select value={backend} onValueChange={(v) => patchParams({ sheetBackend: v as SpreadsheetBackend })}>
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="excel">Local Excel (.xlsx)</SelectItem>
                  <SelectItem value="gsheets">Google Sheets API v4</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {backend === 'excel' ? (
              <div className="space-y-1">
                <Label className="text-xs">Excel Operation</Label>
                <Select value={step.params.excelOp ?? 'read'} onValueChange={(v) => patchParams({ excelOp: v as ExcelOp })}>
                  <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="read">Read Rows (JSON)</SelectItem>
                    <SelectItem value="write">Write / Overwrite Sheet</SelectItem>
                    <SelectItem value="append">Append Rows</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="space-y-1">
                <Label className="text-xs">Google Sheets Operation</Label>
                <Select value={step.params.gsheetsOp ?? 'read'} onValueChange={(v) => patchParams({ gsheetsOp: v as GSheetsOp })}>
                  <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="read">Read Range</SelectItem>
                    <SelectItem value="append">Append Rows</SelectItem>
                    <SelectItem value="update">Update Range</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
          {backend === 'excel' ? (
            <>
              <div className="grid grid-cols-[1fr_140px] gap-2">
                <div className="space-y-1">
                  <Label className="text-xs">Excel File Path (.xlsx)</Label>
                  <VariableAutocompleteInput
                    value={step.params.sheetPath ?? ''}
                    onChange={(v) => patchParams({ sheetPath: v })}
                    upstreamVariables={upstreamVariables}
                    placeholder="C:\\data\\tags.xlsx"
                    className="h-9 font-mono text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Sheet Name</Label>
                  <Input
                    value={step.params.sheetName ?? 'Sheet1'}
                    onChange={(e) => patchParams({ sheetName: e.target.value })}
                    placeholder="Sheet1"
                    className="h-9 text-xs"
                  />
                </div>
              </div>
              {(step.params.excelOp ?? 'read') !== 'read' && (
                <div className="space-y-1">
                  <Label className="text-xs">Rows JSON (array of objects or arrays)</Label>
                  <Textarea
                    value={step.params.sheetDataJson ?? ''}
                    onChange={(e) => patchParams({ sheetDataJson: e.target.value })}
                    placeholder='[{"epc":"{{epc}}","count":1}]'
                    rows={3}
                    className="font-mono text-xs"
                  />
                </div>
              )}
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-xs">Spreadsheet ID</Label>
                  <VariableAutocompleteInput
                    value={step.params.gsheetsId ?? ''}
                    onChange={(v) => patchParams({ gsheetsId: v })}
                    upstreamVariables={upstreamVariables}
                    placeholder="1BxiMVs0XRA5nFMd..."
                    className="h-9 font-mono text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">A1 Range</Label>
                  <VariableAutocompleteInput
                    value={step.params.gsheetsRange ?? 'Sheet1!A1:Z50'}
                    onChange={(v) => patchParams({ gsheetsRange: v })}
                    upstreamVariables={upstreamVariables}
                    placeholder="Sheet1!A1:D10"
                    className="h-9 font-mono text-xs"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">OAuth Bearer Token or API Key (prefer {'{{secret.*}}'})</Label>
                <VariableAutocompleteInput
                  value={step.params.gsheetsToken ?? '{{secret.GSHEETS_TOKEN}}'}
                  onChange={(v) => patchParams({ gsheetsToken: v })}
                  upstreamVariables={upstreamVariables}
                  placeholder="{{secret.GSHEETS_TOKEN}}"
                  className="h-9 font-mono text-xs"
                />
              </div>
              {(step.params.gsheetsOp ?? 'read') !== 'read' && (
                <div className="space-y-1">
                  <Label className="text-xs">Values JSON (2D array)</Label>
                  <Textarea
                    value={step.params.gsheetsValuesJson ?? ''}
                    onChange={(e) => patchParams({ gsheetsValuesJson: e.target.value })}
                    placeholder='[["{{epc}}","{{timestamp}}"]]'
                    rows={3}
                    className="font-mono text-xs"
                  />
                </div>
              )}
            </>
          )}
          <div className="space-y-1">
            <Label className="text-xs">Save Output To</Label>
            <Input
              value={step.params.sheetSaveAs ?? 'sheetData'}
              onChange={(e) => patchParams({ sheetSaveAs: e.target.value })}
              placeholder="sheetData"
              className="h-8 font-mono text-xs"
            />
          </div>
        </div>
      )
    }

    case 'ARCHIVE': {
      const op = step.params.archiveOp ?? 'zip'
      return (
        <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Operation</Label>
              <Select value={op} onValueChange={(v) => patchParams({ archiveOp: v as ArchiveOp })}>
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="zip">Zip File or Folder</SelectItem>
                  <SelectItem value="unzip">Unzip Archive</SelectItem>
                  <SelectItem value="list">List Zip Entries</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Save Result Prefix</Label>
              <Input
                value={step.params.archiveSaveAs ?? 'archiveResult'}
                onChange={(e) => patchParams({ archiveSaveAs: e.target.value })}
                placeholder="archiveResult"
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">{op === 'zip' ? 'Source File or Directory' : 'Zip File Path'}</Label>
            <VariableAutocompleteInput
              value={step.params.archiveSourcePath ?? ''}
              onChange={(v) => patchParams({ archiveSourcePath: v })}
              upstreamVariables={upstreamVariables}
              placeholder={op === 'zip' ? 'C:\\logs' : 'C:\\logs.zip'}
              className="h-9 font-mono text-xs"
            />
          </div>
          {op !== 'list' && (
            <div className="space-y-1">
              <Label className="text-xs">{op === 'zip' ? 'Destination .zip Path (optional)' : 'Extract Directory'}</Label>
              <VariableAutocompleteInput
                value={step.params.archiveDestPath ?? ''}
                onChange={(v) => patchParams({ archiveDestPath: v })}
                upstreamVariables={upstreamVariables}
                placeholder={op === 'zip' ? 'C:\\logs.zip' : 'C:\\extracted'}
                className="h-9 font-mono text-xs"
              />
            </div>
          )}
        </div>
      )
    }

    case 'EMAIL': {
      const mode = step.params.emailMode ?? 'smtp_send'
      return (
        <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Mode</Label>
              <Select
                value={mode}
                onValueChange={(v) => {
                  const m = v as EmailMode
                  patchParams({
                    emailMode: m,
                    emailHost: m === 'imap_fetch' ? 'imap.gmail.com' : 'smtp.gmail.com',
                    emailPort: m === 'imap_fetch' ? 993 : 587,
                    emailSecure: m === 'imap_fetch',
                  })
                }}
              >
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="smtp_send">Send Email (SMTP)</SelectItem>
                  <SelectItem value="imap_fetch">Fetch Inbox (IMAP)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">{mode === 'imap_fetch' ? 'Save Messages Prefix' : 'Save Message ID To'}</Label>
              <Input
                value={step.params.emailSaveAs ?? 'emailResult'}
                onChange={(e) => patchParams({ emailSaveAs: e.target.value })}
                placeholder="emailResult"
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>
          <div className="grid grid-cols-[1fr_90px_auto] items-end gap-2">
            <div className="space-y-1">
              <Label className="text-xs">{mode === 'imap_fetch' ? 'IMAP Host' : 'SMTP Host'}</Label>
              <VariableAutocompleteInput
                value={step.params.emailHost ?? ''}
                onChange={(v) => patchParams({ emailHost: v })}
                upstreamVariables={upstreamVariables}
                placeholder={mode === 'imap_fetch' ? 'imap.gmail.com' : 'smtp.gmail.com'}
                className="h-9 font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Port</Label>
              <Input
                type="number"
                value={step.params.emailPort ?? (mode === 'imap_fetch' ? 993 : 587)}
                onChange={(e) => patchParams({ emailPort: parseInt(e.target.value, 10) || 587 })}
                className="h-9 font-mono text-xs"
              />
            </div>
            <label className="flex h-9 items-center gap-1.5 px-2 text-xs">
              <Switch
                checked={Boolean(step.params.emailSecure)}
                onCheckedChange={(v) => patchParams({ emailSecure: v })}
              />
              TLS
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Username / Email</Label>
              <VariableAutocompleteInput
                value={step.params.emailUser ?? ''}
                onChange={(v) => patchParams({ emailUser: v })}
                upstreamVariables={upstreamVariables}
                placeholder="{{secret.EMAIL_USER}}"
                className="h-9 font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Password / App Password (prefer {'{{secret.*}}'})</Label>
              <VariableAutocompleteInput
                value={step.params.emailPass ?? ''}
                onChange={(v) => patchParams({ emailPass: v })}
                upstreamVariables={upstreamVariables}
                placeholder="{{secret.EMAIL_PASS}}"
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>
          {mode === 'smtp_send' ? (
            <>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-xs">From (optional, defaults to Username)</Label>
                  <VariableAutocompleteInput
                    value={step.params.emailFrom ?? ''}
                    onChange={(v) => patchParams({ emailFrom: v })}
                    upstreamVariables={upstreamVariables}
                    placeholder="noreply@example.com"
                    className="h-8 font-mono text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">To (comma-separated)</Label>
                  <VariableAutocompleteInput
                    value={step.params.emailTo ?? ''}
                    onChange={(v) => patchParams({ emailTo: v })}
                    upstreamVariables={upstreamVariables}
                    placeholder="ops@example.com"
                    className="h-8 font-mono text-xs"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Subject</Label>
                <VariableAutocompleteInput
                  value={step.params.emailSubject ?? ''}
                  onChange={(v) => patchParams({ emailSubject: v })}
                  upstreamVariables={upstreamVariables}
                  placeholder="RFID Alert: {{epc}}"
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Body</Label>
                <Textarea
                  value={step.params.emailBody ?? ''}
                  onChange={(e) => patchParams({ emailBody: e.target.value })}
                  rows={4}
                  className="text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Attachment Paths (one per line or comma-separated)</Label>
                <Textarea
                  value={step.params.emailAttachments ?? ''}
                  onChange={(e) => patchParams({ emailAttachments: e.target.value })}
                  placeholder="{{reportPath}}"
                  rows={2}
                  className="font-mono text-xs"
                />
              </div>
              <label className="flex items-center gap-2 text-xs">
                <Switch
                  checked={Boolean(step.params.emailHtml)}
                  onCheckedChange={(v) => patchParams({ emailHtml: v })}
                />
                Send body as HTML
              </label>
            </>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Mailbox</Label>
                <Input
                  value={step.params.emailMailbox ?? 'INBOX'}
                  onChange={(e) => patchParams({ emailMailbox: e.target.value })}
                  placeholder="INBOX"
                  className="h-8 font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Max Messages</Label>
                <Input
                  type="number"
                  min={1}
                  max={50}
                  value={step.params.emailLimit ?? 10}
                  onChange={(e) => patchParams({ emailLimit: Math.max(1, parseInt(e.target.value, 10) || 10) })}
                  className="h-8 font-mono text-xs"
                />
              </div>
              <label className="flex items-end gap-2 pb-1.5 text-xs">
                <Switch
                  checked={step.params.emailUnseenOnly !== false}
                  onCheckedChange={(v) => patchParams({ emailUnseenOnly: v })}
                />
                Unseen only
              </label>
            </div>
          )}
        </div>
      )
    }

    case 'MQTT': {
      const op = step.params.mqttOp ?? 'publish'
      return (
        <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Operation</Label>
              <Select value={op} onValueChange={(v) => patchParams({ mqttOp: v as MqttOp })}>
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="publish">Publish Message</SelectItem>
                  <SelectItem value="subscribe_one">Subscribe & Wait 1 Message</SelectItem>
                  <SelectItem value="request_reply">Request / Reply</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Broker URL</Label>
              <VariableAutocompleteInput
                value={step.params.mqttUrl ?? 'mqtt://localhost:1883'}
                onChange={(v) => patchParams({ mqttUrl: v })}
                upstreamVariables={upstreamVariables}
                placeholder="mqtt://localhost:1883"
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Username (optional)</Label>
              <VariableAutocompleteInput
                value={step.params.mqttUsername ?? ''}
                onChange={(v) => patchParams({ mqttUsername: v })}
                upstreamVariables={upstreamVariables}
                className="h-8 font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Password (prefer {'{{secret.*}}'})</Label>
              <VariableAutocompleteInput
                value={step.params.mqttPassword ?? ''}
                onChange={(v) => patchParams({ mqttPassword: v })}
                upstreamVariables={upstreamVariables}
                placeholder="{{secret.MQTT_PASS}}"
                className="h-8 font-mono text-xs"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Topic</Label>
              <VariableAutocompleteInput
                value={step.params.mqttTopic ?? ''}
                onChange={(v) => patchParams({ mqttTopic: v })}
                upstreamVariables={upstreamVariables}
                placeholder="rfid/events"
                className="h-9 font-mono text-xs"
              />
            </div>
            {op === 'request_reply' ? (
              <div className="space-y-1">
                <Label className="text-xs">Reply Topic</Label>
                <VariableAutocompleteInput
                  value={step.params.mqttReplyTopic ?? ''}
                  onChange={(v) => patchParams({ mqttReplyTopic: v })}
                  upstreamVariables={upstreamVariables}
                  placeholder="rfid/replies"
                  className="h-9 font-mono text-xs"
                />
              </div>
            ) : (
              <div className="space-y-1">
                <Label className="text-xs">Save Received To</Label>
                <Input
                  value={step.params.mqttSaveAs ?? 'mqttMsg'}
                  onChange={(e) => patchParams({ mqttSaveAs: e.target.value })}
                  placeholder="mqttMsg"
                  className="h-9 font-mono text-xs"
                />
              </div>
            )}
          </div>
          {op !== 'subscribe_one' && (
            <div className="space-y-1">
              <Label className="text-xs">Payload</Label>
              <Textarea
                value={step.params.mqttPayload ?? ''}
                onChange={(e) => patchParams({ mqttPayload: e.target.value })}
                rows={3}
                className="font-mono text-xs"
              />
            </div>
          )}
          <div className="grid grid-cols-3 items-center gap-2">
            <div className="space-y-1">
              <Label className="text-xs">QoS</Label>
              <Select
                value={String(step.params.mqttQos ?? 0)}
                onValueChange={(v) => patchParams({ mqttQos: parseInt(v, 10) as 0 | 1 | 2 })}
              >
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">0 (At most once)</SelectItem>
                  <SelectItem value="1">1 (At least once)</SelectItem>
                  <SelectItem value="2">2 (Exactly once)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Timeout (ms)</Label>
              <Input
                type="number"
                min={500}
                value={step.params.mqttTimeoutMs ?? 15000}
                onChange={(e) => patchParams({ mqttTimeoutMs: parseInt(e.target.value, 10) || 15000 })}
                className="h-8 font-mono text-xs"
              />
            </div>
            <label className="flex items-center gap-2 pt-4 text-xs">
              <Switch
                checked={Boolean(step.params.mqttRetain)}
                onCheckedChange={(v) => patchParams({ mqttRetain: v })}
              />
              Retain
            </label>
          </div>
        </div>
      )
    }

    case 'REDIS': {
      const op = step.params.redisOp ?? 'get'
      const needsVal = op === 'set' || op === 'lpush' || op === 'publish'
      return (
        <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Operation</Label>
              <Select value={op} onValueChange={(v) => patchParams({ redisOp: v as RedisOp })}>
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="get">GET</SelectItem>
                  <SelectItem value="set">SET (+ optional TTL)</SelectItem>
                  <SelectItem value="del">DEL</SelectItem>
                  <SelectItem value="incr">INCR</SelectItem>
                  <SelectItem value="lpush">LPUSH</SelectItem>
                  <SelectItem value="rpop">RPOP</SelectItem>
                  <SelectItem value="publish">PUBLISH (Pub/Sub)</SelectItem>
                  <SelectItem value="custom">Custom Command</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Redis URL (prefer {'{{secret.*}}'} if auth)</Label>
              <VariableAutocompleteInput
                value={step.params.redisUrl ?? 'redis://127.0.0.1:6379'}
                onChange={(v) => patchParams({ redisUrl: v })}
                upstreamVariables={upstreamVariables}
                placeholder="redis://127.0.0.1:6379"
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>
          {op !== 'custom' ? (
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">{op === 'publish' ? 'Channel' : 'Key'}</Label>
                <VariableAutocompleteInput
                  value={step.params.redisKey ?? ''}
                  onChange={(v) => patchParams({ redisKey: v })}
                  upstreamVariables={upstreamVariables}
                  placeholder="mykey"
                  className="h-9 font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Save Output To</Label>
                <Input
                  value={step.params.redisSaveAs ?? 'redisValue'}
                  onChange={(e) => patchParams({ redisSaveAs: e.target.value })}
                  placeholder="redisValue"
                  className="h-9 font-mono text-xs"
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-[140px_1fr] gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Command</Label>
                <Input
                  value={step.params.redisCommand ?? ''}
                  onChange={(e) => patchParams({ redisCommand: e.target.value })}
                  placeholder="HGETALL"
                  className="h-9 font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Arguments</Label>
                <VariableAutocompleteInput
                  value={step.params.redisArgs ?? ''}
                  onChange={(v) => patchParams({ redisArgs: v })}
                  upstreamVariables={upstreamVariables}
                  placeholder="user:1"
                  className="h-9 font-mono text-xs"
                />
              </div>
            </div>
          )}
          {needsVal && (
            <div className="grid grid-cols-[1fr_120px] gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Value</Label>
                <Textarea
                  value={step.params.redisValue ?? ''}
                  onChange={(e) => patchParams({ redisValue: e.target.value })}
                  rows={2}
                  className="font-mono text-xs"
                />
              </div>
              {op === 'set' && (
                <div className="space-y-1">
                  <Label className="text-xs">TTL (sec, 0=none)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={step.params.redisTtlSec ?? 0}
                    onChange={(e) => patchParams({ redisTtlSec: Math.max(0, parseInt(e.target.value, 10) || 0) })}
                    className="h-9 font-mono text-xs"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )
    }

    case 'KAFKA': {
      const op = step.params.kafkaOp ?? 'produce'
      return (
        <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Operation</Label>
              <Select value={op} onValueChange={(v) => patchParams({ kafkaOp: v as KafkaOp })}>
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="produce">Produce Record</SelectItem>
                  <SelectItem value="consume_batch">Consume Bounded Batch</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Brokers (comma-separated)</Label>
              <VariableAutocompleteInput
                value={step.params.kafkaBrokers ?? 'localhost:9092'}
                onChange={(v) => patchParams({ kafkaBrokers: v })}
                upstreamVariables={upstreamVariables}
                placeholder="localhost:9092"
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Topic</Label>
              <VariableAutocompleteInput
                value={step.params.kafkaTopic ?? ''}
                onChange={(v) => patchParams({ kafkaTopic: v })}
                upstreamVariables={upstreamVariables}
                placeholder="rfid-tags"
                className="h-9 font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Save Result To</Label>
              <Input
                value={step.params.kafkaSaveAs ?? 'kafkaResult'}
                onChange={(e) => patchParams({ kafkaSaveAs: e.target.value })}
                placeholder="kafkaResult"
                className="h-9 font-mono text-xs"
              />
            </div>
          </div>
          {op === 'produce' ? (
            <>
              <div className="space-y-1">
                <Label className="text-xs">Record Key (optional)</Label>
                <VariableAutocompleteInput
                  value={step.params.kafkaKey ?? ''}
                  onChange={(v) => patchParams({ kafkaKey: v })}
                  upstreamVariables={upstreamVariables}
                  placeholder="{{epc}}"
                  className="h-8 font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Message Value</Label>
                <Textarea
                  value={step.params.kafkaValue ?? ''}
                  onChange={(e) => patchParams({ kafkaValue: e.target.value })}
                  rows={3}
                  className="font-mono text-xs"
                />
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-xs">Consumer Group ID</Label>
                  <Input
                    value={step.params.kafkaGroupId ?? 'zeus-group'}
                    onChange={(e) => patchParams({ kafkaGroupId: e.target.value })}
                    className="h-8 font-mono text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Max Messages</Label>
                  <Input
                    type="number"
                    min={1}
                    max={200}
                    value={step.params.kafkaMaxMessages ?? 10}
                    onChange={(e) => patchParams({ kafkaMaxMessages: Math.max(1, parseInt(e.target.value, 10) || 10) })}
                    className="h-8 font-mono text-xs"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs">
                <Switch
                  checked={Boolean(step.params.kafkaFromBeginning)}
                  onCheckedChange={(v) => patchParams({ kafkaFromBeginning: v })}
                />
                Consume from beginning
              </label>
            </>
          )}
        </div>
      )
    }

    default:
      return null
  }
}
