import {
  ALL_ACTION_TYPES,
  DEFAULT_STEP_NAMES,
  defaultParamsForType,
  type ActionType,
  type AutomationEdge,
  type AutomationSequence,
  type AutomationStep,
} from './automation-types'
import { computeAutoLayout } from './automation-layout'

function makeStep(
  id: string,
  type: ActionType,
  name?: string,
  extraParams?: Partial<AutomationStep['params']>,
): AutomationStep {
  return {
    id,
    type,
    name: name || DEFAULT_STEP_NAMES[type],
    params: { ...defaultParamsForType(type), ...(extraParams ?? {}) },
  }
}

/**
 * Deterministic offline Natural-Language -> Workflow Graph builder.
 * Parses an English prompt (e.g. "Every 5 minutes query mysql orders, filter active, sort by total, upload to S3 and notify slack")
 * into a properly wired, Dagre auto-laid-out AutomationSequence.
 */
export function buildWorkflowFromPromptOffline(prompt: string): AutomationSequence {
  const lower = prompt.toLowerCase()
  const prefix = `ai-${Date.now().toString(36)}`
  const steps: AutomationStep[] = []
  const edges: AutomationEdge[] = []

  const pushNode = (type: ActionType, name: string, extra?: Partial<AutomationStep['params']>) => {
    const id = `${prefix}-${steps.length + 1}`
    const step = makeStep(id, type, name, extra)
    if (steps.length > 0) {
      const prev = steps[steps.length - 1]!
      edges.push({
        id: `${prefix}-e${edges.length + 1}`,
        from: prev.id,
        to: id,
        sourceHandle: prev.type === 'CONDITION' ? 'true' : 'out',
      })
    }
    steps.push(step)
    return step
  }

  // 1. Trigger node detection
  if (/\b(every|cron|daily|hourly|nightly|schedule|midnight|weekly)\b/.test(lower)) {
    const expr = lower.includes('hour')
      ? '0 * * * *'
      : lower.includes('daily') || lower.includes('midnight') || lower.includes('nightly')
        ? '0 0 * * *'
        : lower.includes('minute')
          ? '*/5 * * * *'
          : '*/15 * * * *'
    pushNode('TRIGGER_CRON', 'Schedule Trigger', { triggerCronExpr: expr })
  } else if (/\b(webhook|incoming http|endpoint|hook)\b/.test(lower)) {
    pushNode('TRIGGER_WEBHOOK', 'Webhook Trigger', { triggerWebhookPath: '/hook/ai-flow', triggerWebhookPort: 8989 })
  } else if (/\b(watch|file added|new file|folder change)\b/.test(lower)) {
    pushNode('TRIGGER_FILE_WATCH', 'File Watch Trigger', { triggerWatchPath: '/incoming', triggerWatchPattern: '*' })
  } else {
    pushNode('TRIGGER_MANUAL', 'Manual Trigger', { triggerSamplePayload: '{"source":"manual"}' })
  }

  // 2. Source / Fetch nodes
  if (/\b(sql|mysql|postgres|database|db|query|select)\b/.test(lower)) {
    const tableMatch = prompt.match(/\bfrom\s+([a-zA-Z0-9_]+)/i)
    const tbl = tableMatch?.[1] || 'records'
    pushNode('DB_QUERY', `Query ${tbl}`, {
      dbSql: `SELECT * FROM ${tbl} LIMIT 100`,
      dbSaveAs: 'items',
    })
  }
  if (/\b(http|api|rest|fetch|get|post|endpoint)\b/.test(lower) && !/\b(webhook)\b/.test(lower)) {
    const urlMatch = prompt.match(/https?:\/\/[^\s,]+/i)
    pushNode('HTTP_REQUEST', 'Call API', {
      httpMethod: /\bpost\b/i.test(lower) ? 'POST' : 'GET',
      httpUrl: urlMatch?.[0] || 'https://api.example.com/items',
      httpSaveBodyAs: 'items',
    })
  }
  if (/\b(sftp|ssh file|remote file)\b/.test(lower)) {
    pushNode('SFTP_TRANSFER', 'SFTP Transfer', {
      sftpOp: /\bupload\b/.test(lower) ? 'upload' : 'download',
      sftpRemotePath: '/data/export.csv',
      sftpSaveAs: 'sftpResult',
    })
  }
  if (/\b(s3|bucket|minio|r2)\b/.test(lower)) {
    pushNode('S3_OBJECT', 'S3 Object', {
      s3Op: /\b(upload|put|write|save)\b/.test(lower) ? 'put' : /\bpresign|share\b/.test(lower) ? 'presign' : 'get',
      s3Key: 'exports/latest.json',
      s3SaveAs: 's3Result',
    })
  }
  if (/\b(ssh|server command|linux|restart service|bash)\b/.test(lower) && !/\bsftp\b/.test(lower)) {
    pushNode('SSH_EXEC', 'Run SSH Command', { sshCommand: 'uptime && df -h', sshSaveStdoutAs: 'sshOut' })
  }
  if (/\b(docker|container)\b/.test(lower)) {
    pushNode('DOCKER', 'Docker Check', { dockerOp: 'ps', dockerSaveAs: 'containers' })
  }
  if (/\b(git|repo|pull|commit)\b/.test(lower)) {
    pushNode('GIT', 'Git Status', { gitOp: /\bpull\b/.test(lower) ? 'pull' : 'status', gitSaveAs: 'gitOut' })
  }

  // 3. Data-shaping pipeline nodes
  if (/\b(csv)\b/.test(lower)) {
    pushNode('CSV_JSON', 'Convert CSV/JSON', {
      csvJsonOp: /\bto csv\b|\bexport csv\b/.test(lower) ? 'jsonToCsv' : 'csvToJson',
      csvJsonInput: '{{items}}',
      csvJsonSaveAs: 'items',
    })
  }
  if (/\b(split|flatten|extract array)\b/.test(lower)) {
    pushNode('DATA_SPLIT', 'Split Items', { dataInput: '{{items}}', dataSaveAs: 'items' })
  }
  if (/\b(dedup\w*|unique|distinct|remove duplicate)/i.test(lower)) {
    pushNode('DATA_DEDUPLICATE', 'Remove Duplicates', { dataInput: '{{items}}', dataField: 'id', dataSaveAs: 'items' })
  }
  if (/\b(filter|where|only active|matching)\b/.test(lower)) {
    pushNode('DATA_FILTER', 'Filter Items', {
      dataInput: '{{items}}',
      dataField: 'status',
      dataOperator: 'eq',
      dataValue: 'active',
      dataSaveAs: 'items',
    })
  }
  if (/\b(sort|order by)\b/.test(lower)) {
    pushNode('DATA_SORT', 'Sort Items', {
      dataInput: '{{items}}',
      dataField: 'created_at',
      dataSortDir: /\bdesc\b|\bhighest\b|\blatest\b/.test(lower) ? 'desc' : 'asc',
      dataSaveAs: 'items',
    })
  }
  if (/\b(sum|total|average|avg|count|aggregate|group)\b/.test(lower)) {
    pushNode('DATA_AGGREGATE', 'Aggregate Data', {
      dataInput: '{{items}}',
      dataField: 'amount',
      dataAggOp: /\bcount\b/.test(lower) ? 'count' : /\bavg|average\b/.test(lower) ? 'avg' : 'sum',
      dataSaveAs: 'summary',
    })
  }
  if (/\b(ai|llm|summarize|gpt|gemini|claude|analyze)\b/.test(lower)) {
    pushNode('AI_PROMPT', 'AI Analysis', {
      aiPrompt: 'Analyze the following data and summarize key findings:\n{{items}}',
      aiSaveAs: 'aiSummary',
    })
  }
  if (/\b(if|condition|branch|greater than|threshold)\b/.test(lower)) {
    pushNode('CONDITION', 'Check Condition', {
      condLeft: '{{items}}',
      condOp: 'isNotEmpty',
      condRight: '',
    })
  }

  // 4. Destination / Notification nodes
  if (/\b(excel|xlsx|spreadsheet)\b/.test(lower)) {
    pushNode('SPREADSHEET', 'Write Excel', {
      sheetBackend: 'excel',
      excelOp: 'write',
      sheetPath: 'output.xlsx',
      sheetDataJson: '{{items}}',
    })
  }
  if (/\b(report|pdf|html)\b/.test(lower)) {
    pushNode('REPORT', 'Generate Report', {
      reportTitle: 'Automated Report',
      reportSections: '{{summary}}\n{{aiSummary}}\n{{items}}',
      reportFormat: /\bpdf\b/.test(lower) ? 'pdf' : 'html',
    })
  }
  if (/\b(email|mail|smtp)\b/.test(lower)) {
    pushNode('EMAIL', 'Send Email', {
      emailMode: 'smtp_send',
      emailSubject: 'Automation Result',
      emailBody: 'Completed:\n{{summary}}\n{{items}}',
    })
  }
  if (/\b(slack|discord|teams|alert|webhook send)\b/.test(lower)) {
    const preset = lower.includes('discord') ? 'discord' : lower.includes('teams') ? 'teams' : 'slack'
    pushNode('WEBHOOK_SEND', `Notify ${preset[0]!.toUpperCase() + preset.slice(1)}`, {
      webhookPreset: preset,
      webhookMessage: 'Workflow finished: {{summary}}',
    })
  }
  if (steps.length === 1 || /\b(notify|toast|log)\b/.test(lower)) {
    pushNode('NOTIFY', 'Notify Completion', {
      notifyTitle: 'Workflow Complete',
      notifyMessage: 'Finished processing workflow',
      notifyLevel: 'success',
    })
  }

  // Compute crisp Dagre layout
  const posMap = computeAutoLayout(steps, edges, 'LR')
  for (const s of steps) {
    const p = posMap.get(s.id)
    if (p) s.position = p
  }

  const title = prompt.trim().slice(0, 42) + (prompt.trim().length > 42 ? '…' : '')
  return {
    id: `seq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: title || 'AI Generated Workflow',
    order: 0,
    folder: 'AI Generated',
    tags: ['ai-built'],
    steps,
    edges,
    frames: [],
  }
}

/**
 * Parses an LLM JSON response into a validated, auto-laid-out AutomationSequence.
 * Returns null if JSON cannot be extracted or contains no valid nodes.
 */
export function parseAiWorkflowJson(rawText: string, fallbackPrompt: string): AutomationSequence | null {
  const match = rawText.match(/\{[\s\S]*\}/)
  if (!match) return null
  try {
    const parsed = JSON.parse(match[0]) as {
      name?: string
      steps?: Array<{ id?: string; type?: string; name?: string; params?: Record<string, unknown> }>
      edges?: Array<{ from: string; to: string; sourceHandle?: string }>
    }
    if (!Array.isArray(parsed.steps) || parsed.steps.length === 0) return null
    const validTypes = new Set<string>(ALL_ACTION_TYPES)
    const idMap = new Map<string, string>()
    const prefix = `ai-${Date.now().toString(36)}`
    const steps: AutomationStep[] = []
    parsed.steps.forEach((raw, idx) => {
      if (!raw.type || !validTypes.has(raw.type)) return
      const newId = `${prefix}-${idx + 1}`
      if (raw.id) idMap.set(raw.id, newId)
      const t = raw.type as ActionType
      steps.push({
        id: newId,
        type: t,
        name: raw.name?.trim() || DEFAULT_STEP_NAMES[t],
        params: {
          ...defaultParamsForType(t),
          ...((raw.params ?? {}) as Partial<AutomationStep['params']>),
        },
      })
    })
    if (steps.length === 0) return null

    const edges: AutomationEdge[] = []
    if (Array.isArray(parsed.edges) && parsed.edges.length > 0) {
      parsed.edges.forEach((e, idx) => {
        const from = idMap.get(e.from)
        const to = idMap.get(e.to)
        if (from && to && from !== to) {
          edges.push({ id: `${prefix}-e${idx + 1}`, from, to, sourceHandle: e.sourceHandle || 'out' })
        }
      })
    } else {
      for (let i = 0; i < steps.length - 1; i++) {
        edges.push({ id: `${prefix}-e${i + 1}`, from: steps[i]!.id, to: steps[i + 1]!.id, sourceHandle: 'out' })
      }
    }

    const posMap = computeAutoLayout(steps, edges, 'LR')
    for (const s of steps) {
      const p = posMap.get(s.id)
      if (p) s.position = p
    }

    return {
      id: `seq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: parsed.name?.trim() || fallbackPrompt.slice(0, 42) || 'AI Workflow',
      order: 0,
      folder: 'AI Generated',
      tags: ['ai-built'],
      steps,
      edges,
      frames: [],
    }
  } catch {
    return null
  }
}
