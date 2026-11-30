import {
  useState,
  useRef,
  useEffect,
  useCallback,
  useMemo,
  useImperativeHandle,
  forwardRef,
} from 'react'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Label } from './ui/label'
import { ExpandableTagField } from './ExpandableTagField'
import { Slider } from './ui/slider'
import { ScrollArea } from './ui/scroll-area'
import {
  Activity,
  RefreshCw,
  Radio,
  Copy,
  Download,
  Check,
  ChevronsUpDown,
  Gauge,
  Hash,
  FileCode2,
  Info,
  Settings2,
  Search,
  X,
  Eraser,
  ChevronDown,
  ChevronUp,
  Layers,
} from 'lucide-react'
import { toast } from 'sonner'
import { motion, AnimatePresence } from 'framer-motion'
import {
  TCPEmulatorClient,
  expandUpcListToEpcs,
  parseEpcListLine,
  type TagData,
} from '@/lib/tcp-client'
import { formatTime, cn } from '@/lib/utils'
import { prefersReducedMotion } from '@/lib/motion'
import { SendButton, LoopSendButton } from './SendControls'
import { TagPresetMenu, type TagPresetMenuHandle } from './TagPresetMenu'
import { TagSchemeGenerator } from './TagSchemeGenerator'
import { InditexTempeGenerator } from './InditexTempeGenerator'
import { TagListSummary } from './TagListSummary'
import { DefinedItemsPicker } from './DefinedItemsPicker'
import { CartonUpcFill } from './CartonUpcFill'
import { RandomUpcFill } from './RandomUpcFill'
import { EpcListPeek } from './EpcListPeek'
import { useTagListShortcuts } from '@/lib/tag-list-shortcuts'
import { InterTagDelayInput } from '@/components/InterTagDelayInput'
import { parseInterTagDelayMs } from '@/lib/automation-template'
import { emitWorkshopActivity } from '@/lib/workshop-activity'
import { AleApiClient, type LogicalDevice } from '@/lib/ale-api'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from './ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select'
import { Switch } from './ui/switch'
import { Badge } from './ui/badge'
import { useSettings } from '@/lib/settings-context'
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'
import { getLogColorClass } from '@/lib/log-colors'
import { LogThemeSelector } from './LogThemeSelector'
import { VENDOR_DRIVERS } from '@/lib/vendor-drivers'
import { getBoolPref, setBoolPref } from '@/lib/bool-pref'
import {
  DELAY_QUICK_PRESETS,
  RSSI_QUICK_PRESETS,
  describeRssiSignal,
  estimateFixedPayload,
} from '@/lib/fixed-tab-utils'

/** Imperative API for Pocket Remote (and other callers) to drive Fixed send/loop. */
export interface FixedTabHandle {
  /** Start continuous Fixed loop send (same as the Loop button). */
  startLoop: () => void
  /** Stop loop / cancel in-flight send (same as Stop). */
  stop: () => void
  /** One-shot send of the current Fixed tag list (Trigger Burst). */
  sendOnce: () => void
}

interface FixedTabProps {
  emulator: TCPEmulatorClient
  host: string
  setHost: (host: string) => void
  port: string
  setPort: (port: string) => void
  alePort: string
  connected: boolean
  setConnected: (connected: boolean) => void
  driver: string
  setDriver: (driver: string) => void
  uid: string
  setUid: (uid: string) => void
  antenna: string
  setAntenna: (antenna: string) => void
  rssi: string
  setRssi: (rssi: string) => void
  startSerial: string
  setStartSerial: (startSerial: string) => void
  upcList: string
  setUpcList: (upcList: string) => void
  epcList: string
  setEpcList: (epcList: string) => void
  delay: string
  setDelay: (delay: string) => void
  /** When true, Fixed tab listens for Send Tags keyboard shortcut (Ctrl+Enter). */
  fixedTabActive?: boolean
  /** Pop-out window: stacked layout on narrow widths, no page-level log scroll. */
  isPopout?: boolean
  /** Called when remote controls are ready / cleaned up (lazy mount safe). */
  onRemoteControlsReady?: (controls: FixedTabHandle | null) => void
  /** Reports whether Fixed is actively sending / looping (for Pocket Remote status). */
  onEmulationActiveChange?: (active: boolean) => void
}

type TagEditorLayout = 'split' | 'upc' | 'epc'

export const FixedTab = forwardRef<FixedTabHandle, FixedTabProps>(function FixedTab(
  {
    emulator,
    host,
    alePort,
    connected,
    setConnected,
    driver,
    setDriver,
    uid,
    setUid,
    antenna,
    setAntenna,
    rssi,
    setRssi,
    startSerial,
    setStartSerial,
    upcList,
    setUpcList,
    epcList,
    setEpcList,
    delay,
    setDelay,
    fixedTabActive = false,
    isPopout = false,
    onRemoteControlsReady,
    onEmulationActiveChange,
  },
  ref,
) {
  const [log, setLog] = useState<string[]>([])
  const [logFilter, setLogFilter] = useState('')
  const [logCollapsed, setLogCollapsed] = useState(false)
  const [tagLayout, setTagLayout] = useState<TagEditorLayout>('split')
  const [deviceSearch, setDeviceSearch] = useState('')
  const [sessionSent, setSessionSent] = useState(0)
  const [loopCycle, setLoopCycle] = useState(0)
  const [lastSendSummary, setLastSendSummary] = useState<{
    tags: number
    antennas: number
    delayMs: number
  } | null>(null)
  const [sending, setSending] = useState(false)
  const [looping, setLooping] = useState(false)
  const logIdle = log.length === 0
  const isTransmitting = sending || looping
  const loopingRef = useRef(false)
  const logEndRef = useRef<HTMLDivElement>(null)
  const logScrollRef = useRef<HTMLDivElement>(null)
  const sendTagsHotkeyRef = useRef<(isLooping?: boolean) => Promise<void>>(async () => {})
  const loopHotkeyRef = useRef<() => void>(() => {})
  const stopHotkeyRef = useRef<() => void>(() => {})
  const upcPresetRef = useRef<TagPresetMenuHandle>(null)
  const epcPresetRef = useRef<TagPresetMenuHandle>(null)
  const rssiSliderWheelRef = useRef<HTMLDivElement>(null)
  const rssiRef = useRef(rssi)
  rssiRef.current = rssi

  const [rssiRandomize, setRssiRandomize] = useState(false)
  const [rssiRandMin, setRssiRandMin] = useState('')
  const [rssiRandMax, setRssiRandMax] = useState('')

  // API State
  const [logicalDevices, setLogicalDevices] = useState<LogicalDevice[]>([])
  const [isLoadingDevices, setIsLoadingDevices] = useState(false)
  const [apiClient] = useState(() => new AleApiClient())

  const { settings } = useSettings()
  const serialContinuesAcrossUpcLines = settings.fixedSerialContinuesAcrossUpcLines
  const maxLogLinesRef = useRef(settings.maxLogLines)
  maxLogLinesRef.current = settings.maxLogLines
  const [fullActivityLog, setFullActivityLog] = useState(() =>
    getBoolPref('rfid-emulator-fixed-detail-logs'),
  )
  const fullActivityLogRef = useRef(fullActivityLog)
  fullActivityLogRef.current = fullActivityLog

  const addLog = useCallback((message: string) => {
    setLog((prev) => {
      const next = [...prev, `[${formatTime()}] ${message}`]
      const max = maxLogLinesRef.current
      if (max > 0 && next.length > max) {
        return next.slice(-max)
      }
      return next
    })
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

  useEffect(() => {
    const el = rssiSliderWheelRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const step = e.shiftKey ? 2 : 0.5
      const delta = e.deltaY > 0 ? -step : step
      const base = parseFloat(rssiRef.current)
      const b = Number.isFinite(base) ? base : -45
      const next = Math.min(0, Math.max(-80, Math.round((b + delta) * 2) / 2))
      setRssi(next.toFixed(1))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [setRssi])

  const handleCopyLog = () => {
    if (log.length === 0) return
    navigator.clipboard.writeText(log.join('\n'))
    toast.success('Log copied to clipboard')
  }

  const handleCopySerials = () => {
    if (log.length === 0) return
    const serials = log
      .map((line) => {
        const match = line.match(/Sent \(\d+\/\d+\):\s+([0-9A-Fa-f]+)\s+@rssi/)
        if (match) return match[1]

        const mockMatch = line.match(/Sent tag \d+\/\d+:\s+([0-9A-Fa-f]+)/)
        if (mockMatch) return mockMatch[1]

        return null
      })
      .filter(Boolean)

    if (serials.length === 0) {
      toast.error('No serials found in log')
      return
    }

    navigator.clipboard.writeText(serials.join('\n'))
    toast.success(`${serials.length} serial(s) copied to clipboard`)
  }

  const handleExportLog = () => {
    if (log.length === 0) return
    const blob = new Blob([log.join('\n')], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `emulator-log-${formatTime().replace(/[:/]/g, '-')}.txt`
    a.click()
    URL.revokeObjectURL(url)
    toast.success('Log exported')
  }

  // Sync connection state when component mounts (e.g., after switching tabs)
  useEffect(() => {
    const syncConnectionState = async () => {
      const isConnected = await emulator.isConnected()
      if (isConnected !== connected) {
        setConnected(isConnected)
      }
    }
    void syncConnectionState()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const fetchLogicalDevices = useCallback(async () => {
    if (!host) {
      addLog('Error: Host is required to fetch logical devices')
      return
    }

    setIsLoadingDevices(true)
    addLog(`Fetching logical devices from ${host}:${alePort}...`)

    try {
      const devices = await apiClient.getLogicalDevices(host, alePort)
      setLogicalDevices(devices)
      addLog(`Successfully fetched ${devices.length} logical devices`)

      if (devices.length > 0 && !uid) {
        setUid(devices[0]!.uid)
      }
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error)
      addLog(`Error fetching devices: ${msg}`)
    } finally {
      setIsLoadingDevices(false)
    }
  }, [addLog, alePort, apiClient, host, setUid, uid])

  // Auto-fetch devices when connected
  useEffect(() => {
    if (connected && host) {
      void fetchLogicalDevices()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected])

  const selectedUids = useMemo(() => (uid ? uid.split(',').filter(Boolean) : []), [uid])
  const selectedAntennasList = useMemo(() => antenna.split(',').filter(Boolean), [antenna])
  const selectedAntennaCount = selectedAntennasList.length || 1
  const reducedMotion = prefersReducedMotion()

  const payloadEstimate = useMemo(
    () =>
      estimateFixedPayload({
        upcList,
        epcList,
        antennaCount: selectedAntennaCount,
        deviceCount: selectedUids.length,
      }),
    [epcList, selectedAntennaCount, selectedUids.length, upcList],
  )

  const totalInputRows =
    upcList.split('\n').filter((line) => line.trim()).length +
    epcList.split('\n').filter((line) => line.trim()).length

  const rssiSignal = useMemo(() => describeRssiSignal(rssi), [rssi])

  const filteredDevices = useMemo(() => {
    const q = deviceSearch.trim().toLowerCase()
    if (!q) return logicalDevices
    return logicalDevices.filter(
      (d) => d.name.toLowerCase().includes(q) || d.uid.toLowerCase().includes(q),
    )
  }, [deviceSearch, logicalDevices])

  const filteredLog = useMemo(() => {
    const q = logFilter.trim().toLowerCase()
    if (!q) return log
    return log.filter((line) => line.toLowerCase().includes(q))
  }, [log, logFilter])

  const toggleDevice = (deviceUid: string) => {
    const current = new Set(selectedUids)
    if (current.has(deviceUid)) {
      current.delete(deviceUid)
    } else {
      current.add(deviceUid)
    }
    setUid(Array.from(current).join(','))
  }

  const selectAll = () => {
    setUid(logicalDevices.map((d) => d.uid).join(','))
  }

  const deselectAll = () => {
    setUid('')
  }

  const handleSendTags = async (isLooping = false) => {
    const isConnected = await emulator.isConnected()
    if (!isConnected) {
      addLog('Error: Not connected to server')
      if (isLooping) {
        setLooping(false)
        loopingRef.current = false
      }
      return
    }

    const tags: TagData[] = []
    const selectedAntennas = antenna.split(',').filter(Boolean).map(Number)
    if (selectedAntennas.length === 0) selectedAntennas.push(1)

    const baseRssiNumber = (() => {
      const n = parseFloat(rssi)
      return Number.isFinite(n) ? n : -45
    })()
    const defaultRandomMin = -90
    const defaultRandomMax = -20

    const parseMaybeNumber = (s: string) => {
      if (!s.trim()) return null
      const n = parseFloat(s)
      return Number.isFinite(n) ? n : null
    }

    let effectiveMin = baseRssiNumber
    let effectiveMax = baseRssiNumber
    if (rssiRandomize) {
      const minN = parseMaybeNumber(rssiRandMin)
      const maxN = parseMaybeNumber(rssiRandMax)
      effectiveMin = minN ?? defaultRandomMin
      effectiveMax = maxN ?? defaultRandomMax
      if (effectiveMin > effectiveMax) {
        const swapped = effectiveMin
        effectiveMin = effectiveMax
        effectiveMax = swapped
      }
    }

    const getTagRssi = () => {
      if (!rssiRandomize) return rssi
      const val =
        effectiveMin === effectiveMax
          ? effectiveMin
          : effectiveMin + Math.random() * (effectiveMax - effectiveMin)
      return val.toFixed(1)
    }

    // Parse EPC[,TID[,userdata]] (one EPC per line; TID / userdata optional)
    if (epcList.trim()) {
      const lines = epcList.trim().split('\n')
      for (const line of lines) {
        const parsed = parseEpcListLine(line)
        if (!parsed) continue
        const targetUids = selectedUids.length > 0 ? selectedUids : ['']
        for (const targetUid of targetUids) {
          for (const ant of selectedAntennas) {
            tags.push({
              epc: parsed.epc,
              tid: parsed.tid || parsed.epc,
              uid: targetUid,
              antenna: ant,
              rssi: getTagRssi(),
              userdata: parsed.userdata,
            })
          }
        }
      }
    }

    // Parse UPC,Count,TID[,userdata] and generate EPCs
    if (upcList.trim()) {
      const expanded = expandUpcListToEpcs(upcList, startSerial, serialContinuesAcrossUpcLines)
      const targetUids = selectedUids.length > 0 ? selectedUids : ['']
      for (const { epc, customTid, userdata } of expanded) {
        for (const targetUid of targetUids) {
          for (const ant of selectedAntennas) {
            tags.push({
              epc,
              tid: customTid || epc,
              uid: targetUid,
              antenna: ant,
              rssi: getTagRssi(),
              userdata,
            })
          }
        }
      }
    }

    if (tags.length === 0) {
      addLog('Error: No valid EPCs found')
      if (isLooping) {
        setLooping(false)
        loopingRef.current = false
      }
      return
    }

    if (selectedUids.length === 0) {
      addLog(
        'Warning: No logical devices selected. Sending without UID (use this to check for serials idk).',
      )
    } else {
      addLog(`Sending to ${selectedUids.length} device(s)`)
    }

    const tagCount = tags.length
    const deviceFactor = Math.max(selectedUids.length, 1)
    const payloadCount = Math.max(1, Math.round(tagCount / selectedAntennas.length / deviceFactor))
    setLastSendSummary({
      tags: payloadCount,
      antennas: selectedAntennas.length,
      delayMs: parseInterTagDelayMs(delay, delay, 0),
    })
    addLog(
      `Sending ${tagCount} tag(s) with driver: ${driver} on antenna(s): ${selectedAntennas.join(', ')}`,
    )
    if (isLooping) {
      setLoopCycle((c) => c + 1)
    } else {
      setSending(true)
    }

    await emulator.sendTags(
      tags,
      driver,
      parseInterTagDelayMs(delay, delay, 0),
      (progress) => {
        if (fullActivityLogRef.current) addLog(progress)
      },
      (complete) => {
        addLog(complete)
        if (complete.startsWith('Successfully sent')) {
          setSessionSent((prev) => prev + tags.length)
          emitWorkshopActivity({
            kind: 'tags-sent',
            count: tags.length,
            source: 'fixed',
            epc: tags[Math.floor(Math.random() * tags.length)]?.epc,
          })
        }
        if (isLooping && loopingRef.current) {
          void handleSendTags(true)
        } else {
          setSending(false)
          if (isLooping) {
            setLooping(false)
            loopingRef.current = false
          }
        }
      },
    )
  }

  const handleToggleLoop = () => {
    if (looping) {
      handleStop()
    } else {
      setLoopCycle(0)
      setLooping(true)
      loopingRef.current = true
      addLog('Loop send started - will continuously send tags')
      void handleSendTags(true)
    }
  }

  const handleStop = () => {
    emulator.cancelSend()
    loopingRef.current = false
    setLooping(false)
    addLog('Stop requested.')
    setSending(false)
  }

  sendTagsHotkeyRef.current = handleSendTags
  loopHotkeyRef.current = handleToggleLoop
  stopHotkeyRef.current = handleStop

  const remoteControls = useCallback(
    (): FixedTabHandle => ({
      startLoop: () => {
        if (loopingRef.current) return
        setLoopCycle(0)
        setLooping(true)
        loopingRef.current = true
        addLog('Loop send started - will continuously send tags')
        void sendTagsHotkeyRef.current(true)
      },
      stop: () => {
        stopHotkeyRef.current()
      },
      sendOnce: () => {
        void sendTagsHotkeyRef.current(false)
      },
    }),
    [addLog],
  )

  useImperativeHandle(ref, remoteControls, [remoteControls])

  useEffect(() => {
    if (!onRemoteControlsReady) return
    onRemoteControlsReady(remoteControls())
    return () => onRemoteControlsReady(null)
  }, [onRemoteControlsReady, remoteControls])

  useEffect(() => {
    onEmulationActiveChange?.(sending || looping)
  }, [sending, looping, onEmulationActiveChange])

  useEffect(() => {
    if (!fixedTabActive) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key !== 'Enter') return
      if (e.repeat) return
      if (e.altKey) return
      const target = e.target as HTMLElement | null
      if (!target) return
      if (target.closest('[data-command-palette]')) return
      const dialogEl = target.closest('[role="dialog"]')
      if (dialogEl && !dialogEl.hasAttribute('data-tag-expand-dialog')) return
      e.preventDefault()
      if (e.shiftKey) {
        loopHotkeyRef.current()
      } else {
        void sendTagsHotkeyRef.current(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [fixedTabActive])

  const upcShortcuts = useTagListShortcuts({
    onSavePreset: () => upcPresetRef.current?.openSave(),
    onLoadPreset: () => upcPresetRef.current?.open(),
  })
  const epcShortcuts = useTagListShortcuts({
    onSavePreset: () => epcPresetRef.current?.openSave(),
    onLoadPreset: () => epcPresetRef.current?.open(),
  })

  const applyDefinedItems = useCallback(
    (content: string, mode: 'replace' | 'append') => {
      setUpcList(mode === 'append' && upcList ? upcList + '\n' + content : content)
    },
    [upcList, setUpcList],
  )

  const sendTagsShortcutLabel =
    typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/i.test(navigator.userAgent)
      ? '⌘ Enter'
      : 'Ctrl+Enter'

  const allAntennasSelected = selectedAntennasList.length === 4

  return (
    <div
      className={cn(
        'flex flex-1 min-h-0 overflow-hidden rounded-2xl border border-border/60 bg-card/50 shadow-sm',
        isPopout ? 'flex-col lg:flex-row' : 'flex-col lg:flex-row',
      )}
    >
      {/* ══════════════════════════════════════════════════════════════════════
          LEFT RAIL: RF Antenna Array, Signal Studio & ALE Driver Config
         ══════════════════════════════════════════════════════════════════════ */}
      <aside
        className={cn(
          'flex w-full shrink-0 flex-col border-b border-border/60 bg-card/85 lg:w-[332px] xl:w-[356px] lg:border-b-0 lg:border-r min-h-0',
          isPopout ? 'max-h-[42vh] lg:max-h-none' : 'max-h-[46vh] lg:max-h-none',
        )}
      >
        {/* Compact Studio Rail Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/50 px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
              {isTransmitting && (
                <span className="lan-blip-ping absolute inset-0 rounded-lg bg-primary/40" />
              )}
              <Radio className="relative h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold leading-tight">Fixed Reader</h2>
              <p className="truncate text-[11px] text-muted-foreground">
                RF array &amp; protocol controls
              </p>
            </div>
          </div>

          <span
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
            style={
              isTransmitting
                ? {
                    borderColor: 'hsl(var(--primary) / 0.4)',
                    backgroundColor: 'hsl(var(--primary) / 0.12)',
                    color: 'hsl(var(--primary))',
                  }
                : connected
                  ? {
                      borderColor: 'hsl(var(--success) / 0.38)',
                      backgroundColor: 'hsl(var(--success) / 0.12)',
                      color: 'hsl(var(--success))',
                    }
                  : {
                      borderColor: 'hsl(var(--border))',
                      backgroundColor: 'hsl(var(--muted) / 0.6)',
                      color: 'hsl(var(--muted-foreground))',
                    }
            }
          >
            <span
              className={cn('h-1.5 w-1.5 rounded-full', isTransmitting && 'animate-pulse')}
              style={{
                backgroundColor: isTransmitting
                  ? 'hsl(var(--primary))'
                  : connected
                    ? 'hsl(var(--success))'
                    : 'hsl(var(--muted-foreground))',
              }}
            />
            {looping ? `Loop #${Math.max(1, loopCycle)}` : sending ? 'Sending' : connected ? 'Online' : 'Offline'}
          </span>
        </div>

        {/* Scrollable Config Body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3.5 space-y-4">
          {/* 1. RF Defaults: Antenna Array & RSSI (tour host kept for Christmas hat) */}
          <div data-tour="tour-fixed-tag-defaults-host" className="relative">
            <div
              data-tour="tour-fixed-tag-defaults"
              className="space-y-3.5 rounded-xl border border-border/50 bg-muted/15 p-3"
            >
              {/* Antenna Array */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Antenna Array
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAntenna(allAntennasSelected ? '1' : '1,2,3,4')}
                      className="rounded-md px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                    >
                      {allAntennasSelected ? 'Only 1' : 'All 4'}
                    </button>
                    <Badge
                      variant="secondary"
                      className="h-5 rounded-full px-2 font-mono text-[10px] tabular-nums"
                    >
                      {selectedAntennaCount} active
                    </Badge>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  {[1, 2, 3, 4].map((ant) => {
                    const selected = selectedAntennasList.includes(String(ant))
                    return (
                      <motion.button
                        key={ant}
                        type="button"
                        whileTap={reducedMotion ? undefined : { scale: 0.93 }}
                        transition={
                          reducedMotion
                            ? { duration: 0 }
                            : { type: 'spring', stiffness: 500, damping: 28 }
                        }
                        onClick={() => {
                          const current = new Set(selectedAntennasList)
                          if (current.has(String(ant))) {
                            current.delete(String(ant))
                          } else {
                            current.add(String(ant))
                          }
                          const sorted = Array.from(current).sort((a, b) => Number(a) - Number(b))
                          setAntenna(sorted.join(',') || '1')
                        }}
                        className={cn(
                          'relative flex flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border py-2.5 transition-all',
                          selected
                            ? 'shadow-xs font-semibold'
                            : 'border-border/50 bg-background/70 text-muted-foreground hover:border-border hover:bg-background hover:text-foreground',
                        )}
                        style={
                          selected
                            ? {
                                borderColor: 'hsl(var(--success) / 0.45)',
                                backgroundColor: 'hsl(var(--success) / 0.12)',
                                color: 'hsl(var(--success))',
                              }
                            : undefined
                        }
                      >
                        {selected && isTransmitting && (
                          <span
                            aria-hidden
                            className="lan-blip-ping pointer-events-none absolute inset-1 rounded-lg"
                            style={{ backgroundColor: 'hsl(var(--success) / 0.35)' }}
                          />
                        )}
                        <Radio className={cn('relative h-3.5 w-3.5', !selected && 'opacity-50')} />
                        <span className="relative font-mono text-[11px] leading-none">A{ant}</span>
                        {selected && (
                          <span
                            className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full"
                            style={{
                              backgroundColor: 'hsl(var(--success))',
                              boxShadow: '0 0 6px hsl(var(--success) / 0.8)',
                            }}
                          />
                        )}
                      </motion.button>
                    )
                  })}
                </div>
              </div>

              {/* RSSI Signal Control */}
              <div className="space-y-2.5 border-t border-border/45 pt-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Gauge className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <Label htmlFor="rssi" className="text-xs font-semibold">
                      RSSI
                    </Label>
                    {/* Live 5-bar RF signal strength meter */}
                    <div
                      className="flex items-end gap-[2px] h-3.5"
                      title={`Signal quality: ${rssiSignal.label} (${rssi} dBm)`}
                      aria-label={`Signal quality ${rssiSignal.label}`}
                    >
                      {[1, 2, 3, 4, 5].map((bar) => {
                        const lit = bar <= rssiSignal.bars
                        return (
                          <span
                            key={bar}
                            className="w-[3px] rounded-full transition-colors duration-200"
                            style={{
                              height: `${4 + bar * 2}px`,
                              backgroundColor: lit
                                ? `hsl(var(${rssiSignal.colorVar}))`
                                : 'hsl(var(--muted-foreground) / 0.22)',
                            }}
                          />
                        )
                      })}
                    </div>
                  </div>

                  {/* Inline editable dBm readout */}
                  <div className="flex items-center rounded-md border border-border/60 bg-background px-1.5 py-0.5 focus-within:border-primary">
                    <input
                      id="rssi"
                      value={rssi}
                      onChange={(e) => setRssi(e.target.value)}
                      className="w-12 bg-transparent text-right font-mono text-xs font-medium text-foreground focus:outline-none tabular-nums"
                      aria-label="RSSI value in dBm"
                    />
                    <span className="ml-1 font-mono text-[10px] text-muted-foreground">dBm</span>
                  </div>
                </div>

                <div
                  ref={rssiSliderWheelRef}
                  className="px-0.5 py-1"
                  title="Drag or scroll wheel to adjust (−80…0 dBm). Hold Shift for ±2 dBm steps."
                >
                  <Slider
                    value={[parseFloat(rssi) || -45]}
                    onValueChange={([val]: number[]) => setRssi(val.toFixed(1))}
                    min={-80}
                    max={0}
                    step={0.5}
                  />
                </div>

                {/* Quick RSSI distance presets */}
                <div className="grid grid-cols-4 gap-1">
                  {RSSI_QUICK_PRESETS.map((preset) => {
                    const active = Math.abs((parseFloat(rssi) || -45) - parseFloat(preset.value)) < 0.6
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setRssi(preset.value)}
                        className={cn(
                          'rounded-md border px-1.5 py-1 text-[10px] font-medium transition-colors',
                          active
                            ? 'border-primary/60 bg-primary/12 text-primary'
                            : 'border-border/50 bg-background/70 text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {preset.label}
                      </button>
                    )
                  })}
                </div>

                {/* Collapsible Randomize RSSI */}
                <div className="border-t border-border/40 pt-2.5 space-y-2">
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="text-xs font-medium text-foreground/90">
                      Randomize RSSI per tag
                    </span>
                    <Switch
                      checked={rssiRandomize}
                      onCheckedChange={setRssiRandomize}
                      aria-label="Randomize RSSI per tag"
                    />
                  </label>
                  <AnimatePresence initial={false}>
                    {rssiRandomize && (
                      <motion.div
                        key="rssi-rand"
                        initial={reducedMotion ? false : { opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                        transition={{ duration: 0.18 }}
                        className="overflow-hidden"
                      >
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <div className="space-y-1">
                            <Label htmlFor="rssi-min" className="text-[10.5px] text-muted-foreground">
                              Min (dBm)
                            </Label>
                            <Input
                              id="rssi-min"
                              type="number"
                              step="0.5"
                              value={rssiRandMin}
                              onChange={(e) => setRssiRandMin(e.target.value)}
                              placeholder="-90"
                              className="h-7 rounded-md text-xs font-mono bg-background"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor="rssi-max" className="text-[10.5px] text-muted-foreground">
                              Max (dBm)
                            </Label>
                            <Input
                              id="rssi-max"
                              type="number"
                              step="0.5"
                              value={rssiRandMax}
                              onChange={(e) => setRssiRandMax(e.target.value)}
                              placeholder="-20"
                              className="h-7 rounded-md text-xs font-mono bg-background"
                            />
                          </div>
                        </div>
                        <p className="mt-1.5 text-[10px] text-muted-foreground">
                          Empty defaults to −90 to −20 dBm.
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>
          </div>

          {/* 2. Reader Protocol & ALE Logical Targets */}
          <div
            data-tour="tour-fixed-driver"
            className="space-y-3 rounded-xl border border-border/50 bg-muted/15 p-3"
          >
            {/* Logical Device Selection */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="logical-device" className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                  ALE Logical Devices
                </Label>
                {logicalDevices.length > 0 && (
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {selectedUids.length}/{logicalDevices.length}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <Dialog onOpenChange={(open) => { if (!open) setDeviceSearch('') }}>
                  <DialogTrigger asChild>
                    <Button
                      id="logical-device"
                      variant="outline"
                      size="sm"
                      className="h-8 flex-1 justify-between rounded-lg bg-background px-2.5 font-normal text-xs text-foreground"
                    >
                      <span className="truncate text-left">
                        {selectedUids.length === 0
                          ? 'Choose logical devices…'
                          : selectedUids.length === 1
                            ? logicalDevices.find((d) => d.uid === selectedUids[0])?.name ||
                              selectedUids[0]
                            : `${selectedUids.length} devices selected`}
                      </span>
                      <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="max-h-[85vh] flex flex-col">
                    <DialogHeader>
                      <DialogTitle>Select Logical Devices</DialogTitle>
                      <DialogDescription>
                        Choose which ALE logical devices receive simulated fixed reads.
                      </DialogDescription>
                    </DialogHeader>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="relative flex-1">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          value={deviceSearch}
                          onChange={(e) => setDeviceSearch(e.target.value)}
                          placeholder="Filter by name or UID…"
                          className="h-8 pl-8 pr-7 text-xs"
                        />
                        {deviceSearch && (
                          <button
                            type="button"
                            onClick={() => setDeviceSearch('')}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                      <Button size="sm" variant="outline" onClick={selectAll} className="h-8 text-xs">
                        All
                      </Button>
                      <Button size="sm" variant="outline" onClick={deselectAll} className="h-8 text-xs">
                        Clear
                      </Button>
                    </div>
                    <ScrollArea className="h-[55vh] min-h-[220px] pr-3">
                      <div className="space-y-1.5">
                        {filteredDevices.length === 0 ? (
                          <div className="py-8 text-center text-xs text-muted-foreground">
                            {logicalDevices.length === 0
                              ? 'No devices loaded yet. Click Refresh to fetch from ALE.'
                              : `No devices match "${deviceSearch}".`}
                          </div>
                        ) : (
                          filteredDevices.map((device) => {
                            const checked = selectedUids.includes(device.uid)
                            return (
                              <div
                                key={device.uid}
                                className={cn(
                                  'flex cursor-pointer items-center gap-3 rounded-lg border p-2.5 transition-colors',
                                  checked
                                    ? 'border-primary/35 bg-primary/8'
                                    : 'border-transparent hover:bg-muted/60',
                                )}
                                onClick={() => toggleDevice(device.uid)}
                              >
                                <div
                                  className={cn(
                                    'flex h-4 w-4 shrink-0 items-center justify-center rounded border',
                                    checked
                                      ? 'border-primary bg-primary text-primary-foreground'
                                      : 'border-input bg-background',
                                  )}
                                >
                                  {checked && <Check className="h-3 w-3" />}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-sm font-medium">{device.name}</p>
                                  <p className="truncate font-mono text-xs text-muted-foreground">
                                    {device.uid}
                                  </p>
                                </div>
                              </div>
                            )
                          })
                        )}
                      </div>
                    </ScrollArea>
                  </DialogContent>
                </Dialog>

                <Button
                  size="icon"
                  variant="outline"
                  onClick={() => void fetchLogicalDevices()}
                  disabled={isLoadingDevices || !host}
                  title="Refresh logical devices"
                  className="h-8 w-8 shrink-0 rounded-lg bg-background"
                >
                  <RefreshCw className={cn('h-3.5 w-3.5', isLoadingDevices && 'animate-spin')} />
                </Button>
              </div>

              {/* Active device chips */}
              {selectedUids.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {selectedUids.slice(0, 4).map((devUid) => {
                    const label = logicalDevices.find((d) => d.uid === devUid)?.name || devUid
                    return (
                      <span
                        key={devUid}
                        className="inline-flex max-w-full items-center gap-1 rounded-md border border-primary/25 bg-primary/8 px-1.5 py-0.5 text-[10.5px] font-medium text-foreground"
                        title={devUid}
                      >
                        <span className="truncate max-w-[130px]">{label}</span>
                        <button
                          type="button"
                          onClick={() => toggleDevice(devUid)}
                          className="rounded hover:bg-primary/20 p-0.5 text-muted-foreground hover:text-foreground"
                          aria-label={`Remove ${label}`}
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                      </span>
                    )
                  })}
                  {selectedUids.length > 4 && (
                    <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">
                      +{selectedUids.length - 4} more
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Driver & Inter-tag Delay */}
            <div className="space-y-2.5 border-t border-border/45 pt-3">
              <div className="space-y-1">
                <Label htmlFor="driver" className="text-xs font-medium">
                  Reader Driver
                </Label>
                <Select value={driver} onValueChange={setDriver}>
                  <SelectTrigger
                    id="driver"
                    className="h-8 rounded-lg border-border/60 bg-background text-xs shadow-none"
                  >
                    <SelectValue placeholder="Select driver" />
                  </SelectTrigger>
                  <SelectContent>
                    {VENDOR_DRIVERS.map((d) => (
                      <SelectItem key={d.code} value={d.code}>
                        {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="delay" className="text-xs font-medium">
                    Inter-tag Delay
                  </Label>
                  <div className="flex items-center gap-1">
                    {DELAY_QUICK_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setDelay(preset)}
                        className={cn(
                          'rounded px-1.5 py-0.5 font-mono text-[10px] transition-colors',
                          delay.trim() === preset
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
                    id="delay"
                    value={delay}
                    onValueChange={setDelay}
                    className="h-8 rounded-lg border-border/60 bg-background pe-10 text-xs font-mono shadow-none"
                  />
                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 font-mono text-[10px] text-muted-foreground">
                    ms
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* ══════════════════════════════════════════════════════════════════════
          RIGHT STAGE: Tag Payload Workbench + Live Transmit Dock + Log Console
         ══════════════════════════════════════════════════════════════════════ */}
      <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background/45">
        {/* Top Tag Workspace Bar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/50 bg-card/70 px-4 py-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <Layers className="h-3.5 w-3.5 text-primary shrink-0" />
            <span className="text-xs font-semibold">Tag Payloads</span>
            <span className="hidden sm:inline font-mono text-[11px] text-muted-foreground">
              {payloadEstimate.uniqueTags.toLocaleString()} unique tag
              {payloadEstimate.uniqueTags === 1 ? '' : 's'}
            </span>
          </div>

          <div className="inline-flex items-center rounded-lg border border-border/60 bg-background/80 p-0.5 text-[10.5px]">
            {(
              [
                { id: 'split', label: 'Split' },
                { id: 'upc', label: `UPC${payloadEstimate.upcTags > 0 ? ` (${payloadEstimate.upcTags})` : ''}` },
                { id: 'epc', label: `EPC${payloadEstimate.epcTags > 0 ? ` (${payloadEstimate.epcTags})` : ''}` },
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
        </div>

        {/* Dual Tag Editors Workbench */}
        <div
          data-tour="tour-fixed-tags"
          className={cn(
            'grid min-h-0 divide-y min-[720px]:divide-y-0 divide-border/50',
            tagLayout === 'split'
              ? 'grid-cols-1 min-[720px]:grid-cols-2 min-[720px]:divide-x'
              : 'grid-cols-1',
            logIdle || logCollapsed ? 'flex-1' : 'flex-[1.15]',
          )}
        >
          {/* UPC → EPC Editor Pane */}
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
                  <TagListSummary value={upcList} kind="upc" />
                  <TagPresetMenu
                    ref={upcPresetRef}
                    kind="upc"
                    variant="compact"
                    currentValue={upcList}
                    onLoad={(content, mode) =>
                      setUpcList(mode === 'append' && upcList ? upcList + '\n' + content : content)
                    }
                  />
                  {upcList.trim() && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive"
                      onClick={() => setUpcList('')}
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
                <CartonUpcFill host={host} onApply={setUpcList} />
                <ExpandableTagField
                  fill
                  dialogTitle="UPC → EPC generation"
                  dialogDescription="Format: UPC,Count,TID[,userdata] (TID and userdata optional hex) — CSV columns auto-detected on drop"
                  value={upcList}
                  onChange={(e) => setUpcList(e.target.value)}
                  onFileImport={(content) => setUpcList(upcList ? upcList + '\n' + content : content)}
                  kind="upc"
                  onKeyDown={upcShortcuts}
                  placeholder="00000000000000,5"
                  compactClassName="min-h-[120px] rounded-lg border-border/50 bg-background/80 font-mono text-xs"
                  cornerActions={
                    <div className="flex items-start gap-1">
                      <RandomUpcFill host={host} trigger="icon" onApply={applyDefinedItems} />
                      <DefinedItemsPicker
                        host={host}
                        connected={connected}
                        trigger="icon"
                        onApply={applyDefinedItems}
                      />
                    </div>
                  }
                />

                {/* Compact inline Starting Serial bar */}
                <div className="flex shrink-0 items-center justify-between gap-2 rounded-lg border border-border/45 bg-muted/20 px-2.5 py-1.5">
                  <Label htmlFor="startSerial" className="text-[11px] font-medium text-muted-foreground">
                    Starting serial
                  </Label>
                  <Input
                    id="startSerial"
                    type="number"
                    min="1"
                    max="999999999"
                    value={startSerial}
                    onChange={(e) => setStartSerial(e.target.value)}
                    className="h-7 w-32 rounded-md border-border/50 bg-background text-right font-mono text-xs shadow-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Direct EPC Editor Pane */}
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
                  <TagListSummary value={epcList} kind="epc" />
                  <InditexTempeGenerator
                    variant="compact"
                    onGenerated={(epcs) => setEpcList(epcList ? epcList + '\n' + epcs : epcs)}
                  />
                  <TagSchemeGenerator
                    variant="compact"
                    onGenerated={(epcs) => setEpcList(epcList ? epcList + '\n' + epcs : epcs)}
                  />
                  <TagPresetMenu
                    ref={epcPresetRef}
                    kind="epc"
                    variant="compact"
                    currentValue={epcList}
                    onLoad={(content, mode) =>
                      setEpcList(mode === 'append' && epcList ? epcList + '\n' + content : content)
                    }
                  />
                  {epcList.trim() && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive"
                      onClick={() => setEpcList('')}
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
                  dialogTitle="Direct EPC input"
                  dialogDescription="Format: EPC[,TID[,userdata]] (one per line; TID and userdata optional hex) — CSV columns auto-detected on drop"
                  value={epcList}
                  onChange={(e) => setEpcList(e.target.value)}
                  onFileImport={(content) => setEpcList(epcList ? epcList + '\n' + content : content)}
                  kind="epc"
                  onKeyDown={epcShortcuts}
                  placeholder={'3034...\n3035...,CustomTID,DEADBEEF'}
                  compactClassName="min-h-[120px] rounded-lg border-border/50 bg-background/80 font-mono text-xs"
                />
                <EpcListPeek value={epcList} className="shrink-0" />
              </div>
            </div>
          )}
        </div>

        {/* ── Live Animated Transmit Dock ── */}
        <div
          data-tour="tour-fixed-send"
          className="relative shrink-0 overflow-hidden border-y border-border/60 bg-gradient-to-r from-card via-card to-primary/[0.05] px-4 py-3"
        >
          {/* Active RF Transmission Shimmer Top Line */}
          {isTransmitting && (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-0 h-[2px] overflow-hidden bg-primary/20"
            >
              <div className="lan-progress-shimmer h-full w-1/2 bg-gradient-to-r from-transparent via-primary to-transparent" />
            </div>
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            {/* Live Emission Math & Status */}
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold tracking-tight text-foreground">
                  Transmit Burst
                </span>
                {!connected && (
                  <Badge
                    variant="outline"
                    className="h-5 rounded-full px-2 text-[10px] font-medium"
                    style={{
                      borderColor: 'hsl(var(--warning) / 0.5)',
                      backgroundColor: 'hsl(var(--warning) / 0.12)',
                      color: 'hsl(var(--warning))',
                    }}
                  >
                    Connect from top bar
                  </Badge>
                )}
                {sessionSent > 0 && (
                  <Badge
                    variant="secondary"
                    className="h-5 rounded-full px-2 font-mono text-[10px] tabular-nums"
                  >
                    {sessionSent.toLocaleString()} sent
                  </Badge>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-muted-foreground tabular-nums">
                <span>
                  <strong className="font-semibold text-foreground">
                    {payloadEstimate.totalReads.toLocaleString()}
                  </strong>{' '}
                  read{payloadEstimate.totalReads === 1 ? '' : 's'}
                </span>
                <span className="opacity-40">·</span>
                <span>
                  {payloadEstimate.uniqueTags} tag{payloadEstimate.uniqueTags === 1 ? '' : 's'} ×{' '}
                  {selectedAntennaCount} ant
                  {selectedUids.length > 1 ? ` × ${selectedUids.length} dev` : ''}
                </span>
                <span className="opacity-40">·</span>
                <span className="text-foreground/80">{driver}</span>
                <span className="opacity-40">·</span>
                <span>{parseInterTagDelayMs(delay, delay, 0)} ms</span>
              </div>
            </div>

            {/* Primary Send & Loop Controls */}
            <div className="flex shrink-0 items-center gap-2">
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="flex min-w-0 flex-1 sm:flex-initial">
                    <SendButton
                      ripple
                      size="sm"
                      onClick={() => void handleSendTags(false)}
                      disabled={!connected || sending || looping}
                      label="Send Tags"
                      shortcut={sendTagsShortcutLabel}
                      className="h-9 w-full px-3.5 text-xs sm:w-auto"
                    />
                  </span>
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-xs text-xs">
                  <span className="text-muted-foreground">
                    Shortcut works while typing in tag fields and in the expanded editor. Ignored in
                    the command palette and other dialogs.
                  </span>
                </TooltipContent>
              </Tooltip>

              <LoopSendButton
                size="sm"
                active={sending || looping}
                onClick={sending || looping ? handleStop : handleToggleLoop}
                disabled={!connected || (!sending && !looping && totalInputRows === 0)}
                ripple
                className="h-9 px-3.5 text-xs"
              />
            </div>
          </div>
        </div>

        {/* ── Live Emulator Console ── */}
        <div
          data-tour="tour-fixed-log"
          className={cn(
            'flex flex-col overflow-hidden bg-card/60',
            logIdle || logCollapsed ? 'shrink-0' : 'min-h-[150px] flex-[0.85]',
          )}
        >
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/40 bg-muted/15 px-3.5 py-2">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setLogCollapsed((c) => !c)}
                disabled={logIdle}
                className="flex items-center gap-2 text-xs font-semibold text-foreground disabled:cursor-default"
                title={logIdle ? undefined : logCollapsed ? 'Expand log' : 'Collapse log'}
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-background/80 ring-1 ring-border/50">
                  <Activity className="h-3.5 w-3.5 text-primary" />
                </span>
                <span>Emulator Log</span>
                {!logIdle && (
                  <span className="rounded-full bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground tabular-nums">
                    {log.length}
                  </span>
                )}
                {isTransmitting && (
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
                  </span>
                )}
              </button>

              {logIdle && lastSendSummary && (
                <span className="hidden md:inline font-mono text-[11px] text-muted-foreground">
                  Last: {lastSendSummary.tags.toLocaleString()} tags · {lastSendSummary.antennas} ant ·{' '}
                  {lastSendSummary.delayMs} ms
                </span>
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
                    className="h-7 w-36 pl-6 pr-6 text-[11px] bg-background"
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
                        htmlFor="fixed-detail-logs"
                        className="cursor-pointer text-xs font-medium text-muted-foreground"
                        title="Off: summary lines only. On: include every per-tag send line."
                      >
                        Full activity log
                      </Label>
                      <Switch
                        id="fixed-detail-logs"
                        checked={fullActivityLog}
                        onCheckedChange={(v) => {
                          setFullActivityLog(v)
                          setBoolPref('rfid-emulator-fixed-detail-logs', v)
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
                    onClick={handleCopyLog}
                    variant="ghost"
                    size="sm"
                    className="h-7 gap-1 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                    title="Copy log"
                  >
                    <Copy className="h-3 w-3" />
                    <span className="hidden md:inline">Log</span>
                  </Button>
                  <Button
                    onClick={handleCopySerials}
                    variant="ghost"
                    size="sm"
                    className="h-7 gap-1 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                    title="Copy serials"
                  >
                    <Copy className="h-3 w-3" />
                    <span className="hidden md:inline">Serials</span>
                  </Button>
                  <Button
                    onClick={handleExportLog}
                    variant="ghost"
                    size="sm"
                    className="h-7 gap-1 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                    title="Export to file"
                  >
                    <Download className="h-3 w-3" />
                    <span className="hidden md:inline">Export</span>
                  </Button>
                  <Button
                    onClick={() => {
                      setLog([])
                      setLogFilter('')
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
              — standby · ready to transmit —
            </div>
          ) : logCollapsed ? null : (
            <ScrollArea ref={logScrollRef} className="min-h-0 flex-1 bg-muted/10">
              <div className="space-y-0.5 p-2.5 font-mono text-xs">
                {filteredLog.length === 0 ? (
                  <p className="py-4 text-center font-sans text-xs text-muted-foreground">
                    No log entries match &ldquo;{logFilter}&rdquo;.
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
                          'rounded-md px-2 py-1 transition-colors duration-150 hover:bg-accent/35',
                          colorClass,
                          !logFilter && i === filteredLog.length - 1 && 'animate-log-new',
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
})

FixedTab.displayName = 'FixedTab'
