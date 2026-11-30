import type { AutomationEdge, AutomationSequence, AutomationStep } from './automation-types'
import { deriveLinearEdges } from './automation-types'

export type ValidationSeverity = 'error' | 'warning'

export interface ValidationIssue {
  id: string
  stepId: string
  stepName: string
  severity: ValidationSeverity
  message: string
}

/**
 * Inspect a sequence for configuration mistakes and graph anomalies so users
 * can spot issues before running.
 */
export function validateSequence(
  sequence: AutomationSequence | undefined,
  allSequences: AutomationSequence[],
): ValidationIssue[] {
  if (!sequence) return []
  const steps = sequence.steps
  if (steps.length === 0) return []

  const edges: AutomationEdge[] = sequence.edges ?? deriveLinearEdges(steps)
  const seqIds = new Set(allSequences.map((s) => s.id))
  const issues: ValidationIssue[] = []
  const push = (step: AutomationStep, severity: ValidationSeverity, message: string) => {
    issues.push({
      id: `${step.id}:${issues.length}`,
      stepId: step.id,
      stepName: step.name,
      severity,
      message,
    })
  }

  const outgoingByStep = new Map<string, AutomationEdge[]>()
  const incomingByStep = new Map<string, AutomationEdge[]>()
  for (const e of edges) {
    if (e.from === e.to) continue
    const out = outgoingByStep.get(e.from) ?? []
    out.push(e)
    outgoingByStep.set(e.from, out)
    const inc = incomingByStep.get(e.to) ?? []
    inc.push(e)
    incomingByStep.set(e.to, inc)
  }

  const activeSteps = steps.filter((s) => s.type !== 'COMMENT' && !s.params.disabled)

  for (const step of steps) {
    if (step.type === 'COMMENT' || step.params.disabled) continue
    const p = step.params

    switch (step.type) {
      case 'FIXED_TAG': {
        const hasTags = Boolean(p.upcList?.trim() || p.epcList?.trim() || p.upc?.trim() || p.epc?.trim())
        if (!hasTags) push(step, 'error', 'No UPC or EPC tags configured')
        break
      }
      case 'HANDHELD_TAG': {
        const hasTags = Boolean(p.upcList?.trim() || p.epcList?.trim())
        if (!hasTags) push(step, 'error', 'No UPC or EPC list configured')
        break
      }
      case 'OCR': {
        if (!p.message?.trim()) push(step, 'warning', 'OCR payload is empty')
        break
      }
      case 'CUSTOM_MESSAGE': {
        const mode = p.tcpMode ?? 'oneshot'
        if (mode === 'oneshot' || mode === 'client_send' || mode === 'server_send') {
          if (!p.message?.trim()) push(step, 'error', 'TCP message payload is empty')
        }
        if (mode === 'oneshot' || mode === 'client_connect' || mode === 'server_start') {
          const portStr = (p.port ?? '').trim()
          if (portStr && !portStr.includes('{{')) {
            const n = Number(portStr)
            if (!Number.isFinite(n) || n < 1 || n > 65535) {
              push(step, 'error', `Invalid TCP port: ${portStr}`)
            }
          }
        }
        break
      }
      case 'EDGE_BLOCK': {
        if (!p.edgeBlockName?.trim()) push(step, 'error', 'No Edge block selected')
        break
      }
      case 'EDGE_PROCESS': {
        if (!p.edgeProcessName?.trim()) push(step, 'error', 'No Edge process selected')
        break
      }
      case 'SET_VARIABLE': {
        if (!p.varName?.trim()) push(step, 'error', 'Variable name is missing')
        break
      }
      case 'DB_QUERY':
      case 'DB_EXEC': {
        if (!p.dbSql?.trim()) push(step, 'error', 'SQL query is empty')
        break
      }
      case 'HTTP_REQUEST': {
        if (!p.httpUrl?.trim()) push(step, 'error', 'HTTP request URL is empty')
        break
      }
      case 'RUN_SCRIPT': {
        if (p.scriptInline ? !p.scriptInlineText?.trim() : !p.scriptPath?.trim()) {
          push(step, 'error', p.scriptInline ? 'Inline script is empty' : 'Script path is missing')
        }
        break
      }
      case 'CODE': {
        if (!p.codeSource?.trim()) push(step, 'warning', 'JavaScript code block is empty')
        break
      }
      case 'CALL_SEQUENCE': {
        if (!p.callSequenceId) push(step, 'error', 'No target sequence selected')
        else if (!seqIds.has(p.callSequenceId)) push(step, 'error', 'Target sequence was deleted')
        break
      }
      case 'FOR_EACH': {
        if (!p.forEachSource?.trim()) push(step, 'error', 'List source is empty')
        if (!p.forEachSequenceId) push(step, 'error', 'No loop target sequence selected')
        else if (!seqIds.has(p.forEachSequenceId)) push(step, 'error', 'Loop target sequence was deleted')
        break
      }
      case 'LOOP_N': {
        if (!p.loopCount?.trim()) push(step, 'error', 'Loop count is empty')
        if (!p.loopSequenceId) push(step, 'error', 'No loop target sequence selected')
        else if (!seqIds.has(p.loopSequenceId)) push(step, 'error', 'Loop target sequence was deleted')
        break
      }
      case 'CONDITION': {
        const outs = outgoingByStep.get(step.id) ?? []
        const hasTrue = outs.some((e) => e.sourceHandle === 'true')
        const hasFalse = outs.some((e) => e.sourceHandle === 'false')
        if (!hasTrue && !hasFalse) {
          push(step, 'warning', 'Condition has neither TRUE nor FALSE branch wired')
        }
        break
      }
      case 'SWITCH': {
        const outs = outgoingByStep.get(step.id) ?? []
        if (outs.length === 0) push(step, 'warning', 'Switch has no outgoing branches wired')
        break
      }
      case 'FILE_READ':
      case 'FILE_WRITE':
      case 'FILE_LIST': {
        if (!p.filePath?.trim()) push(step, 'error', 'File or folder path is empty')
        break
      }
      case 'SSH_EXEC': {
        if (!p.sshHost?.trim()) push(step, 'error', 'SSH host is missing')
        if (!p.sshUser?.trim()) push(step, 'error', 'SSH username is missing')
        if (!p.sshCommand?.trim()) push(step, 'error', 'SSH command is empty')
        break
      }
      case 'PING_PORT': {
        const mode = p.probeMode ?? 'tcp'
        if (mode === 'http') {
          if (!p.probeUrl?.trim()) push(step, 'error', 'Probe URL is empty')
        } else {
          if (!p.probeHost?.trim()) push(step, 'error', 'Probe host is missing')
          if (mode === 'tcp' && p.probePort && !p.probePort.includes('{{')) {
            const portNum = Number(p.probePort)
            if (!Number.isFinite(portNum) || portNum < 1 || portNum > 65535) {
              push(step, 'error', `Invalid TCP port: ${p.probePort}`)
            }
          }
        }
        break
      }
      case 'WEBSOCKET': {
        const url = (p.wsUrl ?? '').trim()
        if (!url) push(step, 'error', 'WebSocket URL is empty')
        else if (!url.includes('{{') && !/^wss?:\/\//i.test(url)) {
          push(step, 'error', 'WebSocket URL must start with ws:// or wss://')
        }
        break
      }
      case 'WEBHOOK_SEND': {
        if (!p.webhookUrl?.trim()) push(step, 'error', 'Webhook URL is missing')
        if (!p.webhookMessage?.trim()) push(step, 'warning', 'Webhook message is empty')
        break
      }
      case 'CSV_JSON': {
        if (!p.csvJsonInput?.trim()) push(step, 'error', 'CSV/JSON input is empty')
        if (!p.csvJsonSaveAs?.trim()) push(step, 'error', 'Save-as variable name is missing')
        break
      }
      case 'CRYPTO_HASH': {
        if (!p.cryptoSaveAs?.trim()) push(step, 'error', 'Save-as variable name is missing')
        if (p.cryptoOp !== 'randomToken' && !p.cryptoInput?.trim()) {
          push(step, 'warning', 'Hash/JWT input is empty')
        }
        break
      }
      case 'DATETIME': {
        if (!p.dtSaveAs?.trim()) push(step, 'error', 'Save-as variable name is missing')
        break
      }
      case 'CLIPBOARD': {
        if (p.clipboardMode === 'read' && !p.clipboardSaveAs?.trim()) {
          push(step, 'error', 'Save-as variable name is missing')
        } else if ((p.clipboardMode ?? 'write') === 'write' && !p.clipboardText?.trim()) {
          push(step, 'warning', 'Clipboard text is empty')
        }
        break
      }
      case 'OPEN_APP': {
        if (!p.openTarget?.trim()) push(step, 'error', 'Target URL or file path is missing')
        break
      }
      case 'PROMPT_INPUT': {
        if (!p.promptMessage?.trim()) push(step, 'warning', 'Prompt message is empty')
        if (!p.promptSaveAs?.trim()) push(step, 'error', 'Save-as variable name is missing')
        break
      }
      case 'PARALLEL_BRANCH': {
        const outs = outgoingByStep.get(step.id) ?? []
        const branchCount = outs.filter((e) => (e.sourceHandle ?? '').startsWith('branch-')).length
        if (branchCount === 0) {
          push(step, 'warning', 'Parallel fork has no branch edges wired')
        }
        break
      }
      case 'KV_STORE': {
        const op = p.kvOp ?? 'get'
        if (op !== 'listKeys' && op !== 'clearNamespace' && !p.kvKey?.trim()) {
          push(step, 'error', 'KV key is missing')
        }
        break
      }
      case 'RATE_LIMIT': {
        if (!p.rlKey?.trim()) push(step, 'error', 'Rate limit key is missing')
        break
      }
      case 'WAIT_EVENT': {
        if (p.waitEventMode === 'file' && !p.waitFileDir?.trim()) {
          push(step, 'error', 'Wait for Event folder path is missing')
        }
        break
      }
      case 'SPEAK': {
        if (!p.speakText?.trim()) push(step, 'error', 'Speech text is empty')
        break
      }
      case 'COMPARE': {
        if (!p.compareSaveAs?.trim()) push(step, 'error', 'Save-as variable name is missing')
        break
      }
      case 'AI_PROMPT': {
        if (!p.aiPrompt?.trim()) push(step, 'error', 'AI prompt text is empty')
        if ((p.aiProvider ?? 'gemini') !== 'ollama' && !p.aiApiKey?.trim()) {
          push(step, 'warning', 'AI API key is empty')
        }
        break
      }
      case 'REPORT': {
        if ((p.reportFormat ?? 'html') === 'html' && !p.reportOutputPath?.trim()) {
          push(step, 'error', 'HTML output path is missing')
        }
        break
      }
      case 'SYSTEM_INFO': {
        if (!p.sysInfoSaveAs?.trim()) push(step, 'error', 'Save-as variable prefix is missing')
        break
      }
      case 'GIT': {
        if (!p.gitRepoPath?.trim()) push(step, 'error', 'Git repository path is missing')
        if (p.gitOp === 'commit' && !p.gitMessage?.trim()) push(step, 'error', 'Git commit message is missing')
        if (p.gitOp === 'checkout' && !p.gitBranch?.trim()) push(step, 'error', 'Git target branch is missing')
        break
      }
      case 'DOCKER': {
        const op = p.dockerOp ?? 'ps'
        if ((op === 'logs' || op === 'start' || op === 'stop' || op === 'restart' || op === 'exec') && !p.dockerContainer?.trim()) {
          push(step, 'error', 'Docker container name or ID is missing')
        }
        if (op === 'exec' && !p.dockerCommand?.trim()) push(step, 'error', 'Docker exec command is missing')
        break
      }
      case 'SCREENSHOT': {
        if (!p.screenshotSaveAs?.trim()) push(step, 'warning', 'Save-as variable name is empty')
        break
      }
      case 'BROWSER': {
        if (!p.browserUrl?.trim() && !p.browserScript?.trim()) {
          push(step, 'error', 'Browser URL or script is empty')
        }
        break
      }
      case 'SPREADSHEET': {
        if ((p.sheetBackend ?? 'excel') === 'gsheets') {
          if (!p.gsheetsId?.trim()) push(step, 'error', 'Google Spreadsheet ID is missing')
          if (!p.gsheetsRange?.trim()) push(step, 'error', 'Google Sheets range is missing')
        } else if (!p.sheetPath?.trim()) {
          push(step, 'error', 'Excel file path is missing')
        }
        break
      }
      case 'ARCHIVE': {
        if (!p.archiveSourcePath?.trim()) push(step, 'error', 'Archive source path is missing')
        if ((p.archiveOp ?? 'zip') === 'unzip' && !p.archiveDestPath?.trim()) {
          push(step, 'error', 'Unzip destination directory is missing')
        }
        break
      }
      case 'EMAIL': {
        if (!p.emailHost?.trim()) push(step, 'error', 'SMTP/IMAP host is missing')
        if ((p.emailMode ?? 'smtp_send') === 'smtp_send' && !p.emailTo?.trim()) {
          push(step, 'error', 'Recipient (To) is missing')
        }
        break
      }
      case 'MQTT': {
        if (!p.mqttUrl?.trim()) push(step, 'error', 'MQTT broker URL is missing')
        if (!p.mqttTopic?.trim()) push(step, 'error', 'MQTT topic is missing')
        break
      }
      case 'REDIS': {
        if (!p.redisUrl?.trim()) push(step, 'error', 'Redis URL is missing')
        if ((p.redisOp ?? 'get') !== 'custom' && !p.redisKey?.trim()) {
          push(step, 'error', 'Redis key is missing')
        }
        break
      }
      case 'KAFKA': {
        if (!p.kafkaBrokers?.trim()) push(step, 'error', 'Kafka brokers are missing')
        if (!p.kafkaTopic?.trim()) push(step, 'error', 'Kafka topic is missing')
        break
      }
      default:
        break
    }

    // Warn on completely isolated nodes when the sequence has multiple runnable nodes
    if (activeSteps.length > 1) {
      const hasIn = (incomingByStep.get(step.id)?.length ?? 0) > 0
      const hasOut = (outgoingByStep.get(step.id)?.length ?? 0) > 0
      if (!hasIn && !hasOut) {
        push(step, 'warning', 'Node is disconnected (no links in or out)')
      }
    }
  }

  return issues
}
