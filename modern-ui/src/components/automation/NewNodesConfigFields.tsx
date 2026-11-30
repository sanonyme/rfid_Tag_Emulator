import { useEffect, useState } from 'react'
import { Input } from '../ui/input'
import { Label } from '../ui/label'
import { Textarea } from '../ui/textarea'
import { KeyRound } from 'lucide-react'
import {
  loadAllCredentials,
  subscribeCredentials,
  type AutomationCredential,
  type CredentialKind,
} from '@/lib/automation-credentials'
import type { ActionType, AutomationStep } from '@/lib/automation-types'

const CREDENTIAL_KIND_FOR_ACTION: Partial<Record<ActionType, CredentialKind>> = {
  DB_QUERY: 'db',
  DB_EXEC: 'db',
  SFTP_TRANSFER: 'sftp',
  S3_OBJECT: 's3',
  SSH_EXEC: 'ssh',
  EMAIL: 'smtp',
  AI_PROMPT: 'ai_api',
  MQTT: 'mqtt',
  REDIS: 'redis',
  KAFKA: 'kafka',
  HTTP_REQUEST: 'http_auth',
}

export function CredentialPickerBanner({
  type,
  credentialId,
  onChangeCredentialId,
}: {
  type: ActionType
  credentialId?: string
  onChangeCredentialId: (id: string) => void
}) {
  const kind = CREDENTIAL_KIND_FOR_ACTION[type]
  const [creds, setCreds] = useState<AutomationCredential[]>([])

  useEffect(() => {
    if (!kind) return
    const refresh = () => setCreds(loadAllCredentials().filter((c) => c.kind === kind))
    refresh()
    return subscribeCredentials(refresh)
  }, [kind])

  if (!kind) return null

  return (
    <div className="flex items-center gap-2 rounded-xl border border-primary/25 bg-primary/5 px-3 py-2 text-xs">
      <KeyRound className="h-3.5 w-3.5 shrink-0 text-primary" />
      <span className="shrink-0 font-medium text-foreground">Credential</span>
      <select
        value={credentialId ?? ''}
        onChange={(e) => onChangeCredentialId(e.target.value)}
        className="h-7 flex-1 rounded-md border border-border/60 bg-background px-2 text-xs"
      >
        <option value="">Manual inline settings (no saved credential)</option>
        {creds.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </div>
  )
}

export function NewNodesConfigFields({
  type,
  params,
  setParam,
}: {
  type: ActionType
  params: AutomationStep['params']
  setParam: <K extends keyof AutomationStep['params']>(key: K, value: AutomationStep['params'][K]) => void
}) {
  if (type === 'TRIGGER_MANUAL') {
    return (
      <div className="space-y-3 text-xs">
        <div className="space-y-1">
          <Label className="text-xs">Sample / Initial JSON Payload</Label>
          <Textarea
            rows={4}
            value={params.triggerSamplePayload ?? ''}
            onChange={(e) => setParam('triggerSamplePayload', e.target.value)}
            className="font-mono text-xs"
            placeholder='{"source":"manual","items":[]}'
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Save Trigger Payload As Variable</Label>
          <Input
            value={params.triggerSaveAs ?? 'triggerData'}
            onChange={(e) => setParam('triggerSaveAs', e.target.value)}
            className="h-8 font-mono text-xs"
          />
        </div>
      </div>
    )
  }

  if (type === 'TRIGGER_CRON') {
    return (
      <div className="space-y-3 text-xs">
        <div className="space-y-1">
          <Label className="text-xs">Cron Expression (5-field: min hour dom month dow)</Label>
          <Input
            value={params.triggerCronExpr ?? '*/5 * * * *'}
            onChange={(e) => setParam('triggerCronExpr', e.target.value)}
            className="h-8 font-mono text-xs"
            placeholder="*/5 * * * *"
          />
          <p className="text-[11px] text-muted-foreground">
            Examples: <code className="font-mono">*/5 * * * *</code> (every 5m),{' '}
            <code className="font-mono">0 9 * * 1-5</code> (weekdays 9:00 AM),{' '}
            <code className="font-mono">0 0 * * *</code> (midnight).
          </p>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Save Trigger Metadata Variable</Label>
          <Input
            value={params.triggerSaveAs ?? 'triggerData'}
            onChange={(e) => setParam('triggerSaveAs', e.target.value)}
            className="h-8 font-mono text-xs"
          />
        </div>
      </div>
    )
  }

  if (type === 'TRIGGER_WEBHOOK') {
    return (
      <div className="space-y-3 text-xs">
        <div className="grid grid-cols-3 gap-2">
          <div className="space-y-1">
            <Label className="text-xs">Method</Label>
            <select
              value={params.triggerWebhookMethod ?? 'POST'}
              onChange={(e) =>
                setParam('triggerWebhookMethod', e.target.value as 'GET' | 'POST' | 'PUT' | 'DELETE' | 'ANY')
              }
              className="h-8 w-full rounded-md border border-border/60 bg-background px-2 text-xs"
            >
              <option value="POST">POST</option>
              <option value="GET">GET</option>
              <option value="PUT">PUT</option>
              <option value="DELETE">DELETE</option>
              <option value="ANY">ANY</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Port</Label>
            <Input
              type="number"
              value={params.triggerWebhookPort ?? 8989}
              onChange={(e) => setParam('triggerWebhookPort', parseInt(e.target.value, 10) || 8989)}
              className="h-8 font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Save As Variable</Label>
            <Input
              value={params.triggerSaveAs ?? 'webhookPayload'}
              onChange={(e) => setParam('triggerSaveAs', e.target.value)}
              className="h-8 font-mono text-xs"
            />
          </div>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Webhook Path</Label>
          <Input
            value={params.triggerWebhookPath ?? '/hook/start'}
            onChange={(e) => setParam('triggerWebhookPath', e.target.value)}
            className="h-8 font-mono text-xs"
          />
        </div>
      </div>
    )
  }

  if (type === 'TRIGGER_FILE_WATCH') {
    return (
      <div className="space-y-3 text-xs">
        <div className="space-y-1">
          <Label className="text-xs">Watch Directory Path</Label>
          <Input
            value={params.triggerWatchPath ?? ''}
            onChange={(e) => setParam('triggerWatchPath', e.target.value)}
            placeholder="C:\\exports or /var/data/incoming"
            className="h-8 font-mono text-xs"
          />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div className="space-y-1">
            <Label className="text-xs">File Pattern</Label>
            <Input
              value={params.triggerWatchPattern ?? '*.csv'}
              onChange={(e) => setParam('triggerWatchPattern', e.target.value)}
              className="h-8 font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Event</Label>
            <select
              value={params.triggerWatchEvents ?? 'add'}
              onChange={(e) =>
                setParam('triggerWatchEvents', e.target.value as 'all' | 'change' | 'add' | 'unlink')
              }
              className="h-8 w-full rounded-md border border-border/60 bg-background px-2 text-xs"
            >
              <option value="add">File Added</option>
              <option value="change">File Modified</option>
              <option value="unlink">File Deleted</option>
              <option value="all">All Events</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Save As</Label>
            <Input
              value={params.triggerSaveAs ?? 'fileEvent'}
              onChange={(e) => setParam('triggerSaveAs', e.target.value)}
              className="h-8 font-mono text-xs"
            />
          </div>
        </div>
      </div>
    )
  }

  if (type === 'DATA_SPLIT') {
    return (
      <div className="space-y-3 text-xs">
        <div className="space-y-1">
          <Label className="text-xs">Input JSON / Variable</Label>
          <Input
            value={params.dataInput ?? '{{items}}'}
            onChange={(e) => setParam('dataInput', e.target.value)}
            className="h-8 font-mono text-xs"
          />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div className="space-y-1">
            <Label className="text-xs">Field Path to Split (optional)</Label>
            <Input
              value={params.dataField ?? ''}
              onChange={(e) => setParam('dataField', e.target.value)}
              placeholder="e.g. data.orders"
              className="h-8 font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Limit (0 = all)</Label>
            <Input
              type="number"
              value={params.dataLimit ?? 0}
              onChange={(e) => setParam('dataLimit', parseInt(e.target.value, 10) || 0)}
              className="h-8 font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Save Output As</Label>
            <Input
              value={params.dataSaveAs ?? 'splitItems'}
              onChange={(e) => setParam('dataSaveAs', e.target.value)}
              className="h-8 font-mono text-xs"
            />
          </div>
        </div>
      </div>
    )
  }

  if (type === 'DATA_FILTER') {
    return (
      <div className="space-y-3 text-xs">
        <div className="space-y-1">
          <Label className="text-xs">Input Array JSON / Variable</Label>
          <Input
            value={params.dataInput ?? '{{items}}'}
            onChange={(e) => setParam('dataInput', e.target.value)}
            className="h-8 font-mono text-xs"
          />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div className="space-y-1">
            <Label className="text-xs">Field (dot-path)</Label>
            <Input
              value={params.dataField ?? ''}
              onChange={(e) => setParam('dataField', e.target.value)}
              placeholder="status"
              className="h-8 font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Operator</Label>
            <select
              value={params.dataOperator ?? 'eq'}
              onChange={(e) =>
                setParam(
                  'dataOperator',
                  e.target.value as NonNullable<AutomationStep['params']['dataOperator']>,
                )
              }
              className="h-8 w-full rounded-md border border-border/60 bg-background px-2 text-xs"
            >
              <option value="eq">Equals (=)</option>
              <option value="neq">Not Equals (!=)</option>
              <option value="contains">Contains</option>
              <option value="notContains">Not Contains</option>
              <option value="gt">&gt; Greater</option>
              <option value="gte">&gt;= Greater or Eq</option>
              <option value="lt">&lt; Less</option>
              <option value="lte">&lt;= Less or Eq</option>
              <option value="regex">Regex Match</option>
              <option value="truthy">Is Truthy</option>
              <option value="empty">Is Empty</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Value</Label>
            <Input
              value={params.dataValue ?? ''}
              onChange={(e) => setParam('dataValue', e.target.value)}
              placeholder="active"
              className="h-8 font-mono text-xs"
            />
          </div>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Save Filtered Array As</Label>
          <Input
            value={params.dataSaveAs ?? 'filteredItems'}
            onChange={(e) => setParam('dataSaveAs', e.target.value)}
            className="h-8 font-mono text-xs"
          />
        </div>
      </div>
    )
  }

  if (type === 'DATA_SORT') {
    return (
      <div className="space-y-3 text-xs">
        <div className="space-y-1">
          <Label className="text-xs">Input Array JSON / Variable</Label>
          <Input
            value={params.dataInput ?? '{{items}}'}
            onChange={(e) => setParam('dataInput', e.target.value)}
            className="h-8 font-mono text-xs"
          />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div className="space-y-1">
            <Label className="text-xs">Sort Field</Label>
            <Input
              value={params.dataField ?? ''}
              onChange={(e) => setParam('dataField', e.target.value)}
              placeholder="amount"
              className="h-8 font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Direction</Label>
            <select
              value={params.dataSortDir ?? 'asc'}
              onChange={(e) => setParam('dataSortDir', e.target.value as 'asc' | 'desc')}
              className="h-8 w-full rounded-md border border-border/60 bg-background px-2 text-xs"
            >
              <option value="asc">Ascending (A→Z / 1→9)</option>
              <option value="desc">Descending (Z→A / 9→1)</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Save As</Label>
            <Input
              value={params.dataSaveAs ?? 'sortedItems'}
              onChange={(e) => setParam('dataSaveAs', e.target.value)}
              className="h-8 font-mono text-xs"
            />
          </div>
        </div>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(params.dataSortNumeric)}
            onChange={(e) => setParam('dataSortNumeric', e.target.checked)}
          />
          Compare as numbers
        </label>
      </div>
    )
  }

  if (type === 'DATA_AGGREGATE') {
    return (
      <div className="space-y-3 text-xs">
        <div className="space-y-1">
          <Label className="text-xs">Input Array JSON / Variable</Label>
          <Input
            value={params.dataInput ?? '{{items}}'}
            onChange={(e) => setParam('dataInput', e.target.value)}
            className="h-8 font-mono text-xs"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <Label className="text-xs">Operation</Label>
            <select
              value={params.dataAggOp ?? 'sum'}
              onChange={(e) =>
                setParam(
                  'dataAggOp',
                  e.target.value as NonNullable<AutomationStep['params']['dataAggOp']>,
                )
              }
              className="h-8 w-full rounded-md border border-border/60 bg-background px-2 text-xs"
            >
              <option value="sum">Sum</option>
              <option value="avg">Average</option>
              <option value="min">Minimum</option>
              <option value="max">Maximum</option>
              <option value="count">Count</option>
              <option value="groupCount">Group &amp; Count</option>
              <option value="unique">Unique Values</option>
              <option value="join">Join to String</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Target Field</Label>
            <Input
              value={params.dataField ?? ''}
              onChange={(e) => setParam('dataField', e.target.value)}
              placeholder="amount"
              className="h-8 font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Group By Field (optional)</Label>
            <Input
              value={params.dataGroupBy ?? ''}
              onChange={(e) => setParam('dataGroupBy', e.target.value)}
              placeholder="category"
              className="h-8 font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Save Output As</Label>
            <Input
              value={params.dataSaveAs ?? 'aggResult'}
              onChange={(e) => setParam('dataSaveAs', e.target.value)}
              className="h-8 font-mono text-xs"
            />
          </div>
        </div>
      </div>
    )
  }

  if (type === 'DATA_DEDUPLICATE') {
    return (
      <div className="space-y-3 text-xs">
        <div className="space-y-1">
          <Label className="text-xs">Input Array JSON / Variable</Label>
          <Input
            value={params.dataInput ?? '{{items}}'}
            onChange={(e) => setParam('dataInput', e.target.value)}
            className="h-8 font-mono text-xs"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <Label className="text-xs">Key Field (leave blank for full object)</Label>
            <Input
              value={params.dataField ?? 'id'}
              onChange={(e) => setParam('dataField', e.target.value)}
              className="h-8 font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Save Unique Array As</Label>
            <Input
              value={params.dataSaveAs ?? 'uniqueItems'}
              onChange={(e) => setParam('dataSaveAs', e.target.value)}
              className="h-8 font-mono text-xs"
            />
          </div>
        </div>
      </div>
    )
  }

  if (type === 'DATA_MERGE') {
    return (
      <div className="space-y-3 text-xs">
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <Label className="text-xs">Dataset A</Label>
            <Input
              value={params.dataInput ?? '{{listA}}'}
              onChange={(e) => setParam('dataInput', e.target.value)}
              className="h-8 font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Dataset B</Label>
            <Input
              value={params.dataInputB ?? '{{listB}}'}
              onChange={(e) => setParam('dataInputB', e.target.value)}
              className="h-8 font-mono text-xs"
            />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div className="space-y-1">
            <Label className="text-xs">Merge Mode</Label>
            <select
              value={params.dataMergeMode ?? 'append'}
              onChange={(e) =>
                setParam(
                  'dataMergeMode',
                  e.target.value as NonNullable<AutomationStep['params']['dataMergeMode']>,
                )
              }
              className="h-8 w-full rounded-md border border-border/60 bg-background px-2 text-xs"
            >
              <option value="append">Append (Concat)</option>
              <option value="zip">Zip by Index</option>
              <option value="joinByKey">Left Join by Key</option>
              <option value="shallowObject">Merge Objects</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Join Key (if joinByKey)</Label>
            <Input
              value={params.dataMergeKey ?? 'id'}
              onChange={(e) => setParam('dataMergeKey', e.target.value)}
              className="h-8 font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Save As</Label>
            <Input
              value={params.dataSaveAs ?? 'mergedItems'}
              onChange={(e) => setParam('dataSaveAs', e.target.value)}
              className="h-8 font-mono text-xs"
            />
          </div>
        </div>
      </div>
    )
  }

  if (type === 'SFTP_TRANSFER') {
    return (
      <div className="space-y-3 text-xs">
        <div className="grid grid-cols-3 gap-2">
          <div className="space-y-1">
            <Label className="text-xs">Operation</Label>
            <select
              value={params.sftpOp ?? 'download'}
              onChange={(e) =>
                setParam('sftpOp', e.target.value as NonNullable<AutomationStep['params']['sftpOp']>)
              }
              className="h-8 w-full rounded-md border border-border/60 bg-background px-2 text-xs"
            >
              <option value="download">Download File</option>
              <option value="upload">Upload File</option>
              <option value="list">List Directory</option>
              <option value="mkdir">Create Folder</option>
              <option value="delete">Delete File</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Host (blank = use credential)</Label>
            <Input
              value={params.sftpHost ?? ''}
              onChange={(e) => setParam('sftpHost', e.target.value)}
              placeholder="10.0.0.5"
              className="h-8 font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Port</Label>
            <Input
              type="number"
              value={params.sftpPort ?? 22}
              onChange={(e) => setParam('sftpPort', parseInt(e.target.value, 10) || 22)}
              className="h-8 font-mono text-xs"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <Label className="text-xs">Username</Label>
            <Input
              value={params.sftpUser ?? ''}
              onChange={(e) => setParam('sftpUser', e.target.value)}
              className="h-8 font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Password</Label>
            <Input
              type="password"
              value={params.sftpPass ?? ''}
              onChange={(e) => setParam('sftpPass', e.target.value)}
              className="h-8 font-mono text-xs"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <Label className="text-xs">Remote Path</Label>
            <Input
              value={params.sftpRemotePath ?? ''}
              onChange={(e) => setParam('sftpRemotePath', e.target.value)}
              placeholder="/var/data/export.csv"
              className="h-8 font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Local Path (for upload/download)</Label>
            <Input
              value={params.sftpLocalPath ?? ''}
              onChange={(e) => setParam('sftpLocalPath', e.target.value)}
              placeholder="C:\\temp\\export.csv"
              className="h-8 font-mono text-xs"
            />
          </div>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Save Result As Variable</Label>
          <Input
            value={params.sftpSaveAs ?? 'sftpResult'}
            onChange={(e) => setParam('sftpSaveAs', e.target.value)}
            className="h-8 font-mono text-xs"
          />
        </div>
      </div>
    )
  }

  if (type === 'S3_OBJECT') {
    return (
      <div className="space-y-3 text-xs">
        <div className="grid grid-cols-3 gap-2">
          <div className="space-y-1">
            <Label className="text-xs">Operation</Label>
            <select
              value={params.s3Op ?? 'get'}
              onChange={(e) =>
                setParam('s3Op', e.target.value as NonNullable<AutomationStep['params']['s3Op']>)
              }
              className="h-8 w-full rounded-md border border-border/60 bg-background px-2 text-xs"
            >
              <option value="get">Get Object (Read Text)</option>
              <option value="put">Put Object (Write Text)</option>
              <option value="list">List Prefix</option>
              <option value="delete">Delete Object</option>
              <option value="presign">Presigned Download URL</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Bucket (blank = credential)</Label>
            <Input
              value={params.s3Bucket ?? ''}
              onChange={(e) => setParam('s3Bucket', e.target.value)}
              className="h-8 font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Region</Label>
            <Input
              value={params.s3Region ?? 'eu-west-1'}
              onChange={(e) => setParam('s3Region', e.target.value)}
              className="h-8 font-mono text-xs"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <Label className="text-xs">Object Key / Prefix</Label>
            <Input
              value={params.s3Key ?? ''}
              onChange={(e) => setParam('s3Key', e.target.value)}
              placeholder="exports/latest.json"
              className="h-8 font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Save Output As</Label>
            <Input
              value={params.s3SaveAs ?? 's3Result'}
              onChange={(e) => setParam('s3SaveAs', e.target.value)}
              className="h-8 font-mono text-xs"
            />
          </div>
        </div>
        {params.s3Op === 'put' && (
          <div className="space-y-1">
            <Label className="text-xs">Object Content / Body</Label>
            <Textarea
              rows={4}
              value={params.s3Body ?? ''}
              onChange={(e) => setParam('s3Body', e.target.value)}
              placeholder="{{items}}"
              className="font-mono text-xs"
            />
          </div>
        )}
        {params.s3Op === 'presign' && (
          <div className="space-y-1">
            <Label className="text-xs">Link Expiry (seconds)</Label>
            <Input
              type="number"
              value={params.s3ExpiresSec ?? 3600}
              onChange={(e) => setParam('s3ExpiresSec', parseInt(e.target.value, 10) || 3600)}
              className="h-8 font-mono text-xs"
            />
          </div>
        )}
      </div>
    )
  }

  return null
}
