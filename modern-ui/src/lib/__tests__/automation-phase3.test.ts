import { describe, it, expect } from 'vitest'
import { decideTriggerDispatch, type QueuedRunRequest } from '../automation-run-queue'
import { isProdProfileName, mergeEnvProfileVars } from '../automation-env-profiles'
import { applyCallSequenceOutputs, resolveCallSequenceInputs } from '../automation-subflow'
import { parseWorkflowSequences, type AutomationSequence } from '../automation-types'

function req(id: string): QueuedRunRequest {
  return { id, sequenceIds: ['seq-1'], label: id, enqueuedAt: 0 }
}

describe('Phase 3: run queue policy', () => {
  it('runs immediately when idle', () => {
    const res = decideTriggerDispatch({
      policy: 'queue',
      isCurrentlyRunning: false,
      queue: [],
      maxQueue: 10,
      request: req('r1'),
    })
    expect(res.action).toBe('run_now')
  })

  it('defaults undefined policy to replace and respects skip/queue', () => {
    expect(
      decideTriggerDispatch({
        policy: undefined,
        isCurrentlyRunning: true,
        queue: [],
        maxQueue: 10,
        request: req('r1'),
      }).action,
    ).toBe('replace')

    expect(
      decideTriggerDispatch({
        policy: 'skip',
        isCurrentlyRunning: true,
        queue: [],
        maxQueue: 10,
        request: req('r1'),
      }).action,
    ).toBe('skip')
  })

  it('drops oldest when queue exceeds maxQueue', () => {
    const res = decideTriggerDispatch({
      policy: 'queue',
      isCurrentlyRunning: true,
      queue: [req('old'), req('mid')],
      maxQueue: 2,
      request: req('new'),
    })
    expect(res.action).toBe('enqueue')
    expect(res.droppedOldest?.id).toBe('old')
    expect(res.nextQueue.map((r) => r.id)).toEqual(['mid', 'new'])
  })
})

describe('Phase 3: environment profiles', () => {
  it('merges base env overridden by active profile + secrets + env_profile', () => {
    const merged = mergeEnvProfileVars(
      [
        { key: 'BASE_URL', value: 'http://localhost' },
        { key: 'SHARED', value: 'yes' },
      ],
      {
        id: 'p1',
        name: 'Staging',
        color: 'amber',
        vars: [{ key: 'BASE_URL', value: 'https://staging.example.com' }],
      },
      [{ key: 'API_KEY', value: 'sec123' }],
    )
    expect(merged['env.BASE_URL']).toBe('https://staging.example.com')
    expect(merged['env.SHARED']).toBe('yes')
    expect(merged['secret.API_KEY']).toBe('sec123')
    expect(merged.env_profile).toBe('Staging')
  })

  it('detects production profile names case-insensitively', () => {
    expect(isProdProfileName('Prod')).toBe(true)
    expect(isProdProfileName('Production US')).toBe(true)
    expect(isProdProfileName('Staging')).toBe(false)
    expect(isProdProfileName(null)).toBe(false)
  })
})

describe('Phase 3: sub-workflow I/O', () => {
  const target: AutomationSequence = {
    id: 'sub',
    name: 'FetchUser',
    order: 1,
    steps: [],
    inputs: [
      { name: 'userId', type: 'number', required: true },
      { name: 'active', type: 'boolean', default: 'true' },
      { name: 'meta', type: 'json', default: '{"role":"guest"}' },
    ],
    outputs: ['userName', 'status'],
  }

  it('resolves, validates, and defaults typed inputs', () => {
    const vars = { idFromParent: '42' }
    const bound = resolveCallSequenceInputs(target, { userId: '{{idFromParent}}' }, vars)
    expect(bound).toEqual({
      userId: '42',
      active: 'true',
      meta: '{"role":"guest"}',
    })
  })

  it('throws on missing required or invalid typed inputs', () => {
    expect(() => resolveCallSequenceInputs(target, {}, {})).toThrow(/missing required input "userId"/)
    expect(() => resolveCallSequenceInputs(target, { userId: 'abc' }, {})).toThrow(/valid number/)
    expect(() => resolveCallSequenceInputs(target, { userId: '1', active: 'maybe' }, {})).toThrow(/boolean/)
    expect(() => resolveCallSequenceInputs(target, { userId: '1', meta: '{bad' }, {})).toThrow(/valid JSON/)
  })

  it('copies declared outputs with prefix', () => {
    const vars: Record<string, string> = { userName: 'Alice', status: '200', internal: 'ignore' }
    applyCallSequenceOutputs(target, 'u_', vars)
    expect(vars.u_userName).toBe('Alice')
    expect(vars.u_status).toBe('200')
    expect(vars.u_internal).toBeUndefined()
  })

  it('preserves sequence inputs/outputs across parseWorkflowSequences', () => {
    const parsed = parseWorkflowSequences({ sequences: [target] })
    expect(parsed?.[0]?.inputs).toHaveLength(3)
    expect(parsed?.[0]?.outputs).toEqual(['userName', 'status'])
  })
})

