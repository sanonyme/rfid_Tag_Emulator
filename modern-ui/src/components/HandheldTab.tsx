import { useState, useRef, useEffect, useMemo, useCallback } from 'react'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Label } from './ui/label'
import { ExpandableTagField } from './ExpandableTagField'
import { ScrollArea } from './ui/scroll-area'
import { Badge } from './ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs'
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip'
import {
  Smartphone,
  Zap,
  Server,
  Plus,
  Trash2,
  Info,
  Settings2,
  Hash,
  FileCode2,
  Copy,
  Check,
  Download,
  Search,
  X,
  Eraser,
  ChevronDown,
  ChevronUp,
  LayoutGrid,
  Maximize2,
  Play,
  Square,
  Activity,
} from 'lucide-react'
import { toast } from 'sonner'
import { HandheldServerClient } from '@/lib/tcp-client'
import { useSettings } from '@/lib/settings-context'
import { formatTime, cn } from '@/lib/utils'
import { TagPresetMenu, type TagPresetMenuHandle } from './TagPresetMenu'
import { TagSchemeGenerator } from './TagSchemeGenerator'
import { InditexTempeGenerator } from './InditexTempeGenerator'
import { TagListSummary } from './TagListSummary'
import { EpcListPeek } from './EpcListPeek'
import { SendButton, LoopSendButton } from './SendControls'
import { handheldAccent } from '@/lib/handheld-colors'
import { useTagListShortcuts } from '@/lib/tag-list-shortcuts'
import { publishStatus, clearStatus, handheldKey } from '@/lib/workspace-status'
import { InterTagDelayInput } from '@/components/InterTagDelayInput'
import { parseInterTagDelayMs } from '@/lib/automation-template'
import { emitWorkshopActivity } from '@/lib/workshop-activity'
import { Switch } from '@/components/ui/switch'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'
import { getLogColorClass } from '@/lib/log-colors'
import { LogThemeSelector } from './LogThemeSelector'
import {
  getHandheldFullActivityLog,
  setHandheldFullActivityLog,
  shouldAppendHandheldLogLine,
} from '@/lib/handheld-log-settings'
import {
  countEpcTagsFromText,
  countHandheldSlotTags,
  countUpcTagsFromText,
} from '@/lib/tag-list-count'
import {
  countHandheldRecipeTags,
  handheldRecipeFromSlot,
  iterateHandheldTags,
} from '@/lib/handheld-tag-iterate'
import { useDebouncedValue } from '@/lib/use-debounced-value'
import { DELAY_QUICK_PRESETS } from '@/lib/fixed-tab-utils'

const MAX_HANDHELD_LOG_LINES = 500

export interface HandheldSlot {
  id: string
  port: number
  upcList: string
  epcList: string
  /** Starting SGTIN-96 serial for each UPC line (serials still increment within a line by count). Defaults to "1". */
  startSerial?: string
}

interface HandheldTabProps {
  slots: HandheldSlot[]
  setSlots: (slots: HandheldSlot[]) => void
  /** Milliseconds between handheld tag broadcasts (separate from fixed reader delay). */
  handheldDelay: string
  setHandheldDelay: (value: string) => void
  /** RSSI string applied to each emitted handheld tag (matches Fixed tab signal strength). */
  rssi: string
}

type StageViewMode = 'focus' | 'grid'
type TagEditorLayout = 'split' | 'upc' | 'epc'

const DEFAULT_PORT = 10472

/** Stable key so loop mode can detect list / serial changes between rounds. */
function handheldSlotParseKey(
  s: HandheldSlot,
  rssi: string,
  serialContinuesAcrossUpcLines: boolean,
): string {
  return `${s.upcList}\0${s.epcList}\0${s.startSerial ?? '1'}\0${serialContinuesAcrossUpcLines ? '1' : '0'}\0${rssi}`
}

// Cache HandheldServerClient per port to avoid duplicate event listeners
const clientCache = new Map<number, HandheldServerClient>()
function getClient(port: number): HandheldServerClient {
  if (!clientCache.has(port)) {
    clientCache.set(port, new HandheldServerClient(port))
  }
  return clientCache.get(port)!
}

export function HandheldTab({
  slots,
  setSlots,
  handheldDelay,
  setHandheldDelay,
  rssi,
}: HandheldTabProps) {
  const { settings } = useSettings()
  const serialContinuesAcrossUpcLines = settings.handheldSerialContinuesAcrossUpcLines
  const [log, setLog] = useState<string[]>([])
  const [logFilter, setLogFilter] = useState('')
  const [logPortFilter, setLogPortFilter] = useState<number | 'all'>('all')
  const [logCollapsed, setLogCollapsed] = useState(false)
  const [sendingPorts, setSendingPorts] = useState<Set<number>>(new Set())
  const [runningPorts, setRunningPorts] = useState<Set<number>>(new Set())
  const [sessionSent, setSessionSent] = useState(0)
  const [fullActivityLog, setFullActivityLog] = useState(() => getHandheldFullActivityLog())
  const [selectedSlotId, setSelectedSlotId] = useState<string>(() => slots[0]?.id ?? '')
  const [stageView, setStageView] = useState<StageViewMode>('grid')
  const [tagLayout, setTagLayout] = useState<TagEditorLayout>('split')
  const [localIp, setLocalIp] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const logEndRef = useRef<HTMLDivElement>(null)
  const logScrollRef = useRef<HTMLDivElement>(null)
  const loopCancelRef = useRef<Set<number>>(new Set())
  const slotsRef = useRef(slots)
  slotsRef.current = slots
  const rssiRef = useRef(rssi)
  rssiRef.current = rssi
  const fullActivityLogRef = useRef(fullActivityLog)
  fullActivityLogRef.current = fullActivityLog
  const handheldDelayRef = useRef(handheldDelay)
  handheldDelayRef.current = handheldDelay
  const serialContinuesRef = useRef(serialContinuesAcrossUpcLines)
  serialContinuesRef.current = serialContinuesAcrossUpcLines

  const debouncedSlots = useDebouncedValue(slots, 200)
  const slotTagCounts = useMemo(() => {
    const map = new Map<string, { upc: number; epc: number; total: number }>()
    for (const s of debouncedSlots) {
      const upc = countUpcTagsFromText(s.upcList)
      const epc = countEpcTagsFromText(s.epcList)
      map.set(s.id, { upc, epc, total: upc + epc })
    }
    return map
  }, [debouncedSlots])

  const anySlotHasTags = useMemo(
    () => debouncedSlots.some((s) => countHandheldSlotTags(s) > 0),
    [debouncedSlots],
  )

  const activeSlot = useMemo(
    () => slots.find((s) => s.id === selectedSlotId) ?? slots[0] ?? null,
    [selectedSlotId, slots],
  )

  useEffect(() => {
    if (activeSlot && activeSlot.id !== selectedSlotId) {
      setSelectedSlotId(activeSlot.id)
    }
  }, [activeSlot, selectedSlotId])

  // Auto-detect this PC's LAN IPv4 address for copyable VSBL Debug endpoints
  useEffect(() => {
    let alive = true
    window.electronAPI?.netScanGetInterfaces?.()
      .then((res) => {
        if (!alive) return
        if (res.ok && res.interfaces?.[0]?.address) {
          setLocalIp(res.interfaces[0].address)
        }
      })
      .catch(() => {
        /* ignore in browser preview */
      })
    return () => {
      alive = false
    }
  }, [])

  const copyText = useCallback(async (text: string, key: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(key)
      window.setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 1500)
      toast.success(msg)
    } catch {
      toast.error('Clipboard copy failed')
    }
  }, [])

  const addLog = useCallback((message: string, port?: number) => {
    if (!shouldAppendHandheldLogLine(message, fullActivityLogRef.current)) return
    const prefix = port !== undefined ? `[${port}] ` : ''
    setLog((prev) =>
      [...prev, `[${formatTime()}] ${prefix}${message}`].slice(-MAX_HANDHELD_LOG_LINES),
    )
  }, [])

  useEffect(() => {
    if (logCollapsed) return
    const viewport = logScrollRef.current?.querySelector<HTMLElement>(
      '[data-radix-scroll-area-viewport]',
    )
    if (viewport) {
      viewport.scrollTop = viewport.scrollHeight
      return
    }
    logEndRef.current?.scrollIntoView({ block: 'nearest' })
  }, [log, logCollapsed])

  const addSlot = () => {
    const maxPort = slots.length > 0 ? Math.max(...slots.map((s) => s.port)) : DEFAULT_PORT
    const newPort = maxPort + 1
    const nextSlot: HandheldSlot = {
      id: crypto.randomUUID(),
      port: newPort,
      upcList: '',
      epcList: '',
      startSerial: '1',
    }
    setSlots([...slots, nextSlot])
    setSelectedSlotId(nextSlot.id)
  }

  const removeSlot = (id: string) => {
    if (slots.length <= 1) return
    const slot = slots.find((s) => s.id === id)
    if (slot) {
      if (runningPorts.has(slot.port)) {
        getClient(slot.port).shutdown()
        setRunningPorts((prev) => {
          const next = new Set(prev)
          next.delete(slot.port)
          return next
        })
      }
      clearStatus(handheldKey(slot.port))
    }
    const remaining = slots.filter((s) => s.id !== id)
    setSlots(remaining)
    if (selectedSlotId === id && remaining[0]) {
      setSelectedSlotId(remaining[0].id)
    }
  }

  const updateSlot = (id: string, updates: Partial<Omit<HandheldSlot, 'id'>>) => {
    setSlots(slots.map((s) => (s.id === id ? { ...s, ...updates } : s)))
  }

  const handleStartServer = async (port: number) => {
    const client = getClient(port)
    publishStatus(handheldKey(port), { status: 'connecting', port, label: `HH :${port}` })
    try {
      await new Promise<void>((resolve, reject) => {
        const timeoutId = window.setTimeout(
          () => reject(new Error('Server start timed out')),
          15_000,
        )
        client.start(
          (msg) => {
            window.clearTimeout(timeoutId)
            addLog(msg, port)
            setRunningPorts((prev) => new Set([...prev, port]))
            publishStatus(handheldKey(port), { status: 'connected', port, label: `HH :${port}` })
            resolve()
          },
          (err) => {
            window.clearTimeout(timeoutId)
            addLog(`Error: ${err}`, port)
            publishStatus(handheldKey(port), { status: 'error', port, error: err })
            reject(new Error(err))
          },
        )
      })
    } catch {
      setRunningPorts((prev) => {
        const next = new Set(prev)
        next.delete(port)
        return next
      })
      clearStatus(handheldKey(port))
    }
  }

  const handleStopServer = (port: number) => {
    const client = getClient(port)
    client.shutdown()
    setRunningPorts((prev) => {
      const next = new Set(prev)
      next.delete(port)
      return next
    })
    addLog(`Server stopped on port ${port}`, port)
    clearStatus(handheldKey(port))
  }

  const runSendWorkflow = async (slotId: string, opts?: { loop?: boolean }) => {
    const slot = slotsRef.current.find((s) => s.id === slotId)
    if (!slot) return
    const port = slot.port
    loopCancelRef.current.delete(port)

    const client = getClient(port)
    const running = await client.isRunning()
    if (!running) {
      addLog('Error: Handheld server is not running. Click Start Server first.', port)
      return
    }

    const startedRepeat = opts?.loop === true
    const recipe = handheldRecipeFromSlot(slot, rssiRef.current, serialContinuesRef.current)
    const tagCount = countHandheldRecipeTags(recipe)
    if (tagCount === 0) {
      addLog('Error: No EPCs generated', port)
      return
    }

    if (startedRepeat) {
      addLog(`Loop send started on port ${port}. Use Stop send to end.`, port)
    } else {
      addLog(`Sending ${tagCount.toLocaleString()} EPC(s) to handheld on port ${port}...`, port)
    }

    setSendingPorts((prev) => new Set([...prev, port]))
    publishStatus(handheldKey(port), {
      status: 'sending',
      port,
      detail: startedRepeat
        ? 'loop send'
        : `sending ${tagCount.toLocaleString()} tag${tagCount === 1 ? '' : 's'}`,
    })

    const fatalFinish = (msg: string) =>
      loopCancelRef.current.has(port) ||
      /no handheld connected|cancelled by user|^stopped:/i.test(msg)

    let round = 0
    let cachedRecipe: ReturnType<typeof handheldRecipeFromSlot> | null = null
    let cachedParseKey = ''

    while (!loopCancelRef.current.has(port)) {
      const cur = slotsRef.current.find((s) => s.id === slotId)
      if (!cur) {
        addLog('Slot removed; stopping send.', port)
        break
      }

      const parseKey = handheldSlotParseKey(cur, rssiRef.current, serialContinuesRef.current)
      if (parseKey !== cachedParseKey) {
        cachedRecipe = handheldRecipeFromSlot(cur, rssiRef.current, serialContinuesRef.current)
        cachedParseKey = parseKey
      }
      const roundRecipe = cachedRecipe!
      const roundTagCount = countHandheldRecipeTags(roundRecipe)
      if (roundTagCount === 0) {
        addLog('Error: No EPCs (list empty); stopping.', port)
        break
      }

      if (!(await client.isRunning())) {
        addLog('Handheld server stopped; ending send.', port)
        break
      }

      round++
      if (startedRepeat) {
        addLog(`— Round ${round} (${roundTagCount.toLocaleString()} tag(s)) —`, port)
      }

      let completeMsg = ''
      await new Promise<void>((resolve) => {
        let settled = false
        const finish = () => {
          if (!settled) {
            settled = true
            resolve()
          }
        }
        client.sendRecipe(
          roundRecipe,
          parseInterTagDelayMs(handheldDelayRef.current, handheldDelayRef.current, 0),
          (progress) => {
            if (fullActivityLogRef.current) addLog(progress, port)
          },
          (complete) => {
            completeMsg = complete
            addLog(complete, port)
            finish()
          },
          fullActivityLogRef.current,
        )
      })

      if (fatalFinish(completeMsg)) break
      if (completeMsg.startsWith('Broadcasted')) {
        setSessionSent((prev) => prev + roundTagCount)
        emitWorkshopActivity({
          kind: 'tags-sent',
          count: roundTagCount,
          source: 'handheld',
          epc: iterateHandheldTags(roundRecipe).next().value?.epc,
        })
      }
      if (!startedRepeat) break
    }

    if (startedRepeat && round > 0) {
      addLog(
        loopCancelRef.current.has(port)
          ? 'Loop send stopped.'
          : 'Loop send ended (no handheld / error).',
        port,
      )
    }

    const userCancelled = loopCancelRef.current.has(port)
    loopCancelRef.current.delete(port)
    setSendingPorts((prev) => {
      const next = new Set(prev)
      next.delete(port)
      return next
    })
    publishStatus(handheldKey(port), { status: 'connected', port, detail: undefined })

    if (startedRepeat && userCancelled) {
      toast.info('Loop send stopped')
    }
  }

  const handleSendToSlot = async (slot: HandheldSlot, sendOpts?: { loop?: boolean }) => {
    await runSendWorkflow(slot.id, sendOpts)
  }

  const handleSendAll = async () => {
    const slotsWithTags = slots.filter((s) => countHandheldSlotTags(s) > 0)
    if (slotsWithTags.length === 0) {
      addLog('Error: No slots have tags to send')
      return
    }

    const notRunning = slotsWithTags.filter((s) => !runningPorts.has(s.port))
    if (notRunning.length > 0) {
      addLog(`Error: Start server on port(s) ${notRunning.map((s) => s.port).join(', ')} first`)
      return
    }

    addLog(`Sending to ${slotsWithTags.length} handheld(s) in parallel...`)
    await Promise.all(slotsWithTags.map((slot) => handleSendToSlot(slot)))
  }

  const handleStopSend = (port: number) => {
    loopCancelRef.current.add(port)
    getClient(port).cancelSend()
    addLog('Stop requested.', port)
  }

  const handleStartAll = async () => {
    for (const slot of slots) {
      void handleStartServer(slot.port)
      await new Promise((r) => setTimeout(r, 200))
    }
  }

  const handleStopAll = () => {
    for (const slot of slots) {
      handleStopServer(slot.port)
    }
  }

  const handleExportLog = () => {
    if (log.length === 0) return
    const blob = new Blob([log.join('\n')], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `handheld-log-${formatTime().replace(/[:/]/g, '-')}.txt`
    a.click()
    URL.revokeObjectURL(url)
    toast.success('Handheld log exported')
  }

  const filteredLog = useMemo(() => {
    const q = logFilter.trim().toLowerCase()
    return log.filter((line) => {
      if (logPortFilter !== 'all' && !line.includes(`[${logPortFilter}]`)) return false
      if (q && !line.toLowerCase().includes(q)) return false
      return true
    })
  }, [log, logFilter, logPortFilter])

  const anySending = sendingPorts.size > 0
  const logIdle = log.length === 0
  const endpointHost = localIp || 'YOUR_PC_IP'

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-border/60 bg-card/50 shadow-sm lg:flex-row">
      {/* ══════════════════════════════════════════════════════════════════════
          LEFT RAIL: Handheld Fleet Roster, Timing & Bulk Controls
         ══════════════════════════════════════════════════════════════════════ */}
      <aside
        data-tour="tour-handheld-toolbar"
        className="flex w-full shrink-0 flex-col border-b border-border/60 bg-card/85 lg:w-[332px] xl:w-[356px] lg:border-b-0 lg:border-r min-h-0 max-h-[46vh] lg:max-h-none"
      >
        {/* Rail Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/50 px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
              {anySending && (
                <span className="lan-blip-ping absolute inset-0 rounded-lg bg-primary/40" />
              )}
              <Smartphone className="relative h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold leading-tight">Handheld Fleet</h2>
              <p className="truncate text-[11px] text-muted-foreground">
                {runningPorts.size}/{slots.length} listening · VSBL TCP
              </p>
            </div>
          </div>

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={addSlot}
            className="h-7 gap-1 rounded-lg px-2 text-xs shrink-0"
            title="Add another handheld TCP server slot"
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </Button>
        </div>

        {/* Scrollable Rail Body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3.5 space-y-3.5">
          {/* Fleet Slots Roster */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                Server Slots ({slots.length})
              </span>
              {sessionSent > 0 && (
                <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                  {sessionSent.toLocaleString()} sent
                </span>
              )}
            </div>

            <div className="space-y-1.5">
              {slots.map((slot) => {
                const isRunning = runningPorts.has(slot.port)
                const isSending = sendingPorts.has(slot.port)
                const isSelected = activeSlot?.id === slot.id && stageView === 'focus'
                const accent = handheldAccent(slot.port || slot.id)
                const counts = slotTagCounts.get(slot.id) ?? { upc: 0, epc: 0, total: 0 }

                return (
                  <div
                    key={slot.id}
                    onClick={() => {
                      setSelectedSlotId(slot.id)
                      if (stageView === 'grid') setStageView('focus')
                    }}
                    className={cn(
                      'group relative flex items-center justify-between gap-2 overflow-hidden rounded-xl border p-2.5 pl-3 transition-all cursor-pointer',
                      isSelected
                        ? 'border-primary/50 bg-primary/[0.06] shadow-xs'
                        : 'border-border/55 bg-background/75 hover:border-border hover:bg-background',
                    )}
                  >
                    {/* Per-port accent edge bar */}
                    <span
                      aria-hidden
                      className="absolute inset-y-0 left-0 w-1"
                      style={{ backgroundColor: accent.color }}
                    />

                    <div className="flex min-w-0 items-center gap-2.5">
                      <div
                        className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                        style={{
                          backgroundColor: accent.tint,
                          color: accent.color,
                          boxShadow: `inset 0 0 0 1px ${accent.ring}`,
                        }}
                      >
                        {isSending && (
                          <span
                            className="lan-blip-ping absolute inset-0 rounded-lg"
                            style={{ backgroundColor: accent.tint }}
                          />
                        )}
                        <Smartphone className="relative h-3.5 w-3.5" />
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-semibold text-foreground">
                            :{slot.port}
                          </span>
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 rounded-full px-1.5 py-0 text-[9.5px] font-medium',
                              isSending
                                ? 'bg-primary/15 text-primary'
                                : isRunning
                                  ? 'bg-[hsl(var(--success)/0.14)] text-[hsl(var(--success))]'
                                  : 'bg-muted text-muted-foreground',
                            )}
                          >
                            <span
                              className={cn(
                                'h-1.5 w-1.5 rounded-full',
                                isSending
                                  ? 'bg-primary animate-pulse'
                                  : isRunning
                                    ? 'bg-[hsl(var(--success))]'
                                    : 'bg-muted-foreground/50',
                              )}
                            />
                            {isSending ? 'Sending' : isRunning ? 'Listening' : 'Idle'}
                          </span>
                        </div>
                        <p className="font-mono text-[10px] text-muted-foreground tabular-nums">
                          {counts.total.toLocaleString()} tag{counts.total === 1 ? '' : 's'}
                        </p>
                      </div>
                    </div>

                    {/* Quick per-slot actions */}
                    <div
                      className="flex shrink-0 items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Button
                        type="button"
                        variant={isRunning ? 'secondary' : 'outline'}
                        size="icon"
                        className="h-7 w-7 rounded-md"
                        onClick={() =>
                          isRunning ? handleStopServer(slot.port) : void handleStartServer(slot.port)
                        }
                        title={isRunning ? `Stop server :${slot.port}` : `Start server :${slot.port}`}
                      >
                        {isRunning ? (
                          <Square className="h-3 w-3 fill-current" />
                        ) : (
                          <Play className="h-3 w-3 fill-current" />
                        )}
                      </Button>

                      {isRunning && (
                        <Button
                          type="button"
                          variant={isSending ? 'destructive' : 'ghost'}
                          size="icon"
                          className="h-7 w-7 rounded-md"
                          disabled={!isSending && counts.total === 0}
                          onClick={() =>
                            isSending
                              ? handleStopSend(slot.port)
                              : void handleSendToSlot(slot, { loop: false })
                          }
                          title={isSending ? 'Stop sending' : `Quick send to :${slot.port}`}
                        >
                          {isSending ? (
                            <Square className="h-3 w-3 fill-current" />
                          ) : (
                            <Zap className="h-3.5 w-3.5 text-primary" />
                          )}
                        </Button>
                      )}

                      {slots.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 rounded-md text-muted-foreground hover:text-destructive"
                          onClick={() => removeSlot(slot.id)}
                          aria-label={`Remove port ${slot.port}`}
                          title={`Remove port ${slot.port}`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Broadcast Timing & Endpoint Helper */}
          <div className="space-y-3 rounded-xl border border-border/50 bg-muted/15 p-3">
            <span className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
              Broadcast Settings
            </span>

            {/* Inter-tag Delay + Quick Presets */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="handheld-inter-tag-delay" className="text-xs font-medium">
                  Inter-tag Delay
                </Label>
                <div className="flex items-center gap-1">
                  {DELAY_QUICK_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setHandheldDelay(preset)}
                      className={cn(
                        'rounded px-1.5 py-0.5 font-mono text-[10px] transition-colors',
                        handheldDelay.trim() === preset
                          ? 'bg-primary/15 text-primary font-semibold'
                          : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                      )}
                    >
                      {preset}ms
                    </button>
                  ))}
                </div>
              </div>
              <div className="relative">
                <InterTagDelayInput
                  id="handheld-inter-tag-delay"
                  value={handheldDelay}
                  onValueChange={setHandheldDelay}
                  className="h-8 rounded-lg border-border/60 bg-background pe-10 font-mono text-xs shadow-none"
                />
                <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 font-mono text-[10px] text-muted-foreground">
                  ms
                </span>
              </div>
            </div>

            {/* VSBL Debug Endpoint Copy Helper */}
            {activeSlot && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-border/50 bg-background/80 px-2.5 py-1.5">
                <div className="min-w-0">
                  <p className="text-[10px] text-muted-foreground">VSBL Debug target</p>
                  <p className="truncate font-mono text-[11px] font-medium text-foreground">
                    {endpointHost}:{activeSlot.port}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 shrink-0"
                  onClick={() =>
                    void copyText(
                      `${endpointHost}:${activeSlot.port}`,
                      `endpoint-${activeSlot.port}`,
                      `Copied ${endpointHost}:${activeSlot.port}`,
                    )
                  }
                  title="Copy endpoint"
                >
                  {copiedId === `endpoint-${activeSlot.port}` ? (
                    <Check className="h-3.5 w-3.5 text-[hsl(var(--success))]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Sticky Bulk Fleet Controls Footer */}
        <div className="shrink-0 space-y-2 border-t border-border/50 bg-muted/20 p-3">
          <div className="grid grid-cols-2 gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 rounded-lg bg-background text-xs"
              onClick={() => void handleStartAll()}
            >
              <Play className="h-3 w-3 fill-current" />
              Start All
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 rounded-lg bg-background text-xs"
              onClick={handleStopAll}
              disabled={runningPorts.size === 0}
            >
              <Square className="h-3 w-3 fill-current" />
              Stop All
            </Button>
          </div>
          <SendButton
            ripple
            size="sm"
            label={`Send All (${slots.length})`}
            onClick={() => void handleSendAll()}
            disabled={sendingPorts.size > 0 || !anySlotHasTags}
            className="h-9 w-full text-xs"
          />
        </div>
      </aside>

      {/* ══════════════════════════════════════════════════════════════════════
          RIGHT STAGE: Focused Slot Workbench / Multi-Slot Grid + Activity Log
         ══════════════════════════════════════════════════════════════════════ */}
      <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background/45">
        {/* Stage Header Bar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/50 bg-card/70 px-4 py-2">
          {stageView === 'focus' && activeSlot ? (
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: handheldAccent(activeSlot.port || activeSlot.id).color }}
              />
              <span className="text-xs font-semibold">Port</span>
              <Input
                type="number"
                value={activeSlot.port}
                disabled={runningPorts.has(activeSlot.port)}
                onChange={(e) =>
                  updateSlot(activeSlot.id, {
                    port: parseInt(e.target.value, 10) || DEFAULT_PORT,
                  })
                }
                min={1024}
                max={65535}
                className="h-7 w-24 rounded-md border-border/60 bg-background px-2 font-mono text-xs shadow-none"
                aria-label="Handheld listen port"
                title={
                  runningPorts.has(activeSlot.port)
                    ? 'Stop server to change port'
                    : 'TCP listen port for VSBL Debug'
                }
              />
              <Button
                type="button"
                size="sm"
                variant={runningPorts.has(activeSlot.port) ? 'outline' : 'default'}
                onClick={() =>
                  runningPorts.has(activeSlot.port)
                    ? handleStopServer(activeSlot.port)
                    : void handleStartServer(activeSlot.port)
                }
                className="h-7 gap-1.5 rounded-md px-2.5 text-xs"
              >
                <Server className="h-3 w-3" />
                {runningPorts.has(activeSlot.port) ? 'Stop Server' : 'Start Server'}
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <LayoutGrid className="h-3.5 w-3.5 text-primary" />
              <span className="text-xs font-semibold">All Handheld Slots ({slots.length})</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {/* Split / UPC / EPC focus toggle in Focus mode */}
            {stageView === 'focus' && activeSlot && (
              <div
                data-tour="tour-handheld-input-modes"
                className="inline-flex items-center rounded-lg border border-border/60 bg-background/80 p-0.5 text-[10.5px]"
              >
                {(
                  [
                    { id: 'split', label: 'Split' },
                    {
                      id: 'upc',
                      label: `UPC${(slotTagCounts.get(activeSlot.id)?.upc ?? 0) > 0 ? ` (${slotTagCounts.get(activeSlot.id)?.upc})` : ''}`,
                    },
                    {
                      id: 'epc',
                      label: `EPC${(slotTagCounts.get(activeSlot.id)?.epc ?? 0) > 0 ? ` (${slotTagCounts.get(activeSlot.id)?.epc})` : ''}`,
                    },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTagLayout(opt.id)}
                    className={cn(
                      'rounded-md px-2 py-0.5 font-medium transition-colors',
                      tagLayout === opt.id
                        ? 'bg-primary text-primary-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            {/* Focus vs Grid switcher */}
            <div className="inline-flex items-center rounded-lg border border-border/60 bg-background/80 p-0.5 text-[10.5px]">
              <button
                type="button"
                onClick={() => setStageView('focus')}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium transition-colors',
                  stageView === 'focus'
                    ? 'bg-primary/15 text-primary'
                    : 'text-muted-foreground hover:text-foreground',
                )}
                title="Focus one handheld slot with full split UPC/EPC editors"
              >
                <Maximize2 className="h-3 w-3" />
                Focus
              </button>
              <button
                type="button"
                onClick={() => setStageView('grid')}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium transition-colors',
                  stageView === 'grid'
                    ? 'bg-primary/15 text-primary'
                    : 'text-muted-foreground hover:text-foreground',
                )}
                title="Show all handheld slots side-by-side"
              >
                <LayoutGrid className="h-3 w-3" />
                Grid
              </button>
            </div>
          </div>
        </div>

        {/* Main Workspace Area (Focus Workbench OR Multi-Slot Grid) */}
        <div
          data-tour="tour-handheld-slots"
          className={cn(
            'flex min-h-0 flex-col overflow-hidden',
            logIdle || logCollapsed ? 'flex-1' : 'flex-[1.2]',
          )}
        >
          {stageView === 'focus' && activeSlot ? (
            <FocusedHandheldWorkbench
              slot={activeSlot}
              tagLayout={tagLayout}
              isRunning={runningPorts.has(activeSlot.port)}
              isSending={sendingPorts.has(activeSlot.port)}
              tagCounts={slotTagCounts.get(activeSlot.id) ?? { upc: 0, epc: 0, total: 0 }}
              delayMs={parseInterTagDelayMs(handheldDelay, handheldDelay, 0)}
              onUpdate={(updates) => updateSlot(activeSlot.id, updates)}
              onSendOnce={() => void handleSendToSlot(activeSlot, { loop: false })}
              onLoopSend={() => void handleSendToSlot(activeSlot, { loop: true })}
              onStopSend={() => handleStopSend(activeSlot.port)}
            />
          ) : (
            <ScrollArea className="min-h-0 flex-1 p-3.5">
              <div
                className="grid gap-3.5"
                style={{
                  gridTemplateColumns: `repeat(auto-fill, minmax(${slots.length === 1 ? '420px' : '350px'}, 1fr))`,
                }}
              >
                {slots.map((slot) => (
                  <HandheldGridCard
                    key={slot.id}
                    slot={slot}
                    isRunning={runningPorts.has(slot.port)}
                    isSending={sendingPorts.has(slot.port)}
                    tagCount={slotTagCounts.get(slot.id)?.total ?? 0}
                    onUpdate={(updates) => updateSlot(slot.id, updates)}
                    onRemove={() => removeSlot(slot.id)}
                    onStart={() => void handleStartServer(slot.port)}
                    onStop={() => handleStopServer(slot.port)}
                    onSendOnce={() => void handleSendToSlot(slot, { loop: false })}
                    onLoopSend={() => void handleSendToSlot(slot, { loop: true })}
                    onStopSend={() => handleStopSend(slot.port)}
                    onFocus={() => {
                      setSelectedSlotId(slot.id)
                      setStageView('focus')
                    }}
                    canRemove={slots.length > 1}
                  />
                ))}
              </div>
            </ScrollArea>
          )}
        </div>

        {/* ── Live Activity Log Console ── */}
        <div
          data-tour="tour-handheld-log"
          className={cn(
            'flex flex-col overflow-hidden border-t border-border/60 bg-card/60',
            logIdle || logCollapsed ? 'shrink-0' : 'min-h-[145px] flex-[0.8]',
          )}
        >
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/40 bg-muted/15 px-3.5 py-2">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setLogCollapsed((c) => !c)}
                disabled={logIdle}
                className="flex items-center gap-2 text-xs font-semibold text-foreground disabled:cursor-default"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-background/80 ring-1 ring-border/50">
                  <Activity className="h-3.5 w-3.5 text-primary" />
                </span>
                <span>Activity Log</span>
                {!logIdle && (
                  <span className="rounded-full bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground tabular-nums">
                    {log.length}
                  </span>
                )}
                {anySending && (
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
                  </span>
                )}
              </button>

              {/* Port filter pills when multiple slots exist */}
              {!logIdle && !logCollapsed && slots.length > 1 && (
                <div className="hidden md:inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setLogPortFilter('all')}
                    className={cn(
                      'rounded-md px-1.5 py-0.5 font-mono text-[10px] transition-colors',
                      logPortFilter === 'all'
                        ? 'bg-primary/15 text-primary font-semibold'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    All
                  </button>
                  {slots.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setLogPortFilter(s.port)}
                      className={cn(
                        'rounded-md px-1.5 py-0.5 font-mono text-[10px] transition-colors',
                        logPortFilter === s.port
                          ? 'bg-primary/15 text-primary font-semibold'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      :{s.port}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {!logIdle && !logCollapsed && (
                <div className="relative mr-1 hidden sm:block">
                  <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={logFilter}
                    onChange={(e) => setLogFilter(e.target.value)}
                    placeholder="Filter log…"
                    className="h-7 w-32 pl-6 pr-6 text-[11px] bg-background"
                  />
                  {logFilter && (
                    <button
                      type="button"
                      onClick={() => setLogFilter('')}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              )}

              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-foreground"
                    title="Log Settings"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-56 p-3" align="end" sideOffset={8}>
                  <div className="space-y-4">
                    <h4 className="text-sm font-medium leading-none">Log Settings</h4>
                    <div className="flex items-center justify-between gap-2">
                      <Label
                        htmlFor="handheld-detail-logs"
                        className="cursor-pointer text-xs font-medium text-muted-foreground"
                        title="Off: only VSBL client connect/disconnect counts and errors. On: all send activity."
                      >
                        Full activity log
                      </Label>
                      <Switch
                        id="handheld-detail-logs"
                        checked={fullActivityLog}
                        onCheckedChange={(v) => {
                          setFullActivityLog(v)
                          setHandheldFullActivityLog(v)
                        }}
                      />
                    </div>
                    <LogThemeSelector />
                  </div>
                </PopoverContent>
              </Popover>

              {log.length > 0 && (
                <>
                  <Button
                    onClick={() => void copyText(log.join('\n'), 'hh-log', 'Log copied to clipboard')}
                    variant="ghost"
                    size="sm"
                    className="h-7 gap-1 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                    title="Copy log"
                  >
                    {copiedId === 'hh-log' ? (
                      <Check className="h-3 w-3 text-[hsl(var(--success))]" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    <span className="hidden md:inline">Copy</span>
                  </Button>
                  <Button
                    onClick={handleExportLog}
                    variant="ghost"
                    size="sm"
                    className="h-7 gap-1 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                    title="Export log"
                  >
                    <Download className="h-3 w-3" />
                    <span className="hidden md:inline">Export</span>
                  </Button>
                  <Button
                    onClick={() => {
                      setLog([])
                      setLogFilter('')
                      setLogPortFilter('all')
                    }}
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-[11px] text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    title="Clear log"
                  >
                    Clear
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-foreground"
                    onClick={() => setLogCollapsed((c) => !c)}
                    title={logCollapsed ? 'Expand console' : 'Collapse console'}
                  >
                    {logCollapsed ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </Button>
                </>
              )}
            </div>
          </div>

          {logIdle ? (
            <div className="px-4 py-2 font-mono text-[11px] text-muted-foreground/70">
              — standby · start a handheld server and connect VSBL Debug —
            </div>
          ) : logCollapsed ? null : (
            <ScrollArea ref={logScrollRef} className="min-h-0 flex-1 bg-muted/10">
              <div className="space-y-0.5 p-2.5 font-mono text-xs">
                {filteredLog.length === 0 ? (
                  <p className="py-4 text-center font-sans text-xs text-muted-foreground">
                    No activity log entries match your filter.
                  </p>
                ) : (
                  filteredLog.map((line, i) => {
                    const colorClass = getLogColorClass(
                      line,
                      settings.logColorsEnabled,
                      settings.logTheme,
                    )
                    return (
                      <div
                        key={i}
                        className={cn(
                          'rounded-md px-2 py-1 transition-colors hover:bg-accent/35',
                          colorClass,
                          !logFilter && logPortFilter === 'all' && i === filteredLog.length - 1 && 'animate-log-new',
                        )}
                      >
                        {line}
                      </div>
                    )
                  })
                )}
                <div ref={logEndRef} />
              </div>
            </ScrollArea>
          )}
        </div>
      </section>
    </div>
  )
}

// ── Focused Single-Slot Dual Workbench (matches FixedTab ergonomics) ─────────

function FocusedHandheldWorkbench({
  slot,
  tagLayout,
  isRunning,
  isSending,
  tagCounts,
  delayMs,
  onUpdate,
  onSendOnce,
  onLoopSend,
  onStopSend,
}: {
  slot: HandheldSlot
  tagLayout: TagEditorLayout
  isRunning: boolean
  isSending: boolean
  tagCounts: { upc: number; epc: number; total: number }
  delayMs: number
  onUpdate: (updates: Partial<Omit<HandheldSlot, 'id'>>) => void
  onSendOnce: () => void
  onLoopSend: () => void
  onStopSend: () => void
}) {
  const upcPresetRef = useRef<TagPresetMenuHandle>(null)
  const epcPresetRef = useRef<TagPresetMenuHandle>(null)
  const hasTags = tagCounts.total > 0
  const canSend = !isSending && isRunning && hasTags
  const canLoop = isRunning && hasTags

  const upcShortcuts = useTagListShortcuts({
    onSavePreset: () => upcPresetRef.current?.openSave(),
    onLoadPreset: () => upcPresetRef.current?.open(),
    onSend: canSend ? onSendOnce : undefined,
    onLoop: canLoop ? (isSending ? onStopSend : onLoopSend) : undefined,
  })
  const epcShortcuts = useTagListShortcuts({
    onSavePreset: () => epcPresetRef.current?.openSave(),
    onLoadPreset: () => epcPresetRef.current?.open(),
    onSend: canSend ? onSendOnce : undefined,
    onLoop: canLoop ? (isSending ? onStopSend : onLoopSend) : undefined,
  })

  const sendShortcutLabel =
    typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/i.test(navigator.userAgent)
      ? '⌘ Enter'
      : 'Ctrl+Enter'

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Dual Payload Editors */}
      <div
        className={cn(
          'grid min-h-0 flex-1 divide-y min-[720px]:divide-y-0 divide-border/50',
          tagLayout === 'split'
            ? 'grid-cols-1 min-[720px]:grid-cols-2 min-[720px]:divide-x'
            : 'grid-cols-1',
        )}
      >
        {/* UPC → EPC Pane */}
        {tagLayout !== 'epc' && (
          <div className="flex min-h-0 flex-col bg-card/35">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/40 bg-muted/15 px-3.5 py-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary/12 text-primary">
                  <Hash className="h-3.5 w-3.5" />
                </div>
                <span className="truncate text-xs font-semibold">UPC → EPC</span>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <TagListSummary value={slot.upcList} kind="upc" />
                <TagPresetMenu
                  ref={upcPresetRef}
                  kind="upc"
                  variant="compact"
                  currentValue={slot.upcList}
                  onLoad={(content, mode) =>
                    onUpdate({
                      upcList:
                        mode === 'append' && slot.upcList ? slot.upcList + '\n' + content : content,
                    })
                  }
                />
                {slot.upcList.trim() && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive"
                    onClick={() => onUpdate({ upcList: '' })}
                    title="Clear UPC list"
                  >
                    <Eraser className="h-3.5 w-3.5" />
                  </Button>
                )}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      aria-label="UPC line format"
                    >
                      <Info className="h-3.5 w-3.5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="max-w-xs text-xs">
                    <p className="font-mono text-[11px]">UPC,Count,TID[,userdata]</p>
                    <p className="mt-1 text-muted-foreground">
                      TID and userdata are optional hex. Example:{' '}
                      <span className="font-mono">12345,5,,DEADBEEF</span>
                    </p>
                  </TooltipContent>
                </Tooltip>
              </div>
            </div>

            <div className="flex min-h-0 flex-1 flex-col gap-2.5 p-3">
              <ExpandableTagField
                fill
                dialogTitle={`UPC → EPC — port ${slot.port}`}
                dialogDescription="UPC,Count,TID[,userdata] (one per line) — CSV columns auto-detected on drop"
                value={slot.upcList}
                onChange={(e) => onUpdate({ upcList: e.target.value })}
                onFileImport={(content) =>
                  onUpdate({ upcList: slot.upcList ? slot.upcList + '\n' + content : content })
                }
                kind="upc"
                onKeyDown={upcShortcuts}
                placeholder="00000000000000,5"
                compactClassName="min-h-[120px] rounded-lg border-border/50 bg-background/80 font-mono text-xs"
              />

              <div className="flex shrink-0 items-center justify-between gap-2 rounded-lg border border-border/45 bg-muted/20 px-2.5 py-1.5">
                <Label
                  htmlFor={`start-serial-${slot.id}`}
                  className="text-[11px] font-medium text-muted-foreground"
                >
                  Starting serial
                </Label>
                <Input
                  id={`start-serial-${slot.id}`}
                  type="number"
                  min={1}
                  max={999999999}
                  value={slot.startSerial ?? '1'}
                  onChange={(e) => onUpdate({ startSerial: e.target.value })}
                  className="h-7 w-32 rounded-md border-border/50 bg-background text-right font-mono text-xs shadow-none"
                  title="Starting SGTIN-96 serial for UPC lines"
                />
              </div>
            </div>
          </div>
        )}

        {/* Direct EPC Pane */}
        {tagLayout !== 'upc' && (
          <div className="flex min-h-0 flex-col bg-card/35">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/40 bg-muted/15 px-3.5 py-2">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md"
                  style={{
                    backgroundColor: 'hsl(var(--info) / 0.14)',
                    color: 'hsl(var(--info))',
                  }}
                >
                  <FileCode2 className="h-3.5 w-3.5" />
                </div>
                <span className="truncate text-xs font-semibold">Direct EPC</span>
              </div>
              <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                <TagListSummary value={slot.epcList} kind="epc" />
                <InditexTempeGenerator
                  variant="compact"
                  onGenerated={(epcs) =>
                    onUpdate({ epcList: slot.epcList ? slot.epcList + '\n' + epcs : epcs })
                  }
                />
                <TagSchemeGenerator
                  variant="compact"
                  onGenerated={(epcs) =>
                    onUpdate({ epcList: slot.epcList ? slot.epcList + '\n' + epcs : epcs })
                  }
                />
                <TagPresetMenu
                  ref={epcPresetRef}
                  kind="epc"
                  variant="compact"
                  currentValue={slot.epcList}
                  onLoad={(content, mode) =>
                    onUpdate({
                      epcList:
                        mode === 'append' && slot.epcList ? slot.epcList + '\n' + content : content,
                    })
                  }
                />
                {slot.epcList.trim() && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive"
                    onClick={() => onUpdate({ epcList: '' })}
                    title="Clear EPC list"
                  >
                    <Eraser className="h-3.5 w-3.5" />
                  </Button>
                )}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      aria-label="EPC line format"
                    >
                      <Info className="h-3.5 w-3.5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="max-w-xs text-xs">
                    <p className="font-mono text-[11px]">EPC[,TID[,userdata]]</p>
                    <p className="mt-1 text-muted-foreground">
                      TID and userdata are optional hex. Example:{' '}
                      <span className="font-mono">3034…,,DEADBEEF</span>
                    </p>
                  </TooltipContent>
                </Tooltip>
              </div>
            </div>

            <div className="flex min-h-0 flex-1 flex-col gap-2.5 p-3">
              <ExpandableTagField
                fill
                dialogTitle={`Direct EPC — port ${slot.port}`}
                dialogDescription="EPC[,TID[,userdata]] (one per line) — CSV columns auto-detected on drop"
                value={slot.epcList}
                onChange={(e) => onUpdate({ epcList: e.target.value })}
                onFileImport={(content) =>
                  onUpdate({ epcList: slot.epcList ? slot.epcList + '\n' + content : content })
                }
                kind="epc"
                onKeyDown={epcShortcuts}
                placeholder={'3034...\n3035...,CustomTID'}
                compactClassName="min-h-[120px] rounded-lg border-border/50 bg-background/80 font-mono text-xs"
              />
              <EpcListPeek value={slot.epcList} className="shrink-0" />
            </div>
          </div>
        )}
      </div>

      {/* Live Animated Broadcast Dock */}
      <div className="relative shrink-0 overflow-hidden border-t border-border/60 bg-gradient-to-r from-card via-card to-primary/[0.05] px-4 py-3">
        {isSending && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-[2px] overflow-hidden bg-primary/20"
          >
            <div className="lan-progress-shimmer h-full w-1/2 bg-gradient-to-r from-transparent via-primary to-transparent" />
          </div>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold tracking-tight text-foreground">
                Broadcast to :{slot.port}
              </span>
              {!isRunning ? (
                <Badge
                  variant="outline"
                  className="h-5 rounded-full px-2 text-[10px] font-medium"
                  style={{
                    borderColor: 'hsl(var(--warning) / 0.5)',
                    backgroundColor: 'hsl(var(--warning) / 0.12)',
                    color: 'hsl(var(--warning))',
                  }}
                >
                  Start server first
                </Badge>
              ) : (
                <Badge
                  variant="outline"
                  className="h-5 rounded-full px-2 text-[10px] font-medium"
                  style={{
                    borderColor: 'hsl(var(--success) / 0.4)',
                    backgroundColor: 'hsl(var(--success) / 0.12)',
                    color: 'hsl(var(--success))',
                  }}
                >
                  {isSending ? 'Broadcasting' : 'Listening'}
                </Badge>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-muted-foreground tabular-nums">
              <span>
                <strong className="font-semibold text-foreground">
                  {tagCounts.total.toLocaleString()}
                </strong>{' '}
                tag{tagCounts.total === 1 ? '' : 's'}
              </span>
              <span className="opacity-40">·</span>
              <span>
                {tagCounts.upc} UPC + {tagCounts.epc} EPC
              </span>
              <span className="opacity-40">·</span>
              <span>{delayMs} ms</span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <SendButton
              ripple
              size="sm"
              label="Send Tags"
              shortcut={sendShortcutLabel}
              onClick={onSendOnce}
              disabled={!canSend}
              className="h-9 flex-1 px-3.5 text-xs sm:flex-initial"
            />
            <LoopSendButton
              ripple
              size="sm"
              active={isSending}
              onClick={isSending ? onStopSend : onLoopSend}
              disabled={!isRunning || (!isSending && !hasTags)}
              className="h-9 px-3.5 text-xs"
              title={isSending ? 'Stop current send or loop' : 'Repeat full tag list until stopped'}
            />
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Multi-Slot Grid Card (compact theme-native view for running many slots) ──

function HandheldGridCard({
  slot,
  isRunning,
  isSending,
  tagCount,
  onUpdate,
  onRemove,
  onStart,
  onStop,
  onSendOnce,
  onLoopSend,
  onStopSend,
  onFocus,
  canRemove,
}: {
  slot: HandheldSlot
  isRunning: boolean
  isSending: boolean
  tagCount: number
  onUpdate: (updates: Partial<Omit<HandheldSlot, 'id'>>) => void
  onRemove: () => void
  onStart: () => void
  onStop: () => void
  onSendOnce: () => void
  onLoopSend: () => void
  onStopSend: () => void
  onFocus: () => void
  canRemove: boolean
}) {
  const upcPresetRef = useRef<TagPresetMenuHandle>(null)
  const epcPresetRef = useRef<TagPresetMenuHandle>(null)
  const [inputMode, setInputMode] = useState<'upc' | 'epc'>('upc')
  const accent = handheldAccent(slot.port || slot.id)
  const hasTags = tagCount > 0

  const canSend = !isSending && isRunning && hasTags
  const canLoop = isRunning && hasTags
  const upcShortcuts = useTagListShortcuts({
    onSavePreset: () => upcPresetRef.current?.openSave(),
    onLoadPreset: () => upcPresetRef.current?.open(),
    onSend: canSend ? onSendOnce : undefined,
    onLoop: canLoop ? (isSending ? onStopSend : onLoopSend) : undefined,
  })
  const epcShortcuts = useTagListShortcuts({
    onSavePreset: () => epcPresetRef.current?.openSave(),
    onLoadPreset: () => epcPresetRef.current?.open(),
    onSend: canSend ? onSendOnce : undefined,
    onLoop: canLoop ? (isSending ? onStopSend : onLoopSend) : undefined,
  })

  return (
    <div
      className="relative flex flex-col overflow-hidden rounded-xl border border-border/60 bg-card/85 shadow-xs"
      style={{ borderTopColor: accent.color, borderTopWidth: 2 }}
    >
      {isSending && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px] overflow-hidden bg-primary/20"
        >
          <div className="lan-progress-shimmer h-full w-1/2 bg-gradient-to-r from-transparent via-primary to-transparent" />
        </div>
      )}

      {/* Card Header */}
      <div className="flex items-center justify-between gap-2 border-b border-border/45 bg-muted/15 px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <div
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
            style={{
              backgroundColor: accent.tint,
              color: accent.color,
              boxShadow: `inset 0 0 0 1px ${accent.ring}`,
            }}
          >
            <Smartphone className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-xs font-semibold">Port {slot.port}</span>
              <span
                className={cn(
                  'rounded-full px-1.5 py-0 text-[9.5px] font-medium',
                  isSending
                    ? 'bg-primary/15 text-primary'
                    : isRunning
                      ? 'bg-[hsl(var(--success)/0.14)] text-[hsl(var(--success))]'
                      : 'bg-muted text-muted-foreground',
                )}
              >
                {isSending ? 'Sending' : isRunning ? 'Listening' : 'Idle'}
              </span>
            </div>
            <p className="font-mono text-[10px] text-muted-foreground">
              {tagCount.toLocaleString()} tag{tagCount === 1 ? '' : 's'}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          {inputMode === 'epc' ? (
            <>
              <InditexTempeGenerator
                variant="compact"
                onGenerated={(epcs) =>
                  onUpdate({ epcList: slot.epcList ? slot.epcList + '\n' + epcs : epcs })
                }
              />
              <TagSchemeGenerator
                variant="compact"
                onGenerated={(epcs) =>
                  onUpdate({ epcList: slot.epcList ? slot.epcList + '\n' + epcs : epcs })
                }
              />
              <TagPresetMenu
                ref={epcPresetRef}
                kind="epc"
                variant="compact"
                currentValue={slot.epcList}
                onLoad={(content, mode) =>
                  onUpdate({
                    epcList:
                      mode === 'append' && slot.epcList ? slot.epcList + '\n' + content : content,
                  })
                }
              />
            </>
          ) : (
            <TagPresetMenu
              ref={upcPresetRef}
              kind="upc"
              variant="compact"
              currentValue={slot.upcList}
              onLoad={(content, mode) =>
                onUpdate({
                  upcList:
                    mode === 'append' && slot.upcList ? slot.upcList + '\n' + content : content,
                })
              }
            />
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground hover:text-foreground"
            onClick={onFocus}
            title="Expand slot in Focus view"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </Button>
          {canRemove && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground hover:text-destructive"
              onClick={onRemove}
              aria-label={`Remove port ${slot.port}`}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>

      {/* Port & Server Row */}
      <div className="flex items-center gap-2 border-b border-border/40 bg-background/50 px-3 py-2">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          Listen
        </span>
        <Input
          type="number"
          value={slot.port}
          disabled={isRunning}
          onChange={(e) => onUpdate({ port: parseInt(e.target.value, 10) || DEFAULT_PORT })}
          className="h-7 min-w-0 flex-1 rounded-md border-border/50 bg-background font-mono text-xs shadow-none"
          min={1024}
          max={65535}
          aria-label="Handheld listen port"
        />
        <Button
          type="button"
          onClick={isRunning ? onStop : onStart}
          size="sm"
          variant={isRunning ? 'outline' : 'default'}
          className="h-7 shrink-0 gap-1 rounded-md px-2.5 text-xs"
        >
          <Server className="h-3 w-3" />
          {isRunning ? 'Stop' : 'Start'}
        </Button>
      </div>

      {/* Compact UPC / EPC Tabs */}
      <div className="flex flex-1 flex-col gap-2.5 p-3">
        <Tabs
          value={inputMode}
          onValueChange={(v) => setInputMode(v === 'epc' ? 'epc' : 'upc')}
          className="flex flex-1 flex-col"
          data-tour="tour-handheld-input-modes"
        >
          <TabsList className="grid h-auto w-full grid-cols-2 rounded-lg bg-muted/45 p-0.5 ring-1 ring-border/35">
            <TabsTrigger value="upc" className="rounded-md py-1 text-[11px] font-medium">
              UPC → EPC
            </TabsTrigger>
            <TabsTrigger value="epc" className="rounded-md py-1 text-[11px] font-medium">
              Direct EPC
            </TabsTrigger>
          </TabsList>

          <TabsContent value="upc" className="mt-2.5 flex flex-1 flex-col gap-2 data-[state=inactive]:hidden">
            <ExpandableTagField
              dialogTitle={`UPC → EPC — port ${slot.port}`}
              dialogDescription="UPC,Count,TID[,userdata] (one per line) — CSV columns auto-detected on drop"
              value={slot.upcList}
              onChange={(e) => onUpdate({ upcList: e.target.value })}
              onFileImport={(content) =>
                onUpdate({ upcList: slot.upcList ? slot.upcList + '\n' + content : content })
              }
              kind="upc"
              onKeyDown={upcShortcuts}
              placeholder="00000000000000,5"
              compactClassName="min-h-[96px] resize-y bg-background/80 font-mono text-xs"
              attachedFooter={
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={`grid-start-serial-${slot.id}`}
                    className="text-[11px] font-medium text-muted-foreground"
                  >
                    Start serial
                  </label>
                  <Input
                    id={`grid-start-serial-${slot.id}`}
                    type="number"
                    min={1}
                    max={999999999}
                    value={slot.startSerial ?? '1'}
                    onChange={(e) => onUpdate({ startSerial: e.target.value })}
                    className="h-6 w-24 rounded-md border-border/50 bg-background text-right font-mono text-xs shadow-none"
                  />
                </div>
              }
            />
          </TabsContent>

          <TabsContent value="epc" className="mt-2.5 flex flex-1 flex-col gap-2 data-[state=inactive]:hidden">
            <ExpandableTagField
              dialogTitle={`Direct EPC — port ${slot.port}`}
              dialogDescription="EPC[,TID[,userdata]] (one per line) — CSV columns auto-detected on drop"
              value={slot.epcList}
              onChange={(e) => onUpdate({ epcList: e.target.value })}
              onFileImport={(content) =>
                onUpdate({ epcList: slot.epcList ? slot.epcList + '\n' + content : content })
              }
              kind="epc"
              onKeyDown={epcShortcuts}
              placeholder={'3034...\n3035...,CustomTID'}
              compactClassName="min-h-[96px] resize-y bg-background/80 font-mono text-xs"
            />
          </TabsContent>
        </Tabs>

        <div className="flex items-center gap-2 border-t border-border/40 pt-2.5">
          <SendButton
            ripple
            size="sm"
            label="Send"
            onClick={onSendOnce}
            disabled={!canSend}
            className="h-8 flex-1 text-xs"
          />
          <LoopSendButton
            ripple
            size="sm"
            active={isSending}
            onClick={isSending ? onStopSend : onLoopSend}
            disabled={!isRunning || (!isSending && !hasTags)}
            className="h-8 px-3 text-xs"
            title={isSending ? 'Stop current send or loop' : 'Repeat full tag list until stopped'}
          />
        </div>
      </div>
    </div>
  )
}
