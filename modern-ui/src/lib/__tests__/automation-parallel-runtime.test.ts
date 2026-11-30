import { describe, expect, it, beforeEach } from 'vitest'
import {
  DEFAULT_PARALLEL_CONFIG,
  MIN_LOOP_YIELD_MS,
  ToastRateLimiter,
  abortableSleep,
  createEmptyParallelRuntime,
  formatParallelModeShort,
  loadParallelConfigs,
  loadStudioSection,
  normalizeParallelConfig,
  saveParallelConfigs,
  saveStudioSection,
  summarizeParallelRuntime,
  type ParallelRunMode,
} from '../automation-parallel-runtime'

describe('automation-parallel-runtime', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('normalizes and clamps parallel workflow configs safely', () => {
    expect(normalizeParallelConfig()).toEqual(DEFAULT_PARALLEL_CONFIG)
    expect(
      normalizeParallelConfig({
        mode: 'interval',
        loops: -5,
        intervalSec: 0,
        cooldownMs: 5,
        muteToasts: true,
      }),
    ).toEqual({
      mode: 'interval',
      loops: 1,
      intervalSec: 1,
      cooldownMs: MIN_LOOP_YIELD_MS,
      muteToasts: true,
    })
    expect(
      normalizeParallelConfig({
        mode: 'invalid' as unknown as ParallelRunMode,
        loops: 2_000_000,
        intervalSec: 999_999,
        cooldownMs: 999_999,
      }),
    ).toEqual({
      mode: 'once',
      loops: 999_999,
      intervalSec: 86_400,
      cooldownMs: 60_000,
      muteToasts: false,
    })
  })

  it('persists studio section and per-workflow parallel configs', () => {
    expect(loadStudioSection()).toBe('sequence')
    saveStudioSection('parallel')
    expect(loadStudioSection()).toBe('parallel')

    saveParallelConfigs({
      'wf-1': { mode: 'interval', loops: 3, intervalSec: 10, cooldownMs: 300, muteToasts: true },
    })
    const loaded = loadParallelConfigs()
    expect(loaded['wf-1']).toEqual({
      mode: 'interval',
      loops: 3,
      intervalSec: 10,
      cooldownMs: 300,
      muteToasts: true,
    })
  })

  it('formats short mode labels cleanly', () => {
    expect(formatParallelModeShort({ ...DEFAULT_PARALLEL_CONFIG, mode: 'once' })).toBe('Once')
    expect(formatParallelModeShort({ ...DEFAULT_PARALLEL_CONFIG, mode: 'loops', loops: 12 })).toBe('12×')
    expect(formatParallelModeShort({ ...DEFAULT_PARALLEL_CONFIG, mode: 'interval', intervalSec: 15 })).toBe('Every 15s')
    expect(formatParallelModeShort({ ...DEFAULT_PARALLEL_CONFIG, mode: 'continuous' })).toBe('Continuous')
  })

  it('keeps runtime summaries isolated per workflow', () => {
    const rtA = createEmptyParallelRuntime('wf-a')
    const rtB = createEmptyParallelRuntime('wf-b')
    rtA.status = 'running'
    rtA.active = true
    rtA.iterations = 4
    rtA.stepsRun = 20
    rtA.logs.push('[10:00:00] Hello from A')

    const sumA = summarizeParallelRuntime(rtA)
    const sumB = summarizeParallelRuntime(rtB)
    expect(sumA.active).toBe(true)
    expect(sumA.iterations).toBe(4)
    expect(sumA.lastLogLine).toBe('[10:00:00] Hello from A')
    expect(sumB.active).toBe(false)
    expect(sumB.iterations).toBe(0)
    expect(sumB.lastLogLine).toBeUndefined()
  })

  it('rate-limits repeated toasts per workflow and caps global bursts', () => {
    const limiter = new ToastRateLimiter({
      perKeyCooldownMs: 2500,
      globalWindowMs: 3000,
      maxGlobalPerWindow: 3,
    })

    expect(limiter.shouldEmit('wf-a', 'ok:done', { now: 1000 })).toBe(true)
    // Duplicate within cooldown is suppressed
    expect(limiter.shouldEmit('wf-a', 'ok:done', { now: 1500 })).toBe(false)
    // Muted workflow is always suppressed
    expect(limiter.shouldEmit('wf-b', 'ok:hi', { muted: true, now: 1600 })).toBe(false)
    // Other workflows can emit up to global cap (3 total in window)
    expect(limiter.shouldEmit('wf-b', 'ok:hi', { now: 1600 })).toBe(true)
    expect(limiter.shouldEmit('wf-c', 'ok:hi', { now: 1700 })).toBe(true)
    // 4th toast in same 3s window is throttled
    expect(limiter.shouldEmit('wf-d', 'ok:hi', { now: 1800 })).toBe(false)
    // After rolling window expires, emitting resumes
    expect(limiter.shouldEmit('wf-a', 'ok:done', { now: 5000 })).toBe(true)
  })

  it('aborts abortableSleep immediately when signal aborts', async () => {
    const ctrl = new AbortController()
    const p = abortableSleep(5000, ctrl.signal)
    ctrl.abort()
    await expect(p).rejects.toThrow('Aborted')

    const ctrl2 = new AbortController()
    await expect(abortableSleep(5, ctrl2.signal)).resolves.toBeUndefined()
  })
})
