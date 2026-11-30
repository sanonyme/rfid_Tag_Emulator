import type { ReaderVendor } from '../types/electron'

export interface NetIface {
  name: string
  address: string
  netmask: string
  cidr: number
  networkCidr: string
}

export type ReaderConfidence = 'low' | 'medium' | 'high'

export interface ReaderCandidate {
  ip: string
  vendor: ReaderVendor
  vendorLabel: string
  confidence: ReaderConfidence
  openPorts: number[]
  reason: string
  title?: string
  server?: string
  url?: string
}

export interface ScanRow {
  ip: string
  alive: boolean
  hostname?: string
}

export interface EdgeDevice {
  ip: string
  port: number
  guid: string
  mac: string
  version: string
  lastPDUpdate: string
  errors: string
  name: string
  raw: string
  discoveredAt: number
}

export interface RawUdpMessage {
  data: string
  from: string
  fromPort: number
  timestamp: number
}

/** Usable host bounds for a network CIDR (matches backend enumerateCidr). */
export function cidrHostBounds(networkCidr: string): { start: string; end: string } | null {
  const m = networkCidr.trim().match(/^(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})\/(\d{1,2})$/)
  if (!m) return null
  const prefix = parseInt(m[2]!, 10)
  if (prefix < 8 || prefix > 30) return null
  const p = m[1]!.split('.').map((x) => parseInt(x, 10))
  if (p.length !== 4 || p.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return null
  const ipInt = (((p[0]! << 24) | (p[1]! << 16) | (p[2]! << 8) | p[3]!) >>> 0)
  const mask = (~0 << (32 - prefix)) >>> 0
  const networkInt = ipInt & mask
  const hostBits = 32 - prefix
  const hostCount = (1 << hostBits) - 2
  if (hostCount < 1) return null
  const intTo = (n: number) =>
    `${(n >>> 24) & 255}.${(n >>> 16) & 255}.${(n >>> 8) & 255}.${n & 255}`
  return { start: intTo(networkInt + 1), end: intTo(networkInt + hostCount) }
}

/** Numeric IPv4 comparator so 192.168.1.2 sorts before 192.168.1.10. */
export function compareIpv4(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10))
  const pb = b.split('.').map((n) => parseInt(n, 10))
  for (let i = 0; i < 4; i++) {
    const da = Number.isNaN(pa[i] ?? NaN) ? 0 : pa[i]!
    const db = Number.isNaN(pb[i] ?? NaN) ? 0 : pb[i]!
    if (da !== db) return da - db
  }
  return a.localeCompare(b)
}

/** Well-known RFID & network service labels for port chips. */
const PORT_LABELS: Record<number, string> = {
  22: 'SSH',
  23: 'Telnet',
  80: 'HTTP',
  443: 'HTTPS',
  5084: 'LLRP',
  5085: 'LLRP-TLS',
  8080: 'HTTP-Alt',
  8443: 'HTTPS-Alt',
  10001: 'FEIG/OBID',
  14150: 'Impinj REST',
  20058: 'Alien',
}

export function formatPortLabel(port: number): string {
  const name = PORT_LABELS[port]
  return name ? `${port} · ${name}` : String(port)
}

export interface RadarBlipCoord {
  /** Normalized x in [-1, 1] relative to radar center. */
  x: number
  /** Normalized y in [-1, 1] relative to radar center. */
  y: number
  /** Angle in degrees [0, 360). */
  angleDeg: number
  /** Distance from center [0.24, 0.88]. */
  radius: number
}

/**
 * Deterministic polar placement for an IP / device key on the tactical radar
 * so each discovered host lands in a stable, well-distributed visual slot.
 */
export function ipToRadarCoord(key: string, index = 0): RadarBlipCoord {
  // FNV-1a 32-bit hash for crisp uniform distribution across octets/MACs
  let h1 = 0x811c9dc5
  for (let i = 0; i < key.length; i++) {
    h1 ^= key.charCodeAt(i)
    h1 = Math.imul(h1, 0x01000193) >>> 0
  }
  const h2 = Math.imul(h1 ^ 0x9e3779b9, 0x85ebca6b) >>> 0

  // Golden-angle jitter by index prevents exact overlap if two IPs collide
  const baseAngle = ((h1 % 3600) / 10 + index * 13.7) % 360
  const radius = 0.28 + ((h2 % 1000) / 1000) * 0.58 // [0.28, 0.86]
  const rad = ((baseAngle - 90) * Math.PI) / 180
  return {
    x: Math.cos(rad) * radius,
    y: Math.sin(rad) * radius,
    angleDeg: baseAngle,
    radius,
  }
}

/** Computes live scan throughput (hosts/sec) and remaining ETA string. */
export function computeScanMetrics(opts: {
  done: number
  total: number
  startedAt: number | null
  now?: number
}): { percent: number; ratePerSec: number; etaLabel: string | null; elapsedSec: number } {
  const { done, total, startedAt } = opts
  const now = opts.now ?? Date.now()
  const percent = total > 0 ? Math.min(100, Math.round((100 * done) / total)) : 0
  if (!startedAt || done <= 0) {
    return { percent, ratePerSec: 0, etaLabel: null, elapsedSec: 0 }
  }
  const elapsedSec = Math.max(0.2, (now - startedAt) / 1000)
  const ratePerSec = Math.round((done / elapsedSec) * 10) / 10
  if (done >= total || ratePerSec <= 0) {
    return { percent, ratePerSec, etaLabel: null, elapsedSec }
  }
  const remainingSec = Math.ceil((total - done) / ratePerSec)
  const etaLabel =
    remainingSec < 60
      ? `~${remainingSec}s`
      : `~${Math.floor(remainingSec / 60)}m ${remainingSec % 60}s`
  return { percent, ratePerSec, etaLabel, elapsedSec }
}

/** Escapes and formats tabular scan rows as downloadable CSV. */
export function toCsv(headers: string[], rows: Array<Array<string | number | undefined>>): string {
  const esc = (v: string | number | undefined) => {
    const s = v == null ? '' : String(v)
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n')
}

/**
 * Per-vendor metadata used to render a logo badge and radar blip accent color.
 *  - `domain` : official corporate website used to load brand favicons at runtime.
 *  - `letters/bg/fg` : brand-coloured monogram fallback when offline or unavailable.
 */
export const VENDOR_META: Record<
  ReaderVendor,
  { letters: string; bg: string; fg: string; title: string; domain?: string }
> = {
  impinj:     { letters: 'IP', bg: '#FF6900', fg: '#FFFFFF', title: 'Impinj',                    domain: 'impinj.com' },
  zebra:      { letters: 'ZE', bg: '#18181B', fg: '#FFFFFF', title: 'Zebra / Motorola',          domain: 'zebra.com' },
  alien:      { letters: 'AL', bg: '#8BC53F', fg: '#0B1A0B', title: 'Alien Technology',          domain: 'alientechnology.com' },
  thingmagic: { letters: 'TM', bg: '#6B46C1', fg: '#FFFFFF', title: 'ThingMagic / JADAK',        domain: 'jadaktech.com' },
  caen:       { letters: 'CA', bg: '#E31837', fg: '#FFFFFF', title: 'CAEN RFID',                 domain: 'caenrfid.com' },
  nordicid:   { letters: 'NI', bg: '#0066CC', fg: '#FFFFFF', title: 'Nordic ID',                 domain: 'nordicid.com' },
  honeywell:  { letters: 'HW', bg: '#EE3124', fg: '#FFFFFF', title: 'Honeywell / Intermec',      domain: 'honeywell.com' },
  sick:       { letters: 'SK', bg: '#F9B000', fg: '#0B0B0B', title: 'SICK',                      domain: 'sick.com' },
  feig:       { letters: 'FE', bg: '#E40613', fg: '#FFFFFF', title: 'FEIG OBID',                 domain: 'feig.de' },
  kathrein:   { letters: 'KA', bg: '#C8102E', fg: '#FFFFFF', title: 'Kathrein Solutions',        domain: 'kathrein-solutions.com' },
  csl:        { letters: 'CS', bg: '#00A896', fg: '#FFFFFF', title: 'CSL / Convergence Systems', domain: 'convergence.com.hk' },
  invengo:    { letters: 'IV', bg: '#1E3A8A', fg: '#FFFFFF', title: 'Invengo',                   domain: 'invengo.com' },
  nedap:      { letters: 'ND', bg: '#EC008C', fg: '#FFFFFF', title: 'Nedap',                     domain: 'nedap.com' },
  turck:      { letters: 'TU', bg: '#FFD100', fg: '#0B0B0B', title: 'Turck',                     domain: 'turck.com' },
  balluff:    { letters: 'BA', bg: '#005CA9', fg: '#FFFFFF', title: 'Balluff',                   domain: 'balluff.com' },
  seuic:      { letters: 'SE', bg: '#F39200', fg: '#FFFFFF', title: 'SEUIC / AUTOID',            domain: 'seuic.com' },
  siemens:    { letters: 'SI', bg: '#009999', fg: '#FFFFFF', title: 'Siemens SIMATIC RF',        domain: 'siemens.com' },
  chainway:   { letters: 'CW', bg: '#006633', fg: '#FFFFFF', title: 'Chainway',                  domain: 'chainway.net' },
  bluebird:   { letters: 'BB', bg: '#0066B3', fg: '#FFFFFF', title: 'Bluebird / Pidion',         domain: 'bluebirdcorp.com' },
  chafon:     { letters: 'CF', bg: '#7C3AED', fg: '#FFFFFF', title: 'Chafon',                    domain: 'chafon.com' },
  datalogic:  { letters: 'DL', bg: '#E4002B', fg: '#FFFFFF', title: 'Datalogic',                 domain: 'datalogic.com' },
  generic:    { letters: 'RF', bg: '#10B981', fg: '#FFFFFF', title: 'Generic RFID reader' },
  unknown:    { letters: '?',  bg: '#6B7280', fg: '#FFFFFF', title: 'Unknown' },
}

export function vendorAccentColor(vendor: ReaderVendor): string {
  const bg = VENDOR_META[vendor]?.bg
  // Zebra's near-black adapts automatically across light and dark scopes
  if (vendor === 'zebra') return 'hsl(var(--foreground))'
  return bg ?? 'hsl(var(--primary))'
}
