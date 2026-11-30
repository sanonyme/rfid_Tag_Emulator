import { describe, it, expect } from 'vitest'
import {
  cidrHostBounds,
  compareIpv4,
  computeScanMetrics,
  formatPortLabel,
  ipToRadarCoord,
  toCsv,
} from '../netscan-utils'

describe('netscan-utils', () => {
  it('computes usable host bounds for valid IPv4 CIDRs and rejects invalid ones', () => {
    expect(cidrHostBounds('192.168.1.0/24')).toEqual({
      start: '192.168.1.1',
      end: '192.168.1.254',
    })
    expect(cidrHostBounds('10.0.5.77/30')).toEqual({
      start: '10.0.5.77',
      end: '10.0.5.78',
    })
    expect(cidrHostBounds('192.168.1.0/32')).toBeNull()
    expect(cidrHostBounds('not-a-cidr')).toBeNull()
    expect(cidrHostBounds('999.168.1.0/24')).toBeNull()
  })

  it('sorts IPv4 addresses numerically across all octets', () => {
    const ips = ['192.168.1.100', '192.168.1.2', '10.0.0.5', '192.168.1.10', '192.168.0.254']
    expect([...ips].sort(compareIpv4)).toEqual([
      '10.0.0.5',
      '192.168.0.254',
      '192.168.1.2',
      '192.168.1.10',
      '192.168.1.100',
    ])
  })

  it('labels well-known RFID and network ports cleanly', () => {
    expect(formatPortLabel(5084)).toBe('5084 · LLRP')
    expect(formatPortLabel(14150)).toBe('14150 · Impinj REST')
    expect(formatPortLabel(10001)).toBe('10001 · FEIG/OBID')
    expect(formatPortLabel(9100)).toBe('9100')
  })

  it('places IPs deterministically within the radar circle bounds', () => {
    const c1 = ipToRadarCoord('192.168.1.10', 0)
    const c1Repeat = ipToRadarCoord('192.168.1.10', 0)
    const c2 = ipToRadarCoord('192.168.1.11', 1)

    expect(c1).toEqual(c1Repeat)
    expect(c1.radius).toBeGreaterThanOrEqual(0.28)
    expect(c1.radius).toBeLessThanOrEqual(0.86)
    expect(Math.hypot(c1.x, c1.y)).toBeCloseTo(c1.radius, 5)
    expect(c1.x !== c2.x || c1.y !== c2.y).toBe(true)
  })

  it('computes scan percent, rate, and ETA accurately', () => {
    const mid = computeScanMetrics({
      done: 127,
      total: 254,
      startedAt: 1000,
      now: 6000, // 5s elapsed -> 25.4 h/s, 127 remaining -> ~5s
    })
    expect(mid.percent).toBe(50)
    expect(mid.ratePerSec).toBe(25.4)
    expect(mid.etaLabel).toBe('~5s')

    const finished = computeScanMetrics({
      done: 254,
      total: 254,
      startedAt: 1000,
      now: 11000,
    })
    expect(finished.percent).toBe(100)
    expect(finished.etaLabel).toBeNull()

    const idle = computeScanMetrics({ done: 0, total: 0, startedAt: null, now: 5000 })
    expect(idle.percent).toBe(0)
    expect(idle.ratePerSec).toBe(0)
    expect(idle.etaLabel).toBeNull()
  })

  it('formats CSV with RFC 4180 escaping for commas and quotes', () => {
    const csv = toCsv(
      ['IP', 'Vendor', 'Reason'],
      [['192.168.1.42', 'Impinj, Inc.', 'Matched "Speedway R420" banner']],
    )
    expect(csv).toBe(
      'IP,Vendor,Reason\n192.168.1.42,"Impinj, Inc.","Matched ""Speedway R420"" banner"',
    )
  })
})
