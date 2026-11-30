import { parseEpcListLine } from './tcp-client'

export interface FixedPayloadEstimate {
  upcLines: number
  upcTags: number
  epcTags: number
  uniqueTags: number
  totalReads: number
}

/**
 * Fast, allocation-free estimate of how many unique EPCs and total simulated
 * reader events (`uniqueTags × antennas × logicalDevices`) a Fixed burst will emit.
 */
export function estimateFixedPayload(opts: {
  upcList: string
  epcList: string
  antennaCount: number
  deviceCount: number
}): FixedPayloadEstimate {
  let upcLines = 0
  let upcTags = 0

  if (opts.upcList.trim()) {
    for (const raw of opts.upcList.split('\n')) {
      const trimmed = raw.trim()
      if (!trimmed) continue
      const [upc, countStr] = trimmed.split(',')
      const count = parseInt(countStr?.trim() || '0', 10)
      if (upc?.trim() && count > 0) {
        upcLines += 1
        upcTags += count
      }
    }
  }

  let epcTags = 0
  if (opts.epcList.trim()) {
    for (const raw of opts.epcList.split('\n')) {
      if (parseEpcListLine(raw)) epcTags += 1
    }
  }

  const uniqueTags = upcTags + epcTags
  const antFactor = Math.max(1, opts.antennaCount)
  const devFactor = Math.max(1, opts.deviceCount)
  return {
    upcLines,
    upcTags,
    epcTags,
    uniqueTags,
    totalReads: uniqueTags * antFactor * devFactor,
  }
}

export interface RssiSignalProfile {
  /** Number of lit bars out of 5 (1..5). */
  bars: 1 | 2 | 3 | 4 | 5
  /** Human label for signal strength. */
  label: 'Strong' | 'Good' | 'Fair' | 'Weak'
  /** Normalized fill percentage in [0, 100] across [-80, 0] dBm. */
  percent: number
  /** Semantic CSS variable name for theme-faithful coloring. */
  colorVar: '--success' | '--primary' | '--warning' | '--destructive'
}

export function describeRssiSignal(rssiValue: string | number): RssiSignalProfile {
  const raw = typeof rssiValue === 'number' ? rssiValue : parseFloat(rssiValue)
  const dbm = Number.isFinite(raw) ? Math.min(0, Math.max(-80, raw)) : -45
  const percent = Math.round(((dbm + 80) / 80) * 100)

  if (dbm >= -38) {
    return { bars: 5, label: 'Strong', percent, colorVar: '--success' }
  }
  if (dbm >= -50) {
    return { bars: 4, label: 'Good', percent, colorVar: '--success' }
  }
  if (dbm >= -62) {
    return { bars: 3, label: 'Fair', percent, colorVar: '--primary' }
  }
  if (dbm >= -72) {
    return { bars: 2, label: 'Weak', percent, colorVar: '--warning' }
  }
  return { bars: 1, label: 'Weak', percent, colorVar: '--destructive' }
}

export const RSSI_QUICK_PRESETS = [
  { label: 'Near', value: '-32.0' },
  { label: 'Mid', value: '-45.0' },
  { label: 'Far', value: '-64.0' },
  { label: 'Edge', value: '-75.0' },
] as const

export const DELAY_QUICK_PRESETS = ['0', '20', '100', '500'] as const
