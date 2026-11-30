import { parseWorkflowSequences, type AutomationSequence, type AutomationStep } from './automation-types'

const SENSITIVE_PARAM_RE = /password|secret|token|apikey|passphrase/i

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function base64UrlToBytes(b64u: string): Uint8Array {
  const padded = b64u.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64u.length + 3) % 4)
  const bin = atob(padded)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes
}

export function stripSensitiveStepParams(sequences: AutomationSequence[]): {
  sequences: AutomationSequence[]
  strippedCount: number
} {
  let strippedCount = 0
  const cleaned = sequences.map((seq) => ({
    ...seq,
    steps: seq.steps.map((st: AutomationStep) => {
      const nextParams: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(st.params)) {
        if (SENSITIVE_PARAM_RE.test(k) && v !== undefined && v !== '') {
          strippedCount++
          continue
        }
        nextParams[k] = v
      }
      return { ...st, params: nextParams as AutomationStep['params'] }
    }),
  }))
  return { sequences: cleaned, strippedCount }
}

export function countSensitiveStepParams(sequences: AutomationSequence[]): number {
  let count = 0
  for (const seq of sequences) {
    for (const st of seq.steps) {
      for (const [k, v] of Object.entries(st.params)) {
        if (SENSITIVE_PARAM_RE.test(k) && v !== undefined && v !== '') count++
      }
    }
  }
  return count
}

export async function encodeShareCode(
  sequences: AutomationSequence[],
  options?: { stripSensitive?: boolean },
): Promise<{ code: string; strippedCount: number }> {
  const { sequences: prepared, strippedCount } = options?.stripSensitive
    ? stripSensitiveStepParams(sequences)
    : { sequences, strippedCount: 0 }

  const payload = JSON.stringify({ version: 1, sequences: prepared })
  const rawBytes = new TextEncoder().encode(payload)

  if (typeof CompressionStream !== 'undefined') {
    try {
      const cs = new CompressionStream('deflate-raw')
      const writer = cs.writable.getWriter()
      await writer.write(rawBytes)
      await writer.close()
      const buf = await new Response(cs.readable).arrayBuffer()
      return { code: `ZEUS-WF1:${bytesToBase64Url(new Uint8Array(buf))}`, strippedCount }
    } catch {
      // Fallback to uncompressed ZEUS-WF0
    }
  }

  return { code: `ZEUS-WF0:${bytesToBase64Url(rawBytes)}`, strippedCount }
}

export async function decodeShareCode(code: string): Promise<AutomationSequence[]> {
  const trimmed = code.trim()
  let jsonText: string

  if (trimmed.startsWith('ZEUS-WF1:')) {
    const body = trimmed.slice('ZEUS-WF1:'.length)
    const compressed = base64UrlToBytes(body)
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('Compressed share codes require DecompressionStream support')
    }
    const ds = new DecompressionStream('deflate-raw')
    const writer = ds.writable.getWriter()
    await writer.write(new Uint8Array(compressed))
    await writer.close()
    const buf = await new Response(ds.readable).arrayBuffer()
    jsonText = new TextDecoder().decode(buf)
  } else if (trimmed.startsWith('ZEUS-WF0:')) {
    const body = trimmed.slice('ZEUS-WF0:'.length)
    jsonText = new TextDecoder().decode(base64UrlToBytes(body))
  } else {
    throw new Error('Invalid share code prefix (expected ZEUS-WF1: or ZEUS-WF0:)')
  }

  const parsed = parseWorkflowSequences(JSON.parse(jsonText))
  if (!parsed || parsed.length === 0) {
    throw new Error('Share code does not contain any valid sequences')
  }
  return parsed
}

