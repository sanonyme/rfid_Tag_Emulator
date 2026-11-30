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

async function transformBytes(
  stream: CompressionStream | DecompressionStream,
  input: Uint8Array,
): Promise<Uint8Array> {
  // Drain readable concurrently with writing so payloads larger than the
  // Chromium/Electron stream highWaterMark (~16 KB) never deadlock on backpressure.
  const readPromise = new Response(stream.readable).arrayBuffer()
  const writer = stream.writable.getWriter()
  const writePromise = (async () => {
    await writer.write(input as unknown as BufferSource)
    await writer.close()
  })()
  const [buf] = await Promise.all([readPromise, writePromise])
  return new Uint8Array(buf)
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
      const compressed = await transformBytes(new CompressionStream('deflate-raw'), rawBytes)
      return { code: `ZEUS-WF1:${bytesToBase64Url(compressed)}`, strippedCount }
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
    const decompressed = await transformBytes(new DecompressionStream('deflate-raw'), compressed)
    jsonText = new TextDecoder().decode(decompressed)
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

