import { describe, it, expect } from 'vitest'
import { encodeShareCode, decodeShareCode } from '../automation-share'
import { DEMO_WORKFLOW } from '../automation-demo-workflow'
import { parseWorkflowSequences, type AutomationSequence } from '../automation-types'

describe('automation-share', () => {
  it('round-trips the full demo workflow without stream backpressure deadlock', async () => {
    const demoSeqs = parseWorkflowSequences(DEMO_WORKFLOW)
    expect(demoSeqs).not.toBeNull()
    const { code } = await encodeShareCode(demoSeqs!, { stripSensitive: true })
    expect(code.startsWith('ZEUS-WF1:') || code.startsWith('ZEUS-WF0:')).toBe(true)
    expect(code.length).toBeGreaterThan(20)

    const decoded = await decodeShareCode(code)
    expect(decoded.length).toBe(demoSeqs!.length)
    expect(decoded[0]!.name).toBe(demoSeqs![0]!.name)
  })

  it('handles large (>100KB) workflow payloads cleanly and strips secrets', async () => {
    const bigPayload = 'x'.repeat(120_000)
    const seqs: AutomationSequence[] = [
      {
        id: 'seq-big',
        name: 'Large Workflow',
        order: 0,
        steps: [
          {
            id: 's1',
            type: 'HTTP_REQUEST',
            name: 'Big Call',
            params: {
              httpUrl: 'https://example.com',
              httpBody: bigPayload,
              httpAuthToken: 'super-secret-token',
              sshPassword: 'hidden-password',
            },
          },
        ],
        edges: [],
      },
    ]

    const { code, strippedCount } = await encodeShareCode(seqs, { stripSensitive: true })
    expect(strippedCount).toBe(2)
    expect(code.startsWith('ZEUS-WF1:') || code.startsWith('ZEUS-WF0:')).toBe(true)

    const decoded = await decodeShareCode(code)
    expect(decoded[0]!.steps[0]!.params.httpBody).toBe(bigPayload)
    expect(decoded[0]!.steps[0]!.params.httpAuthToken).toBeUndefined()
    expect(decoded[0]!.steps[0]!.params.sshPassword).toBeUndefined()
  })
})
