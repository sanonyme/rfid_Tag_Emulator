import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Label } from './ui/label'
import { Badge } from './ui/badge'
import {
  Radar,
  Play,
  Square,
  Monitor,
  Copy,
  Check,
  Radio,
  Trash2,
  Send,
  Search,
  ShieldCheck,
  RefreshCw,
  Network,
  Download,
  ExternalLink,
  LayoutGrid,
  Activity,
  AlertCircle,
  CheckCircle2,
  Signal,
  Terminal,
  Server,
  X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { EmptyState } from './EmptyState'
import { toast } from 'sonner'
import type { NetScanStartPayload, ReaderDiscoveryPayload } from '../types/electron'
import {
  cidrHostBounds,
  compareIpv4,
  computeScanMetrics,
  formatPortLabel,
  toCsv,
  vendorAccentColor,
  type EdgeDevice,
  type NetIface,
  type RawUdpMessage,
  type ReaderCandidate,
  type ReaderConfidence,
  type ScanRow,
} from '@/lib/netscan-utils'
import { VendorLogo } from './netscan/VendorLogo'
import { ScanRadarStage, type RadarBlip } from './netscan/ScanRadarStage'

type LanMode = 'readerDiscovery' | 'pingScan' | 'udpDiscovery'
type TargetScopeMode = 'cidr' | 'range' | 'allSubnets'

interface NetScanTabProps {
  host: string
  setHost: (h: string) => void
}

function downloadTextFile(filename: string, content: string, mime = 'text/csv;charset=utf-8') {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

function formatAgo(timestamp: number, now: number): string {
  const sec = Math.max(0, Math.floor((now - timestamp) / 1000))
  if (sec < 3) return 'just now'
  if (sec < 60) return `${sec}s ago`
  return `${Math.floor(sec / 60)}m ${sec % 60}s ago`
}

// ── UDP Edge Discovery Hook ──────────────────────────────────────────────────

function useUdpDiscovery() {
  const api = window.electronAPI
  const [listening, setListening] = useState(false)
  const [localPort, setLocalPort] = useState('7000')
  const [remotePort, setRemotePort] = useState('23')
  const [duration, setDuration] = useState('60')
  const [devices, setDevices] = useState<EdgeDevice[]>([])
  const [rawMessages, setRawMessages] = useState<RawUdpMessage[]>([])
  const [view, setView] = useState<'devices' | 'raw'>('devices')
  const [probeIp, setProbeIp] = useState('255.255.255.255')
  const [probeMessage, setProbeMessage] = useState('')
  const [probePulseKey, setProbePulseKey] = useState(0)
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [durationMs, setDurationMs] = useState(60_000)
  const unsubRef = useRef<Array<() => void>>([])

  const clearListeners = useCallback(() => {
    unsubRef.current.forEach((u) => u())
    unsubRef.current = []
  }, [])

  useEffect(() => {
    return () => clearListeners()
  }, [clearListeners])

  const startDiscovery = useCallback(async () => {
    if (!api?.udpDiscoveryStart) return
    clearListeners()
    setDevices([])
    setRawMessages([])

    const port = parseInt(localPort, 10) || 7000
    const dur = Math.max(5, parseInt(duration, 10) || 60) * 1000
    setDurationMs(dur)

    const u1 = api.onUdpDiscoveryDevice?.((device) => {
      setDevices((prev) => {
        const key = device.mac || device.ip
        const idx = prev.findIndex((d) => (d.mac || d.ip) === key)
        if (idx >= 0) {
          const next = [...prev]
          next[idx] = device
          return next
        }
        return [...prev, device].sort((a, b) => compareIpv4(a.ip, b.ip))
      })
    })
    const u2 = api.onUdpDiscoveryRaw?.((payload) => {
      setRawMessages((prev) => [...prev.slice(-199), payload])
    })
    const u3 = api.onUdpDiscoveryStopped?.(() => {
      setListening(false)
      setStartedAt(null)
      clearListeners()
      toast.success('UDP discovery stopped')
    })
    const u4 = api.onUdpDiscoveryError?.((e) => {
      setListening(false)
      setStartedAt(null)
      clearListeners()
      toast.error(`UDP error: ${e.message}`)
    })
    const u5 = api.onUdpDiscoveryStarted?.(() => {
      setListening(true)
      setStartedAt(Date.now())
      toast.success(`Listening on UDP port ${port}`)
    })
    unsubRef.current = [u1, u2, u3, u4, u5].filter(Boolean) as (() => void)[]

    const r = await api.udpDiscoveryStart(port, dur)
    if (!r.ok) {
      setListening(false)
      setStartedAt(null)
      clearListeners()
      toast.error('error' in r ? r.error : 'Failed to start UDP discovery')
    }
  }, [api, localPort, duration, clearListeners])

  const stopDiscovery = useCallback(async () => {
    clearListeners()
    await api?.udpDiscoveryStop?.()
    setListening(false)
    setStartedAt(null)
  }, [api, clearListeners])

  const sendProbe = useCallback(async () => {
    if (!api?.udpDiscoverySendProbe) return
    const rPort = parseInt(remotePort, 10) || 23
    const msg = probeMessage || ' '
    const r = await api.udpDiscoverySendProbe(probeIp.trim(), rPort, msg)
    if (r.ok) {
      setProbePulseKey((k) => k + 1)
      toast.success(`Probe sent to ${probeIp}:${rPort}`)
    } else {
      toast.error('error' in r ? r.error : 'Failed to send probe')
    }
  }, [api, probeIp, remotePort, probeMessage])

  const clearDevices = useCallback(() => {
    setDevices([])
    setRawMessages([])
  }, [])

  return {
    listening,
    localPort,
    setLocalPort,
    remotePort,
    setRemotePort,
    duration,
    setDuration,
    devices,
    rawMessages,
    view,
    setView,
    probeIp,
    setProbeIp,
    probeMessage,
    setProbeMessage,
    probePulseKey,
    startedAt,
    durationMs,
    startDiscovery,
    stopDiscovery,
    sendProbe,
    clearDevices,
  }
}

// ── RFID Reader Discovery Hook ───────────────────────────────────────────────

function useReaderDiscovery(defaultCidr: string) {
  const api = window.electronAPI
  const [mode, setMode] = useState<TargetScopeMode>('cidr')
  const [cidr, setCidr] = useState(defaultCidr || '192.168.1.0/24')
  const [startIp, setStartIp] = useState('192.168.1.1')
  const [endIp, setEndIp] = useState('192.168.1.254')
  const [concurrency, setConcurrency] = useState('48')
  const [timeoutMs, setTimeoutMs] = useState('1200')
  const [scanning, setScanning] = useState(false)
  const [progress, setProgress] = useState({ done: 0, total: 0, found: 0 })
  const [currentIp, setCurrentIp] = useState<string | null>(null)
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [results, setResults] = useState<ReaderCandidate[]>([])
  const unsubRef = useRef<Array<() => void>>([])
  const syncedInitialRef = useRef(false)

  useEffect(() => {
    if (defaultCidr && !syncedInitialRef.current) {
      syncedInitialRef.current = true
      setCidr(defaultCidr)
      const bounds = cidrHostBounds(defaultCidr)
      if (bounds) {
        setStartIp(bounds.start)
        setEndIp(bounds.end)
      }
    }
  }, [defaultCidr])

  const clearListeners = useCallback(() => {
    unsubRef.current.forEach((u) => u())
    unsubRef.current = []
  }, [])

  useEffect(() => {
    return () => clearListeners()
  }, [clearListeners])

  const start = useCallback(async () => {
    if (!api?.readerDiscoveryStart || !api.onReaderDiscoveryHost) return
    clearListeners()
    setResults([])
    setProgress({ done: 0, total: 0, found: 0 })
    setCurrentIp(null)
    setStartedAt(Date.now())
    setScanning(true)

    const u1 = api.onReaderDiscoveryHost((payload) => {
      setProgress({ done: payload.done, total: payload.total, found: payload.found })
      setCurrentIp(payload.ip)
      if (!payload.reader) return
      setResults((prev) => {
        const next = prev.filter((x) => x.ip !== payload.reader!.ip)
        next.push(payload.reader!)
        return next.sort((a, b) => compareIpv4(a.ip, b.ip))
      })
    })
    const u2 = api.onReaderDiscoveryDone?.((payload) => {
      setScanning(false)
      setCurrentIp(null)
      setProgress((p) => ({ ...p, done: payload.total, total: payload.total, found: payload.found }))
      clearListeners()
      toast.success(`Reader discovery finished (${payload.found} found)`)
    })
    const u3 = api.onReaderDiscoveryError?.((payload) => {
      setScanning(false)
      setCurrentIp(null)
      clearListeners()
      toast.error(payload.message)
    })
    unsubRef.current = [u1, u2, u3].filter(Boolean) as (() => void)[]

    const conc = Math.min(80, Math.max(1, parseInt(concurrency, 10) || 48))
    const tmo = Math.min(8000, Math.max(400, parseInt(timeoutMs, 10) || 1200))

    const payload: ReaderDiscoveryPayload =
      mode === 'cidr'
        ? { mode: 'cidr', cidr: cidr.trim(), concurrency: conc, timeoutMs: tmo }
        : mode === 'range'
          ? { mode: 'range', start: startIp.trim(), end: endIp.trim(), concurrency: conc, timeoutMs: tmo }
          : { mode: 'allSubnets', concurrency: conc, timeoutMs: tmo }

    const res = await api.readerDiscoveryStart(payload)
    if (!res.ok) {
      setScanning(false)
      setCurrentIp(null)
      clearListeners()
      toast.error('error' in res ? res.error : 'Failed to start reader discovery')
      return
    }
    setProgress({ done: 0, total: res.total, found: 0 })
  }, [api, cidr, clearListeners, concurrency, endIp, mode, startIp, timeoutMs])

  const stop = useCallback(async () => {
    clearListeners()
    await api?.readerDiscoveryCancel?.()
    setScanning(false)
    setCurrentIp(null)
  }, [api, clearListeners])

  const clear = useCallback(() => {
    setResults([])
    setProgress({ done: 0, total: 0, found: 0 })
    setCurrentIp(null)
    setStartedAt(null)
  }, [])

  return {
    mode,
    setMode,
    cidr,
    setCidr,
    startIp,
    setStartIp,
    endIp,
    setEndIp,
    concurrency,
    setConcurrency,
    timeoutMs,
    setTimeoutMs,
    scanning,
    progress,
    currentIp,
    startedAt,
    results,
    start,
    stop,
    clear,
  }
}

// ── Shared Target Scope Controls (CIDR / Range / All Subnets) ────────────────

function ScopeConfigPanel({
  ifaces,
  mode,
  setMode,
  cidr,
  setCidr,
  startIp,
  setStartIp,
  endIp,
  setEndIp,
  disabled,
}: {
  ifaces: NetIface[]
  mode: TargetScopeMode
  setMode: (m: TargetScopeMode) => void
  cidr: string
  setCidr: (v: string) => void
  startIp: string
  setStartIp: (v: string) => void
  endIp: string
  setEndIp: (v: string) => void
  disabled: boolean
}) {
  return (
    <div className="space-y-3 rounded-xl border border-border/50 bg-muted/15 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
          Target Scope
        </span>
        <div className="inline-flex rounded-lg border border-border/60 bg-background/80 p-0.5 text-[10.5px]">
          {(
            [
              { id: 'cidr', label: 'CIDR' },
              { id: 'range', label: 'Range' },
              { id: 'allSubnets', label: 'All' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              disabled={disabled}
              onClick={() => setMode(opt.id)}
              className={cn(
                'rounded-md px-2 py-0.5 font-medium transition-colors disabled:opacity-50',
                mode === opt.id
                  ? 'bg-primary text-primary-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Detected Local Subnet Quick Chips */}
      {ifaces.length > 0 && mode !== 'allSubnets' && (
        <div className="space-y-1">
          <span className="text-[10px] font-medium text-muted-foreground">Local Subnets</span>
          <div className="flex flex-wrap gap-1.5">
            {ifaces.map((iface) => {
              const bounds = cidrHostBounds(iface.networkCidr)
              const active =
                mode === 'cidr'
                  ? cidr.trim() === iface.networkCidr
                  : bounds != null &&
                    startIp.trim() === bounds.start &&
                    endIp.trim() === bounds.end
              return (
                <button
                  key={`${iface.name}-${iface.address}`}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    if (mode === 'cidr') {
                      setCidr(iface.networkCidr)
                    } else if (bounds) {
                      setStartIp(bounds.start)
                      setEndIp(bounds.end)
                    }
                  }}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-mono text-[10.5px] transition-colors disabled:opacity-50',
                    active
                      ? 'border-primary/60 bg-primary/12 text-primary font-medium'
                      : 'border-border/60 bg-background/70 text-muted-foreground hover:border-primary/40 hover:text-foreground',
                  )}
                >
                  <Network className="h-3 w-3 shrink-0 opacity-75" />
                  <span className="max-w-[90px] truncate">{iface.name}</span>
                  <span className="opacity-75">{iface.networkCidr}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {mode === 'cidr' && (
        <div className="space-y-1">
          <Label className="text-[11px] font-medium text-muted-foreground">Network CIDR</Label>
          <Input
            value={cidr}
            onChange={(e) => setCidr(e.target.value)}
            className="h-8 font-mono text-xs bg-background"
            placeholder="192.168.1.0/24"
            disabled={disabled}
          />
        </div>
      )}

      {mode === 'range' && (
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <Label className="text-[11px] font-medium text-muted-foreground">Start IP</Label>
            <Input
              value={startIp}
              onChange={(e) => setStartIp(e.target.value)}
              className="h-8 font-mono text-xs bg-background"
              placeholder="192.168.1.1"
              disabled={disabled}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px] font-medium text-muted-foreground">End IP</Label>
            <Input
              value={endIp}
              onChange={(e) => setEndIp(e.target.value)}
              className="h-8 font-mono text-xs bg-background"
              placeholder="192.168.1.254"
              disabled={disabled}
            />
          </div>
        </div>
      )}

      {mode === 'allSubnets' && (
        <p className="rounded-lg border border-border/40 bg-background/60 px-2.5 py-2 text-[11px] leading-relaxed text-muted-foreground">
          Merges every detected non-loopback IPv4 subnet ({ifaces.length || 0} active) into a single
          deduplicated sweep (up to 4,094 hosts).
        </p>
      )}
    </div>
  )
}

// ── Main LAN Discovery Studio Component ──────────────────────────────────────

export function NetScanTab({ host, setHost }: NetScanTabProps) {
  const api = window.electronAPI
  const hasApi = Boolean(api?.netScanGetInterfaces && api?.netScanStart)

  const [lanMode, setLanMode] = useState<LanMode>('readerDiscovery')
  const [ifaces, setIfaces] = useState<NetIface[]>([])
  const [refreshingIfaces, setRefreshingIfaces] = useState(false)

  // Ping Scan state
  const [scanMode, setScanMode] = useState<TargetScopeMode>('cidr')
  const [cidr, setCidr] = useState('192.168.1.0/24')
  const [rangeStart, setRangeStart] = useState('192.168.1.1')
  const [rangeEnd, setRangeEnd] = useState('192.168.1.254')
  const [concurrency, setConcurrency] = useState('40')
  const [scanning, setScanning] = useState(false)
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const [pingCurrentIp, setPingCurrentIp] = useState<string | null>(null)
  const [pingStartedAt, setPingStartedAt] = useState<number | null>(null)
  const [rows, setRows] = useState<ScanRow[]>([])
  const [aliveOnly, setAliveOnly] = useState(true)
  const [pingView, setPingView] = useState<'list' | 'matrix'>('list')
  const [pingQuery, setPingQuery] = useState('')
  const [selectedPingIp, setSelectedPingIp] = useState<string | null>(null)

  // Reader filter state
  const [readerQuery, setReaderQuery] = useState('')
  const [confidenceFilter, setConfidenceFilter] = useState<'all' | ReaderConfidence>('all')
  const [selectedReaderIp, setSelectedReaderIp] = useState<string | null>(null)

  // UDP filter state
  const [udpQuery, setUdpQuery] = useState('')
  const [selectedUdpKey, setSelectedUdpKey] = useState<string | null>(null)

  // Copy feedback
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const unsubRef = useRef<Array<() => void>>([])

  // Live clock tick for smooth scan rates, ETA, and UDP countdown ring
  const [now, setNow] = useState(() => Date.now())

  const readers = useReaderDiscovery(cidr)
  const udp = useUdpDiscovery()

  const anyActive = scanning || readers.scanning || udp.listening

  useEffect(() => {
    if (!anyActive && udp.devices.length === 0) return
    const ms = anyActive ? 300 : 5000
    const id = window.setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(id)
  }, [anyActive, udp.devices.length])

  const copyValue = useCallback(async (text: string, key: string, toastMsg: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(key)
      window.setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 1600)
      toast.success(toastMsg)
    } catch {
      toast.error('Clipboard copy failed')
    }
  }, [])

  const applyHost = useCallback(
    (ip: string) => {
      setHost(ip)
      toast.success(`Target host set to ${ip}`)
    },
    [setHost],
  )

  const clearPingListeners = useCallback(() => {
    unsubRef.current.forEach((u) => u())
    unsubRef.current = []
  }, [])

  useEffect(() => {
    return () => clearPingListeners()
  }, [clearPingListeners])

  const loadInterfaces = useCallback(async () => {
    if (!api?.netScanGetInterfaces) return
    setRefreshingIfaces(true)
    try {
      const r = await api.netScanGetInterfaces()
      if (r.ok && r.interfaces?.length) {
        setIfaces(r.interfaces)
        const first = r.interfaces[0]!
        setCidr(first.networkCidr)
        const b = cidrHostBounds(first.networkCidr)
        if (b) {
          setRangeStart(b.start)
          setRangeEnd(b.end)
        }
      }
    } catch {
      /* ignore */
    } finally {
      setRefreshingIfaces(false)
    }
  }, [api])

  useEffect(() => {
    void loadInterfaces()
  }, [loadInterfaces])

  const stopPingScan = useCallback(async () => {
    clearPingListeners()
    await api?.netScanCancel?.()
    setScanning(false)
    setPingCurrentIp(null)
  }, [api, clearPingListeners])

  const startPingScan = useCallback(async () => {
    if (!api?.netScanStart || !api.onNetScanHost) return
    const conc = Math.min(64, Math.max(1, parseInt(concurrency, 10) || 40))
    clearPingListeners()
    setRows([])
    setProgress({ done: 0, total: 0 })
    setPingCurrentIp(null)
    setSelectedPingIp(null)
    setPingStartedAt(Date.now())
    setScanning(true)

    const u1 = api.onNetScanHost((payload) => {
      setProgress({ done: payload.done, total: payload.total })
      setPingCurrentIp(payload.ip)
      setRows((prev) => {
        const prevRow = prev.find((x) => x.ip === payload.ip)
        const next = prev.filter((x) => x.ip !== payload.ip)
        const hostname =
          payload.hostname != null && payload.hostname !== ''
            ? payload.hostname
            : prevRow?.hostname
        const alive =
          typeof payload.alive === 'boolean' ? payload.alive : (prevRow?.alive ?? false)
        next.push({ ip: payload.ip, alive, hostname })
        return next.sort((a, b) => compareIpv4(a.ip, b.ip))
      })
    })
    const u2 = api.onNetScanDone?.(() => {
      setScanning(false)
      setPingCurrentIp(null)
      clearPingListeners()
      toast.success('Ping sweep finished')
    })
    const u3 = api.onNetScanError?.((e) => {
      setScanning(false)
      setPingCurrentIp(null)
      clearPingListeners()
      toast.error(e.message)
    })
    unsubRef.current = [u1, u2, u3].filter(Boolean) as (() => void)[]

    let payload: NetScanStartPayload
    if (scanMode === 'cidr') {
      payload = { mode: 'cidr', cidr: cidr.trim(), concurrency: conc }
    } else if (scanMode === 'range') {
      payload = { mode: 'range', start: rangeStart.trim(), end: rangeEnd.trim(), concurrency: conc }
    } else {
      payload = { mode: 'allSubnets', concurrency: conc }
    }

    const r = await api.netScanStart(payload)
    if (!r.ok) {
      setScanning(false)
      setPingCurrentIp(null)
      clearPingListeners()
      toast.error('error' in r ? r.error : 'Failed to start ping scan')
      return
    }
    setProgress({ done: 0, total: r.total })
  }, [api, cidr, concurrency, clearPingListeners, rangeEnd, rangeStart, scanMode])

  const clearPingResults = useCallback(() => {
    setRows([])
    setProgress({ done: 0, total: 0 })
    setPingCurrentIp(null)
    setPingStartedAt(null)
    setSelectedPingIp(null)
  }, [])

  // ── Derived Data & Blips ───────────────────────────────────────────────────

  const aliveRows = useMemo(() => rows.filter((r) => r.alive), [rows])

  const filteredPingRows = useMemo(() => {
    const q = pingQuery.trim().toLowerCase()
    const base = aliveOnly ? aliveRows : rows
    if (!q) return base
    return base.filter(
      (r) => r.ip.includes(q) || (r.hostname?.toLowerCase().includes(q) ?? false),
    )
  }, [aliveOnly, aliveRows, pingQuery, rows])

  const matrixRows = useMemo(() => {
    const q = pingQuery.trim().toLowerCase()
    if (!q) return rows
    return rows.filter(
      (r) => r.ip.includes(q) || (r.hostname?.toLowerCase().includes(q) ?? false),
    )
  }, [pingQuery, rows])

  const filteredReaders = useMemo(() => {
    const q = readerQuery.trim().toLowerCase()
    return readers.results.filter((r) => {
      if (confidenceFilter !== 'all' && r.confidence !== confidenceFilter) return false
      if (!q) return true
      return (
        r.ip.includes(q) ||
        (r.vendorLabel || r.vendor).toLowerCase().includes(q) ||
        r.openPorts.some((p) => String(p).includes(q)) ||
        (r.title?.toLowerCase().includes(q) ?? false) ||
        (r.server?.toLowerCase().includes(q) ?? false) ||
        r.reason.toLowerCase().includes(q)
      )
    })
  }, [confidenceFilter, readerQuery, readers.results])

  const filteredUdpDevices = useMemo(() => {
    const q = udpQuery.trim().toLowerCase()
    if (!q) return udp.devices
    return udp.devices.filter(
      (d) =>
        d.ip.includes(q) ||
        d.mac.toLowerCase().includes(q) ||
        d.guid.toLowerCase().includes(q) ||
        d.version.toLowerCase().includes(q) ||
        d.name.toLowerCase().includes(q),
    )
  }, [udp.devices, udpQuery])

  const filteredUdpRaw = useMemo(() => {
    const q = udpQuery.trim().toLowerCase()
    if (!q) return udp.rawMessages
    return udp.rawMessages.filter(
      (m) => m.from.includes(q) || m.data.toLowerCase().includes(q),
    )
  }, [udp.rawMessages, udpQuery])

  const readerBlips: RadarBlip[] = useMemo(
    () =>
      readers.results.map((r) => ({
        id: r.ip,
        label: r.ip,
        sublabel: r.vendorLabel || r.vendor,
        color: vendorAccentColor(r.vendor),
        isCurrentHost: host === r.ip,
        recent: readers.scanning,
      })),
    [host, readers.results, readers.scanning],
  )

  const pingBlips: RadarBlip[] = useMemo(
    () =>
      aliveRows.map((r) => ({
        id: r.ip,
        label: r.ip,
        sublabel: r.hostname,
        color: host === r.ip ? 'hsl(var(--primary))' : 'hsl(var(--success))',
        isCurrentHost: host === r.ip,
        recent: scanning,
      })),
    [aliveRows, host, scanning],
  )

  const udpBlips: RadarBlip[] = useMemo(
    () =>
      udp.devices.map((d) => ({
        id: d.mac || d.ip,
        label: d.ip,
        sublabel: d.version ? `v${d.version}` : d.mac || undefined,
        color: host === d.ip ? 'hsl(var(--primary))' : 'hsl(var(--info))',
        isCurrentHost: host === d.ip,
        recent: now - d.discoveredAt < 4000,
      })),
    [host, now, udp.devices],
  )

  const readerMetrics = useMemo(
    () =>
      computeScanMetrics({
        done: readers.progress.done,
        total: readers.progress.total,
        startedAt: readers.startedAt,
        now,
      }),
    [now, readers.progress.done, readers.progress.total, readers.startedAt],
  )

  const pingMetrics = useMemo(
    () =>
      computeScanMetrics({
        done: progress.done,
        total: progress.total,
        startedAt: pingStartedAt,
        now,
      }),
    [now, pingStartedAt, progress.done, progress.total],
  )

  const udpRemainingSec = useMemo(() => {
    if (!udp.listening || !udp.startedAt) return null
    const leftMs = Math.max(0, udp.durationMs - (now - udp.startedAt))
    return Math.ceil(leftMs / 1000)
  }, [now, udp.durationMs, udp.listening, udp.startedAt])

  const udpCountdownRatio = useMemo(() => {
    if (!udp.listening || !udp.startedAt || udp.durationMs <= 0) return null
    return Math.max(0, Math.min(1, 1 - (now - udp.startedAt) / udp.durationMs))
  }, [now, udp.durationMs, udp.listening, udp.startedAt])

  const selectedPingRow = useMemo(
    () => rows.find((r) => r.ip === selectedPingIp) ?? null,
    [rows, selectedPingIp],
  )

  const selectReaderFromBlip = useCallback((ip: string) => {
    setSelectedReaderIp(ip)
    setReaderQuery('')
    setConfidenceFilter('all')
    requestAnimationFrame(() => {
      document.getElementById(`lan-reader-${ip}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    })
  }, [])

  const selectPingFromBlip = useCallback((ip: string) => {
    setSelectedPingIp(ip)
    setPingQuery('')
    requestAnimationFrame(() => {
      document.getElementById(`lan-ping-${ip}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    })
  }, [])

  const setUdpView = udp.setView
  const selectUdpFromBlip = useCallback(
    (key: string) => {
      setSelectedUdpKey(key)
      setUdpQuery('')
      setUdpView('devices')
      requestAnimationFrame(() => {
        document.getElementById(`lan-udp-${key}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
      })
    },
    [setUdpView],
  )

  if (!hasApi) {
    return (
      <EmptyState
        data-tour="tour-netscan-root"
        icon={Monitor}
        title="LAN Discovery Studio"
        description="Network scanning, RFID reader fingerprinting, and UDP discovery run in the desktop Electron app. Open a packaged or dev desktop build to scan your LAN."
      />
    )
  }

  const MODE_ITEMS: {
    id: LanMode
    label: string
    icon: typeof ShieldCheck
    active: boolean
    count: number
    accentDot: string
  }[] = [
    {
      id: 'readerDiscovery',
      label: 'RFID Readers',
      icon: ShieldCheck,
      active: readers.scanning,
      count: readers.results.length,
      accentDot: 'bg-primary',
    },
    {
      id: 'pingScan',
      label: 'Ping Scan',
      icon: Radar,
      active: scanning,
      count: aliveRows.length,
      accentDot: 'bg-[hsl(var(--success))]',
    },
    {
      id: 'udpDiscovery',
      label: 'Edge Discovery (UDP)',
      icon: Radio,
      active: udp.listening,
      count: udp.devices.length,
      accentDot: 'bg-[hsl(var(--info))]',
    },
  ]

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 overflow-hidden" data-tour="tour-netscan-root">
      {/* ── Unified Studio Command Header ── */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 bg-card/80 px-2.5 py-1.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="LAN discovery modes">
          {MODE_ITEMS.map((item) => {
            const Icon = item.icon
            const selected = lanMode === item.id
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setLanMode(item.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all',
                  selected
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{item.label}</span>
                {item.active && (
                  <span className="relative flex h-2 w-2">
                    <span
                      className={cn(
                        'absolute inline-flex h-full w-full animate-ping rounded-full opacity-75',
                        selected ? 'bg-primary-foreground' : item.accentDot,
                      )}
                    />
                    <span
                      className={cn(
                        'relative inline-flex h-2 w-2 rounded-full',
                        selected ? 'bg-primary-foreground' : item.accentDot,
                      )}
                    />
                  </span>
                )}
                {!item.active && item.count > 0 && (
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.2 font-mono text-[10px] tabular-nums',
                      selected
                        ? 'bg-primary-foreground/20 text-primary-foreground'
                        : 'bg-muted text-foreground/80',
                    )}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {host && (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px]">
              <Signal className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
              <span className="text-muted-foreground">Host</span>
              <span className="font-mono font-semibold text-foreground">{host}</span>
              <button
                type="button"
                onClick={() => void copyValue(host, 'active-host', `Copied ${host}`)}
                className="ml-0.5 rounded p-0.5 text-muted-foreground hover:bg-emerald-500/15 hover:text-foreground"
                title="Copy active host IP"
              >
                {copiedId === 'active-host' ? (
                  <Check className="h-3 w-3 text-emerald-500" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
              </button>
            </div>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1.5 rounded-lg px-2.5 text-[11px]"
            onClick={() => void loadInterfaces()}
            disabled={refreshingIfaces}
            title="Refresh local network interfaces"
          >
            <RefreshCw className={cn('h-3 w-3', refreshingIfaces && 'animate-spin')} />
            <span className="font-mono">{ifaces.length}</span> NIC{ifaces.length === 1 ? '' : 's'}
          </Button>
        </div>
      </div>

      {/* ── Main 2-Pane Discovery Workspace ── */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border/60 bg-card/50 shadow-sm lg:flex-row">
        {/* ══════════════════════════════════════════════════════════════════
            LEFT RAIL: Live Animated Radar / Sonar + Scanner Controls
           ══════════════════════════════════════════════════════════════════ */}
        <aside className="flex w-full shrink-0 flex-col border-b border-border/60 bg-card/85 lg:w-[390px] xl:w-[420px] lg:border-b-0 lg:border-r min-h-0 max-h-[52vh] lg:max-h-none">
          <div className="min-h-0 flex-1 overflow-y-auto p-3.5 space-y-3.5">
            {lanMode === 'readerDiscovery' && (
              <>
                <ScanRadarStage
                  variant="radar"
                  accent="primary"
                  active={readers.scanning}
                  foundCount={readers.results.length}
                  foundLabel={readers.results.length === 1 ? 'reader detected' : 'readers detected'}
                  percent={readers.progress.total > 0 ? readerMetrics.percent : null}
                  progressLeftLabel={
                    readers.scanning
                      ? `${readers.progress.done} / ${readers.progress.total} hosts probed`
                      : readers.progress.total > 0
                        ? `Scanned ${readers.progress.total} hosts`
                        : undefined
                  }
                  progressRightLabel={
                    readers.progress.total > 0 ? `${readerMetrics.percent}%` : undefined
                  }
                  liveTargetText={
                    readers.scanning
                      ? readers.currentIp
                        ? `Probing ${readers.currentIp}`
                        : 'Initializing sweep…'
                      : readers.results.length > 0
                        ? `Last scan: ${readers.results.length} candidate${readers.results.length === 1 ? '' : 's'}`
                        : 'LLRP · REST · HTTP · Telnet'
                  }
                  telemetrySubtext={
                    readers.scanning && readerMetrics.ratePerSec > 0
                      ? `${readerMetrics.ratePerSec} hosts/s${readerMetrics.etaLabel ? ` · ETA ${readerMetrics.etaLabel}` : ''}`
                      : '20+ fixed RFID vendor fingerprints'
                  }
                  blips={readerBlips}
                  selectedBlipId={selectedReaderIp}
                  onSelectBlip={selectReaderFromBlip}
                />

                <ScopeConfigPanel
                  ifaces={ifaces}
                  mode={readers.mode}
                  setMode={readers.setMode}
                  cidr={readers.cidr}
                  setCidr={readers.setCidr}
                  startIp={readers.startIp}
                  setStartIp={readers.setStartIp}
                  endIp={readers.endIp}
                  setEndIp={readers.setEndIp}
                  disabled={readers.scanning}
                />

                {/* Probe Tuning */}
                <div className="space-y-2.5 rounded-xl border border-border/50 bg-muted/15 p-3">
                  <span className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Probe Tuning
                  </span>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <Label className="text-[11px] font-medium text-muted-foreground">
                        Parallel (1–80)
                      </Label>
                      <Input
                        value={readers.concurrency}
                        onChange={(e) => readers.setConcurrency(e.target.value.replace(/\D/g, ''))}
                        onBlur={() => {
                          if (!readers.concurrency) readers.setConcurrency('48')
                        }}
                        className="h-8 font-mono text-xs bg-background"
                        disabled={readers.scanning}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] font-medium text-muted-foreground">
                        Timeout (ms)
                      </Label>
                      <Input
                        value={readers.timeoutMs}
                        onChange={(e) => readers.setTimeoutMs(e.target.value.replace(/\D/g, ''))}
                        onBlur={() => {
                          if (!readers.timeoutMs) readers.setTimeoutMs('1200')
                        }}
                        className="h-8 font-mono text-xs bg-background"
                        disabled={readers.scanning}
                      />
                    </div>
                  </div>
                  <p className="text-[10.5px] leading-relaxed text-muted-foreground">
                    Probes LLRP (5084/5085), FEIG (10001), Impinj REST (14150), HTTP/HTTPS, and
                    Telnet. Vendor detection is heuristic-based; OEM readers with LLRP open show as
                    Generic RFID.
                  </p>
                </div>
              </>
            )}

            {lanMode === 'pingScan' && (
              <>
                <ScanRadarStage
                  variant="radar"
                  accent="success"
                  active={scanning}
                  foundCount={aliveRows.length}
                  foundLabel={aliveRows.length === 1 ? 'alive host' : 'alive hosts'}
                  percent={progress.total > 0 ? pingMetrics.percent : null}
                  progressLeftLabel={
                    scanning
                      ? `${progress.done} / ${progress.total} swept`
                      : progress.total > 0
                        ? `${aliveRows.length} alive of ${rows.length} scanned`
                        : undefined
                  }
                  progressRightLabel={progress.total > 0 ? `${pingMetrics.percent}%` : undefined}
                  liveTargetText={
                    scanning
                      ? pingCurrentIp
                        ? `Pinging ${pingCurrentIp}`
                        : 'Launching ICMP sweep…'
                      : rows.length > 0
                        ? `Sweep complete · ${aliveRows.length} active`
                        : 'ICMP Ping + Reverse PTR'
                  }
                  telemetrySubtext={
                    scanning && pingMetrics.ratePerSec > 0
                      ? `${pingMetrics.ratePerSec} hosts/s${pingMetrics.etaLabel ? ` · ETA ${pingMetrics.etaLabel}` : ''}`
                      : 'OS ICMP ping · up to 4,094 hosts per sweep'
                  }
                  blips={pingBlips}
                  selectedBlipId={selectedPingIp}
                  onSelectBlip={selectPingFromBlip}
                />

                <ScopeConfigPanel
                  ifaces={ifaces}
                  mode={scanMode}
                  setMode={setScanMode}
                  cidr={cidr}
                  setCidr={setCidr}
                  startIp={rangeStart}
                  setStartIp={setRangeStart}
                  endIp={rangeEnd}
                  setEndIp={setRangeEnd}
                  disabled={scanning}
                />

                {/* Concurrency */}
                <div className="space-y-2 rounded-xl border border-border/50 bg-muted/15 p-3">
                  <div className="flex items-center justify-between">
                    <Label className="text-[11px] font-medium text-muted-foreground">
                      Parallel Workers (1–64)
                    </Label>
                    <Input
                      value={concurrency}
                      onChange={(e) => setConcurrency(e.target.value.replace(/\D/g, ''))}
                      onBlur={() => {
                        if (!concurrency) setConcurrency('40')
                      }}
                      className="h-7 w-20 font-mono text-xs text-center bg-background"
                      disabled={scanning}
                    />
                  </div>
                  <p className="text-[10.5px] leading-relaxed text-muted-foreground">
                    Hosts blocking ICMP echo may appear offline even when reachable over TCP.
                  </p>
                </div>
              </>
            )}

            {lanMode === 'udpDiscovery' && (
              <>
                <ScanRadarStage
                  variant="sonar"
                  accent="info"
                  active={udp.listening}
                  foundCount={udp.devices.length}
                  foundLabel={udp.devices.length === 1 ? 'edge device' : 'edge devices'}
                  percent={
                    udpCountdownRatio !== null ? Math.round(udpCountdownRatio * 100) : null
                  }
                  progressLeftLabel={
                    udp.listening ? `Listening UDP :${udp.localPort}` : undefined
                  }
                  progressRightLabel={
                    udpRemainingSec !== null ? `${udpRemainingSec}s left` : undefined
                  }
                  liveTargetText={
                    udp.listening
                      ? `UDP :${udp.localPort} · ${udpRemainingSec ?? 0}s remaining`
                      : 'Edge Heartbeat Broadcast Listener'
                  }
                  telemetrySubtext={`${udp.rawMessages.length} raw packet${udp.rawMessages.length === 1 ? '' : 's'} captured`}
                  blips={udpBlips}
                  selectedBlipId={selectedUdpKey}
                  onSelectBlip={selectUdpFromBlip}
                  probePulseKey={udp.probePulseKey}
                  countdownRatio={udpCountdownRatio}
                />

                {/* Listener Settings */}
                <div className="space-y-2.5 rounded-xl border border-border/50 bg-muted/15 p-3">
                  <span className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                    UDP Listener
                  </span>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <Label className="text-[11px] font-medium text-muted-foreground">
                        Local Port
                      </Label>
                      <Input
                        value={udp.localPort}
                        onChange={(e) => udp.setLocalPort(e.target.value.replace(/\D/g, ''))}
                        className="h-8 font-mono text-xs bg-background"
                        placeholder="7000"
                        disabled={udp.listening}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] font-medium text-muted-foreground">
                        Duration (sec)
                      </Label>
                      <Input
                        value={udp.duration}
                        onChange={(e) => udp.setDuration(e.target.value.replace(/\D/g, ''))}
                        className="h-8 font-mono text-xs bg-background"
                        placeholder="60"
                        disabled={udp.listening}
                      />
                    </div>
                  </div>
                </div>

                {/* Broadcast Probe Transmitter */}
                <div className="space-y-2.5 rounded-xl border border-border/50 bg-muted/15 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Broadcast Probe
                    </span>
                    {!udp.listening && (
                      <span className="text-[10px] text-muted-foreground">Start listener first</span>
                    )}
                  </div>
                  <div className="grid grid-cols-[1fr_5.5rem] gap-2">
                    <div className="space-y-1">
                      <Label className="text-[11px] font-medium text-muted-foreground">
                        Target / Broadcast IP
                      </Label>
                      <Input
                        value={udp.probeIp}
                        onChange={(e) => udp.setProbeIp(e.target.value)}
                        className="h-8 font-mono text-xs bg-background"
                        placeholder="255.255.255.255"
                        disabled={!udp.listening}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] font-medium text-muted-foreground">
                        Port
                      </Label>
                      <Input
                        value={udp.remotePort}
                        onChange={(e) => udp.setRemotePort(e.target.value.replace(/\D/g, ''))}
                        className="h-8 font-mono text-xs bg-background"
                        placeholder="23"
                        disabled={!udp.listening}
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] font-medium text-muted-foreground">
                      Probe Payload (optional)
                    </Label>
                    <Input
                      value={udp.probeMessage}
                      onChange={(e) => udp.setProbeMessage(e.target.value)}
                      className="h-8 font-mono text-xs bg-background"
                      placeholder="discovery payload…"
                      disabled={!udp.listening}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="h-8 w-full gap-1.5 text-xs"
                    disabled={!udp.listening}
                    onClick={() => void udp.sendProbe()}
                  >
                    <Send className="h-3.5 w-3.5" />
                    Send UDP Probe
                  </Button>
                </div>
              </>
            )}
          </div>

          {/* Left Rail Sticky Primary Action Footer */}
          <div className="shrink-0 border-t border-border/50 bg-muted/20 p-3">
            {lanMode === 'readerDiscovery' && (
              <div className="flex items-center gap-2">
                {readers.scanning ? (
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    className="h-9 flex-1 gap-2 text-xs font-semibold shadow-sm"
                    onClick={() => void readers.stop()}
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    Stop Discovery
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    className="h-9 flex-1 gap-2 text-xs font-semibold shadow-sm"
                    onClick={() => void readers.start()}
                  >
                    <Search className="h-3.5 w-3.5" />
                    Start Reader Discovery
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-9 w-9 shrink-0"
                  disabled={readers.results.length === 0 && readers.progress.total === 0}
                  onClick={readers.clear}
                  title="Clear results"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}

            {lanMode === 'pingScan' && (
              <div className="flex items-center gap-2">
                {scanning ? (
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    className="h-9 flex-1 gap-2 text-xs font-semibold shadow-sm"
                    onClick={() => void stopPingScan()}
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    Stop Sweep
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    className="h-9 flex-1 gap-2 text-xs font-semibold shadow-sm"
                    onClick={() => void startPingScan()}
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Start Ping Sweep
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-9 w-9 shrink-0"
                  disabled={rows.length === 0}
                  onClick={clearPingResults}
                  title="Clear results"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}

            {lanMode === 'udpDiscovery' && (
              <div className="flex items-center gap-2">
                {udp.listening ? (
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    className="h-9 flex-1 gap-2 text-xs font-semibold shadow-sm"
                    onClick={() => void udp.stopDiscovery()}
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    Stop Listening
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    className="h-9 flex-1 gap-2 text-xs font-semibold shadow-sm"
                    onClick={() => void udp.startDiscovery()}
                  >
                    <Radio className="h-3.5 w-3.5" />
                    Start Listening
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-9 w-9 shrink-0"
                  disabled={udp.devices.length === 0 && udp.rawMessages.length === 0}
                  onClick={udp.clearDevices}
                  title="Clear devices & packets"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
          </div>
        </aside>

        {/* ══════════════════════════════════════════════════════════════════
            RIGHT STAGE: Live Filterable Results, Cards & Subnet Matrix
           ══════════════════════════════════════════════════════════════════ */}
        <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background/50">
          {/* ── 1. RFID Readers Results Stage ── */}
          {lanMode === 'readerDiscovery' && (
            <>
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/50 bg-card/70 px-3.5 py-2.5">
                <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
                  <div className="relative flex-1 min-w-[170px] max-w-xs">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={readerQuery}
                      onChange={(e) => setReaderQuery(e.target.value)}
                      placeholder="Filter IP, vendor, port…"
                      className="h-7 pl-8 pr-7 text-xs bg-background"
                    />
                    {readerQuery && (
                      <button
                        type="button"
                        onClick={() => setReaderQuery('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        aria-label="Clear filter"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>

                  <div className="inline-flex rounded-lg border border-border/60 bg-background/80 p-0.5 text-[10.5px]">
                    {(['all', 'high', 'medium', 'low'] as const).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setConfidenceFilter(lvl)}
                        className={cn(
                          'rounded-md px-2 py-0.5 capitalize font-medium transition-colors',
                          confidenceFilter === lvl
                            ? 'bg-primary/15 text-primary'
                            : 'text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 gap-1 px-2 text-xs"
                    disabled={filteredReaders.length === 0}
                    onClick={() =>
                      void copyValue(
                        filteredReaders.map((r) => r.ip).join('\n'),
                        'copy-reader-ips',
                        `Copied ${filteredReaders.length} reader IP(s)`,
                      )
                    }
                  >
                    {copiedId === 'copy-reader-ips' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    Copy IPs
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 gap-1 px-2 text-xs"
                    disabled={filteredReaders.length === 0}
                    onClick={() => {
                      const csv = toCsv(
                        ['IP', 'Vendor', 'Confidence', 'Open Ports', 'Service Hint', 'Reason', 'URL'],
                        filteredReaders.map((r) => [
                          r.ip,
                          r.vendorLabel || r.vendor,
                          r.confidence,
                          r.openPorts.join(' '),
                          r.title || r.server || '',
                          r.reason,
                          r.url || '',
                        ]),
                      )
                      downloadTextFile(`rfid-readers-${Date.now()}.csv`, csv)
                      toast.success('Exported RFID readers CSV')
                    }}
                  >
                    <Download className="h-3.5 w-3.5" />
                    CSV
                  </Button>
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-3.5 space-y-2.5">
                {filteredReaders.length === 0 ? (
                  <div className="flex h-full min-h-[260px] flex-col items-center justify-center gap-3 text-center">
                    <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-border/60 bg-card shadow-xs">
                      {readers.scanning && (
                        <span className="lan-blip-ping absolute inset-0 rounded-2xl border border-primary/50" />
                      )}
                      <ShieldCheck
                        className={cn(
                          'h-7 w-7',
                          readers.scanning ? 'text-primary animate-pulse' : 'text-muted-foreground/60',
                        )}
                      />
                    </div>
                    <div className="space-y-1 max-w-sm">
                      <p className="text-sm font-medium text-foreground">
                        {readers.scanning
                          ? 'Scanning subnet for RFID readers…'
                          : readers.results.length > 0
                            ? 'No readers match your current filter'
                            : 'Ready to discover RFID readers'}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {readers.scanning
                          ? `Probing LLRP, REST, HTTP, and Telnet ports (${readers.progress.done}/${readers.progress.total}). Matches will stream in live.`
                          : readers.results.length > 0
                            ? 'Try clearing your search or switching confidence filter to All.'
                            : 'Choose a subnet on the left and start discovery to detect fixed readers across 20+ vendors.'}
                      </p>
                    </div>
                    {!readers.scanning && readers.results.length === 0 && (
                      <Button size="sm" className="gap-1.5 text-xs" onClick={() => void readers.start()}>
                        <Search className="h-3.5 w-3.5" />
                        Start Reader Discovery
                      </Button>
                    )}
                  </div>
                ) : (
                  filteredReaders.map((r) => {
                    const isCurrent = host === r.ip
                    const isSelected = selectedReaderIp === r.ip
                    const confClass =
                      r.confidence === 'high'
                        ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : r.confidence === 'medium'
                          ? 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                          : 'border-border/70 bg-muted/50 text-muted-foreground'

                    return (
                      <div
                        key={r.ip}
                        id={`lan-reader-${r.ip}`}
                        onClick={() => setSelectedReaderIp(r.ip)}
                        className={cn(
                          'lan-row-enter group rounded-xl border p-3 transition-all cursor-pointer',
                          isCurrent
                            ? 'border-emerald-500/50 bg-emerald-500/[0.06] shadow-xs'
                            : isSelected
                              ? 'border-primary/60 bg-primary/[0.05] shadow-xs'
                              : 'border-border/60 bg-card/80 hover:border-primary/35 hover:bg-card',
                        )}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            <VendorLogo vendor={r.vendor} size={36} />
                            <div className="min-w-0 flex-1 space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-sm font-semibold tracking-tight text-foreground">
                                  {r.ip}
                                </span>
                                <span className="text-xs font-medium text-foreground/85 truncate">
                                  {r.vendorLabel || r.vendor}
                                </span>
                                <Badge
                                  variant="outline"
                                  className={cn('rounded-full px-2 py-0 text-[10px] capitalize', confClass)}
                                >
                                  {r.confidence} confidence
                                </Badge>
                                {isCurrent && (
                                  <Badge className="rounded-full bg-emerald-600 text-white px-2 py-0 text-[10px] gap-1">
                                    <CheckCircle2 className="h-2.5 w-2.5" />
                                    Active Host
                                  </Badge>
                                )}
                              </div>

                              {/* Open Ports Chips */}
                              {r.openPorts.length > 0 && (
                                <div className="flex flex-wrap gap-1">
                                  {r.openPorts.map((port) => (
                                    <span
                                      key={port}
                                      className={cn(
                                        'rounded-md border px-1.5 py-0.5 font-mono text-[10px]',
                                        port === 5084 || port === 5085 || port === 14150 || port === 10001
                                          ? 'border-primary/35 bg-primary/10 text-primary font-medium'
                                          : 'border-border/60 bg-muted/40 text-muted-foreground',
                                      )}
                                    >
                                      {formatPortLabel(port)}
                                    </span>
                                  ))}
                                </div>
                              )}

                              {/* Service Banner & Fingerprint Reason */}
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
                                {(r.title || r.server) && (
                                  <span className="font-mono text-foreground/75 truncate max-w-md">
                                    {r.title || r.server}
                                  </span>
                                )}
                                <span className="truncate">{r.reason}</span>
                              </div>
                            </div>
                          </div>

                          {/* Row Actions */}
                          <div className="flex items-center gap-1 shrink-0">
                            {r.url && (
                              <a
                                href={r.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                                title={`Open ${r.url}`}
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            )}
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              onClick={(e) => {
                                e.stopPropagation()
                                void copyValue(r.ip, `ip-${r.ip}`, `Copied ${r.ip}`)
                              }}
                              title="Copy IP address"
                            >
                              {copiedId === `ip-${r.ip}` ? (
                                <Check className="h-3.5 w-3.5 text-emerald-500" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </Button>
                            <Button
                              type="button"
                              variant={isCurrent ? 'secondary' : 'default'}
                              size="sm"
                              className="h-7 px-2.5 text-xs"
                              onClick={(e) => {
                                e.stopPropagation()
                                applyHost(r.ip)
                              }}
                            >
                              {isCurrent ? 'In Use' : 'Use Host'}
                            </Button>
                          </div>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            </>
          )}

          {/* ── 2. Ping Scan Results Stage (List + Subnet Matrix) ── */}
          {lanMode === 'pingScan' && (
            <>
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/50 bg-card/70 px-3.5 py-2.5">
                <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
                  <div className="relative flex-1 min-w-[160px] max-w-xs">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={pingQuery}
                      onChange={(e) => setPingQuery(e.target.value)}
                      placeholder="Filter IP or PTR hostname…"
                      className="h-7 pl-8 pr-7 text-xs bg-background"
                    />
                    {pingQuery && (
                      <button
                        type="button"
                        onClick={() => setPingQuery('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        aria-label="Clear filter"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setAliveOnly((v) => !v)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors',
                      aliveOnly
                        ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                        : 'border-border/60 bg-background text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    Alive only ({aliveRows.length})
                  </button>

                  {/* List vs Subnet Matrix toggle */}
                  <div className="inline-flex rounded-lg border border-border/60 bg-background/80 p-0.5 text-[10.5px]">
                    <button
                      type="button"
                      onClick={() => setPingView('list')}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium transition-colors',
                        pingView === 'list'
                          ? 'bg-primary/15 text-primary'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <Server className="h-3 w-3" />
                      List
                    </button>
                    <button
                      type="button"
                      onClick={() => setPingView('matrix')}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium transition-colors',
                        pingView === 'matrix'
                          ? 'bg-primary/15 text-primary'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <LayoutGrid className="h-3 w-3" />
                      Matrix
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 gap-1 px-2 text-xs"
                    disabled={aliveRows.length === 0}
                    onClick={() =>
                      void copyValue(
                        aliveRows.map((r) => r.ip).join('\n'),
                        'copy-alive-ips',
                        `Copied ${aliveRows.length} alive IP(s)`,
                      )
                    }
                  >
                    {copiedId === 'copy-alive-ips' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    Copy Alive
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 gap-1 px-2 text-xs"
                    disabled={filteredPingRows.length === 0}
                    onClick={() => {
                      const csv = toCsv(
                        ['IP', 'Status', 'Hostname'],
                        filteredPingRows.map((r) => [r.ip, r.alive ? 'Alive' : 'Offline', r.hostname ?? '']),
                      )
                      downloadTextFile(`lan-ping-scan-${Date.now()}.csv`, csv)
                      toast.success('Exported ping scan CSV')
                    }}
                  >
                    <Download className="h-3.5 w-3.5" />
                    CSV
                  </Button>
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto">
                {pingView === 'list' ? (
                  filteredPingRows.length === 0 ? (
                    <div className="flex h-full min-h-[260px] flex-col items-center justify-center gap-3 p-6 text-center">
                      <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-border/60 bg-card shadow-xs">
                        {scanning && (
                          <span className="lan-blip-ping absolute inset-0 rounded-2xl border border-emerald-400/50" />
                        )}
                        <Radar
                          className={cn(
                            'h-7 w-7',
                            scanning ? 'text-emerald-500 animate-spin' : 'text-muted-foreground/60',
                          )}
                        />
                      </div>
                      <div className="space-y-1 max-w-sm">
                        <p className="text-sm font-medium text-foreground">
                          {scanning
                            ? 'Sweeping subnet for responsive hosts…'
                            : rows.length > 0
                              ? 'No hosts match your filter'
                              : 'Ready for ICMP Ping Sweep'}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {scanning
                            ? `Swept ${progress.done} of ${progress.total} addresses. Alive hosts will appear immediately.`
                            : rows.length > 0
                              ? 'Disable "Alive only" or clear your search filter to view all scanned addresses.'
                              : 'Pick a local subnet or IP range on the left and start sweeping.'}
                        </p>
                      </div>
                      {!scanning && rows.length === 0 && (
                        <Button size="sm" className="gap-1.5 text-xs" onClick={() => void startPingScan()}>
                          <Play className="h-3.5 w-3.5 fill-current" />
                          Start Ping Sweep
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="min-w-[460px]">
                      <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-border/50 bg-card/95 backdrop-blur-xs px-4 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        <div className="w-40">IP Address</div>
                        <div className="w-24">Status</div>
                        <div className="flex-1">Hostname (PTR)</div>
                        <div className="w-32 text-right">Action</div>
                      </div>
                      {filteredPingRows.map((r) => {
                        const isCurrent = host === r.ip
                        const isSelected = selectedPingIp === r.ip
                        return (
                          <div
                            key={r.ip}
                            id={`lan-ping-${r.ip}`}
                            onClick={() => setSelectedPingIp(r.ip)}
                            className={cn(
                              'lan-row-enter flex items-center gap-3 border-b border-border/25 px-4 py-2 text-xs transition-colors cursor-pointer',
                              isCurrent
                                ? 'bg-emerald-500/10'
                                : isSelected
                                  ? 'bg-primary/8'
                                  : r.alive
                                    ? 'bg-emerald-500/[0.03] hover:bg-emerald-500/[0.07]'
                                    : 'opacity-55 hover:opacity-85 hover:bg-muted/30',
                            )}
                          >
                            <div className="flex w-40 items-center gap-2 font-mono font-medium text-foreground truncate">
                              <span
                                className={cn(
                                  'h-2 w-2 shrink-0 rounded-full',
                                  r.alive
                                    ? 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.7)]'
                                    : 'bg-muted-foreground/40',
                                )}
                              />
                              <span className="truncate">{r.ip}</span>
                            </div>
                            <div className="w-24">
                              {r.alive ? (
                                <Badge
                                  variant="outline"
                                  className="rounded-full border-emerald-500/35 bg-emerald-500/10 px-2 py-0 text-[10px] text-emerald-700 dark:text-emerald-300"
                                >
                                  {isCurrent ? 'Active' : 'Alive'}
                                </Badge>
                              ) : (
                                <span className="font-mono text-[11px] text-muted-foreground">Offline</span>
                              )}
                            </div>
                            <div className="flex-1 truncate font-mono text-[11px] text-muted-foreground">
                              {r.hostname ?? '—'}
                            </div>
                            <div className="flex w-32 items-center justify-end gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  void copyValue(r.ip, `ping-ip-${r.ip}`, `Copied ${r.ip}`)
                                }}
                                title="Copy IP"
                              >
                                {copiedId === `ping-ip-${r.ip}` ? (
                                  <Check className="h-3 w-3 text-emerald-500" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                              </Button>
                              {r.alive && (
                                <Button
                                  type="button"
                                  variant={isCurrent ? 'secondary' : 'outline'}
                                  size="sm"
                                  className="h-6 px-2 text-[11px]"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    applyHost(r.ip)
                                  }}
                                >
                                  {isCurrent ? 'In Use' : 'Use'}
                                </Button>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )
                ) : (
                  /* ── Interactive Subnet Matrix View ── */
                  <div className="p-3.5 space-y-3">
                    {rows.length === 0 ? (
                      <div className="flex min-h-[240px] flex-col items-center justify-center gap-2 text-center text-xs text-muted-foreground">
                        <LayoutGrid className="h-7 w-7 opacity-40" />
                        <p>Start a ping sweep to watch subnet tiles light up live in the matrix.</p>
                      </div>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                          <div className="flex items-center gap-3">
                            <span className="inline-flex items-center gap-1.5">
                              <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
                              Alive ({aliveRows.length})
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <span className="h-2.5 w-2.5 rounded-xs bg-muted border border-border/60" />
                              Offline ({rows.length - aliveRows.length})
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <span className="h-2.5 w-2.5 rounded-xs bg-primary" />
                              Current Host
                            </span>
                          </div>
                          <span className="font-mono">{matrixRows.length} tiles shown</span>
                        </div>

                        <div className="grid grid-cols-[repeat(auto-fill,minmax(54px,1fr))] gap-1.5">
                          {matrixRows.map((r) => {
                            const lastOctet = r.ip.split('.').pop() ?? r.ip
                            const isCurrent = host === r.ip
                            const isSelected = selectedPingIp === r.ip
                            return (
                              <button
                                key={r.ip}
                                id={`lan-ping-${r.ip}`}
                                type="button"
                                onClick={() => setSelectedPingIp(r.ip)}
                                onDoubleClick={() => {
                                  if (r.alive) applyHost(r.ip)
                                }}
                                title={`${r.ip}${r.hostname ? ` (${r.hostname})` : ''} — ${r.alive ? 'Alive' : 'Offline'}`}
                                className={cn(
                                  'flex h-9 flex-col items-center justify-center rounded-lg border font-mono text-[11px] transition-all hover:scale-105',
                                  isCurrent
                                    ? 'border-primary bg-primary text-primary-foreground font-semibold shadow-sm'
                                    : r.alive
                                      ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold hover:bg-emerald-500/25'
                                      : 'border-border/40 bg-muted/25 text-muted-foreground/70 hover:bg-muted/50',
                                  isSelected && 'ring-2 ring-primary ring-offset-1 ring-offset-background',
                                )}
                              >
                                <span>.{lastOctet}</span>
                              </button>
                            )
                          })}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Matrix Selected Tile Footer Bar */}
              {pingView === 'matrix' && selectedPingRow && (
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border/50 bg-card/85 px-4 py-2 text-xs">
                  <div className="flex items-center gap-2 font-mono min-w-0">
                    <span
                      className={cn(
                        'h-2 w-2 rounded-full shrink-0',
                        selectedPingRow.alive ? 'bg-emerald-500' : 'bg-muted-foreground/40',
                      )}
                    />
                    <span className="font-semibold text-foreground">{selectedPingRow.ip}</span>
                    {selectedPingRow.hostname && (
                      <span className="truncate text-muted-foreground">· {selectedPingRow.hostname}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 gap-1 px-2 text-xs"
                      onClick={() =>
                        void copyValue(selectedPingRow.ip, 'matrix-sel-ip', `Copied ${selectedPingRow.ip}`)
                      }
                    >
                      <Copy className="h-3 w-3" />
                      Copy
                    </Button>
                    {selectedPingRow.alive && (
                      <Button
                        type="button"
                        size="sm"
                        className="h-7 px-2.5 text-xs"
                        onClick={() => applyHost(selectedPingRow.ip)}
                      >
                        Use Host
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </>
          )}

          {/* ── 3. Edge Discovery (UDP) Results Stage ── */}
          {lanMode === 'udpDiscovery' && (
            <>
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/50 bg-card/70 px-3.5 py-2.5">
                <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
                  <div className="inline-flex rounded-lg border border-border/60 bg-background/80 p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => udp.setView('devices')}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors',
                        udp.view === 'devices'
                          ? 'bg-primary/15 text-primary'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <Radio className="h-3 w-3" />
                      Devices ({udp.devices.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => udp.setView('raw')}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors',
                        udp.view === 'raw'
                          ? 'bg-primary/15 text-primary'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <Terminal className="h-3 w-3" />
                      Raw Packets ({udp.rawMessages.length})
                    </button>
                  </div>

                  <div className="relative flex-1 min-w-[160px] max-w-xs">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={udpQuery}
                      onChange={(e) => setUdpQuery(e.target.value)}
                      placeholder={
                        udp.view === 'devices' ? 'Filter IP, MAC, GUID, version…' : 'Filter raw payload…'
                      }
                      className="h-7 pl-8 pr-7 text-xs bg-background"
                    />
                    {udpQuery && (
                      <button
                        type="button"
                        onClick={() => setUdpQuery('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        aria-label="Clear filter"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 gap-1 px-2 text-xs"
                  disabled={udp.devices.length === 0}
                  onClick={() =>
                    void copyValue(
                      udp.devices.map((d) => d.ip).join('\n'),
                      'copy-udp-ips',
                      `Copied ${udp.devices.length} Edge IP(s)`,
                    )
                  }
                >
                  {copiedId === 'copy-udp-ips' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  Copy IPs
                </Button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-3.5 space-y-2.5">
                {udp.view === 'devices' ? (
                  filteredUdpDevices.length === 0 ? (
                    <div className="flex h-full min-h-[260px] flex-col items-center justify-center gap-3 text-center">
                      <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-border/60 bg-card shadow-xs">
                        {udp.listening && (
                          <span className="lan-blip-ping absolute inset-0 rounded-2xl border border-[hsl(var(--info)/0.5)]" />
                        )}
                        <Radio
                          className={cn(
                            'h-7 w-7',
                            udp.listening ? 'text-[hsl(var(--info))] animate-pulse' : 'text-muted-foreground/60',
                          )}
                        />
                      </div>
                      <div className="space-y-1 max-w-sm">
                        <p className="text-sm font-medium text-foreground">
                          {udp.listening
                            ? `Listening for Edge broadcasts on UDP :${udp.localPort}…`
                            : udp.devices.length > 0
                              ? 'No devices match your filter'
                              : 'Ready for UDP Edge Discovery'}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {udp.listening
                            ? 'Waiting for device heartbeats. You can also send an active broadcast probe from the left rail.'
                            : 'Start listening on UDP port 7000 to capture heartbeats from Edge devices on your network.'}
                        </p>
                      </div>
                      {!udp.listening && udp.devices.length === 0 && (
                        <Button size="sm" className="gap-1.5 text-xs" onClick={() => void udp.startDiscovery()}>
                          <Radio className="h-3.5 w-3.5" />
                          Start Listening
                        </Button>
                      )}
                    </div>
                  ) : (
                    filteredUdpDevices.map((d) => {
                      const key = d.mac || d.ip
                      const isCurrent = host === d.ip
                      const isSelected = selectedUdpKey === key
                      const hasErrors = Boolean(d.errors && d.errors.trim())
                      return (
                        <div
                          key={key}
                          id={`lan-udp-${key}`}
                          onClick={() => setSelectedUdpKey(key)}
                          className={cn(
                            'lan-row-enter rounded-xl border p-3 transition-all cursor-pointer',
                            isCurrent
                              ? 'border-emerald-500/50 bg-emerald-500/[0.06] shadow-xs'
                              : isSelected
                                ? 'border-[hsl(var(--info)/0.6)] bg-[hsl(var(--info)/0.07)] shadow-xs'
                                : 'border-border/60 bg-card/80 hover:border-[hsl(var(--info)/0.4)] hover:bg-card',
                          )}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0 flex-1 space-y-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="relative flex h-2.5 w-2.5">
                                  {now - d.discoveredAt < 5000 && (
                                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[hsl(var(--info))] opacity-75" />
                                  )}
                                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[hsl(var(--info))]" />
                                </span>
                                <span className="font-mono text-sm font-semibold text-foreground">
                                  {d.ip}
                                  {d.port ? <span className="text-muted-foreground">:{d.port}</span> : null}
                                </span>
                                {d.name && (
                                  <span className="text-xs font-medium text-foreground/85 truncate">
                                    {d.name}
                                  </span>
                                )}
                                {d.version && (
                                  <Badge variant="secondary" className="rounded-full font-mono text-[10px] px-2 py-0">
                                    v{d.version}
                                  </Badge>
                                )}
                                {isCurrent && (
                                  <Badge className="rounded-full bg-emerald-600 text-white px-2 py-0 text-[10px] gap-1">
                                    <CheckCircle2 className="h-2.5 w-2.5" />
                                    Active Host
                                  </Badge>
                                )}
                                {hasErrors && (
                                  <Badge
                                    variant="outline"
                                    className="rounded-full border-destructive/40 bg-destructive/10 text-destructive px-2 py-0 text-[10px] gap-1"
                                  >
                                    <AlertCircle className="h-2.5 w-2.5" />
                                    {d.errors}
                                  </Badge>
                                )}
                              </div>

                              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] sm:grid-cols-3">
                                <div className="min-w-0">
                                  <span className="text-muted-foreground">MAC </span>
                                  <span className="font-mono text-foreground">{d.mac || '—'}</span>
                                </div>
                                <div className="min-w-0 truncate">
                                  <span className="text-muted-foreground">GUID </span>
                                  <span className="font-mono text-foreground/85">{d.guid || '—'}</span>
                                </div>
                                <div className="min-w-0 flex items-center gap-1 text-muted-foreground">
                                  <Activity className="h-3 w-3 shrink-0 text-[hsl(var(--info))]" />
                                  <span>{formatAgo(d.discoveredAt, now)}</span>
                                </div>
                              </div>

                              {d.lastPDUpdate && (
                                <p className="font-mono text-[10.5px] text-muted-foreground">
                                  Last PD Update: {d.lastPDUpdate}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  void copyValue(d.ip, `udp-ip-${key}`, `Copied ${d.ip}`)
                                }}
                                title="Copy IP"
                              >
                                {copiedId === `udp-ip-${key}` ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </Button>
                              <Button
                                type="button"
                                variant={isCurrent ? 'secondary' : 'default'}
                                size="sm"
                                className="h-7 px-2.5 text-xs"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  applyHost(d.ip)
                                }}
                              >
                                {isCurrent ? 'In Use' : 'Use Host'}
                              </Button>
                            </div>
                          </div>
                        </div>
                      )
                    })
                  )
                ) : (
                  /* ── Raw UDP Packet Stream ── */
                  <div className="space-y-2 font-mono text-xs">
                    {filteredUdpRaw.length === 0 ? (
                      <div className="flex min-h-[220px] flex-col items-center justify-center gap-2 text-center text-muted-foreground">
                        <Terminal className="h-6 w-6 opacity-40" />
                        <p className="font-sans text-xs">No raw UDP packets captured yet.</p>
                      </div>
                    ) : (
                      filteredUdpRaw.map((m, idx) => (
                        <div
                          key={`${m.timestamp}-${idx}`}
                          className="lan-row-enter rounded-xl border border-border/50 bg-card/80 p-2.5 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-[10.5px] text-muted-foreground">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-[hsl(var(--info))]">
                                {m.from}:{m.fromPort}
                              </span>
                              <span>·</span>
                              <span>{new Date(m.timestamp).toLocaleTimeString()}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => void copyValue(m.data, `raw-${idx}`, 'Raw packet copied')}
                              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] hover:bg-muted hover:text-foreground"
                            >
                              {copiedId === `raw-${idx}` ? (
                                <Check className="h-3 w-3 text-emerald-500" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                              Copy
                            </button>
                          </div>
                          <pre className="max-h-36 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-muted/35 p-2 text-[11px] leading-relaxed text-foreground/85">
                            {m.data}
                          </pre>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  )
}
