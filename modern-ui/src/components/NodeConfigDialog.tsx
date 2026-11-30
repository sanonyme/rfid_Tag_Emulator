import { useState, useEffect, useRef, useCallback, memo, useMemo } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogTrigger,
} from './ui/dialog'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Label } from './ui/label'
import { Textarea } from './ui/textarea'
import { Slider } from './ui/slider'
import { ScrollArea } from './ui/scroll-area'
import { toast } from 'sonner'
import { Clock, ScanLine, Radio, Smartphone, Terminal, ChevronsUpDown, Check, RefreshCw, Box, Workflow, Variable, Database, FileCode2, GitBranch, FileText, Globe, Server, Network, Code2, ShieldCheck, Timer, Repeat, Ban, Sparkles, StickyNote, Wand2, Bell, Repeat2, Split, Shuffle, Plus, Trash2, Settings2, FolderOpen, Save, ListOrdered, Activity, Wifi, Send, Table, Lock, Calendar, Clipboard, ExternalLink, MessageSquare, Share2, Pin, PinOff, Bot, KeyRound, Hourglass, Volume2, GitCompare, Pause, Cpu, Container, Camera, FileSpreadsheet, Archive, Mail, Layers, Zap, Webhook, FolderSearch, Scissors, Filter, ArrowUpDown, Sigma, Fingerprint, GitMerge, HardDriveUpload, Cloud, Play, Copy } from 'lucide-react'
import { EdgeBlockNodeConfig, EdgeProcessNodeConfig } from './EdgeAutomationNodeConfig'
import { PowerNodeConfigFields } from './automation/PowerNodeConfigFields'
import { CustomCodeConfigFields } from './automation/CustomCodeConfigFields'
import { CredentialPickerBanner, NewNodesConfigFields } from './automation/NewNodesConfigFields'
import { JsonTree } from './automation/JsonTree'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select'
import { Switch } from './ui/switch'
import { UpcSerialModeToggle } from './UpcSerialModeToggle'
import { StandardVariablesReference, VariablePresetPicker } from './VariablePresetPicker'
import { VariableAutocompleteInput } from './automation/VariableAutocompleteInput'
import type { AutomationStep, ActionType, ConditionOp, LogLevel, HttpMethod, HttpAuthType, ScriptLang, VarType, AutomationSequence, GenerateKind, StopScope, TransformOp, NotifyLevel, SwitchCase, RandomBranch, NodeOnError, TcpNodeMode, TcpLineEnding, FrameColor } from '@/lib/automation-types'
import { CONDITION_OPS, VAR_TYPES, GENERATE_KINDS, TRANSFORM_OPS, NOTIFY_LEVELS, NODE_ON_ERROR_OPTIONS, TCP_NODE_MODES, HTTP_AUTH_TYPES, SCRIPT_LANG_OPTIONS, nodeSupportsErrorPolicy, resolveNodePolicy } from '@/lib/automation-types'
import { InterTagDelayInput } from '@/components/InterTagDelayInput'
import { AleApiClient, type LogicalDevice } from '@/lib/ale-api'
import { Skeleton } from './ui/skeleton'

import { VENDOR_DRIVERS } from '@/lib/vendor-drivers'

interface NodeConfigDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  step: AutomationStep | null
  onSave: (id: string, updates: Partial<AutomationStep>) => void
  onSaveParams: (id: string, updates: Partial<AutomationStep['params']>) => void
  host: string
  alePort: string
  customPort: string
  /** Fixed tab inter-tag delay — used when step tagDelay is empty */
  fixedTabDelay?: string
  /** Handheld tab inter-tag delay — used when handheld step tagDelay is empty */
  handheldTabDelay?: string
  /** All sequences (for the Call Sequence node's target picker) */
  sequences?: AutomationSequence[]
  /** Id of the sequence the current node belongs to (excluded from Call targets) */
  currentSequenceId?: string | null
  /** Env var & secret keys (e.g. env.FOO, secret.BAR) for {{ autocomplete */
  vaultVarNames?: string[]
  /** n8n 3-Pane Editor props */
  upstreamIo?: Record<string, string>
  currentNodeIo?: {
    input?: Record<string, string>
    output?: Record<string, string>
    error?: string
    durationMs?: number
  }
  runtimeVars?: Record<string, string>
  onTestStep?: (stepId: string) => void
}

const STEP_TYPE_STYLES: Record<ActionType, { border: string; bg: string; icon: string }> = {
  DELAY: { border: 'border-amber-400/40', bg: 'bg-amber-400/10', icon: 'text-amber-400' },
  OCR: { border: 'border-pink-400/40', bg: 'bg-pink-400/10', icon: 'text-pink-400' },
  FIXED_TAG: { border: 'border-blue-400/40', bg: 'bg-blue-400/10', icon: 'text-blue-400' },
  HANDHELD_TAG: { border: 'border-emerald-400/40', bg: 'bg-emerald-400/10', icon: 'text-emerald-400' },
  CUSTOM_MESSAGE: { border: 'border-violet-400/40', bg: 'bg-violet-400/10', icon: 'text-violet-400' },
  EDGE_BLOCK: { border: 'border-cyan-400/40', bg: 'bg-cyan-400/10', icon: 'text-cyan-400' },
  EDGE_PROCESS: { border: 'border-teal-400/40', bg: 'bg-teal-400/10', icon: 'text-teal-400' },
  SET_VARIABLE: { border: 'border-orange-400/40', bg: 'bg-orange-400/10', icon: 'text-orange-400' },
  DB_QUERY: { border: 'border-indigo-400/40', bg: 'bg-indigo-400/10', icon: 'text-indigo-400' },
  DB_EXEC: { border: 'border-indigo-400/40', bg: 'bg-indigo-400/10', icon: 'text-indigo-400' },
  RUN_SCRIPT: { border: 'border-lime-400/40', bg: 'bg-lime-400/10', icon: 'text-lime-400' },
  HTTP_REQUEST: { border: 'border-rose-400/40', bg: 'bg-rose-400/10', icon: 'text-rose-400' },
  CALL_SEQUENCE: { border: 'border-purple-400/40', bg: 'bg-purple-400/10', icon: 'text-purple-400' },
  CODE: { border: 'border-yellow-400/40', bg: 'bg-yellow-400/10', icon: 'text-yellow-400' },
  CONDITION: { border: 'border-fuchsia-400/40', bg: 'bg-fuchsia-400/10', icon: 'text-fuchsia-400' },
  ASSERT: { border: 'border-red-400/40', bg: 'bg-red-400/10', icon: 'text-red-400' },
  WAIT_UNTIL: { border: 'border-cyan-400/40', bg: 'bg-cyan-400/10', icon: 'text-cyan-400' },
  FOR_EACH: { border: 'border-purple-400/40', bg: 'bg-purple-400/10', icon: 'text-purple-400' },
  STOP: { border: 'border-stone-400/40', bg: 'bg-stone-400/10', icon: 'text-stone-400' },
  GENERATE: { border: 'border-amber-400/40', bg: 'bg-amber-400/10', icon: 'text-amber-400' },
  COMMENT: { border: 'border-border/60', bg: 'bg-muted/20', icon: 'text-muted-foreground' },
  LOG: { border: 'border-sky-400/40', bg: 'bg-sky-400/10', icon: 'text-sky-400' },
  TRANSFORM: { border: 'border-teal-400/40', bg: 'bg-teal-400/10', icon: 'text-teal-400' },
  NOTIFY: { border: 'border-sky-400/40', bg: 'bg-sky-400/10', icon: 'text-sky-400' },
  LOOP_N: { border: 'border-purple-400/40', bg: 'bg-purple-400/10', icon: 'text-purple-400' },
  SWITCH: { border: 'border-blue-400/40', bg: 'bg-blue-400/10', icon: 'text-blue-400' },
  RANDOM: { border: 'border-purple-400/40', bg: 'bg-purple-400/10', icon: 'text-purple-400' },
  FILE_READ: { border: 'border-emerald-400/40', bg: 'bg-emerald-400/10', icon: 'text-emerald-400' },
  FILE_WRITE: { border: 'border-blue-400/40', bg: 'bg-blue-400/10', icon: 'text-blue-400' },
  FILE_LIST: { border: 'border-cyan-400/40', bg: 'bg-cyan-400/10', icon: 'text-cyan-400' },
  SSH_EXEC: { border: 'border-emerald-400/40', bg: 'bg-emerald-400/10', icon: 'text-emerald-400' },
  PING_PORT: { border: 'border-cyan-400/40', bg: 'bg-cyan-400/10', icon: 'text-cyan-400' },
  WEBSOCKET: { border: 'border-violet-400/40', bg: 'bg-violet-400/10', icon: 'text-violet-400' },
  WEBHOOK_SEND: { border: 'border-pink-400/40', bg: 'bg-pink-400/10', icon: 'text-pink-400' },
  CSV_JSON: { border: 'border-teal-400/40', bg: 'bg-teal-400/10', icon: 'text-teal-400' },
  CRYPTO_HASH: { border: 'border-amber-400/40', bg: 'bg-amber-400/10', icon: 'text-amber-400' },
  DATETIME: { border: 'border-sky-400/40', bg: 'bg-sky-400/10', icon: 'text-sky-400' },
  CLIPBOARD: { border: 'border-slate-400/40', bg: 'bg-slate-400/10', icon: 'text-slate-400' },
  OPEN_APP: { border: 'border-blue-400/40', bg: 'bg-blue-400/10', icon: 'text-blue-400' },
  PROMPT_INPUT: { border: 'border-amber-400/40', bg: 'bg-amber-400/10', icon: 'text-amber-400' },
  PARALLEL_BRANCH: { border: 'border-cyan-400/40', bg: 'bg-cyan-400/10', icon: 'text-cyan-400' },
  KV_STORE: { border: 'border-amber-400/40', bg: 'bg-amber-400/10', icon: 'text-amber-400' },
  RATE_LIMIT: { border: 'border-orange-400/40', bg: 'bg-orange-400/10', icon: 'text-orange-400' },
  WAIT_EVENT: { border: 'border-yellow-400/40', bg: 'bg-yellow-400/10', icon: 'text-yellow-400' },
  SPEAK: { border: 'border-sky-400/40', bg: 'bg-sky-400/10', icon: 'text-sky-400' },
  COMPARE: { border: 'border-teal-400/40', bg: 'bg-teal-400/10', icon: 'text-teal-400' },
  AI_PROMPT: { border: 'border-violet-400/40', bg: 'bg-violet-400/10', icon: 'text-violet-400' },
  REPORT: { border: 'border-indigo-400/40', bg: 'bg-indigo-400/10', icon: 'text-indigo-400' },
  SYSTEM_INFO: { border: 'border-cyan-400/40', bg: 'bg-cyan-400/10', icon: 'text-cyan-400' },
  GIT: { border: 'border-orange-400/40', bg: 'bg-orange-400/10', icon: 'text-orange-400' },
  DOCKER: { border: 'border-sky-400/40', bg: 'bg-sky-400/10', icon: 'text-sky-400' },
  SCREENSHOT: { border: 'border-rose-400/40', bg: 'bg-rose-400/10', icon: 'text-rose-400' },
  BROWSER: { border: 'border-blue-400/40', bg: 'bg-blue-400/10', icon: 'text-blue-400' },
  SPREADSHEET: { border: 'border-emerald-400/40', bg: 'bg-emerald-400/10', icon: 'text-emerald-400' },
  ARCHIVE: { border: 'border-amber-400/40', bg: 'bg-amber-400/10', icon: 'text-amber-400' },
  EMAIL: { border: 'border-rose-400/40', bg: 'bg-rose-400/10', icon: 'text-rose-400' },
  MQTT: { border: 'border-purple-400/40', bg: 'bg-purple-400/10', icon: 'text-purple-400' },
  REDIS: { border: 'border-red-400/40', bg: 'bg-red-400/10', icon: 'text-red-400' },
  KAFKA: { border: 'border-slate-400/40', bg: 'bg-slate-400/10', icon: 'text-slate-400' },
  TRIGGER_MANUAL: { border: 'border-amber-400/50', bg: 'bg-amber-400/15', icon: 'text-amber-500' },
  TRIGGER_CRON: { border: 'border-emerald-400/50', bg: 'bg-emerald-400/15', icon: 'text-emerald-500' },
  TRIGGER_WEBHOOK: { border: 'border-violet-400/50', bg: 'bg-violet-400/15', icon: 'text-violet-500' },
  TRIGGER_FILE_WATCH: { border: 'border-sky-400/50', bg: 'bg-sky-400/15', icon: 'text-sky-500' },
  DATA_SPLIT: { border: 'border-teal-400/40', bg: 'bg-teal-400/10', icon: 'text-teal-500' },
  DATA_FILTER: { border: 'border-cyan-400/40', bg: 'bg-cyan-400/10', icon: 'text-cyan-500' },
  DATA_SORT: { border: 'border-sky-400/40', bg: 'bg-sky-400/10', icon: 'text-sky-500' },
  DATA_AGGREGATE: { border: 'border-indigo-400/40', bg: 'bg-indigo-400/10', icon: 'text-indigo-500' },
  DATA_DEDUPLICATE: { border: 'border-amber-400/40', bg: 'bg-amber-400/10', icon: 'text-amber-500' },
  DATA_MERGE: { border: 'border-fuchsia-400/40', bg: 'bg-fuchsia-400/10', icon: 'text-fuchsia-500' },
  SFTP_TRANSFER: { border: 'border-emerald-400/40', bg: 'bg-emerald-400/10', icon: 'text-emerald-500' },
  S3_OBJECT: { border: 'border-orange-400/40', bg: 'bg-orange-400/10', icon: 'text-orange-500' },
}

export const NodeConfigDialog = memo(function NodeConfigDialog({ open, onOpenChange, step: savedStep, onSave, onSaveParams, host, alePort, customPort, fixedTabDelay, handheldTabDelay, sequences, currentSequenceId, vaultVarNames, upstreamIo, currentNodeIo, runtimeVars, onTestStep }: NodeConfigDialogProps) {
  const [threePane, setThreePane] = useState(true)
  const [logicalDevices, setLogicalDevices] = useState<LogicalDevice[]>([])
  const [isLoadingDevices, setIsLoadingDevices] = useState(false)
  // Settings section stays open once the user expands it (or when the node
  // already has a non-default policy, so it's obvious at a glance).
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [apiClient] = useState(() => new AleApiClient())

  const [draftName, setDraftName] = useState(savedStep?.name ?? '')
  const [draftParams, setDraftParams] = useState<AutomationStep['params']>(savedStep?.params ?? {})
  const draftNameRef = useRef(draftName)
  const draftParamsRef = useRef(draftParams)
  const savedStepRef = useRef(savedStep)
  savedStepRef.current = savedStep
  const onSaveRef = useRef(onSave)
  const onSaveParamsRef = useRef(onSaveParams)
  onSaveRef.current = onSave
  onSaveParamsRef.current = onSaveParams
  const [draftSessionOpen, setDraftSessionOpen] = useState(false)
  const [draftSessionStepId, setDraftSessionStepId] = useState<string | undefined>(savedStep?.id)
  const pendingPersistRef = useRef<{ id: string; name: string; params: AutomationStep['params'] } | null>(null)

  const persistDraftTo = useCallback((id: string, name: string, params: AutomationStep['params']) => {
    const current = savedStepRef.current
    const nameChanged = !current || current.id !== id || name !== current.name
    if (nameChanged) onSaveRef.current(id, { name })
    onSaveParamsRef.current(id, params)
  }, [])

  const flushDraft = useCallback(() => {
    const current = savedStepRef.current
    if (!current) return
    persistDraftTo(current.id, draftNameRef.current, draftParamsRef.current)
  }, [persistDraftTo])

  // Reset local drafts from the saved step when the dialog opens (or the node
  // changes). React applies this setState before paint, so children mount with
  // the persisted values instead of a stale draft.
  if (open && savedStep && (!draftSessionOpen || draftSessionStepId !== savedStep.id)) {
    if (draftSessionOpen && draftSessionStepId && draftSessionStepId !== savedStep.id) {
      pendingPersistRef.current = {
        id: draftSessionStepId,
        name: draftNameRef.current,
        params: { ...draftParamsRef.current },
      }
    }
    setDraftSessionOpen(true)
    setDraftSessionStepId(savedStep.id)
    setDraftName(savedStep.name)
    setDraftParams(savedStep.params)
    setSettingsOpen(
      savedStep.params.retryOnFail === true
        || savedStep.params.breakpoint === true
        || Boolean(savedStep.params.pinnedOutput && Object.keys(savedStep.params.pinnedOutput).length > 0)
        || (!!savedStep.params.onError && savedStep.params.onError !== 'stop')
        || !!savedStep.params.notes?.trim(),
    )
    draftNameRef.current = savedStep.name
    draftParamsRef.current = savedStep.params
  } else if (!open && draftSessionOpen) {
    setDraftSessionOpen(false)
  }

  useEffect(() => {
    const pending = pendingPersistRef.current
    if (!pending) return
    pendingPersistRef.current = null
    persistDraftTo(pending.id, pending.name, pending.params)
  }, [draftSessionStepId, persistDraftTo])

  useEffect(() => () => {
    const current = savedStepRef.current
    if (!current) return
    persistDraftTo(current.id, draftNameRef.current, draftParamsRef.current)
  }, [persistDraftTo])

  const patchParams = useCallback((updates: Partial<AutomationStep['params']>) => {
    setDraftParams((prev) => {
      const next = { ...prev, ...updates }
      draftParamsRef.current = next
      return next
    })
  }, [])

  const handleNameChange = (name: string) => {
    setDraftName(name)
    draftNameRef.current = name
  }

  const handleEdgeBlockSaveParams = useCallback((
    _id: string,
    updates: Partial<AutomationStep['params']>,
  ) => {
    if ('edgeBlockName' in updates) {
      patchParams(updates)
      return
    }
    draftParamsRef.current = { ...draftParamsRef.current, ...updates }
  }, [patchParams])

  const handleOpenChange = (next: boolean) => {
    if (!next) flushDraft()
    onOpenChange(next)
  }

  const fetchLogicalDevices = async () => {
    if (!host) return
    setIsLoadingDevices(true)
    try {
      const devices = await apiClient.getLogicalDevices(host, alePort)
      setLogicalDevices(devices)
      if (devices.length > 0 && savedStep?.type === 'FIXED_TAG' && !draftParamsRef.current.uid) {
        patchParams({ uid: devices[0].uid })
      }
    } catch (err) {
      console.error('Failed to fetch logical devices:', err)
    } finally {
      setIsLoadingDevices(false)
    }
  }

  useEffect(() => {
    if (open && savedStep?.type === 'FIXED_TAG' && host) {
      fetchLogicalDevices()
    }
  }, [open, savedStep?.type, savedStep?.id, host, alePort])

  const upstreamVariables = useMemo(() => {
    const vars = new Set<string>()
    if (sequences) {
      for (const seq of sequences) {
        for (const s of seq.steps) {
          if (s.params?.varName) vars.add(s.params.varName)
          if (s.params?.dbSaveAs) vars.add(s.params.dbSaveAs)
          if (s.params?.dbSaveRowsAs) vars.add(s.params.dbSaveRowsAs)
          if (s.params?.httpSaveBodyAs) vars.add(s.params.httpSaveBodyAs)
          if (s.params?.httpSaveStatusAs) vars.add(s.params.httpSaveStatusAs)
          if (s.params?.httpSaveJsonAs) vars.add(s.params.httpSaveJsonAs)
          if (s.params?.tcpSaveResponseAs) vars.add(s.params.tcpSaveResponseAs)
          if (s.params?.ocrSaveAs) vars.add(s.params.ocrSaveAs)
          if (s.params?.fileSaveAs) vars.add(s.params.fileSaveAs)
          if (s.params?.fileSaveListAs) vars.add(s.params.fileSaveListAs)
          if (s.params?.generateSaveAs) vars.add(s.params.generateSaveAs)
          if (s.params?.transformSaveAs) vars.add(s.params.transformSaveAs)
          if (s.params?.scriptSaveStdoutAs) vars.add(s.params.scriptSaveStdoutAs)
          if (s.params?.forEachItemAs) vars.add(s.params.forEachItemAs)
          if (s.params?.forEachIndexAs) vars.add(s.params.forEachIndexAs)
          if (s.params?.loopIndexAs) vars.add(s.params.loopIndexAs)
          if (s.params?.randomSaveAs) vars.add(s.params.randomSaveAs)
          if (s.params?.sshSaveStdoutAs) vars.add(s.params.sshSaveStdoutAs)
          if (s.params?.sshSaveStderrAs) vars.add(s.params.sshSaveStderrAs)
          if (s.params?.sshSaveExitCodeAs) vars.add(s.params.sshSaveExitCodeAs)
          if (s.params?.probeSaveAliveAs) vars.add(s.params.probeSaveAliveAs)
          if (s.params?.probeSaveLatencyAs) vars.add(s.params.probeSaveLatencyAs)
          if (s.params?.wsSaveAs) vars.add(s.params.wsSaveAs)
          if (s.params?.webhookSaveStatusAs) vars.add(s.params.webhookSaveStatusAs)
          if (s.params?.csvJsonSaveAs) vars.add(s.params.csvJsonSaveAs)
          if (s.params?.cryptoSaveAs) vars.add(s.params.cryptoSaveAs)
          if (s.params?.dtSaveAs) vars.add(s.params.dtSaveAs)
          if (s.params?.clipboardSaveAs) vars.add(s.params.clipboardSaveAs)
          if (s.params?.promptSaveAs) vars.add(s.params.promptSaveAs)
          if (s.params?.httpSaveHeadersAs) vars.add(s.params.httpSaveHeadersAs)
          if (s.params?.scriptSaveStderrAs) vars.add(s.params.scriptSaveStderrAs)
          if (s.params?.scriptSaveExitCodeAs) vars.add(s.params.scriptSaveExitCodeAs)
          if (s.params?.codeSaveStdoutAs) vars.add(s.params.codeSaveStdoutAs)
          if (s.params?.codeSaveStderrAs) vars.add(s.params.codeSaveStderrAs)
          if (s.params?.codeSaveExitCodeAs) vars.add(s.params.codeSaveExitCodeAs)
        }
      }
    }
    if (vaultVarNames) {
      for (const v of vaultVarNames) vars.add(v)
    }
    return Array.from(vars)
  }, [sequences, vaultVarNames])

  if (!savedStep) return null

  const step: AutomationStep = { ...savedStep, name: draftNameRef.current, params: draftParamsRef.current }

  const style = STEP_TYPE_STYLES[step.type]
  const selectedUids = (step.params.uid || '').split(',').filter(Boolean)

  const toggleDevice = (deviceUid: string) => {
    const current = new Set(selectedUids)
    if (current.has(deviceUid)) current.delete(deviceUid)
    else current.add(deviceUid)
    patchParams({ uid: Array.from(current).join(',') })
  }
  const selectAllDevices = () => {
    patchParams({ uid: logicalDevices.map(d => d.uid).join(',') })
  }
  const deselectAllDevices = () => {
    patchParams({ uid: '' })
  }

  const inputEntries = Object.entries({ ...(runtimeVars ?? {}), ...(upstreamIo ?? {}) })
  const outputEntries = Object.entries(currentNodeIo?.output ?? {})
  const showThreePane = threePane && Boolean(onTestStep || inputEntries.length > 0 || outputEntries.length > 0)

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className={
          showThreePane
            ? 'max-w-[96vw] xl:max-w-[1320px] max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden'
            : 'max-w-2xl max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden'
        }
      >
        <DialogHeader className="px-6 pt-5 pb-3.5 pr-14 border-b border-border/50 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <DialogTitle className="flex items-center gap-2">
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium ${style.border} ${style.bg} ${style.icon}`}>
                {step.type === 'DELAY' && <Clock className="h-3 w-3" />}
                {step.type === 'OCR' && <ScanLine className="h-3 w-3" />}
                {step.type === 'FIXED_TAG' && <Radio className="h-3 w-3" />}
                {step.type === 'HANDHELD_TAG' && <Smartphone className="h-3 w-3" />}
                {step.type === 'CUSTOM_MESSAGE' && <Terminal className="h-3 w-3" />}
                {step.type === 'EDGE_BLOCK' && <Box className="h-3 w-3" />}
                {step.type === 'EDGE_PROCESS' && <Workflow className="h-3 w-3" />}
                {step.type === 'SET_VARIABLE' && <Variable className="h-3 w-3" />}
                {step.type === 'DB_QUERY' && <Database className="h-3 w-3" />}
                {step.type === 'DB_EXEC' && <Server className="h-3 w-3" />}
                {step.type === 'RUN_SCRIPT' && <FileCode2 className="h-3 w-3" />}
                {step.type === 'HTTP_REQUEST' && <Globe className="h-3 w-3" />}
                {step.type === 'CALL_SEQUENCE' && <Network className="h-3 w-3" />}
                {step.type === 'CODE' && <Code2 className="h-3 w-3" />}
                {step.type === 'CONDITION' && <GitBranch className="h-3 w-3" />}
                {step.type === 'ASSERT' && <ShieldCheck className="h-3 w-3" />}
                {step.type === 'WAIT_UNTIL' && <Timer className="h-3 w-3" />}
                {step.type === 'FOR_EACH' && <Repeat className="h-3 w-3" />}
                {step.type === 'STOP' && <Ban className="h-3 w-3" />}
                {step.type === 'GENERATE' && <Sparkles className="h-3 w-3" />}
                {step.type === 'COMMENT' && <StickyNote className="h-3 w-3" />}
                {step.type === 'LOG' && <FileText className="h-3 w-3" />}
                {step.type === 'TRANSFORM' && <Wand2 className="h-3 w-3" />}
                {step.type === 'NOTIFY' && <Bell className="h-3 w-3" />}
                {step.type === 'LOOP_N' && <Repeat2 className="h-3 w-3" />}
                {step.type === 'SWITCH' && <Split className="h-3 w-3" />}
                {step.type === 'RANDOM' && <Shuffle className="h-3 w-3" />}
                {step.type === 'FILE_READ' && <FolderOpen className="h-3 w-3" />}
                {step.type === 'FILE_WRITE' && <Save className="h-3 w-3" />}
                {step.type === 'FILE_LIST' && <ListOrdered className="h-3 w-3" />}
                {step.type === 'SSH_EXEC' && <Terminal className="h-3 w-3" />}
                {step.type === 'PING_PORT' && <Activity className="h-3 w-3" />}
                {step.type === 'WEBSOCKET' && <Wifi className="h-3 w-3" />}
                {step.type === 'WEBHOOK_SEND' && <Send className="h-3 w-3" />}
                {step.type === 'CSV_JSON' && <Table className="h-3 w-3" />}
                {step.type === 'CRYPTO_HASH' && <Lock className="h-3 w-3" />}
                {step.type === 'DATETIME' && <Calendar className="h-3 w-3" />}
                {step.type === 'CLIPBOARD' && <Clipboard className="h-3 w-3" />}
                {step.type === 'OPEN_APP' && <ExternalLink className="h-3 w-3" />}
                {step.type === 'PROMPT_INPUT' && <MessageSquare className="h-3 w-3" />}
                {step.type === 'PARALLEL_BRANCH' && <Share2 className="h-3 w-3" />}
                {step.type === 'KV_STORE' && <KeyRound className="h-3 w-3" />}
                {step.type === 'RATE_LIMIT' && <Hourglass className="h-3 w-3" />}
                {step.type === 'WAIT_EVENT' && <Pause className="h-3 w-3" />}
                {step.type === 'SPEAK' && <Volume2 className="h-3 w-3" />}
                {step.type === 'COMPARE' && <GitCompare className="h-3 w-3" />}
                {step.type === 'AI_PROMPT' && <Bot className="h-3 w-3" />}
                {step.type === 'REPORT' && <FileText className="h-3 w-3" />}
                {step.type === 'SYSTEM_INFO' && <Cpu className="h-3 w-3" />}
                {step.type === 'GIT' && <GitBranch className="h-3 w-3" />}
                {step.type === 'DOCKER' && <Container className="h-3 w-3" />}
                {step.type === 'SCREENSHOT' && <Camera className="h-3 w-3" />}
                {step.type === 'BROWSER' && <Globe className="h-3 w-3" />}
                {step.type === 'SPREADSHEET' && <FileSpreadsheet className="h-3 w-3" />}
                {step.type === 'ARCHIVE' && <Archive className="h-3 w-3" />}
                {step.type === 'EMAIL' && <Mail className="h-3 w-3" />}
                {step.type === 'MQTT' && <Radio className="h-3 w-3" />}
                {step.type === 'REDIS' && <Database className="h-3 w-3" />}
                {step.type === 'KAFKA' && <Layers className="h-3 w-3" />}
                {step.type === 'TRIGGER_MANUAL' && <Zap className="h-3 w-3" />}
                {step.type === 'TRIGGER_CRON' && <Clock className="h-3 w-3" />}
                {step.type === 'TRIGGER_WEBHOOK' && <Webhook className="h-3 w-3" />}
                {step.type === 'TRIGGER_FILE_WATCH' && <FolderSearch className="h-3 w-3" />}
                {step.type === 'DATA_SPLIT' && <Scissors className="h-3 w-3" />}
                {step.type === 'DATA_FILTER' && <Filter className="h-3 w-3" />}
                {step.type === 'DATA_SORT' && <ArrowUpDown className="h-3 w-3" />}
                {step.type === 'DATA_AGGREGATE' && <Sigma className="h-3 w-3" />}
                {step.type === 'DATA_DEDUPLICATE' && <Fingerprint className="h-3 w-3" />}
                {step.type === 'DATA_MERGE' && <GitMerge className="h-3 w-3" />}
                {step.type === 'SFTP_TRANSFER' && <HardDriveUpload className="h-3 w-3" />}
                {step.type === 'S3_OBJECT' && <Cloud className="h-3 w-3" />}
                {step.type === 'CUSTOM_MESSAGE' ? 'TCP' : step.type}
              </span>
              {step.name}
            </DialogTitle>
            <div className="flex items-center gap-1.5">
              {onTestStep && step.type !== 'COMMENT' && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="h-7 gap-1.5 px-2.5 text-xs text-emerald-600 dark:text-emerald-400"
                  onClick={() => {
                    flushDraft()
                    onTestStep(step.id)
                  }}
                >
                  <Play className="h-3 w-3 fill-current" />
                  Test Step
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 gap-1 px-2 text-[11px]"
                onClick={() => setThreePane((v) => !v)}
                title="Toggle n8n 3-Pane Input | Parameters | Output view"
              >
                <Layers className="h-3 w-3" />
                {showThreePane ? 'Compact' : '3-Pane'}
              </Button>
            </div>
          </div>
          <DialogDescription>Configure this node's parameters</DialogDescription>
        </DialogHeader>

        <div className={showThreePane ? 'flex flex-1 min-h-0 overflow-hidden' : 'flex flex-1 min-h-0 overflow-hidden'}>
          {/* LEFT PANE: INPUT (Upstream outputs + runtime vars as clickable {{expr}} pills) */}
          {showThreePane && (
            <div className="hidden lg:flex w-72 shrink-0 flex-col border-r border-border/50 bg-muted/15">
              <div className="flex items-center justify-between border-b border-border/40 px-3.5 py-2">
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Input ({inputEntries.length})
                </span>
                <span className="text-[10px] text-muted-foreground">Click to copy expr</span>
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-1.5 text-xs">
                {inputEntries.length === 0 ? (
                  <p className="py-6 text-center text-[11px] text-muted-foreground">
                    Run upstream nodes to inspect live input variables here.
                  </p>
                ) : (
                  inputEntries.map(([k, v]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(`{{${k}}}`)
                        toast.success(`Copied {{${k}}}`)
                      }}
                      className="group w-full rounded-lg border border-border/50 bg-background/80 p-2 text-left hover:border-primary/50 transition-colors"
                      title={`Click to copy {{${k}}}`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-mono text-[11px] font-semibold text-primary truncate">
                          {`{{${k}}}`}
                        </span>
                        <Copy className="h-3 w-3 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-100" />
                      </div>
                      <div className="mt-0.5 truncate font-mono text-[10.5px] text-muted-foreground">
                        {v}
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          {/* CENTER PANE: PARAMETERS */}
          <div className="flex-1 min-w-0 min-h-0 overflow-y-auto overscroll-contain px-6 py-4 space-y-6">
          <div className="space-y-2">
            <Label>Step Name</Label>
            <Input
              value={step.name}
              onChange={(e) => handleNameChange(e.target.value)}
              className="h-10"
            />
          </div>

          <CredentialPickerBanner
            type={step.type}
            credentialId={step.params.credentialId}
            onChangeCredentialId={(id) => patchParams({ credentialId: id || undefined })}
          />

          <NewNodesConfigFields
            type={step.type}
            params={step.params}
            setParam={(k, v) => patchParams({ [k]: v })}
          />

          {step.type === 'DELAY' && (
            <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
              <Label>Duration (ms)</Label>
              <Input
                type="number"
                value={step.params.duration}
                onChange={(e) => patchParams( { duration: parseInt(e.target.value) })}
                className="h-10"
              />
              <p className="text-xs text-muted-foreground">Wait time before next step</p>
            </div>
          )}

          {step.type === 'OCR' && (
            <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <Label className="text-xs">Target Host (optional)</Label>
                  <VariableAutocompleteInput
                    value={step.params.ocrHost || ''}
                    onChange={(next) => patchParams({ ocrHost: next })}
                    upstreamVariables={upstreamVariables}
                    placeholder={host || '{{host}}'}
                    className="h-9 font-mono text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Save response as (optional)</Label>
                  <Input
                    value={step.params.ocrSaveAs || ''}
                    onChange={(e) => patchParams({ ocrSaveAs: e.target.value })}
                    placeholder="lastOcrResponse"
                    className="h-9 font-mono text-xs"
                  />
                </div>
              </div>
              <Label>Message Payload</Label>
              <VariableAutocompleteInput
                multiline
                rows={8}
                value={step.params.message || ''}
                onChange={(next) => patchParams({ message: next })}
                upstreamVariables={upstreamVariables}
                className="font-mono text-sm min-h-[150px]"
                placeholder="Enter OCR payload (text, barcode, JSON)…"
              />
              <VariablePresetPicker
                value={step.params.message || ''}
                preferred={['host', 'epc', 'epcs', 'tagCount']}
                onInsert={(next) => patchParams({ message: next })}
              />
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => patchParams({ message: '{"test":1}' })}
                >
                  Insert Example JSON
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    patchParams({
                      message:
                        '{"00":1,"01":1,"02":"2/2","03":1,"04":1224,"05":490,"06":102,"07":36,"08":"S2024","09":3,"10":3,"11":1,"12":835906,"13":"28937-P/2","14":10079,"15":150,"16":0,"17":317,"18":282537599,"19":0,"20":39} $0A',
                    })
                  }
                >
                  Insert Inditex Preset
                </Button>
              </div>
            </div>
          )}

          {step.type === 'CUSTOM_MESSAGE' && (() => {
            const tcpMode: TcpNodeMode = step.params.tcpMode ?? 'oneshot'
            const modeMeta = TCP_NODE_MODES.find((m) => m.value === tcpMode)
            const needsHostPort = tcpMode === 'oneshot' || tcpMode === 'client_connect' || tcpMode === 'server_start'
            const needsPayload = tcpMode === 'oneshot' || tcpMode === 'client_send' || tcpMode === 'server_send'
            const supportsReply = tcpMode === 'oneshot' || tcpMode === 'client_send'
            const isServerMode = tcpMode.startsWith('server_')
            const hexMode = step.params.tcpHex === true
            const lineEnding: TcpLineEnding = step.params.tcpLineEnding ?? 'crlf'
            return (
              <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3.5">
                <div className="space-y-1.5">
                  <Label>TCP Action Mode</Label>
                  <Select
                    value={tcpMode}
                    onValueChange={(v) => {
                      const nextMode = v as TcpNodeMode
                      const patch: Partial<AutomationStep['params']> = { tcpMode: nextMode }
                      if (nextMode === 'server_start' && !step.params.port) patch.port = '9000'
                      if (nextMode === 'server_wait' && !step.params.tcpSaveResponseAs) patch.tcpSaveResponseAs = 'tcpRx'
                      patchParams(patch)
                    }}
                  >
                    <SelectTrigger className="h-10">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(['Client', 'Server'] as const).map((grp) => (
                        <div key={grp}>
                          <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                            TCP {grp}
                          </p>
                          {TCP_NODE_MODES.filter((m) => m.group === grp).map((m) => (
                            <SelectItem key={m.value} value={m.value}>
                              {m.label}
                            </SelectItem>
                          ))}
                        </div>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] text-muted-foreground">{modeMeta?.hint}</p>
                </div>

                {needsHostPort && (
                  <div className="grid grid-cols-[1fr_120px] gap-2.5">
                    <div className="space-y-1">
                      <Label className="text-xs">
                        {tcpMode === 'server_start' ? 'Bind Address' : 'Target Host / IP'}
                      </Label>
                      <VariableAutocompleteInput
                        value={step.params.tcpHost || ''}
                        onChange={(next) => patchParams({ tcpHost: next })}
                        upstreamVariables={upstreamVariables}
                        placeholder={tcpMode === 'server_start' ? '0.0.0.0' : host || '{{host}}'}
                        className="h-9 font-mono text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Port</Label>
                      <VariableAutocompleteInput
                        value={step.params.port ?? (tcpMode === 'server_start' ? '9000' : customPort)}
                        onChange={(next) => patchParams({ port: next })}
                        upstreamVariables={upstreamVariables}
                        placeholder={tcpMode === 'server_start' ? '9000' : '12345'}
                        className="h-9 font-mono text-xs"
                      />
                    </div>
                  </div>
                )}

                {(tcpMode === 'server_send' || tcpMode === 'server_wait') && (
                  <div className="space-y-1">
                    <Label className="text-xs">
                      {tcpMode === 'server_send' ? 'Target Client ID (empty or "all" to broadcast)' : 'Filter Client ID (optional)'}
                    </Label>
                    <VariableAutocompleteInput
                      value={step.params.tcpClientId || ''}
                      onChange={(next) => patchParams({ tcpClientId: next })}
                      upstreamVariables={upstreamVariables}
                      placeholder={tcpMode === 'server_send' ? 'all (or {{tcpRx_clientId}})' : 'Any connected client'}
                      className="h-9 font-mono text-xs"
                    />
                  </div>
                )}

                {needsPayload && (
                  <>
                    <div className="grid grid-cols-2 gap-2.5 items-center pt-0.5">
                      <div className="flex items-center justify-between rounded-lg border border-border/50 bg-background/50 px-3 py-2">
                        <Label htmlFor="tcp-hex-mode" className="text-xs cursor-pointer">
                          HEX bytes mode
                        </Label>
                        <Switch
                          id="tcp-hex-mode"
                          checked={hexMode}
                          onCheckedChange={(v) => patchParams({ tcpHex: v })}
                        />
                      </div>
                      <div className="space-y-1">
                        <Select
                          value={hexMode ? 'none' : lineEnding}
                          disabled={hexMode}
                          onValueChange={(v) => patchParams({ tcpLineEnding: v as TcpLineEnding })}
                        >
                          <SelectTrigger className="h-9 text-xs">
                            <SelectValue placeholder="Line ending" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">EOL: None</SelectItem>
                            <SelectItem value="crlf">EOL: CRLF (\r\n)</SelectItem>
                            <SelectItem value="lf">EOL: LF (\n)</SelectItem>
                            <SelectItem value="cr">EOL: CR (\r)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label>{hexMode ? 'HEX Payload (e.g. 02 48 49 03)' : 'Message Payload'}</Label>
                      <VariableAutocompleteInput
                        multiline
                        rows={6}
                        value={step.params.message || ''}
                        onChange={(next) => patchParams({ message: next })}
                        upstreamVariables={upstreamVariables}
                        className="font-mono text-sm min-h-[120px]"
                        placeholder={hexMode ? '02 48 45 4C 4C 4F 03' : 'Enter message to send (JSON, plain text, {{epc}}, etc.)'}
                      />
                      <VariablePresetPicker
                        value={step.params.message || ''}
                        preferred={['host', 'epc', 'epcs', 'lastTcpResponse', 'lastOcrResponse']}
                        onInsert={(next) => patchParams({ message: next })}
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => patchParams({ tcpHex: false, message: '{"epc":"{{epc}}","count":{{tagCount}}}' })}
                        >
                          Insert Example JSON
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => patchParams({ tcpHex: true, message: '02 48 49 03' })}
                        >
                          Insert Example HEX
                        </Button>
                      </div>
                    </div>
                  </>
                )}

                {supportsReply && (
                  <div className="space-y-2.5 rounded-lg border border-border/50 bg-background/40 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <Label htmlFor="tcp-wait-reply" className="text-xs cursor-pointer">
                          Wait for response
                        </Label>
                        <p className="text-[11px] text-muted-foreground">
                          Capture incoming reply into a variable (plus <code className="font-mono">_hex</code>).
                        </p>
                      </div>
                      <Switch
                        id="tcp-wait-reply"
                        checked={step.params.tcpWaitForResponse === true}
                        onCheckedChange={(v) => patchParams({ tcpWaitForResponse: v })}
                      />
                    </div>
                    {step.params.tcpWaitForResponse && (
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <Label className="text-xs">Save response as</Label>
                          <Input
                            value={step.params.tcpSaveResponseAs || ''}
                            onChange={(e) => patchParams({ tcpSaveResponseAs: e.target.value })}
                            placeholder="tcpReply"
                            className="h-9 font-mono text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">Timeout (ms)</Label>
                          <Input
                            type="number"
                            min={200}
                            max={120000}
                            value={step.params.tcpTimeoutMs ?? 3000}
                            onChange={(e) => patchParams({ tcpTimeoutMs: parseInt(e.target.value, 10) || 3000 })}
                            className="h-9 font-mono text-xs"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {tcpMode === 'server_wait' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <Label className="text-xs">Save received data as</Label>
                      <Input
                        value={step.params.tcpSaveResponseAs || 'tcpRx'}
                        onChange={(e) => patchParams({ tcpSaveResponseAs: e.target.value })}
                        placeholder="tcpRx"
                        className="h-9 font-mono text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Timeout (ms)</Label>
                      <Input
                        type="number"
                        min={200}
                        max={120000}
                        value={step.params.tcpTimeoutMs ?? 10000}
                        onChange={(e) => patchParams({ tcpTimeoutMs: parseInt(e.target.value, 10) || 10000 })}
                        className="h-9 font-mono text-xs"
                      />
                    </div>
                    <p className="col-span-2 text-[11px] text-muted-foreground">
                      Captures text into <code className="font-mono">{'{{' + (step.params.tcpSaveResponseAs || 'tcpRx') + '}}'}</code>, hex into <code className="font-mono">_hex</code>, sender ID into <code className="font-mono">_clientId</code>, and IP into <code className="font-mono">_address</code>.
                    </p>
                  </div>
                )}

                {tcpMode === 'server_send' && (
                  <div className="space-y-1">
                    <Label className="text-xs">Save sent client count as (optional)</Label>
                    <Input
                      value={step.params.tcpSaveResponseAs || ''}
                      onChange={(e) => patchParams({ tcpSaveResponseAs: e.target.value })}
                      placeholder="sentClients"
                      className="h-9 font-mono text-xs"
                    />
                  </div>
                )}

                {isServerMode && (
                  <p className="text-[11px] text-muted-foreground">
                    Shares the live TCP Server instance shown in the <span className="font-medium text-foreground">TCP</span> tab.
                  </p>
                )}
              </div>
            )
          })()}

          {step.type === 'FIXED_TAG' && (
            <div className="space-y-5">
              <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
                <Label>UPC List</Label>
                <p className="text-xs text-muted-foreground">Format: UPC,Count,TID[,userdata] (one per line)</p>
                <Textarea
                  value={step.params.upcList}
                  onChange={(e) => patchParams( { upcList: e.target.value })}
                  rows={5}
                  className="font-mono text-sm"
                  placeholder="1234567890123, 5, CustomTID"
                />
                <div className="space-y-2">
                  <Label className="text-xs">Start Serial</Label>
                  <Input
                    value={step.params.startSerial != null ? String(step.params.startSerial) : ''}
                    onChange={(e) => patchParams({ startSerial: e.target.value })}
                    className="h-9 font-mono text-sm"
                    placeholder="{{nextSerial}}"
                  />
                  <p className="text-[10px] text-muted-foreground">
                    Use {'{{nextSerial}}'} so each carton continues unique SGTIN serials (Auto advances it after this node).
                  </p>
                </div>
                <UpcSerialModeToggle
                  idPrefix={`automation-${step.id}-serial`}
                  continuesAcrossLines={step.params.serialContinuesAcrossUpcLines !== false}
                  onContinuesAcrossLinesChange={(v) =>
                    patchParams( { serialContinuesAcrossUpcLines: v })
                  }
                />
              </div>
              <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
                <Label>Direct EPC List</Label>
                <p className="text-xs text-muted-foreground">Format: EPC[,TID[,userdata]] (one per line)</p>
                <Textarea
                  value={step.params.epcList}
                  onChange={(e) => patchParams( { epcList: e.target.value })}
                  rows={5}
                  className="font-mono text-sm"
                  placeholder="3034... or pick a variable below"
                />
                <VariablePresetPicker
                  value={step.params.epcList || ''}
                  preferred={['epcs', 'epc']}
                  mode="replace"
                  onInsert={(next) => patchParams( { epcList: next })}
                />
              </div>
              <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
                <Label>Logical Device</Label>
                <p className="text-xs text-muted-foreground">Select device(s) to send tags to</p>
                <div className="flex gap-2">
                  <Dialog>
                    <DialogTrigger asChild>
                      <Button variant="outline" className="flex-1 justify-between">
                        <span className="truncate">
                          {selectedUids.length === 0
                            ? 'Select Device(s)'
                            : selectedUids.length === 1
                              ? logicalDevices.find(d => d.uid === selectedUids[0])?.name || selectedUids[0]
                              : `${selectedUids.length} Devices Selected`}
                        </span>
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="max-h-[85vh] flex flex-col">
                      <DialogHeader>
                        <DialogTitle>Select Logical Devices</DialogTitle>
                        <DialogDescription>Select the devices to send tags to.</DialogDescription>
                      </DialogHeader>
                      <div className="flex gap-2 mb-2 shrink-0">
                        <Button size="sm" variant="secondary" onClick={selectAllDevices} className="flex-1">Select All</Button>
                        <Button size="sm" variant="ghost" onClick={deselectAllDevices} className="flex-1">Deselect All</Button>
                      </div>
                      <ScrollArea className="h-[60vh] min-h-[240px] pr-4">
                        <div className="space-y-2">
                          {isLoadingDevices ? (
                            <>
                              {[1, 2, 3, 4, 5].map((i) => (
                                <div key={i} className="flex items-center gap-3 p-2">
                                  <Skeleton className="h-4 w-4 rounded shrink-0" />
                                  <div className="flex-1 space-y-1">
                                    <Skeleton className="h-4 w-24" />
                                    <Skeleton className="h-3 w-32" />
                                  </div>
                                </div>
                              ))}
                            </>
                          ) : logicalDevices.length === 0 ? (
                            <div className="text-center py-4 text-muted-foreground">
                              No devices found. Click refresh to fetch.
                            </div>
                          ) : (
                            logicalDevices.map((device) => (
                              <div
                                key={device.uid}
                                className="flex items-center space-x-2 p-2 rounded hover:bg-accent cursor-pointer"
                                onClick={() => toggleDevice(device.uid)}
                              >
                                <div className={`w-4 h-4 border rounded flex items-center justify-center ${selectedUids.includes(device.uid) ? 'bg-primary border-primary text-primary-foreground' : 'border-input'}`}>
                                  {selectedUids.includes(device.uid) && <Check className="h-3 w-3" />}
                                </div>
                                <div className="flex-1">
                                  <p className="text-sm font-medium">{device.name}</p>
                                  <p className="text-xs text-muted-foreground font-mono">{device.uid}</p>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </ScrollArea>
                    </DialogContent>
                  </Dialog>
                  <Button
                    size="icon"
                    variant="outline"
                    onClick={fetchLogicalDevices}
                    disabled={isLoadingDevices || !host}
                    title="Fetch Logical Devices"
                  >
                    <RefreshCw className={`h-4 w-4 ${isLoadingDevices ? 'animate-spin' : ''}`} />
                  </Button>
                </div>
              </div>
              <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
                <Label>Advanced</Label>
                <div className="space-y-2 rounded-lg border border-border/40 bg-background/40 p-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <Label htmlFor="fixed-auto-connect" className="text-xs cursor-pointer">
                        Auto-connect reader if disconnected
                      </Label>
                      <p className="text-[11px] text-muted-foreground">
                        Connects the Fixed emulator automatically before sending tags.
                      </p>
                    </div>
                    <Switch
                      id="fixed-auto-connect"
                      checked={step.params.fixedAutoConnect === true}
                      onCheckedChange={(v) => patchParams({ fixedAutoConnect: v })}
                    />
                  </div>
                  {step.params.fixedAutoConnect && (
                    <div className="grid grid-cols-[1fr_110px] gap-2 pt-1">
                      <Input
                        value={step.params.fixedHost || ''}
                        onChange={(e) => patchParams({ fixedHost: e.target.value })}
                        placeholder={host || '{{host}}'}
                        className="h-8 font-mono text-xs"
                      />
                      <Input
                        value={step.params.fixedPort || '12352'}
                        onChange={(e) => patchParams({ fixedPort: e.target.value })}
                        placeholder="12352"
                        className="h-8 font-mono text-xs"
                      />
                    </div>
                  )}
                </div>
                <div className="space-y-2">
                  <Label className="text-xs">Inter-tag delay</Label>
                  <div className="relative">
                    <InterTagDelayInput
                      value={step.params.tagDelay ?? ''}
                      onValueChange={(tagDelay) => patchParams({ tagDelay })}
                      placeholder={fixedTabDelay?.trim() ? `Default: ${fixedTabDelay}` : '20'}
                      className="h-9 pe-12 text-sm"
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground">
                      ms
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Leave empty to use the Fixed tab inter-tag delay. Use 0 for no pause between tags.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label className="text-xs">Driver</Label>
                  <Select value={step.params.driver || 'llrp'} onValueChange={(v) => patchParams( { driver: v })}>
                    <SelectTrigger className="h-9">
                      <SelectValue placeholder="Select driver" />
                    </SelectTrigger>
                    <SelectContent>
                      {VENDOR_DRIVERS.map((d) => (
                        <SelectItem key={d.code} value={d.code}>{d.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label className="text-xs">Custom TID</Label>
                  <Input
                    value={step.params.tid}
                    onChange={(e) => patchParams( { tid: e.target.value })}
                    className="font-mono h-9"
                    placeholder="Default: EPC"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs">Antennas</Label>
                  <div className="grid grid-cols-4 gap-2">
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((ant) => {
                      const current = (step.params.antenna || '1').toString().split(',').filter(Boolean)
                      const isSelected = current.includes(String(ant))
                      return (
                        <button
                          key={ant}
                          type="button"
                          onClick={() => {
                            const set = new Set(current)
                            if (set.has(String(ant))) set.delete(String(ant))
                            else set.add(String(ant))
                            const sorted = Array.from(set).sort((a, b) => Number(a) - Number(b))
                            patchParams({ antenna: sorted.join(',') || '1' })
                          }}
                          className={`h-10 rounded-lg border-2 flex items-center justify-center gap-1 transition-all focus:outline-none select-none ${
                            isSelected ? 'border-green-500 bg-green-500/15' : 'border-border bg-muted/40'
                          }`}
                        >
                          <Radio className={`w-3.5 h-3.5 ${isSelected ? 'text-green-600' : 'text-muted-foreground'}`} />
                          <span className="text-xs font-semibold">{ant}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs">RSSI</Label>
                    <span className="text-xs text-muted-foreground">{step.params.rssi || '-45.0'} dBm</span>
                  </div>
                  <Slider
                    value={[parseFloat(step.params.rssi || '-45') || -45]}
                    onValueChange={([val]) => patchParams( { rssi: val.toFixed(1) })}
                    min={-80}
                    max={0}
                    step={0.5}
                  />
                  <Input
                    value={step.params.rssi}
                    onChange={(e) => patchParams( { rssi: e.target.value })}
                    className="h-9 text-xs font-mono"
                  />

                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between gap-3">
                      <Label className="text-xs">Randomize RSSI per tag</Label>
                      <Switch
                        checked={step.params.rssiRandomize ?? false}
                        onCheckedChange={(v) => patchParams( { rssiRandomize: v })}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label htmlFor="rssi-rand-min" className="text-xs text-muted-foreground">Min</Label>
                        <Input
                          id="rssi-rand-min"
                          type="number"
                          step="0.5"
                          value={step.params.rssiRandMin ?? ''}
                          onChange={(e) => patchParams( { rssiRandMin: e.target.value })}
                          placeholder="-90"
                          disabled={!(step.params.rssiRandomize ?? false)}
                          className="h-9 text-xs font-mono"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="rssi-rand-max" className="text-xs text-muted-foreground">Max</Label>
                        <Input
                          id="rssi-rand-max"
                          type="number"
                          step="0.5"
                          value={step.params.rssiRandMax ?? ''}
                          onChange={(e) => patchParams( { rssiRandMax: e.target.value })}
                          placeholder="-20"
                          disabled={!(step.params.rssiRandomize ?? false)}
                          className="h-9 text-xs font-mono"
                        />
                      </div>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Leave Min/Max empty to use defaults (-90 to -20 dBm).
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {step.type === 'HANDHELD_TAG' && (
            <div className="space-y-5">
              <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
                <Label>UPC List</Label>
                <p className="text-xs text-muted-foreground">Format: UPC,Count (one per line)</p>
                <Textarea
                  value={step.params.upcList}
                  onChange={(e) => patchParams( { upcList: e.target.value })}
                  rows={5}
                  className="font-mono text-sm"
                />
                <div className="space-y-2">
                  <Label className="text-xs">Start Serial</Label>
                  <Input
                    value={step.params.startSerial != null ? String(step.params.startSerial) : ''}
                    onChange={(e) => patchParams({ startSerial: e.target.value })}
                    className="h-9 font-mono text-sm"
                    placeholder="{{nextSerial}}"
                  />
                  <p className="text-[10px] text-muted-foreground">
                    Use {'{{nextSerial}}'} so serials stay unique across loop iterations.
                  </p>
                </div>
                <UpcSerialModeToggle
                  idPrefix={`automation-hh-${step.id}-serial`}
                  continuesAcrossLines={step.params.serialContinuesAcrossUpcLines !== false}
                  onContinuesAcrossLinesChange={(v) =>
                    patchParams( { serialContinuesAcrossUpcLines: v })
                  }
                />
              </div>
              <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
                <Label>Direct EPC List</Label>
                <p className="text-xs text-muted-foreground">Format: EPC[,TID[,userdata]] (one per line)</p>
                <Textarea
                  value={step.params.epcList}
                  onChange={(e) => patchParams( { epcList: e.target.value })}
                  rows={5}
                  className="font-mono text-sm"
                  placeholder="3034... or pick a variable below"
                />
                <VariablePresetPicker
                  value={step.params.epcList || ''}
                  preferred={['epcs', 'epc']}
                  mode="replace"
                  onInsert={(next) => patchParams( { epcList: next })}
                />
              </div>
              <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
                <Label>Server &amp; Signal</Label>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <Label className="text-xs">Handheld Server Port</Label>
                    <VariableAutocompleteInput
                      value={step.params.handheldPort ?? '10472'}
                      onChange={(next) => patchParams({ handheldPort: next })}
                      upstreamVariables={upstreamVariables}
                      placeholder="10472"
                      className="h-9 font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Custom TID (optional)</Label>
                    <Input
                      value={step.params.tid || ''}
                      onChange={(e) => patchParams({ tid: e.target.value })}
                      className="font-mono h-9 text-xs"
                      placeholder="Default: EPC"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Inter-tag delay</Label>
                  <div className="relative">
                    <InterTagDelayInput
                      value={step.params.tagDelay ?? ''}
                      onValueChange={(tagDelay) => patchParams({ tagDelay })}
                      placeholder={handheldTabDelay?.trim() ? `Default: ${handheldTabDelay}` : '20'}
                      className="h-9 pe-12 text-sm"
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground">
                      ms
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Leave empty to use the Handheld tab inter-tag delay. Use 0 for no pause between tags.
                  </p>
                </div>

                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs">RSSI</Label>
                    <span className="text-xs text-muted-foreground">{step.params.rssi || '-45.0'} dBm</span>
                  </div>
                  <Slider
                    value={[parseFloat(step.params.rssi || '-45') || -45]}
                    onValueChange={([val]) => patchParams({ rssi: val.toFixed(1) })}
                    min={-80}
                    max={0}
                    step={0.5}
                  />
                  <Input
                    value={step.params.rssi || ''}
                    onChange={(e) => patchParams({ rssi: e.target.value })}
                    className="h-9 text-xs font-mono"
                    placeholder="-45.0"
                  />
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <Label className="text-xs">Randomize RSSI per tag</Label>
                    <Switch
                      checked={step.params.rssiRandomize ?? false}
                      onCheckedChange={(v) => patchParams({ rssiRandomize: v })}
                    />
                  </div>
                  {step.params.rssiRandomize && (
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        type="number"
                        step="0.5"
                        value={step.params.rssiRandMin ?? ''}
                        onChange={(e) => patchParams({ rssiRandMin: e.target.value })}
                        placeholder="Min (-90)"
                        className="h-9 text-xs font-mono"
                      />
                      <Input
                        type="number"
                        step="0.5"
                        value={step.params.rssiRandMax ?? ''}
                        onChange={(e) => patchParams({ rssiRandMax: e.target.value })}
                        placeholder="Max (-20)"
                        className="h-9 text-xs font-mono"
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {step.type === 'EDGE_BLOCK' && (
            <EdgeBlockNodeConfig
              step={step}
              onSaveParams={handleEdgeBlockSaveParams}
            />
          )}

          {step.type === 'EDGE_PROCESS' && (
            <EdgeProcessNodeConfig
              step={step}
              onSaveParams={(_id, updates) => patchParams(updates)}
            />
          )}

          {step.type === 'SET_VARIABLE' && (() => {
            const varType: VarType = step.params.varType ?? 'string'
            const typeMeta = VAR_TYPES.find((t) => t.value === varType)
            return (
            <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
              <div className="grid grid-cols-[1fr_130px] gap-2">
                <div className="space-y-1">
                  <Label>Variable name</Label>
                  <Input
                    value={step.params.varName || ''}
                    onChange={(e) => patchParams( { varName: e.target.value })}
                    className="h-10 font-mono"
                    placeholder="sku"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Type</Label>
                  <Select value={varType} onValueChange={(v) => patchParams( { varType: v as VarType })}>
                    <SelectTrigger className="h-10">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {VAR_TYPES.map((t) => (
                        <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <Label>Value</Label>
              <VariableAutocompleteInput
                multiline
                rows={3}
                value={step.params.varValue || ''}
                onChange={(next) => patchParams({ varValue: next })}
                upstreamVariables={upstreamVariables}
                className="font-mono text-sm"
                placeholder={
                  varType === 'number' ? '3.5 or {{tagCount}}'
                    : varType === 'integer' ? '42 (whole number)'
                    : varType === 'boolean' ? 'true / false (or 1/0, yes/no)'
                    : varType === 'array' ? '["a","b"] or one item per line / comma-separated'
                    : varType === 'object' ? '{"key":"value"}'
                    : varType === 'json' ? '{"key":"value"} or [1,2,3]'
                    : 'literal or type {{ to pick a variable'
                }
              />
              <p className="text-[11px] text-muted-foreground">
                {typeMeta?.hint}
                {typeMeta?.java && <span className="ml-1 opacity-70">· Java: <code className="font-mono">{typeMeta.java}</code></span>}
              </p>
              <VariablePresetPicker
                value={step.params.varValue || ''}
                preferred={['epcs', 'epc', 'tagCount', 'lastOcrResponse', 'host']}
                onInsert={(next) => patchParams( { varValue: next })}
              />
              <StandardVariablesReference />
            </div>
            )
          })()}

          {step.type === 'DB_QUERY' && (
            <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
              <Label>Database (optional)</Label>
              <Input
                value={step.params.dbDatabase || ''}
                onChange={(e) => patchParams( { dbDatabase: e.target.value })}
                className="h-10 font-mono"
                placeholder="Leave empty for current connection default"
              />
              <Label>SQL</Label>
              <VariableAutocompleteInput
                multiline
                rows={6}
                value={step.params.dbSql || ''}
                onChange={(next) => patchParams({ dbSql: next })}
                upstreamVariables={upstreamVariables}
                className="font-mono text-sm"
                placeholder={"SELECT * FROM inventory WHERE epc IN ({{epcsSql}})"}
              />
              <VariablePresetPicker
                value={step.params.dbSql || ''}
                preferred={['epcsSql', 'epc', 'tagCount', 'host']}
                onInsert={(next) => patchParams( { dbSql: next })}
              />
              <div className="flex flex-wrap gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-[11px]"
                  onClick={() =>
                    patchParams( {
                      dbSql: "SELECT * FROM inventory WHERE epc IN ({{epcsSql}})",
                      dbSaveAs: 'dbResult',
                      dbSaveColumn: '',
                    })
                  }
                >
                  Preset: EPCs in SQL IN
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-[11px]"
                  onClick={() =>
                    patchParams( {
                      dbSql: "SELECT COUNT(*) AS cnt FROM inventory WHERE epc = '{{epc}}'",
                      dbSaveAs: 'rowCount',
                      dbSaveColumn: 'cnt',
                    })
                  }
                >
                  Preset: count by first EPC
                </Button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <Label>Save as</Label>
                  <Input
                    value={step.params.dbSaveAs || ''}
                    onChange={(e) => patchParams( { dbSaveAs: e.target.value })}
                    className="h-9 font-mono text-xs"
                    placeholder="rowCount"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Column</Label>
                  <Input
                    value={step.params.dbSaveColumn || ''}
                    onChange={(e) => patchParams( { dbSaveColumn: e.target.value })}
                    className="h-9 font-mono text-xs"
                    placeholder="cnt"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Row #</Label>
                  <Input
                    type="number"
                    min={0}
                    value={step.params.dbSaveRowIndex ?? 0}
                    onChange={(e) => patchParams( { dbSaveRowIndex: parseInt(e.target.value) || 0 })}
                    className="h-9"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Save all rows as JSON array (optional)</Label>
                <Input
                  value={step.params.dbSaveRowsAs || ''}
                  onChange={(e) => patchParams({ dbSaveRowsAs: e.target.value })}
                  className="h-9 font-mono text-xs"
                  placeholder="dbRows"
                />
              </div>
              <p className="text-[11px] text-muted-foreground">Requires an active MySQL or PostgreSQL connection in the Database tab.</p>
            </div>
          )}

          {step.type === 'RUN_SCRIPT' && (
            <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Switch
                  checked={step.params.scriptInline !== false}
                  onCheckedChange={(v) => patchParams( { scriptInline: v })}
                />
                <Label className="text-xs">Inline script (otherwise path under user scripts folder)</Label>
              </div>
              {step.params.scriptInline !== false ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <Label>Script</Label>
                    <Select
                      value={step.params.scriptLang ?? 'auto'}
                      onValueChange={(v) => patchParams({ scriptLang: v as ScriptLang })}
                    >
                      <SelectTrigger className="h-7 w-44 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {SCRIPT_LANG_OPTIONS.map((l) => (
                          <SelectItem key={l.value} value={l.value}>{l.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Textarea
                    value={step.params.scriptInlineText || ''}
                    onChange={(e) => patchParams( { scriptInlineText: e.target.value })}
                    rows={8}
                    className="font-mono text-xs"
                  />
                  <VariablePresetPicker
                    value={step.params.scriptInlineText || ''}
                    preferred={['epcs', 'epc', 'tagCount', 'host']}
                    onInsert={(next) => patchParams( { scriptInlineText: next })}
                  />
                </>
              ) : (
                <>
                  <Label>Script path</Label>
                  <Input
                    value={step.params.scriptPath || ''}
                    onChange={(e) => patchParams( { scriptPath: e.target.value })}
                    className="h-10 font-mono text-xs"
                    placeholder="…/userData/scripts/validate.ps1"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={async () => {
                      const r = await window.electronAPI?.automationOpenScriptsFolder?.()
                      if (!r) {
                        toast.error('Desktop app required')
                        return
                      }
                      if (!r.ok) toast.error(r.error)
                      else toast.success(`Opened ${r.path}`)
                    }}
                  >
                    Open scripts folder
                  </Button>
                </>
              )}
              <Label>Args (space-separated)</Label>
              <Input
                value={step.params.scriptArgs || ''}
                onChange={(e) => patchParams( { scriptArgs: e.target.value })}
                className="h-9 font-mono text-xs"
              />
              <VariablePresetPicker
                value={step.params.scriptArgs || ''}
                preferred={['epc', 'tagCount', 'host']}
                compact
                onInsert={(next) => patchParams( { scriptArgs: next })}
              />
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label>Timeout (ms)</Label>
                  <Input
                    type="number"
                    value={step.params.scriptTimeoutMs ?? 30000}
                    onChange={(e) => patchParams( { scriptTimeoutMs: parseInt(e.target.value) || 30000 })}
                    className="h-9"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Save stdout as</Label>
                  <Input
                    value={step.params.scriptSaveStdoutAs || ''}
                    onChange={(e) => patchParams( { scriptSaveStdoutAs: e.target.value })}
                    className="h-9 font-mono text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-xs">Save stderr as (optional)</Label>
                  <Input
                    value={step.params.scriptSaveStderrAs || ''}
                    onChange={(e) => patchParams({ scriptSaveStderrAs: e.target.value })}
                    placeholder="scriptErr"
                    className="h-8 font-mono text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Save exit code as (optional)</Label>
                  <Input
                    value={step.params.scriptSaveExitCodeAs || ''}
                    onChange={(e) => patchParams({ scriptSaveExitCodeAs: e.target.value })}
                    placeholder="scriptCode"
                    className="h-8 font-mono text-xs"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  checked={step.params.scriptFailOnNonZero !== false}
                  onCheckedChange={(v) => patchParams( { scriptFailOnNonZero: v })}
                />
                <Label className="text-xs">Fail on non-zero exit</Label>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Requires admin login. App variables are also available as PowerShell env vars (see list below).
              </p>
              <StandardVariablesReference showEnv />
            </div>
          )}

          {step.type === 'CONDITION' && (() => {
            const op: ConditionOp = step.params.condOp ?? 'eq'
            const opMeta = CONDITION_OPS.find((o) => o.value === op)
            const needsRight = opMeta?.needsRight !== false
            return (
              <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
                <p className="text-xs text-muted-foreground">
                  Evaluates an expression and routes the flow through its{' '}
                  <span className="font-semibold text-green-500">TRUE</span> or{' '}
                  <span className="font-semibold text-red-500">FALSE</span> output port.
                  Connect each port to the node that should run next.
                </p>
                <div className="space-y-2">
                  <Label>Left value</Label>
                  <VariableAutocompleteInput
                    value={step.params.condLeft || ''}
                    onChange={(next) => patchParams({ condLeft: next })}
                    upstreamVariables={upstreamVariables}
                    className="h-10 font-mono"
                    placeholder="{{tagCount}}"
                  />
                  <VariablePresetPicker
                    value={step.params.condLeft || ''}
                    preferred={['tagCount', 'epc', 'lastOcrResponse', 'dbResult', 'scriptOut']}
                    compact
                    onInsert={(next) => patchParams( { condLeft: next })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Operator</Label>
                  <Select value={op} onValueChange={(v) => patchParams( { condOp: v as ConditionOp })}>
                    <SelectTrigger className="h-10">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CONDITION_OPS.map((o) => (
                        <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {needsRight && (
                  <div className="space-y-2">
                    <Label>Right value</Label>
                    <VariableAutocompleteInput
                      value={step.params.condRight || ''}
                      onChange={(next) => patchParams({ condRight: next })}
                      upstreamVariables={upstreamVariables}
                      className="h-10 font-mono"
                      placeholder={op === 'matches' ? '^\\d+$ (regex)' : '0'}
                    />
                    <VariablePresetPicker
                      value={step.params.condRight || ''}
                      preferred={['tagCount', 'epc', 'host']}
                      compact
                      onInsert={(next) => patchParams( { condRight: next })}
                    />
                  </div>
                )}
                <div className="flex items-center justify-between gap-3 pt-1">
                  <Label className="text-xs">Case-sensitive text compare</Label>
                  <Switch
                    checked={step.params.condCaseSensitive === true}
                    onCheckedChange={(v) => patchParams( { condCaseSensitive: v })}
                  />
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Numeric operators (&gt;, ≥, &lt;, ≤) compare as numbers. Equality compares as
                  numbers when both sides are numeric, otherwise as text. Unmatched values are
                  treated as an empty string.
                </p>
              </div>
            )
          })()}

          {(step.type === 'ASSERT' || step.type === 'WAIT_UNTIL') && (() => {
            const op: ConditionOp = step.params.condOp ?? 'eq'
            const opMeta = CONDITION_OPS.find((o) => o.value === op)
            const needsRight = opMeta?.needsRight !== false
            const isWait = step.type === 'WAIT_UNTIL'
            return (
              <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
                <p className="text-xs text-muted-foreground">
                  {isWait
                    ? 'Poll this condition until it becomes true, or until the timeout.'
                    : 'If the condition is false, the run fails with your message (test assertion).'}
                </p>
                <div className="space-y-2">
                  <Label>Left value</Label>
                  <VariableAutocompleteInput
                    value={step.params.condLeft || ''}
                    onChange={(next) => patchParams({ condLeft: next })}
                    upstreamVariables={upstreamVariables}
                    className="h-10 font-mono"
                    placeholder="{{tagCount}}"
                  />
                  <VariablePresetPicker
                    value={step.params.condLeft || ''}
                    preferred={['tagCount', 'epc', 'dbResult', 'httpStatus', 'scriptOut']}
                    compact
                    onInsert={(next) => patchParams( { condLeft: next })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Operator</Label>
                  <Select value={op} onValueChange={(v) => patchParams( { condOp: v as ConditionOp })}>
                    <SelectTrigger className="h-10">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CONDITION_OPS.map((o) => (
                        <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {needsRight && (
                  <div className="space-y-2">
                    <Label>Right value</Label>
                    <VariableAutocompleteInput
                      value={step.params.condRight || ''}
                      onChange={(next) => patchParams({ condRight: next })}
                      upstreamVariables={upstreamVariables}
                      className="h-10 font-mono"
                      placeholder="0"
                    />
                  </div>
                )}
                <div className="flex items-center justify-between gap-3">
                  <Label className="text-xs">Case-sensitive text compare</Label>
                  <Switch
                    checked={step.params.condCaseSensitive === true}
                    onCheckedChange={(v) => patchParams( { condCaseSensitive: v })}
                  />
                </div>
                {!isWait && (
                  <div className="space-y-2">
                    <Label>Failure message</Label>
                    <Input
                      value={step.params.assertMessage || ''}
                      onChange={(e) => patchParams( { assertMessage: e.target.value })}
                      className="h-10 font-mono text-sm"
                      placeholder="Expected tags but got {{tagCount}}"
                    />
                  </div>
                )}
                {isWait && (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label className="text-xs">Timeout (ms)</Label>
                        <Input
                          type="number"
                          min={0}
                          value={step.params.waitTimeoutMs ?? 10000}
                          onChange={(e) => patchParams( { waitTimeoutMs: parseInt(e.target.value) || 0 })}
                          className="h-9 font-mono"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Poll every (ms)</Label>
                        <Input
                          type="number"
                          min={50}
                          value={step.params.waitPollMs ?? 500}
                          onChange={(e) => patchParams( { waitPollMs: parseInt(e.target.value) || 500 })}
                          className="h-9 font-mono"
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label>On timeout</Label>
                      <Select
                        value={step.params.waitOnTimeout ?? 'fail'}
                        onValueChange={(v) => patchParams( { waitOnTimeout: v as 'fail' | 'continue' })}
                      >
                        <SelectTrigger className="h-10">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="fail">Fail the step</SelectItem>
                          <SelectItem value="continue">Continue anyway</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </>
                )}
              </div>
            )
          })()}

          {step.type === 'LOG' && (
            <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
              <Label>Message</Label>
              <Textarea
                value={step.params.logMessage || ''}
                onChange={(e) => patchParams( { logMessage: e.target.value })}
                rows={3}
                className="font-mono text-sm"
                placeholder="Sent {{tagCount}} tags to {{host}}"
              />
              <VariablePresetPicker
                value={step.params.logMessage || ''}
                preferred={['tagCount', 'epc', 'epcs', 'lastOcrResponse', 'host']}
                onInsert={(next) => patchParams( { logMessage: next })}
              />
              <div className="space-y-2">
                <Label>Level</Label>
                <Select
                  value={step.params.logLevel ?? 'info'}
                  onValueChange={(v) => patchParams( { logLevel: v as LogLevel })}
                >
                  <SelectTrigger className="h-10">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="info">Info</SelectItem>
                    <SelectItem value="warn">Warning</SelectItem>
                    <SelectItem value="error">Error</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {step.params.logLevel === 'error' && (
                <div className="flex items-center justify-between gap-3">
                  <Label className="text-xs">Abort the run when this node executes</Label>
                  <Switch
                    checked={step.params.logAbort === true}
                    onCheckedChange={(v) => patchParams( { logAbort: v })}
                  />
                </div>
              )}
              <p className="text-[11px] text-muted-foreground">
                Writes a line to the activity log. Handy for annotating branches or, at
                <span className="font-medium"> Error</span> level, stopping a run when a
                condition path is reached.
              </p>
            </div>
          )}

          {step.type === 'DB_EXEC' && (
            <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
              <p className="text-xs text-muted-foreground">
                Runs <span className="font-semibold">any</span> SQL statement — INSERT, UPDATE, DELETE,
                CREATE/ALTER/DROP, CALL, or SELECT. Captures the affected-row count and insert id.
              </p>
              <Label>Database (optional)</Label>
              <Input
                value={step.params.dbDatabase || ''}
                onChange={(e) => patchParams( { dbDatabase: e.target.value })}
                className="h-10 font-mono"
                placeholder="Leave empty for current connection default"
              />
              <Label>SQL statement</Label>
              <VariableAutocompleteInput
                multiline
                rows={6}
                value={step.params.dbSql || ''}
                onChange={(next) => patchParams({ dbSql: next })}
                upstreamVariables={upstreamVariables}
                className="font-mono text-sm"
                placeholder={"UPDATE inventory SET last_seen = NOW() WHERE epc = '{{epc}}'"}
              />
              <VariablePresetPicker
                value={step.params.dbSql || ''}
                preferred={['epc', 'epcsSql', 'tagCount', 'host']}
                onInsert={(next) => patchParams( { dbSql: next })}
              />
              <div className="flex flex-wrap gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-[11px]"
                  onClick={() =>
                    patchParams( {
                      dbSql: "UPDATE inventory SET last_seen = NOW() WHERE epc = '{{epc}}'",
                    })
                  }
                >
                  Preset: touch by first EPC
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-[11px]"
                  onClick={() =>
                    patchParams( {
                      dbSql: "DELETE FROM inventory WHERE epc IN ({{epcsSql}})",
                    })
                  }
                >
                  Preset: delete captured EPCs
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label>Save affected rows as</Label>
                  <Input
                    value={step.params.dbSaveAffectedAs || ''}
                    onChange={(e) => patchParams( { dbSaveAffectedAs: e.target.value })}
                    className="h-9 font-mono text-xs"
                    placeholder="rowsAffected"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Save insert id as</Label>
                  <Input
                    value={step.params.dbSaveInsertIdAs || ''}
                    onChange={(e) => patchParams( { dbSaveInsertIdAs: e.target.value })}
                    className="h-9 font-mono text-xs"
                    placeholder="newId"
                  />
                </div>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Requires an active MySQL or PostgreSQL connection in the Database tab. One statement per node;
                the step fails (stopping the branch) if the SQL errors.
              </p>
            </div>
          )}

          {step.type === 'HTTP_REQUEST' && (
            <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
              <p className="text-xs text-muted-foreground">
                Sends an HTTP request through the desktop app (no CORS limits) — the same engine the
                API tab uses. Capture the status, body, or a JSON field into variables.
              </p>
              <div className="grid grid-cols-[110px_1fr] gap-2">
                <div className="space-y-1">
                  <Label>Method</Label>
                  <Select
                    value={step.params.httpMethod || 'GET'}
                    onValueChange={(v) => patchParams( { httpMethod: v as HttpMethod })}
                  >
                    <SelectTrigger className="h-10">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'] as HttpMethod[]).map((m) => (
                        <SelectItem key={m} value={m}>{m}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>URL</Label>
                  <VariableAutocompleteInput
                    value={step.params.httpUrl || ''}
                    onChange={(next) => patchParams({ httpUrl: next })}
                    upstreamVariables={upstreamVariables}
                    className="h-10 font-mono text-sm"
                    placeholder="http://{{host}}:8081/…"
                  />
                </div>
              </div>
              <VariablePresetPicker
                value={step.params.httpUrl || ''}
                preferred={['host', 'alePort', 'epc']}
                compact
                onInsert={(next) => patchParams( { httpUrl: next })}
              />
              {(() => {
                const authType: HttpAuthType =
                  step.params.httpAuthType ?? (step.params.httpUseAleAuth ? 'ale' : 'none')
                return (
                  <div className="space-y-2 rounded-lg border border-border/50 bg-background/40 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <Label className="text-xs">Authentication Preset</Label>
                      <Select
                        value={authType}
                        onValueChange={(v) =>
                          patchParams({
                            httpAuthType: v as HttpAuthType,
                            httpUseAleAuth: v === 'ale',
                          })
                        }
                      >
                        <SelectTrigger className="h-8 w-48 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {HTTP_AUTH_TYPES.map((a) => (
                            <SelectItem key={a.value} value={a.value}>{a.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    {authType === 'bearer' && (
                      <VariableAutocompleteInput
                        value={step.params.httpAuthToken || ''}
                        onChange={(next) => patchParams({ httpAuthToken: next })}
                        upstreamVariables={upstreamVariables}
                        placeholder="Bearer token or {{secret.API_TOKEN}}"
                        className="h-8 font-mono text-xs"
                      />
                    )}
                    {authType === 'basic' && (
                      <div className="grid grid-cols-2 gap-2">
                        <VariableAutocompleteInput
                          value={step.params.httpAuthUser || ''}
                          onChange={(next) => patchParams({ httpAuthUser: next })}
                          upstreamVariables={upstreamVariables}
                          placeholder="Username"
                          className="h-8 font-mono text-xs"
                        />
                        <VariableAutocompleteInput
                          value={step.params.httpAuthPass || ''}
                          onChange={(next) => patchParams({ httpAuthPass: next })}
                          upstreamVariables={upstreamVariables}
                          placeholder="Password / {{secret.PASS}}"
                          className="h-8 font-mono text-xs"
                        />
                      </div>
                    )}
                    {authType === 'apiKey' && (
                      <div className="grid grid-cols-[140px_1fr] gap-2">
                        <Input
                          value={step.params.httpAuthHeaderName || 'X-API-Key'}
                          onChange={(e) => patchParams({ httpAuthHeaderName: e.target.value })}
                          placeholder="X-API-Key"
                          className="h-8 font-mono text-xs"
                        />
                        <VariableAutocompleteInput
                          value={step.params.httpAuthToken || ''}
                          onChange={(next) => patchParams({ httpAuthToken: next })}
                          upstreamVariables={upstreamVariables}
                          placeholder="{{secret.API_KEY}}"
                          className="h-8 font-mono text-xs"
                        />
                      </div>
                    )}
                  </div>
                )
              })()}
              <Label>Headers (one per line — <code className="text-[10px]">Key: Value</code>)</Label>
              <Textarea
                value={step.params.httpHeaders || ''}
                onChange={(e) => patchParams( { httpHeaders: e.target.value })}
                rows={3}
                className="font-mono text-xs"
                placeholder={"Content-Type: application/json\nAuthorization: Bearer {{token}}"}
              />
              {step.params.httpMethod !== 'GET' && step.params.httpMethod !== 'HEAD' && (
                <>
                  <Label>Body</Label>
                  <Textarea
                    value={step.params.httpBody || ''}
                    onChange={(e) => patchParams( { httpBody: e.target.value })}
                    rows={5}
                    className="font-mono text-xs"
                    placeholder={'{"epc":"{{epc}}"}'}
                  />
                  <VariablePresetPicker
                    value={step.params.httpBody || ''}
                    preferred={['epc', 'epcs', 'tagCount', 'lastOcrResponse']}
                    onInsert={(next) => patchParams( { httpBody: next })}
                  />
                </>
              )}
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label>Save status as</Label>
                  <Input
                    value={step.params.httpSaveStatusAs || ''}
                    onChange={(e) => patchParams( { httpSaveStatusAs: e.target.value })}
                    className="h-9 font-mono text-xs"
                    placeholder="httpStatus"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Save body as</Label>
                  <Input
                    value={step.params.httpSaveBodyAs || ''}
                    onChange={(e) => patchParams( { httpSaveBodyAs: e.target.value })}
                    className="h-9 font-mono text-xs"
                    placeholder="httpBody"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label>JSON path (optional)</Label>
                  <Input
                    value={step.params.httpJsonPath || ''}
                    onChange={(e) => patchParams( { httpJsonPath: e.target.value })}
                    className="h-9 font-mono text-xs"
                    placeholder="data.items.0.epc"
                  />
                </div>
                <div className="space-y-1">
                  <Label>…save as</Label>
                  <Input
                    value={step.params.httpSaveJsonAs || ''}
                    onChange={(e) => patchParams( { httpSaveJsonAs: e.target.value })}
                    className="h-9 font-mono text-xs"
                    placeholder="firstEpc"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Save response headers JSON as (optional)</Label>
                <Input
                  value={step.params.httpSaveHeadersAs || ''}
                  onChange={(e) => patchParams({ httpSaveHeadersAs: e.target.value })}
                  className="h-8 font-mono text-xs"
                  placeholder="httpHeaders"
                />
              </div>
              <div className="grid grid-cols-2 gap-2 items-end">
                <div className="space-y-1">
                  <Label>Timeout (ms)</Label>
                  <Input
                    type="number"
                    min={100}
                    value={step.params.httpTimeoutMs ?? 15000}
                    onChange={(e) => patchParams( { httpTimeoutMs: parseInt(e.target.value) || 15000 })}
                    className="h-9 font-mono text-xs"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 pb-1">
                  <Label className="text-xs">Fail on non-2xx</Label>
                  <Switch
                    checked={step.params.httpFailOnError !== false}
                    onCheckedChange={(v) => patchParams( { httpFailOnError: v })}
                  />
                </div>
              </div>
            </div>
          )}

          {step.type === 'CALL_SEQUENCE' && (() => {
            const targets = (sequences ?? []).filter((s) => s.id !== currentSequenceId)
            const selected = targets.find((s) => s.id === step.params.callSequenceId)
            return (
              <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
                <p className="text-xs text-muted-foreground">
                  Runs another sequence as a sub-routine, then continues. Variables are{' '}
                  <span className="font-semibold">shared</span>, so values set here are visible to the
                  called sequence and vice-versa.
                </p>
                <Label>Sequence to call</Label>
                <Select
                  value={step.params.callSequenceId || ''}
                  onValueChange={(v) => {
                    const target = targets.find((s) => s.id === v)
                    patchParams( { callSequenceId: v })
                    // Auto-name the node after its target while the name is still generic.
                    if (target && (step.name === 'Call Sequence' || step.name.startsWith('Call '))) {
                      handleNameChange(`Call ${target.name}`)
                    }
                  }}
                >
                  <SelectTrigger className="h-10">
                    <SelectValue placeholder={targets.length ? 'Select a sequence…' : 'No other sequences available'} />
                  </SelectTrigger>
                  <SelectContent>
                    {targets.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name} · {s.steps.length} node{s.steps.length !== 1 ? 's' : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {step.params.callSequenceId && !selected && (
                  <p className="text-[11px] text-amber-500">
                    The selected sequence no longer exists — pick another.
                  </p>
                )}
                {selected && (selected.inputs?.length ?? 0) > 0 && (
                  <div className="space-y-2 rounded-lg border border-border/50 bg-background/60 p-3">
                    <Label className="text-xs font-semibold">Input Arguments</Label>
                    <div className="space-y-2">
                      {selected.inputs!.map((inp) => (
                        <div key={inp.name} className="space-y-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs font-medium">{inp.name}</span>
                            <span className="rounded bg-muted px-1 py-px font-mono text-[9.5px] text-muted-foreground">
                              {inp.type}
                            </span>
                            {inp.required && (
                              <span className="rounded bg-rose-500/15 px-1 py-px text-[9.5px] font-medium text-rose-600 dark:text-rose-400">
                                required
                              </span>
                            )}
                            {inp.description && (
                              <span className="truncate text-[10.5px] text-muted-foreground">{inp.description}</span>
                            )}
                          </div>
                          <Input
                            value={step.params.callArgs?.[inp.name] ?? ''}
                            onChange={(e) =>
                              patchParams({
                                callArgs: { ...(step.params.callArgs ?? {}), [inp.name]: e.target.value },
                              })
                            }
                            placeholder={inp.default !== undefined ? `Default: ${inp.default}` : `Value or {{var}}`}
                            className="h-8 font-mono text-xs"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {selected && (selected.outputs?.length ?? 0) > 0 && (
                  <div className="space-y-1.5">
                    <Label className="text-xs">
                      Output Prefix (declared: {selected.outputs!.join(', ')})
                    </Label>
                    <Input
                      value={step.params.callOutputPrefix ?? ''}
                      onChange={(e) => patchParams({ callOutputPrefix: e.target.value })}
                      placeholder="Optional prefix, e.g. sub_"
                      className="h-8 font-mono text-xs"
                    />
                  </div>
                )}
                <p className="text-[11px] text-muted-foreground">
                  Recursive calls (a sequence calling itself, directly or in a cycle) are detected and
                  skipped; nesting is capped at 20 levels.
                </p>
              </div>
            )
          })()}

          {step.type === 'CODE' && (
            <CustomCodeConfigFields step={step} patchParams={patchParams} host={host} />
          )}

          {step.type === 'FOR_EACH' && (() => {
            const targets = (sequences ?? []).filter((s) => s.id !== currentSequenceId)
            return (
              <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
                <p className="text-xs text-muted-foreground">
                  Split a list into items and run another sequence once per item. Sets{' '}
                  <code className="font-mono">{'{{' + (step.params.forEachItemAs || 'item') + '}}'}</code> and{' '}
                  <code className="font-mono">{'{{' + (step.params.forEachIndexAs || 'index') + '}}'}</code> each iteration.
                  Accepts a JSON array, newlines, or commas.
                </p>
                <div className="space-y-2">
                  <Label>List source</Label>
                  <Textarea
                    value={step.params.forEachSource || ''}
                    onChange={(e) => patchParams( { forEachSource: e.target.value })}
                    rows={3}
                    className="font-mono text-sm"
                    placeholder="{{epcs}}"
                  />
                  <VariablePresetPicker
                    value={step.params.forEachSource || ''}
                    preferred={['epcs', 'epc']}
                    compact
                    onInsert={(next) => patchParams( { forEachSource: next })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Item variable</Label>
                    <Input
                      value={step.params.forEachItemAs || ''}
                      onChange={(e) => patchParams( { forEachItemAs: e.target.value })}
                      className="h-9 font-mono"
                      placeholder="item"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Index variable</Label>
                    <Input
                      value={step.params.forEachIndexAs || ''}
                      onChange={(e) => patchParams( { forEachIndexAs: e.target.value })}
                      className="h-9 font-mono"
                      placeholder="index"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Sequence to run per item</Label>
                  <Select
                    value={step.params.forEachSequenceId || ''}
                    onValueChange={(v) => patchParams( { forEachSequenceId: v })}
                  >
                    <SelectTrigger className="h-10">
                      <SelectValue placeholder="Select sequence…" />
                    </SelectTrigger>
                    <SelectContent>
                      {targets.map((s) => (
                        <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Max items</Label>
                  <Input
                    type="number"
                    min={1}
                    value={step.params.forEachMax ?? 500}
                    onChange={(e) => patchParams( { forEachMax: parseInt(e.target.value) || 500 })}
                    className="h-9 font-mono w-28"
                  />
                </div>
              </div>
            )
          })()}

          {step.type === 'STOP' && (
            <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
              <p className="text-xs text-muted-foreground">
                Soft-stop — not a failure. Use after a successful path, or to bail out of a loop early.
              </p>
              <div className="space-y-2">
                <Label>Scope</Label>
                <Select
                  value={step.params.stopScope ?? 'sequence'}
                  onValueChange={(v) => patchParams( { stopScope: v as StopScope })}
                >
                  <SelectTrigger className="h-10">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="sequence">End this sequence</SelectItem>
                    <SelectItem value="run">End the whole run</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Message (optional)</Label>
                <Input
                  value={step.params.stopMessage || ''}
                  onChange={(e) => patchParams( { stopMessage: e.target.value })}
                  className="h-10"
                  placeholder="Done"
                />
              </div>
            </div>
          )}

          {step.type === 'GENERATE' && (() => {
            const kind: GenerateKind = step.params.generateKind ?? 'uuid'
            return (
              <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
                <div className="space-y-2">
                  <Label>Kind</Label>
                  <Select
                    value={kind}
                    onValueChange={(v) => patchParams( { generateKind: v as GenerateKind })}
                  >
                    <SelectTrigger className="h-10">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {GENERATE_KINDS.map((k) => (
                        <SelectItem key={k.value} value={k.value}>{k.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] text-muted-foreground">
                    {GENERATE_KINDS.find((k) => k.value === kind)?.hint}
                  </p>
                </div>
                <div className="space-y-2">
                  <Label>Save as variable</Label>
                  <Input
                    value={step.params.generateSaveAs || ''}
                    onChange={(e) => patchParams( { generateSaveAs: e.target.value })}
                    className="h-10 font-mono"
                    placeholder="generated"
                  />
                </div>
                {kind === 'randomInt' && (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-xs">Min</Label>
                      <Input
                        type="number"
                        value={step.params.generateMin ?? 0}
                        onChange={(e) => patchParams( { generateMin: parseInt(e.target.value) || 0 })}
                        className="h-9 font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Max</Label>
                      <Input
                        type="number"
                        value={step.params.generateMax ?? 9999}
                        onChange={(e) => patchParams( { generateMax: parseInt(e.target.value) || 0 })}
                        className="h-9 font-mono"
                      />
                    </div>
                  </div>
                )}
                {kind === 'randomHex' && (
                  <div className="space-y-1">
                    <Label className="text-xs">Length (chars)</Label>
                    <Input
                      type="number"
                      min={1}
                      max={128}
                      value={step.params.generateHexLength ?? 16}
                      onChange={(e) => patchParams( { generateHexLength: parseInt(e.target.value) || 16 })}
                      className="h-9 font-mono w-28"
                    />
                  </div>
                )}
                {kind === 'epcFromUpc' && (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-xs">UPC / GTIN</Label>
                      <VariableAutocompleteInput
                        value={step.params.generateUpc || ''}
                        onChange={(next) => patchParams({ generateUpc: next })}
                        upstreamVariables={upstreamVariables}
                        placeholder="00000000000001"
                        className="h-9 font-mono text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Serial</Label>
                      <VariableAutocompleteInput
                        value={step.params.generateSerial || '{{nextSerial}}'}
                        onChange={(next) => patchParams({ generateSerial: next })}
                        upstreamVariables={upstreamVariables}
                        placeholder="{{nextSerial}}"
                        className="h-9 font-mono text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>
            )
          })()}

          {step.type === 'COMMENT' && (
            <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
              <p className="text-xs text-muted-foreground">
                Documentation only — does nothing at runtime. Use it to label sections of the canvas.
              </p>
              <Textarea
                value={step.params.commentText || ''}
                onChange={(e) => patchParams( { commentText: e.target.value })}
                rows={4}
                placeholder="Notes for this part of the flow…"
              />
            </div>
          )}

          {step.type === 'TRANSFORM' && (() => {
            const op: TransformOp = step.params.transformOp ?? 'trim'
            const opMeta = TRANSFORM_OPS.find((o) => o.value === op)
            return (
              <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
                <p className="text-xs text-muted-foreground">
                  Reshape a value in-process — text, number, or JSON — and store the result in a variable.
                </p>
                <div className="space-y-2">
                  <Label>Input value</Label>
                  <Textarea
                    value={step.params.transformInput || ''}
                    onChange={(e) => patchParams( { transformInput: e.target.value })}
                    rows={2}
                    className="font-mono text-sm"
                    placeholder="{{epc}}"
                  />
                  <VariablePresetPicker
                    value={step.params.transformInput || ''}
                    preferred={['epc', 'epcs', 'tagCount', 'lastOcrResponse', 'httpBody']}
                    compact
                    onInsert={(next) => patchParams( { transformInput: next })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Operation</Label>
                  <Select value={op} onValueChange={(v) => patchParams( { transformOp: v as TransformOp })}>
                    <SelectTrigger className="h-10"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {(['text', 'encoding', 'number', 'json', 'array'] as const).map((cat) => (
                        <div key={cat}>
                          <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{cat}</p>
                          {TRANSFORM_OPS.filter((o) => o.category === cat).map((o) => (
                            <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                          ))}
                        </div>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] text-muted-foreground">{opMeta?.hint}</p>
                </div>
                {opMeta?.arg && (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-xs">{opMeta.arg}</Label>
                      <Input
                        value={step.params.transformArg || ''}
                        onChange={(e) => patchParams( { transformArg: e.target.value })}
                        className="h-9 font-mono text-xs"
                      />
                    </div>
                    {opMeta.arg2 && (
                      <div className="space-y-1">
                        <Label className="text-xs">{opMeta.arg2}</Label>
                        <Input
                          value={step.params.transformArg2 || ''}
                          onChange={(e) => patchParams( { transformArg2: e.target.value })}
                          className="h-9 font-mono text-xs"
                        />
                      </div>
                    )}
                  </div>
                )}
                <div className="space-y-1">
                  <Label>Save result as</Label>
                  <Input
                    value={step.params.transformSaveAs || ''}
                    onChange={(e) => patchParams( { transformSaveAs: e.target.value })}
                    className="h-10 font-mono"
                    placeholder="transformed"
                  />
                </div>
              </div>
            )
          })()}

          {step.type === 'NOTIFY' && (
            <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
              <p className="text-xs text-muted-foreground">
                Pops a toast notification when this node runs. Useful for surfacing progress or results.
              </p>
              <div className="space-y-1">
                <Label>Title (optional)</Label>
                <Input
                  value={step.params.notifyTitle || ''}
                  onChange={(e) => patchParams( { notifyTitle: e.target.value })}
                  className="h-10"
                  placeholder="Run complete"
                />
              </div>
              <div className="space-y-2">
                <Label>Message</Label>
                <VariableAutocompleteInput
                  multiline
                  rows={3}
                  value={step.params.notifyMessage || ''}
                  onChange={(next) => patchParams({ notifyMessage: next })}
                  upstreamVariables={upstreamVariables}
                  className="font-mono text-sm"
                  placeholder="Sent {{tagCount}} tag(s) to {{host}}"
                />
                <VariablePresetPicker
                  value={step.params.notifyMessage || ''}
                  preferred={['tagCount', 'epc', 'epcs', 'lastOcrResponse', 'host']}
                  onInsert={(next) => patchParams( { notifyMessage: next })}
                />
              </div>
              <div className="space-y-2">
                <Label>Level</Label>
                <Select
                  value={step.params.notifyLevel ?? 'info'}
                  onValueChange={(v) => patchParams( { notifyLevel: v as NotifyLevel })}
                >
                  <SelectTrigger className="h-10"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {NOTIFY_LEVELS.map((l) => (
                      <SelectItem key={l.value} value={l.value}>{l.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center justify-between gap-3 pt-1">
                <div>
                  <Label htmlFor="notify-desktop" className="text-xs cursor-pointer">Also send native OS Desktop Notification</Label>
                  <p className="text-[10.5px] text-muted-foreground">Alerts you via Windows/macOS notification even if Zeus is minimized.</p>
                </div>
                <Switch
                  id="notify-desktop"
                  checked={step.params.notifyDesktop === true}
                  onCheckedChange={(v) => patchParams({ notifyDesktop: v })}
                />
              </div>
            </div>
          )}

          {step.type === 'LOOP_N' && (() => {
            const targets = (sequences ?? []).filter((s) => s.id !== currentSequenceId)
            return (
              <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
                <p className="text-xs text-muted-foreground">
                  Run another sequence a fixed number of times. Sets{' '}
                  <code className="font-mono">{'{{' + (step.params.loopIndexAs || 'i') + '}}'}</code> to the
                  1-based iteration each pass.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Count</Label>
                    <Input
                      value={step.params.loopCount || ''}
                      onChange={(e) => patchParams( { loopCount: e.target.value })}
                      className="h-9 font-mono"
                      placeholder="3 or {{tagCount}}"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Index variable</Label>
                    <Input
                      value={step.params.loopIndexAs || ''}
                      onChange={(e) => patchParams( { loopIndexAs: e.target.value })}
                      className="h-9 font-mono"
                      placeholder="i"
                    />
                  </div>
                </div>
                <VariablePresetPicker
                  value={step.params.loopCount || ''}
                  preferred={['tagCount']}
                  compact
                  onInsert={(next) => patchParams( { loopCount: next })}
                />
                <div className="space-y-2">
                  <Label>Sequence to run each iteration</Label>
                  <Select
                    value={step.params.loopSequenceId || ''}
                    onValueChange={(v) => patchParams( { loopSequenceId: v })}
                  >
                    <SelectTrigger className="h-10">
                      <SelectValue placeholder={targets.length ? 'Select sequence…' : 'No other sequences available'} />
                    </SelectTrigger>
                    <SelectContent>
                      {targets.map((s) => (
                        <SelectItem key={s.id} value={s.id}>{s.name} · {s.steps.length} node{s.steps.length !== 1 ? 's' : ''}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Max iterations (safety cap)</Label>
                  <Input
                    type="number"
                    min={1}
                    value={step.params.loopMax ?? 1000}
                    onChange={(e) => patchParams( { loopMax: parseInt(e.target.value) || 1000 })}
                    className="h-9 font-mono w-32"
                  />
                </div>
              </div>
            )
          })()}

          {step.type === 'SWITCH' && (() => {
            const cases: SwitchCase[] = step.params.switchCases ?? []
            const updateCases = (next: SwitchCase[]) => patchParams( { switchCases: next })
            return (
              <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
                <p className="text-xs text-muted-foreground">
                  Compares a value against each case (by equality) and routes through the first matching
                  output port. Anything unmatched takes the <span className="font-semibold text-stone-400">default</span> port.
                  Connect each port to the node that should run next.
                </p>
                <div className="space-y-2">
                  <Label>Switch value</Label>
                  <Input
                    value={step.params.switchValue || ''}
                    onChange={(e) => patchParams( { switchValue: e.target.value })}
                    className="h-10 font-mono"
                    placeholder="{{tagCount}}"
                  />
                  <VariablePresetPicker
                    value={step.params.switchValue || ''}
                    preferred={['tagCount', 'epc', 'lastOcrResponse', 'httpStatus', 'dbResult']}
                    compact
                    onInsert={(next) => patchParams( { switchValue: next })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Cases</Label>
                  {cases.map((c, i) => (
                    <div key={i} className="flex items-center gap-1.5">
                      <span className="w-14 shrink-0 rounded bg-sky-500/15 px-1.5 py-1 text-center font-mono text-[10px] font-semibold text-sky-500">case {i + 1}</span>
                      <Input
                        value={c.value}
                        onChange={(e) => updateCases(cases.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))}
                        className="h-9 font-mono text-xs flex-1"
                        placeholder="value to match"
                      />
                      <Input
                        value={c.label ?? ''}
                        onChange={(e) => updateCases(cases.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                        className="h-9 text-xs w-24"
                        placeholder="label"
                      />
                      <Button
                        type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0 text-destructive"
                        onClick={() => updateCases(cases.filter((_, j) => j !== i))}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                  <Button
                    type="button" variant="outline" size="sm" className="h-8"
                    onClick={() => updateCases([...cases, { value: '' }])}
                  >
                    <Plus className="h-3.5 w-3.5 mr-1" /> Add case
                  </Button>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <Label className="text-xs">Include a default port</Label>
                  <Switch
                    checked={step.params.switchHasDefault !== false}
                    onCheckedChange={(v) => patchParams( { switchHasDefault: v })}
                  />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <Label className="text-xs">Case-sensitive compare</Label>
                  <Switch
                    checked={step.params.switchCaseSensitive === true}
                    onCheckedChange={(v) => patchParams( { switchCaseSensitive: v })}
                  />
                </div>
              </div>
            )
          })()}

          {step.type === 'RANDOM' && (() => {
            const branches: RandomBranch[] = step.params.randomBranches ?? []
            const total = branches.reduce((a, b) => a + (b.weight > 0 ? b.weight : 0), 0)
            const updateBranches = (next: RandomBranch[]) => patchParams( { randomBranches: next })
            return (
              <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
                <p className="text-xs text-muted-foreground">
                  Picks one output port at random each run, weighted by the values below. Great for A/B
                  paths or fuzzing. Connect each port to the node that should run for that branch.
                </p>
                <div className="space-y-2">
                  <Label>Branches</Label>
                  {branches.map((b, i) => {
                    const pct = total > 0 && b.weight > 0 ? Math.round((b.weight / total) * 100) : 0
                    return (
                      <div key={i} className="flex items-center gap-1.5">
                        <span className="w-16 shrink-0 rounded bg-purple-500/15 px-1.5 py-1 text-center font-mono text-[10px] font-semibold text-purple-500">#{i + 1} · {pct}%</span>
                        <div className="flex items-center gap-1">
                          <Label className="text-[10px] text-muted-foreground">wt</Label>
                          <Input
                            type="number" min={0} step="0.5"
                            value={b.weight}
                            onChange={(e) => updateBranches(branches.map((x, j) => (j === i ? { ...x, weight: parseFloat(e.target.value) || 0 } : x)))}
                            className="h-9 font-mono text-xs w-20"
                          />
                        </div>
                        <Input
                          value={b.label ?? ''}
                          onChange={(e) => updateBranches(branches.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                          className="h-9 text-xs flex-1"
                          placeholder="label"
                        />
                        <Button
                          type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0 text-destructive"
                          onClick={() => updateBranches(branches.filter((_, j) => j !== i))}
                          disabled={branches.length <= 1}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )
                  })}
                  <Button
                    type="button" variant="outline" size="sm" className="h-8"
                    onClick={() => updateBranches([...branches, { weight: 1, label: '' }])}
                  >
                    <Plus className="h-3.5 w-3.5 mr-1" /> Add branch
                  </Button>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Save chosen index as (optional)</Label>
                  <Input
                    value={step.params.randomSaveAs || ''}
                    onChange={(e) => patchParams( { randomSaveAs: e.target.value })}
                    className="h-9 font-mono text-xs"
                    placeholder="chosenBranch"
                  />
                </div>
              </div>
            )
          })()}

          {step.type === 'FILE_READ' && (() => {
            const loc = step.params.fileLocation || step.params.fileStorageProvider || 'local'
            return (
            <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <Label>Storage Location</Label>
                <span className="text-[11px] text-muted-foreground">Local disk, SFTP, FTP/FTPS, or AWS S3</span>
              </div>
              <Select
                value={loc}
                onValueChange={(v) => patchParams({ fileLocation: v as 'local' | 'sftp' | 'ftp' | 's3', fileStorageProvider: v as 'local' | 'sftp' | 'ftp' | 's3' })}
              >
                <SelectTrigger className="h-10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="local">Local Disk (Filesystem)</SelectItem>
                  <SelectItem value="sftp">SFTP Server (SSH)</SelectItem>
                  <SelectItem value="ftp">FTP / FTPS Server</SelectItem>
                  <SelectItem value="s3">AWS S3 Bucket</SelectItem>
                </SelectContent>
              </Select>

              {loc !== 'local' && (
                <div className="space-y-1.5">
                  <Label className="text-xs">{loc.toUpperCase()} Session ID (optional)</Label>
                  <Input
                    value={step.params.fileConnectionId || ''}
                    onChange={(e) => patchParams({ fileConnectionId: e.target.value })}
                    placeholder={`Leave empty to use active ${loc.toUpperCase()} session from Files tab`}
                    className="h-9 font-mono text-xs"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <Label>File Path</Label>
                <VariableAutocompleteInput
                  value={step.params.filePath || ''}
                  onChange={(v) => patchParams({ filePath: v })}
                  upstreamVariables={upstreamVariables}
                  placeholder={loc !== 'local' ? '/var/data/tags.csv or {{path}}' : 'C:\\data\\tags.csv or {{path}}'}
                  className="h-10 font-mono text-sm"
                />
                <p className="text-[11px] text-muted-foreground">Type <code className="font-mono">{'{{'}</code> to insert variables like <code className="font-mono">{'{{epc}}'}</code> or <code className="font-mono">{'{{timestamp}}'}</code></p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Read Encoding</Label>
                  <Select
                    value={step.params.fileEncoding === 'utf8' ? 'utf-8' : (step.params.fileEncoding || 'utf-8')}
                    onValueChange={(v) => patchParams({ fileEncoding: v as 'utf-8' | 'base64' | 'json' | 'hex' })}
                  >
                    <SelectTrigger className="h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="utf-8">UTF-8 (Plain Text / CSV)</SelectItem>
                      <SelectItem value="json">JSON (Parsed Object)</SelectItem>
                      <SelectItem value="base64">Base64 (Binary / Image)</SelectItem>
                      <SelectItem value="hex">Hex Dump</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Save Content As</Label>
                  <Input
                    value={step.params.fileSaveAs || 'fileContent'}
                    onChange={(e) => patchParams({ fileSaveAs: e.target.value })}
                    placeholder="fileContent"
                    className="h-9 font-mono text-xs"
                  />
                </div>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Content is saved to <code className="font-mono">{'{{' + (step.params.fileSaveAs || 'fileContent') + '}}'}</code> and byte size to <code className="font-mono">{'{{' + (step.params.fileSaveAs || 'fileContent') + 'Size}}'}</code>.
              </p>
            </div>
            )
          })()}

          {step.type === 'FILE_WRITE' && (() => {
            const loc = step.params.fileLocation || step.params.fileStorageProvider || 'local'
            return (
            <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <Label>Storage Location</Label>
                <div className="flex items-center gap-2">
                  <Switch
                    id="file-append-mode"
                    checked={step.params.fileAppend === true}
                    onCheckedChange={(v) => patchParams({ fileAppend: v })}
                  />
                  <Label htmlFor="file-append-mode" className="text-xs cursor-pointer">
                    {step.params.fileAppend ? 'Append Mode' : 'Overwrite Mode'}
                  </Label>
                </div>
              </div>
              <Select
                value={loc}
                onValueChange={(v) => patchParams({ fileLocation: v as 'local' | 'sftp' | 'ftp' | 's3', fileStorageProvider: v as 'local' | 'sftp' | 'ftp' | 's3' })}
              >
                <SelectTrigger className="h-10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="local">Local Disk (Filesystem)</SelectItem>
                  <SelectItem value="sftp">SFTP Server (SSH)</SelectItem>
                  <SelectItem value="ftp">FTP / FTPS Server</SelectItem>
                  <SelectItem value="s3">AWS S3 Bucket</SelectItem>
                </SelectContent>
              </Select>

              {loc !== 'local' && (
                <div className="space-y-1.5">
                  <Label className="text-xs">{loc.toUpperCase()} Session ID (optional)</Label>
                  <Input
                    value={step.params.fileConnectionId || ''}
                    onChange={(e) => patchParams({ fileConnectionId: e.target.value })}
                    placeholder={`Leave empty to use active ${loc.toUpperCase()} session from Files tab`}
                    className="h-9 font-mono text-xs"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <Label>Destination Path</Label>
                <VariableAutocompleteInput
                  value={step.params.filePath || ''}
                  onChange={(v) => patchParams({ filePath: v })}
                  upstreamVariables={upstreamVariables}
                  placeholder={loc !== 'local' ? '/var/log/audit.csv' : 'C:\\export\\scanned_tags.csv'}
                  className="h-10 font-mono text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <Label>Content / Template to Write</Label>
                <VariableAutocompleteInput
                  multiline
                  rows={5}
                  value={step.params.fileContent || ''}
                  onChange={(v) => patchParams({ fileContent: v })}
                  upstreamVariables={upstreamVariables}
                  placeholder={'{{epc}},{{timestamp}},{{host}},PASS\n'}
                  className="font-mono text-xs"
                />
                <p className="text-[11px] text-muted-foreground">Type <code className="font-mono">{'{{'}</code> to insert dynamic variables (e.g. <code className="font-mono">{'{{epc}}'}</code>, <code className="font-mono">{'{{tagCount}}'}</code>, <code className="font-mono">{'{{timestamp}}'}</code>).</p>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Save status as (optional)</Label>
                <Input
                  value={step.params.fileSaveAs || ''}
                  onChange={(e) => patchParams({ fileSaveAs: e.target.value })}
                  placeholder="writeStatus"
                  className="h-9 font-mono text-xs"
                />
              </div>
            </div>
            )
          })()}

          {step.type === 'FILE_LIST' && (() => {
            const loc = step.params.fileLocation || step.params.fileStorageProvider || 'local'
            return (
            <div className="rounded-xl border border-border/50 bg-muted/10 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <Label>Storage Location</Label>
                <div className="flex items-center gap-2">
                  <Switch
                    id="file-recursive-mode"
                    checked={step.params.fileRecursive === true}
                    onCheckedChange={(v) => patchParams({ fileRecursive: v })}
                  />
                  <Label htmlFor="file-recursive-mode" className="text-xs cursor-pointer">Recursive</Label>
                </div>
              </div>
              <Select
                value={loc}
                onValueChange={(v) => patchParams({ fileLocation: v as 'local' | 'sftp' | 'ftp' | 's3', fileStorageProvider: v as 'local' | 'sftp' | 'ftp' | 's3' })}
              >
                <SelectTrigger className="h-10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="local">Local Disk (Filesystem)</SelectItem>
                  <SelectItem value="sftp">SFTP Server (SSH)</SelectItem>
                  <SelectItem value="ftp">FTP / FTPS Server</SelectItem>
                  <SelectItem value="s3">AWS S3 Bucket</SelectItem>
                </SelectContent>
              </Select>

              {loc !== 'local' && (
                <div className="space-y-1.5">
                  <Label className="text-xs">{loc.toUpperCase()} Session ID (optional)</Label>
                  <Input
                    value={step.params.fileConnectionId || ''}
                    onChange={(e) => patchParams({ fileConnectionId: e.target.value })}
                    placeholder={`Leave empty to use active ${loc.toUpperCase()} session from Files tab`}
                    className="h-9 font-mono text-xs"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <Label>Directory Path</Label>
                <VariableAutocompleteInput
                  value={step.params.filePath || ''}
                  onChange={(v) => patchParams({ filePath: v })}
                  upstreamVariables={upstreamVariables}
                  placeholder={loc !== 'local' ? '/var/data' : 'C:\\data\\rfid_records'}
                  className="h-10 font-mono text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Filter Pattern (optional)</Label>
                  <Input
                    value={step.params.fileFilter ?? step.params.filePattern ?? ''}
                    onChange={(e) => patchParams({ fileFilter: e.target.value, filePattern: e.target.value })}
                    placeholder="*.csv, *.json"
                    className="h-9 font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Save List As</Label>
                  <Input
                    value={step.params.fileSaveAs ?? step.params.fileSaveListAs ?? 'fileList'}
                    onChange={(e) => patchParams({ fileSaveAs: e.target.value, fileSaveListAs: e.target.value })}
                    placeholder="fileList"
                    className="h-9 font-mono text-xs"
                  />
                </div>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Output variables: <code className="font-mono">{'{{' + (step.params.fileSaveAs || step.params.fileSaveListAs || 'fileList') + '}}'}</code> (JSON array of names), <code className="font-mono">{'{{' + (step.params.fileSaveAs || step.params.fileSaveListAs || 'fileList') + 'Count}}'}</code> (count), and <code className="font-mono">{'{{' + (step.params.fileSaveAs || step.params.fileSaveListAs || 'fileList') + 'Paths}}'}</code> (full paths).
              </p>
            </div>
            )
          })()}

          <PowerNodeConfigFields
            step={step}
            patchParams={patchParams}
            upstreamVariables={upstreamVariables}
            host={host}
          />

          {/* Node settings — shared by every non-comment node (n8n "Settings" tab). */}
          {step.type !== 'COMMENT' && (() => {
            const supportsPolicy = nodeSupportsErrorPolicy(step.type)
            const policy = resolveNodePolicy(step.params)
            const retry = supportsPolicy && step.params.retryOnFail === true
            const hasBreakpoint = step.params.breakpoint === true
            const pinnedKeys = step.params.pinnedOutput ? Object.keys(step.params.pinnedOutput) : []
            const hasPinned = pinnedKeys.length > 0
            return (
              <details className="group rounded-xl border border-border/50 bg-muted/10 open:bg-muted/15" open={settingsOpen} onToggle={(e) => setSettingsOpen((e.target as HTMLDetailsElement).open)}>
                <summary className="flex cursor-pointer select-none items-center gap-2 px-4 py-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
                  <Settings2 className="h-4 w-4 text-muted-foreground" />
                  Settings
                  <span className="ml-auto flex items-center gap-1.5 text-[11px] font-normal text-muted-foreground">
                    {hasBreakpoint && <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-rose-600 dark:text-rose-400">breakpoint</span>}
                    {hasPinned && <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-600 dark:text-amber-400">pinned ({pinnedKeys.length})</span>}
                    {retry && <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-600 dark:text-amber-400">retry ×{policy.maxTries}</span>}
                    {supportsPolicy && policy.onError !== 'stop' && (
                      <span className="rounded bg-orange-500/15 px-1.5 py-0.5 text-orange-600 dark:text-orange-400">
                        {policy.onError === 'errorOutput' ? 'error output' : 'continue on error'}
                      </span>
                    )}
                    <ChevronsUpDown className="h-3.5 w-3.5" />
                  </span>
                </summary>
                <div className="space-y-4 border-t border-border/40 px-4 pb-4 pt-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <Label htmlFor="node-breakpoint">Breakpoint</Label>
                      <p className="text-xs text-muted-foreground">Pause execution right before this node runs (F9 on canvas).</p>
                    </div>
                    <Switch
                      id="node-breakpoint"
                      checked={hasBreakpoint}
                      onCheckedChange={(v) => patchParams({ breakpoint: v })}
                    />
                  </div>
                  {hasPinned && (
                    <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                          <Pin className="h-3.5 w-3.5" />
                          Output pinned ({pinnedKeys.length} variable{pinnedKeys.length === 1 ? '' : 's'})
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          Runs reuse the frozen output without executing this node.
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 gap-1 text-xs"
                        onClick={() => patchParams({ pinnedOutput: undefined, pinnedAt: undefined })}
                      >
                        <PinOff className="h-3 w-3" /> Unpin
                      </Button>
                    </div>
                  )}
                  {supportsPolicy && (
                    <>
                      <div className="flex items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <Label htmlFor="node-retry-on-fail">Retry on fail</Label>
                          <p className="text-xs text-muted-foreground">Re-run this node when it throws before giving up.</p>
                        </div>
                        <Switch
                          id="node-retry-on-fail"
                          checked={retry}
                          onCheckedChange={(v) => patchParams({ retryOnFail: v })}
                        />
                      </div>
                      {retry && (
                        <div className="grid grid-cols-2 gap-3 pl-1">
                          <div className="space-y-1">
                            <Label className="text-xs">Max tries</Label>
                            <Input
                              type="number" min={1} max={10}
                              value={step.params.retryMaxTries ?? 3}
                              onChange={(e) => patchParams({ retryMaxTries: Math.min(10, Math.max(1, parseInt(e.target.value) || 1)) })}
                              className="h-9 font-mono text-xs"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Wait between tries (ms)</Label>
                            <Input
                              type="number" min={0} max={60000} step={100}
                              value={step.params.retryWaitMs ?? 1000}
                              onChange={(e) => patchParams({ retryWaitMs: Math.min(60000, Math.max(0, parseInt(e.target.value) || 0)) })}
                              className="h-9 font-mono text-xs"
                            />
                          </div>
                        </div>
                      )}
                      <div className="space-y-1.5">
                        <Label>On error</Label>
                        <Select
                          value={policy.onError}
                          onValueChange={(v) => patchParams({ onError: v as NodeOnError })}
                        >
                          <SelectTrigger className="h-9">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {NODE_ON_ERROR_OPTIONS.map((o) => (
                              <SelectItem key={o.value} value={o.value}>
                                <div className="flex flex-col">
                                  <span>{o.label}</span>
                                  <span className="text-[11px] text-muted-foreground">{o.hint}</span>
                                </div>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <p className="text-xs text-muted-foreground">
                          The error message is always available afterwards as <code className="rounded bg-muted px-1">{'{{lastError}}'}</code> and <code className="rounded bg-muted px-1">{'{{lastErrorNode}}'}</code>.
                        </p>
                      </div>
                    </>
                  )}
                  <div className="space-y-1.5">
                    <Label>Notes</Label>
                    <Textarea
                      value={step.params.notes ?? ''}
                      onChange={(e) => patchParams({ notes: e.target.value })}
                      placeholder="Why this node exists, gotchas, links…"
                      className="min-h-[60px] text-xs"
                    />
                  </div>
                  <div className="space-y-2 border-t border-border/40 pt-3">
                    <Label className="text-xs font-semibold">Appearance</Label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => patchParams({ uiColor: undefined })}
                        className={`rounded-md border px-2 py-0.5 text-[11px] ${!step.params.uiColor ? 'border-primary bg-primary/10 font-medium' : 'border-border/60 text-muted-foreground'}`}
                      >
                        Default
                      </button>
                      {(['blue', 'emerald', 'amber', 'purple', 'cyan', 'rose', 'slate'] as FrameColor[]).map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => patchParams({ uiColor: c })}
                          className={`rounded-md border px-2 py-0.5 text-[11px] capitalize ${step.params.uiColor === c ? 'border-primary bg-primary/15 font-semibold' : 'border-border/60 text-muted-foreground'}`}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label className="text-xs">Emoji (≤4 chars)</Label>
                        <Input
                          value={step.params.uiEmoji ?? ''}
                          maxLength={4}
                          onChange={(e) => patchParams({ uiEmoji: e.target.value.slice(0, 4) })}
                          placeholder="🚀"
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Custom badge (≤12 chars)</Label>
                        <Input
                          value={step.params.uiBadge ?? ''}
                          maxLength={12}
                          onChange={(e) => patchParams({ uiBadge: e.target.value.slice(0, 12) })}
                          placeholder="CRITICAL"
                          className="h-8 font-mono text-xs"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </details>
            )
          })()}
          </div>

          {/* RIGHT PANE: OUTPUT (Live node output JSON tree + error banner) */}
          {showThreePane && (
            <div className="hidden lg:flex w-80 shrink-0 flex-col border-l border-border/50 bg-muted/15">
              <div className="flex items-center justify-between border-b border-border/40 px-3.5 py-2">
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Output ({outputEntries.length})
                </span>
                {currentNodeIo?.durationMs !== undefined && (
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {currentNodeIo.durationMs}ms
                  </span>
                )}
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs">
                {currentNodeIo?.error && (
                  <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-2.5 font-mono text-[11px] text-destructive">
                    {currentNodeIo.error}
                  </div>
                )}
                {outputEntries.length === 0 ? (
                  <div className="py-8 text-center space-y-2 text-[11px] text-muted-foreground">
                    <p>No output captured yet for this node.</p>
                    {onTestStep && step.type !== 'COMMENT' && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 gap-1.5 text-xs"
                        onClick={() => {
                          flushDraft()
                          onTestStep(step.id)
                        }}
                      >
                        <Play className="h-3 w-3 fill-current" />
                        Test Step Now
                      </Button>
                    )}
                  </div>
                ) : (
                  outputEntries.map(([k, v]) => {
                    let parsed: unknown = null
                    const trimmed = v.trim()
                    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
                      try {
                        parsed = JSON.parse(trimmed)
                      } catch {
                        parsed = null
                      }
                    }
                    return (
                      <div key={k} className="rounded-lg border border-border/50 bg-background/85 p-2.5 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-semibold text-primary truncate">
                            {k}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard.writeText(v)
                              toast.success(`Copied ${k}`)
                            }}
                            className="text-muted-foreground hover:text-foreground"
                            title="Copy value"
                          >
                            <Copy className="h-3 w-3" />
                          </button>
                        </div>
                        {parsed !== null && typeof parsed === 'object' ? (
                          <div className="max-h-56 overflow-auto pt-0.5">
                            <JsonTree data={parsed as Record<string, unknown> | unknown[]} />
                          </div>
                        ) : (
                          <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-all font-mono text-[10.5px] text-foreground/85">
                            {v}
                          </pre>
                        )}
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="px-6 py-3.5 border-t border-border/50 shrink-0">
          <Button variant="outline" onClick={() => handleOpenChange(false)}>
            Close
          </Button>
          <Button onClick={() => handleOpenChange(false)}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
})
