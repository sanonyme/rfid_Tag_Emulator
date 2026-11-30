import type { BlockExecResult, BlockLog } from './automation-blocks'
import { automationEventBus } from './automation-event-bus'
import { loadKvStore, runKvOp, saveKvStore } from './automation-kv'
import {
  applyTemplate,
  AutomationStopSignal,
  isValidVarName,
  setVar,
  type AutomationVars,
} from './automation-template'
import type { AiProvider, AutomationStep } from './automation-types'

function requireElectron(): NonNullable<typeof window.electronAPI> {
  const api = typeof window !== 'undefined' ? window.electronAPI : undefined
  if (!api) throw new Error('This step requires the desktop app (Electron)')
  return api
}

function abortableSleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve()
  if (signal?.aborted) return Promise.reject(new Error('Aborted'))
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(t)
      reject(new Error('Aborted'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

async function httpJsonRequest(
  url: string,
  headers: Record<string, string>,
  body: string | undefined,
  timeoutMs: number,
  method: 'GET' | 'POST' | 'PUT' = 'POST',
): Promise<{ ok: boolean; status: number; statusText: string; data: string | null }> {
  const api = typeof window !== 'undefined' ? window.electronAPI : undefined
  if (api?.aleRequest) {
    return await api.aleRequest(url, {
      method,
      headers,
      body,
      timeoutMs,
    })
  }
  const res = await fetch(url, { method, headers, body })
  return {
    ok: res.ok,
    status: res.status,
    statusText: res.statusText,
    data: await res.text(),
  }
}

// ---------------------------------------------------------------------------
// 1. KV_STORE
// ---------------------------------------------------------------------------
export async function executeKvStore(
  step: AutomationStep,
  vars: AutomationVars,
  log: BlockLog,
): Promise<BlockExecResult> {
  const op = step.params.kvOp ?? 'get'
  const ns = applyTemplate(step.params.kvNamespace || 'default', vars).trim() || 'default'
  const key = applyTemplate(step.params.kvKey || '', vars).trim()
  const value = applyTemplate(step.params.kvValue || '', vars)
  const saveAs = (step.params.kvSaveAs || 'kvValue').trim()

  const res = runKvOp({ op, namespace: ns, key, value })
  if (saveAs) {
    if (!isValidVarName(saveAs)) throw new Error(`Invalid variable name: ${saveAs}`)
    setVar(vars, saveAs, res.value)
    if (res.count !== undefined) setVar(vars, `${saveAs}_count`, String(res.count))
  }
  log(`KV [${ns}] ${op}${key ? ` "${key}"` : ''} → ${res.value.slice(0, 120)}`)
  return {}
}

// ---------------------------------------------------------------------------
// 2. RATE_LIMIT (Rate limit & Debounce backed by KV store)
// ---------------------------------------------------------------------------
export async function executeRateLimit(
  step: AutomationStep,
  vars: AutomationVars,
  log: BlockLog,
  signal?: AbortSignal,
): Promise<BlockExecResult> {
  const mode = step.params.rlMode ?? 'rateLimit'
  const key = applyTemplate(step.params.rlKey || 'default', vars).trim() || 'default'
  const maxHits = mode === 'debounce' ? 1 : Math.max(1, Math.floor(step.params.rlMaxHits ?? 1))
  const windowMs = Math.max(1, Number(step.params.rlWindowSec ?? 600)) * 1000
  const onExceed = step.params.rlOnExceed ?? 'stopSequence'
  const saveAs = (step.params.rlSaveAs || 'rateLimited').trim()

  const readHits = (): number[] => {
    const store = loadKvStore()
    const raw = store.__ratelimit__?.[key]
    if (!raw) return []
    try {
      const arr = JSON.parse(raw)
      return Array.isArray(arr) ? arr.filter((n) => typeof n === 'number') : []
    } catch {
      return []
    }
  }

  const writeHits = (hits: number[]) => {
    const store = loadKvStore()
    const bucket = store.__ratelimit__ ? { ...store.__ratelimit__ } : {}
    bucket[key] = JSON.stringify(hits)
    store.__ratelimit__ = bucket
    saveKvStore(store)
  }

  const now = Date.now()
  const recent = readHits().filter((t) => now - t < windowMs)

  if (recent.length >= maxHits) {
    const oldest = recent[0]!
    const waitMs = Math.max(50, oldest + windowMs - now)
    if (onExceed === 'wait') {
      log(`⏳ Rate limit "${key}" reached (${recent.length}/${maxHits}) — waiting ${Math.round(waitMs)}ms`)
      await abortableSleep(waitMs, signal)
      const afterWait = readHits().filter((t) => Date.now() - t < windowMs)
      writeHits([...afterWait, Date.now()])
      if (saveAs && isValidVarName(saveAs)) setVar(vars, saveAs, 'false')
      return {}
    }
    if (onExceed === 'setVar') {
      if (saveAs && isValidVarName(saveAs)) setVar(vars, saveAs, 'true')
      log(`⚠ Rate limit "${key}" exceeded (${recent.length}/${maxHits}) → ${saveAs}=true`)
      return {}
    }
    throw new AutomationStopSignal('sequence', `Rate limit "${key}" exceeded`)
  }

  writeHits([...recent, now])
  if (saveAs && isValidVarName(saveAs)) setVar(vars, saveAs, 'false')
  log(`✓ Rate limit "${key}" allowed (${recent.length + 1}/${maxHits})`)
  return {}
}

// ---------------------------------------------------------------------------
// 3. WAIT_EVENT
// ---------------------------------------------------------------------------
export interface ManualWaitRequest {
  id: string
  message: string
  resolve: () => void
  reject: (err: Error) => void
}

export async function executeWaitEvent(
  step: AutomationStep,
  vars: AutomationVars,
  log: BlockLog,
  signal: AbortSignal,
  requestManualWait?: (opts: { message: string; signal: AbortSignal }) => Promise<void>,
): Promise<BlockExecResult> {
  const mode = step.params.waitEventMode ?? 'manual'
  const timeoutMs = Math.min(3_600_000, Math.max(500, Number(step.params.waitTimeoutMs ?? 30_000)))
  const prefix = (step.params.waitSavePrefix || 'event').trim() || 'event'
  if (!isValidVarName(prefix)) throw new Error(`Invalid variable prefix: ${prefix}`)

  if (mode === 'manual') {
    const message = applyTemplate(step.params.waitManualMessage || 'Waiting for manual resume', vars)
    log(`⏸ Wait for Event (manual): ${message}`)
    if (!requestManualWait) throw new Error('Manual wait UI is unavailable in this environment')
    let timer: ReturnType<typeof setTimeout> | undefined
    const waitPromise = requestManualWait({ message, signal })
    const timeoutPromise = new Promise<never>((_res, rej) => {
      timer = setTimeout(() => rej(new Error(`Wait for Event timed out after ${timeoutMs}ms`)), timeoutMs)
    })
    try {
      await Promise.race([waitPromise, timeoutPromise])
    } finally {
      if (timer) clearTimeout(timer)
    }
    setVar(vars, `${prefix}_type`, 'manual')
    log('▶ Manual resume clicked')
    return {}
  }

  if (mode === 'webhook') {
    const targetPathRaw = applyTemplate(step.params.waitWebhookPath || '/wait/resume', vars).trim()
    const targetPath = targetPathRaw.startsWith('/') ? targetPathRaw : `/${targetPathRaw}`
    const port = Math.min(65535, Math.max(1, Number(step.params.waitWebhookPort) || 8989))
    const api = typeof window !== 'undefined' ? window.electronAPI : undefined
    if (api?.automationWebhookStart) {
      await api.automationWebhookStart(port)
    }
    log(`⏳ Waiting for webhook ${targetPath} on :${port} (timeout ${timeoutMs}ms)…`)
    await new Promise<void>((resolve, reject) => {
      let done = false
      const cleanup = () => {
        unsub()
        clearTimeout(timer)
        signal.removeEventListener('abort', onAbort)
      }
      const onAbort = () => {
        if (done) return
        done = true
        cleanup()
        reject(new Error('Aborted'))
      }
      const timer = setTimeout(() => {
        if (done) return
        done = true
        cleanup()
        reject(new Error(`Timed out waiting for webhook ${targetPath}`))
      }, timeoutMs)
      const unsub = automationEventBus.onWebhook((ev) => {
        if (done) return
        if (ev.path !== targetPath) return
        done = true
        cleanup()
        setVar(vars, `${prefix}_type`, 'webhook')
        setVar(vars, `${prefix}_method`, ev.method)
        setVar(vars, `${prefix}_path`, ev.path)
        setVar(vars, `${prefix}_body`, ev.rawBody)
        resolve()
      })
      signal.addEventListener('abort', onAbort, { once: true })
    })
    log(`✓ Webhook ${targetPath} received`)
    return {}
  }

  // mode === 'file'
  const dirPath = applyTemplate(step.params.waitFileDir || '', vars).trim()
  if (!dirPath) throw new Error('Wait for Event (file): directory path is required')
  const pattern = applyTemplate(step.params.waitFilePattern || '*', vars).trim() || '*'
  const api = requireElectron()
  if (!api.automationFileWatchStart) throw new Error('File watcher is not available')
  const watchId = `wait-${crypto.randomUUID()}`
  const startRes = await api.automationFileWatchStart(watchId, dirPath, pattern)
  if (!startRes.ok) throw new Error(startRes.error || 'Failed to start temporary file watcher')

  log(`⏳ Waiting for file "${pattern}" in ${dirPath} (timeout ${timeoutMs}ms)…`)
  try {
    await new Promise<void>((resolve, reject) => {
      let done = false
      const cleanup = () => {
        unsub()
        clearTimeout(timer)
        signal.removeEventListener('abort', onAbort)
      }
      const onAbort = () => {
        if (done) return
        done = true
        cleanup()
        reject(new Error('Aborted'))
      }
      const timer = setTimeout(() => {
        if (done) return
        done = true
        cleanup()
        reject(new Error(`Timed out waiting for file in ${dirPath}`))
      }, timeoutMs)
      const unsub = automationEventBus.onFile((ev) => {
        if (done) return
        if (ev.watchId !== watchId) return
        done = true
        cleanup()
        setVar(vars, `${prefix}_type`, 'file')
        setVar(vars, `${prefix}_event`, ev.eventType)
        setVar(vars, `${prefix}_file`, ev.filename)
        setVar(vars, `${prefix}_path`, ev.fullPath)
        resolve()
      })
      signal.addEventListener('abort', onAbort, { once: true })
    })
  } finally {
    void api.automationFileWatchStop?.(watchId)
  }
  log(`✓ File event captured → ${prefix}_path`)
  return {}
}

// ---------------------------------------------------------------------------
// 4. SPEAK (Web Speech API)
// ---------------------------------------------------------------------------
export async function executeSpeak(
  step: AutomationStep,
  vars: AutomationVars,
  log: BlockLog,
  signal?: AbortSignal,
): Promise<BlockExecResult> {
  const text = applyTemplate(step.params.speakText || '', vars).trim()
  if (!text) throw new Error('Text-to-Speech: text is required')
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
    throw new Error('Web Speech synthesis is not supported in this environment')
  }

  const rate = Math.min(4, Math.max(0.25, Number(step.params.speakRate ?? 1) || 1))
  const pitch = Math.min(2, Math.max(0.25, Number(step.params.speakPitch ?? 1) || 1))
  const wait = step.params.speakWait !== false
  const voiceQuery = (step.params.speakVoice || '').trim().toLowerCase()

  const utt = new SpeechSynthesisUtterance(text)
  utt.rate = rate
  utt.pitch = pitch
  if (voiceQuery) {
    const voices = window.speechSynthesis.getVoices()
    const match = voices.find((v) => v.name.toLowerCase().includes(voiceQuery))
    if (match) utt.voice = match
  }

  log(`🔊 Speak: "${text.slice(0, 80)}${text.length > 80 ? '…' : ''}"`)
  if (!wait) {
    window.speechSynthesis.speak(utt)
    return {}
  }

  await new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      window.speechSynthesis.cancel()
      reject(new Error('Aborted'))
    }
    utt.onend = () => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }
    utt.onerror = () => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }
    signal?.addEventListener('abort', onAbort, { once: true })
    window.speechSynthesis.speak(utt)
  })
  return {}
}

// ---------------------------------------------------------------------------
// 5. COMPARE (LCS line diff for text / JSON / local files)
// ---------------------------------------------------------------------------
export function diffLinesLcs(
  leftText: string,
  rightText: string,
): { equal: boolean; added: number; removed: number; diff: string } {
  const a = leftText.replace(/\r\n/g, '\n').split('\n')
  const b = rightText.replace(/\r\n/g, '\n').split('\n')

  if (leftText.replace(/\r\n/g, '\n') === rightText.replace(/\r\n/g, '\n')) {
    return { equal: true, added: 0, removed: 0, diff: '' }
  }

  const m = a.length
  const n = b.length
  // Cap DP table for huge inputs to avoid OOM
  if (m * n > 250_000) {
    const diffLines: string[] = []
    let added = 0
    let removed = 0
    const maxLen = Math.max(m, n)
    for (let i = 0; i < maxLen; i++) {
      if (a[i] === b[i]) {
        diffLines.push(`  ${a[i] ?? ''}`)
      } else {
        if (i < m) { diffLines.push(`- ${a[i]}`); removed++ }
        if (i < n) { diffLines.push(`+ ${b[i]}`); added++ }
      }
    }
    return { equal: false, added, removed, diff: diffLines.join('\n') }
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0))
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i]![j] = a[i] === b[j] ? 1 + dp[i + 1]![j + 1]! : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!)
    }
  }

  const lines: string[] = []
  let i = 0
  let j = 0
  let added = 0
  let removed = 0
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      lines.push(`  ${a[i]}`)
      i++
      j++
    } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) {
      lines.push(`- ${a[i]}`)
      removed++
      i++
    } else {
      lines.push(`+ ${b[j]}`)
      added++
      j++
    }
  }
  while (i < m) { lines.push(`- ${a[i++]}`); removed++ }
  while (j < n) { lines.push(`+ ${b[j++]}`); added++ }

  return { equal: added === 0 && removed === 0, added, removed, diff: lines.join('\n') }
}

function stableJsonStringify(val: unknown): string {
  if (Array.isArray(val)) return `[${val.map(stableJsonStringify).join(',')}]`
  if (val && typeof val === 'object') {
    const keys = Object.keys(val as Record<string, unknown>).sort()
    return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJsonStringify((val as Record<string, unknown>)[k])}`).join(',')}}`
  }
  return JSON.stringify(val)
}

export async function executeCompare(
  step: AutomationStep,
  vars: AutomationVars,
  log: BlockLog,
): Promise<BlockExecResult> {
  const mode = step.params.compareMode ?? 'text'
  const saveAs = (step.params.compareSaveAs || 'diffResult').trim() || 'diffResult'
  if (!isValidVarName(saveAs)) throw new Error(`Invalid variable name: ${saveAs}`)

  let left = applyTemplate(step.params.compareLeft || '', vars)
  let right = applyTemplate(step.params.compareRight || '', vars)

  if (mode === 'files') {
    const api = requireElectron()
    if (!api.localReadFile) throw new Error('File compare requires Electron')
    const r1 = await api.localReadFile(left.trim(), 'utf-8')
    if (!r1.ok || r1.content === undefined) throw new Error(r1.error || `Failed to read ${left}`)
    const r2 = await api.localReadFile(right.trim(), 'utf-8')
    if (!r2.ok || r2.content === undefined) throw new Error(r2.error || `Failed to read ${right}`)
    left = r1.content
    right = r2.content
  } else if (mode === 'json') {
    try {
      left = JSON.stringify(JSON.parse(stableJsonStringify(JSON.parse(left || 'null'))), null, 2)
      right = JSON.stringify(JSON.parse(stableJsonStringify(JSON.parse(right || 'null'))), null, 2)
    } catch {
      throw new Error('Compare (JSON): both inputs must be valid JSON')
    }
  }

  const res = diffLinesLcs(left, right)
  setVar(vars, `${saveAs}_equal`, res.equal ? 'true' : 'false')
  setVar(vars, `${saveAs}_added`, String(res.added))
  setVar(vars, `${saveAs}_removed`, String(res.removed))
  setVar(vars, `${saveAs}_diff`, res.diff)

  log(`Compare (${mode}): equal=${res.equal} (+${res.added} / -${res.removed})`)
  if (step.params.compareFailIfDiff && !res.equal) {
    throw new Error(`Compare failed: inputs differ (+${res.added} / -${res.removed} lines)`)
  }
  return {}
}

// ---------------------------------------------------------------------------
// 6. AI_PROMPT (Gemini / OpenAI / Ollama / OpenAI-Compatible)
// ---------------------------------------------------------------------------
export function buildAiRequest(opts: {
  provider: AiProvider
  model?: string
  apiKey?: string
  baseUrl?: string
  system?: string
  prompt: string
  jsonMode?: boolean
  temperature?: number
  maxTokens?: number
}): { url: string; headers: Record<string, string>; body: string } {
  const provider = opts.provider
  const temperature = opts.temperature ?? 0.4
  const maxTokens = opts.maxTokens ?? 1024

  if (provider === 'gemini') {
    const model = (opts.model || 'gemini-3.8-flash').trim()
    if (!opts.apiKey?.trim()) throw new Error('AI Prompt (Gemini): API key is required')
    const base = (opts.baseUrl || 'https://generativelanguage.googleapis.com').replace(/\/+$/, '')
    const url = `${base}/v1beta/models/${encodeURIComponent(model)}:generateContent`
    const payload: Record<string, unknown> = {
      contents: [{ role: 'user', parts: [{ text: opts.prompt }] }],
      generationConfig: {
        temperature,
        maxOutputTokens: maxTokens,
        ...(opts.jsonMode ? { responseMimeType: 'application/json' } : {}),
      },
    }
    if (opts.system?.trim()) {
      payload.systemInstruction = { parts: [{ text: opts.system.trim() }] }
    }
    return {
      url,
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': opts.apiKey.trim(),
      },
      body: JSON.stringify(payload),
    }
  }

  if (provider === 'ollama') {
    const model = (opts.model || 'llama3.2').trim()
    const base = (opts.baseUrl || 'http://localhost:11434').replace(/\/+$/, '')
    const messages: { role: string; content: string }[] = []
    if (opts.system?.trim()) messages.push({ role: 'system', content: opts.system.trim() })
    messages.push({ role: 'user', content: opts.prompt })
    return {
      url: `${base}/api/chat`,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages,
        stream: false,
        ...(opts.jsonMode ? { format: 'json' } : {}),
        options: { temperature, num_predict: maxTokens },
      }),
    }
  }

  // openai or openaiCompatible
  const model = (opts.model || 'gpt-4o-mini').trim()
  const base = (opts.baseUrl || 'https://api.openai.com').replace(/\/+$/, '')
  const url = base.endsWith('/v1') ? `${base}/chat/completions` : `${base}/v1/chat/completions`
  const messages: { role: string; content: string }[] = []
  if (opts.system?.trim()) messages.push({ role: 'system', content: opts.system.trim() })
  messages.push({ role: 'user', content: opts.prompt })
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (opts.apiKey?.trim()) headers.Authorization = `Bearer ${opts.apiKey.trim()}`
  return {
    url,
    headers,
    body: JSON.stringify({
      model,
      messages,
      temperature,
      max_tokens: maxTokens,
      ...(opts.jsonMode ? { response_format: { type: 'json_object' } } : {}),
    }),
  }
}

export function parseAiResponse(
  provider: AiProvider,
  rawBody: string,
): { text: string; tokens?: number } {
  const parsed = JSON.parse(rawBody || '{}') as Record<string, unknown>
  if (provider === 'gemini') {
    const candidates = parsed?.candidates as Array<{ content?: { parts?: Array<{ text?: unknown }> } }> | undefined
    const parts = candidates?.[0]?.content?.parts
    const text = Array.isArray(parts)
      ? parts.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('')
      : ''
    const usage = parsed?.usageMetadata as { totalTokenCount?: unknown } | undefined
    const tokens = usage?.totalTokenCount
    return { text, tokens: typeof tokens === 'number' ? tokens : undefined }
  }
  if (provider === 'ollama') {
    const message = parsed?.message as { content?: unknown } | undefined
    const text = typeof message?.content === 'string' ? message.content : String(parsed?.response ?? '')
    const pCount = typeof parsed?.prompt_eval_count === 'number' ? parsed.prompt_eval_count : 0
    const eCount = typeof parsed?.eval_count === 'number' ? parsed.eval_count : 0
    const evalCount = pCount + eCount
    return { text, tokens: evalCount > 0 ? evalCount : undefined }
  }
  const choices = parsed?.choices as Array<{ message?: { content?: unknown } }> | undefined
  const text = choices?.[0]?.message?.content ?? ''
  const usage = parsed?.usage as { total_tokens?: unknown } | undefined
  const tokens = usage?.total_tokens
  return { text: String(text), tokens: typeof tokens === 'number' ? tokens : undefined }
}

export async function executeAiPrompt(
  step: AutomationStep,
  vars: AutomationVars,
  log: BlockLog,
): Promise<BlockExecResult> {
  const provider: AiProvider = step.params.aiProvider ?? 'gemini'
  const prompt = applyTemplate(step.params.aiPrompt || '', vars).trim()
  if (!prompt) throw new Error('AI Prompt: prompt text is required')

  const saveAs = (step.params.aiSaveAs || 'aiResponse').trim() || 'aiResponse'
  if (!isValidVarName(saveAs)) throw new Error(`Invalid variable name: ${saveAs}`)

  const apiKey = applyTemplate(step.params.aiApiKey || '', vars)
  const model = applyTemplate(step.params.aiModel || '', vars)
  const baseUrl = applyTemplate(step.params.aiBaseUrl || '', vars)
  const system = applyTemplate(step.params.aiSystem || '', vars)
  const timeoutMs = Math.min(180_000, Math.max(1000, Number(step.params.aiTimeoutMs ?? 30_000)))

  const req = buildAiRequest({
    provider,
    model,
    apiKey,
    baseUrl,
    system,
    prompt,
    jsonMode: step.params.aiJsonMode,
    temperature: step.params.aiTemperature,
    maxTokens: step.params.aiMaxTokens,
  })

  log(`🤖 AI [${provider}] ${model || 'default'} (${prompt.length}ch prompt)…`)
  const res = await httpJsonRequest(req.url, req.headers, req.body, timeoutMs)
  if (!res.ok) {
    throw new Error(`AI API error HTTP ${res.status} ${res.statusText}: ${(res.data || '').slice(0, 200)}`)
  }

  const parsed = parseAiResponse(provider, res.data || '{}')
  setVar(vars, saveAs, parsed.text)
  if (parsed.tokens !== undefined) {
    setVar(vars, `${saveAs}_tokens`, String(parsed.tokens))
  }

  if (step.params.aiJsonMode || parsed.text.trim().startsWith('{')) {
    try {
      const obj = JSON.parse(parsed.text)
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
          if (v === null || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
            if (isValidVarName(`${saveAs}_${k}`)) {
              setVar(vars, `${saveAs}_${k}`, String(v))
            }
          }
        }
      }
    } catch {
      // Non-JSON response is still stored in `saveAs`
    }
  }

  log(`🤖 AI OK (${parsed.text.length}ch${parsed.tokens !== undefined ? `, ${parsed.tokens} tok` : ''}) → ${saveAs}`)
  return {}
}

// ---------------------------------------------------------------------------
// 7. REPORT (HTML builder; PDF export wired in Phase 7)
// ---------------------------------------------------------------------------
function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function buildReportHtml(opts: {
  title: string
  subtitle?: string
  sections?: string
  tableJson?: string
}): string {
  const title = escapeHtml(opts.title || 'Automation Report')
  const subtitle = opts.subtitle ? `<p class="sub">${escapeHtml(opts.subtitle)}</p>` : ''

  const sectionHtml = (opts.sections || '')
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => `<section class="card"><pre>${escapeHtml(block)}</pre></section>`)
    .join('\n')

  let tableHtml = ''
  if (opts.tableJson?.trim()) {
    try {
      const rows = JSON.parse(opts.tableJson)
      if (Array.isArray(rows) && rows.length > 0 && typeof rows[0] === 'object' && rows[0] !== null) {
        const cols = Array.from(
          rows.reduce<Set<string>>((acc, r) => {
            if (r && typeof r === 'object') Object.keys(r as Record<string, unknown>).forEach((k) => acc.add(k))
            return acc
          }, new Set()),
        )
        const thead = `<tr>${cols.map((c) => `<th>${escapeHtml(c)}</th>`).join('')}</tr>`
        const tbody = rows
          .map((r) => {
            const obj = (r && typeof r === 'object' ? r : {}) as Record<string, unknown>
            return `<tr>${cols.map((c) => `<td>${escapeHtml(String(obj[c] ?? ''))}</td>`).join('')}</tr>`
          })
          .join('')
        tableHtml = `<section class="card"><table><thead>${thead}</thead><tbody>${tbody}</tbody></table></section>`
      }
    } catch {
      tableHtml = `<section class="card"><pre>${escapeHtml(opts.tableJson)}</pre></section>`
    }
  }

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${title}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; margin: 32px; color: #0f172a; background: #f8fafc; }
  h1 { margin: 0 0 4px; font-size: 24px; }
  .sub { margin: 0 0 20px; color: #475569; font-size: 13px; }
  .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px; margin-bottom: 16px; }
  pre { margin: 0; white-space: pre-wrap; font-family: ui-monospace, monospace; font-size: 13px; line-height: 1.5; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { border-bottom: 1px solid #e2e8f0; padding: 8px 10px; text-align: left; }
  th { background: #f1f5f9; font-weight: 600; }
</style>
</head>
<body>
  <h1>${title}</h1>
  ${subtitle}
  ${sectionHtml}
  ${tableHtml}
</body>
</html>`
}

export async function executeReport(
  step: AutomationStep,
  vars: AutomationVars,
  log: BlockLog,
): Promise<BlockExecResult> {
  const title = applyTemplate(step.params.reportTitle || 'Automation Report', vars)
  const subtitle = applyTemplate(step.params.reportSubtitle || '', vars)
  const sections = applyTemplate(step.params.reportSections || '', vars)
  const tableJson = applyTemplate(step.params.reportTableJson || '', vars)
  const format = step.params.reportFormat ?? 'html'
  const outPath = applyTemplate(step.params.reportOutputPath || '', vars).trim()
  const savePathAs = (step.params.reportSavePathAs || 'reportPath').trim()

  const html = buildReportHtml({ title, subtitle, sections, tableJson })
  const api = requireElectron()

  if (format === 'pdf') {
    if (!api.automationExportReportPdf) {
      throw new Error('PDF report export is not available in this build')
    }
    const res = await api.automationExportReportPdf({ html, outputPath: outPath || undefined })
    if (!res.ok) throw new Error(res.error)
    if (savePathAs && isValidVarName(savePathAs)) setVar(vars, savePathAs, res.path)
    log(`📄 PDF Report saved → ${res.path}`)
    return {}
  }

  if (!outPath) throw new Error('Report (HTML): output file path is required')
  if (!api.localWriteFile) throw new Error('File write requires Electron')
  const writeRes = await api.localWriteFile(outPath, html, 'utf-8')
  if (!writeRes.ok) throw new Error(writeRes.error || 'Failed to write HTML report')
  if (savePathAs && isValidVarName(savePathAs)) setVar(vars, savePathAs, outPath)
  log(`📄 HTML Report saved → ${outPath}`)
  return {}
}

// ---------------------------------------------------------------------------
// 8. SYSTEM_INFO
// ---------------------------------------------------------------------------
export async function executeSystemInfo(
  step: AutomationStep,
  vars: AutomationVars,
  log: BlockLog,
): Promise<BlockExecResult> {
  const metric = step.params.sysInfoMetric ?? 'summary'
  const diskPath = applyTemplate(step.params.sysInfoDiskPath || '', vars).trim()
  const saveAs = (step.params.sysInfoSaveAs || 'sysInfo').trim() || 'sysInfo'
  if (!isValidVarName(saveAs)) throw new Error(`Invalid variable prefix: ${saveAs}`)

  const api = requireElectron()
  if (!api.automationSystemInfo) throw new Error('System Info IPC is unavailable')
  const res = await api.automationSystemInfo({ metric, diskPath: diskPath || undefined })
  if (!res.ok) throw new Error(res.error)

  const data = res.data
  setVar(vars, saveAs, JSON.stringify(data))
  const cpu = data.cpu as { usagePercent?: number; cores?: number } | undefined
  if (cpu && typeof cpu.usagePercent === 'number') setVar(vars, `${saveAs}_cpuPercent`, String(cpu.usagePercent))
  const mem = data.memory as { usedPercent?: number; freeBytes?: number } | undefined
  if (mem && typeof mem.usedPercent === 'number') setVar(vars, `${saveAs}_memUsedPercent`, String(mem.usedPercent))
  const disk = data.disk as { freeBytes?: number; usedPercent?: number } | undefined
  if (disk && typeof disk.freeBytes === 'number') {
    setVar(vars, `${saveAs}_diskFreeGb`, String(Math.round((disk.freeBytes / (1024 ** 3)) * 100) / 100))
  }
  if (typeof data.publicIp === 'string') setVar(vars, `${saveAs}_publicIp`, data.publicIp)
  if (typeof data.processCount === 'number') setVar(vars, `${saveAs}_processCount`, String(data.processCount))

  log(`🖥 System Info [${metric}] captured → ${saveAs}`)
  return {}
}

// ---------------------------------------------------------------------------
// 9. GIT
// ---------------------------------------------------------------------------
export async function executeGit(
  step: AutomationStep,
  vars: AutomationVars,
  log: BlockLog,
): Promise<BlockExecResult> {
  const op = step.params.gitOp ?? 'status'
  const repoPath = applyTemplate(step.params.gitRepoPath || '', vars).trim()
  const branch = applyTemplate(step.params.gitBranch || '', vars).trim()
  const message = applyTemplate(step.params.gitMessage || '', vars).trim()
  const customArgs = applyTemplate(step.params.gitArgs || '', vars).trim()
  const saveAs = (step.params.gitSaveAs || 'gitOutput').trim() || 'gitOutput'
  if (!isValidVarName(saveAs)) throw new Error(`Invalid variable prefix: ${saveAs}`)

  const api = requireElectron()
  if (!api.automationGitCmd) throw new Error('Git IPC is unavailable')
  const res = await api.automationGitCmd({
    op,
    repoPath,
    branch: branch || undefined,
    message: message || undefined,
    customArgs: customArgs || undefined,
    timeoutMs: step.params.gitTimeoutMs,
  })
  if (!res.ok) throw new Error(res.error)

  setVar(vars, saveAs, res.stdout || res.stderr)
  if (res.branch !== undefined) setVar(vars, `${saveAs}_branch`, res.branch)
  if (res.changed !== undefined) setVar(vars, `${saveAs}_changed`, String(res.changed))
  log(`🌿 Git ${op} OK${res.branch ? ` (${res.branch}, ${res.changed ?? 0} changed)` : ''}`)
  return {}
}

// ---------------------------------------------------------------------------
// 10. DOCKER
// ---------------------------------------------------------------------------
export async function executeDocker(
  step: AutomationStep,
  vars: AutomationVars,
  log: BlockLog,
): Promise<BlockExecResult> {
  const op = step.params.dockerOp ?? 'ps'
  const container = applyTemplate(step.params.dockerContainer || '', vars).trim()
  const command = applyTemplate(step.params.dockerCommand || '', vars).trim()
  const customArgs = applyTemplate(step.params.dockerArgs || '', vars).trim()
  const saveAs = (step.params.dockerSaveAs || 'dockerOutput').trim() || 'dockerOutput'
  if (!isValidVarName(saveAs)) throw new Error(`Invalid variable prefix: ${saveAs}`)

  const api = requireElectron()
  if (!api.automationDockerCmd) throw new Error('Docker IPC is unavailable')
  const res = await api.automationDockerCmd({
    op,
    container: container || undefined,
    command: command || undefined,
    tail: step.params.dockerTail,
    customArgs: customArgs || undefined,
    timeoutMs: step.params.dockerTimeoutMs,
  })
  if (!res.ok) throw new Error(res.error)

  setVar(vars, saveAs, res.rows ? JSON.stringify(res.rows) : res.stdout || res.stderr)
  if (res.rows) setVar(vars, `${saveAs}_count`, String(res.rows.length))
  log(`🐳 Docker ${op} OK${res.rows ? ` (${res.rows.length} rows)` : ''}`)
  return {}
}

// ---------------------------------------------------------------------------
// 11. SCREENSHOT & SCREEN RECORDING
// ---------------------------------------------------------------------------
function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => {
      const s = typeof reader.result === 'string' ? reader.result : ''
      const comma = s.indexOf(',')
      resolve(comma >= 0 ? s.slice(comma + 1) : s)
    }
    reader.onerror = () => reject(new Error('Failed to encode recording blob'))
    reader.readAsDataURL(blob)
  })
}

export async function executeScreenshot(
  step: AutomationStep,
  vars: AutomationVars,
  log: BlockLog,
  signal?: AbortSignal,
): Promise<BlockExecResult> {
  const mode = step.params.screenshotMode ?? 'screenshot'
  const displayIndex = step.params.screenshotDisplayIndex ?? 0
  const outputPath = applyTemplate(step.params.screenshotOutputPath || '', vars).trim() || undefined
  const saveAs = (step.params.screenshotSaveAs || 'screenshotPath').trim() || 'screenshotPath'
  if (!isValidVarName(saveAs)) throw new Error(`Invalid variable name: ${saveAs}`)

  const api = requireElectron()
  if (mode === 'record') {
    if (!api.automationRecordSource || !api.automationRecordSave) {
      throw new Error('Screen recording IPC is unavailable')
    }
    const srcRes = await api.automationRecordSource({ displayIndex })
    if (!srcRes.ok) throw new Error(srcRes.error)
    const durationSec = Math.min(120, Math.max(1, Number(step.params.screenshotDurationSec ?? 5)))
    log(`🎥 Recording display "${srcRes.name}" for ${durationSec}s…`)

    const constraints = {
      audio: false,
      video: {
        mandatory: {
          chromeMediaSource: 'desktop',
          chromeMediaSourceId: srcRes.sourceId,
        },
      },
    } as MediaStreamConstraints

    const stream = await navigator.mediaDevices.getUserMedia(constraints)
    try {
      const chunks: Blob[] = []
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm'
      const recorder = new MediaRecorder(stream, { mimeType })
      const stopped = new Promise<Blob>((resolve, reject) => {
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunks.push(ev.data)
        }
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }))
        recorder.onerror = () => reject(new Error('Screen MediaRecorder error'))
      })
      recorder.start(250)
      try {
        await abortableSleep(durationSec * 1000, signal)
      } finally {
        if (recorder.state !== 'inactive') recorder.stop()
      }
      const blob = await stopped
      const base64 = await blobToBase64(blob)
      const saveRes = await api.automationRecordSave({ outputPath, base64 })
      if (!saveRes.ok) throw new Error(saveRes.error)
      setVar(vars, saveAs, saveRes.path)
      log(`🎥 Screen recording saved (${Math.round(saveRes.bytes / 1024)} KB) → ${saveRes.path}`)
      return {}
    } finally {
      for (const tr of stream.getTracks()) tr.stop()
    }
  }

  if (!api.automationScreenshot) throw new Error('Screenshot IPC is unavailable')
  const res = await api.automationScreenshot({ displayIndex, outputPath })
  if (!res.ok) throw new Error(res.error)
  setVar(vars, saveAs, res.path)
  setVar(vars, `${saveAs}_size`, `${res.width}x${res.height}`)
  log(`📸 Screenshot (${res.width}x${res.height}) → ${res.path}`)
  return {}
}

// ---------------------------------------------------------------------------
// 12. BROWSER
// ---------------------------------------------------------------------------
export async function executeBrowser(
  step: AutomationStep,
  vars: AutomationVars,
  log: BlockLog,
): Promise<BlockExecResult> {
  const initialUrl = applyTemplate(step.params.browserUrl || '', vars).trim()
  const script = applyTemplate(step.params.browserScript || '', vars)
  const saveAs = (step.params.browserSaveAs || 'browser').trim() || 'browser'
  if (!isValidVarName(saveAs)) throw new Error(`Invalid variable prefix: ${saveAs}`)

  const api = requireElectron()
  if (!api.automationBrowserRun) throw new Error('Browser automation IPC is unavailable')

  log(`🌐 Running browser script${initialUrl ? ` (${initialUrl})` : ''}…`)
  const res = await api.automationBrowserRun({
    initialUrl: initialUrl || undefined,
    script,
    headless: step.params.browserHeadless !== false,
    timeoutMs: step.params.browserTimeoutMs,
  })
  if (!res.ok) throw new Error(res.error)

  setVar(vars, `${saveAs}_url`, res.url)
  setVar(vars, `${saveAs}_title`, res.title)
  for (const [k, v] of Object.entries(res.extracted)) {
    if (isValidVarName(k)) setVar(vars, k, v)
  }
  if (res.screenshots.length > 0) {
    setVar(vars, `${saveAs}_screenshots`, JSON.stringify(res.screenshots))
  }
  log(`🌐 Browser finished (${res.title || res.url}, ${Object.keys(res.extracted).length} extracted)`)
  return {}
}

// ---------------------------------------------------------------------------
// 13. SPREADSHEET (Excel via IPC + Google Sheets REST v4)
// ---------------------------------------------------------------------------
export async function executeSpreadsheet(
  step: AutomationStep,
  vars: AutomationVars,
  log: BlockLog,
): Promise<BlockExecResult> {
  const backend = step.params.sheetBackend ?? 'excel'
  const saveAs = (step.params.sheetSaveAs || 'sheetData').trim() || 'sheetData'
  if (!isValidVarName(saveAs)) throw new Error(`Invalid variable name: ${saveAs}`)

  if (backend === 'gsheets') {
    const op = step.params.gsheetsOp ?? 'read'
    const sheetId = encodeURIComponent(applyTemplate(step.params.gsheetsId || '', vars).trim())
    const range = encodeURIComponent(applyTemplate(step.params.gsheetsRange || 'Sheet1!A1:Z50', vars).trim())
    const token = applyTemplate(step.params.gsheetsToken || '', vars).trim()
    if (!sheetId) throw new Error('Google Sheets: Spreadsheet ID is required')
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (token) headers.Authorization = `Bearer ${token}`

    if (op === 'read') {
      const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${range}`
      const res = await httpJsonRequest(url, headers, undefined, 20_000, 'GET')
      if (!res.ok) throw new Error(`Google Sheets read error HTTP ${res.status}: ${(res.data || '').slice(0, 200)}`)
      const parsed = JSON.parse(res.data || '{}') as { values?: unknown[][] }
      const values = parsed.values ?? []
      setVar(vars, saveAs, JSON.stringify(values))
      setVar(vars, `${saveAs}_count`, String(values.length))
      log(`📊 Google Sheets read ${values.length} rows → ${saveAs}`)
      return {}
    }

    const valuesRaw = applyTemplate(step.params.gsheetsValuesJson || '[]', vars)
    const values = JSON.parse(valuesRaw)
    if (!Array.isArray(values)) throw new Error('Google Sheets values must be a 2D JSON array')
    const suffix = op === 'append' ? ':append?valueInputOption=USER_ENTERED' : '?valueInputOption=USER_ENTERED'
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${range}${suffix}`
    const method = op === 'append' ? 'POST' : 'PUT'
    const res = await httpJsonRequest(url, headers, JSON.stringify({ values }), 20_000, method)
    if (!res.ok) throw new Error(`Google Sheets ${op} error HTTP ${res.status}: ${(res.data || '').slice(0, 200)}`)
    setVar(vars, saveAs, res.data || '{}')
    log(`📊 Google Sheets ${op} OK (${values.length} rows)`)
    return {}
  }

  const api = requireElectron()
  if (!api.automationSpreadsheetOp) throw new Error('Spreadsheet IPC is unavailable')
  const op = step.params.excelOp ?? 'read'
  const filePath = applyTemplate(step.params.sheetPath || '', vars).trim()
  const sheetName = applyTemplate(step.params.sheetName || '', vars).trim()
  const dataJson = op === 'read' ? undefined : applyTemplate(step.params.sheetDataJson || '[]', vars)

  const res = await api.automationSpreadsheetOp({ op, filePath, sheetName: sheetName || undefined, dataJson })
  if (!res.ok) throw new Error(res.error)
  setVar(vars, saveAs, res.data ? JSON.stringify(res.data) : String(res.rowCount))
  setVar(vars, `${saveAs}_count`, String(res.rowCount))
  log(`📊 Excel ${op} OK (${res.rowCount} rows)`)
  return {}
}

// ---------------------------------------------------------------------------
// 14. ARCHIVE (Zip / Unzip / List)
// ---------------------------------------------------------------------------
export async function executeArchive(
  step: AutomationStep,
  vars: AutomationVars,
  log: BlockLog,
): Promise<BlockExecResult> {
  const op = step.params.archiveOp ?? 'zip'
  const sourcePath = applyTemplate(step.params.archiveSourcePath || '', vars).trim()
  const destPath = applyTemplate(step.params.archiveDestPath || '', vars).trim()
  const saveAs = (step.params.archiveSaveAs || 'archiveResult').trim() || 'archiveResult'
  if (!isValidVarName(saveAs)) throw new Error(`Invalid variable prefix: ${saveAs}`)

  const api = requireElectron()
  if (!api.automationArchiveOp) throw new Error('Archive IPC is unavailable')
  const res = await api.automationArchiveOp({ op, sourcePath, destPath: destPath || undefined })
  if (!res.ok) throw new Error(res.error)

  setVar(vars, `${saveAs}_count`, String(res.count))
  if (res.destPath) setVar(vars, `${saveAs}_path`, res.destPath)
  if (res.entries) setVar(vars, saveAs, JSON.stringify(res.entries))
  else setVar(vars, saveAs, res.destPath ?? String(res.count))
  log(`🗜 Archive ${op} OK (${res.count} items${res.destPath ? ` → ${res.destPath}` : ''})`)
  return {}
}

// ---------------------------------------------------------------------------
// 15. EMAIL (SMTP send / IMAP fetch)
// ---------------------------------------------------------------------------
export async function executeEmail(
  step: AutomationStep,
  vars: AutomationVars,
  log: BlockLog,
): Promise<BlockExecResult> {
  const mode = step.params.emailMode ?? 'smtp_send'
  const host = applyTemplate(step.params.emailHost || '', vars).trim()
  const user = applyTemplate(step.params.emailUser || '', vars).trim()
  const pass = applyTemplate(step.params.emailPass || '', vars)
  const saveAs = (step.params.emailSaveAs || 'emailResult').trim() || 'emailResult'
  if (!isValidVarName(saveAs)) throw new Error(`Invalid variable name: ${saveAs}`)
  const api = requireElectron()

  if (mode === 'imap_fetch') {
    if (!api.automationEmailFetch) throw new Error('Email IMAP IPC is unavailable')
    const mailbox = applyTemplate(step.params.emailMailbox || 'INBOX', vars).trim() || 'INBOX'
    const res = await api.automationEmailFetch({
      host,
      port: step.params.emailPort,
      secure: step.params.emailSecure,
      user,
      pass,
      mailbox,
      unseenOnly: step.params.emailUnseenOnly !== false,
      limit: step.params.emailLimit,
      timeoutMs: step.params.emailTimeoutMs,
    })
    if (!res.ok) throw new Error(res.error)
    setVar(vars, saveAs, JSON.stringify(res.messages))
    setVar(vars, `${saveAs}_count`, String(res.messages.length))
    if (res.messages[0]) {
      setVar(vars, `${saveAs}_latestSubject`, res.messages[0].subject)
      setVar(vars, `${saveAs}_latestFrom`, res.messages[0].from)
      setVar(vars, `${saveAs}_latestText`, res.messages[0].text)
    }
    log(`📧 IMAP fetched ${res.messages.length} message(s) from ${mailbox}`)
    return {}
  }

  if (!api.automationEmailSend) throw new Error('Email SMTP IPC is unavailable')
  const from = applyTemplate(step.params.emailFrom || '', vars).trim() || user
  const to = applyTemplate(step.params.emailTo || '', vars).trim()
  const subject = applyTemplate(step.params.emailSubject || '', vars)
  const body = applyTemplate(step.params.emailBody || '', vars)
  const attachments = applyTemplate(step.params.emailAttachments || '', vars)
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean)

  const res = await api.automationEmailSend({
    host,
    port: step.params.emailPort,
    secure: step.params.emailSecure,
    user: user || undefined,
    pass: pass || undefined,
    from,
    to,
    subject,
    body,
    isHtml: Boolean(step.params.emailHtml),
    attachments,
    timeoutMs: step.params.emailTimeoutMs,
  })
  if (!res.ok) throw new Error(res.error)
  setVar(vars, saveAs, res.messageId)
  log(`📧 Email sent to ${to} (id=${res.messageId})`)
  return {}
}

// ---------------------------------------------------------------------------
// 16. MQTT (Pub / Sub / Request-Reply)
// ---------------------------------------------------------------------------
export async function executeMqtt(
  step: AutomationStep,
  vars: AutomationVars,
  log: BlockLog,
): Promise<BlockExecResult> {
  const op = step.params.mqttOp ?? 'publish'
  const url = applyTemplate(step.params.mqttUrl || '', vars).trim()
  const username = applyTemplate(step.params.mqttUsername || '', vars).trim()
  const password = applyTemplate(step.params.mqttPassword || '', vars)
  const topic = applyTemplate(step.params.mqttTopic || '', vars).trim()
  const replyTopic = applyTemplate(step.params.mqttReplyTopic || '', vars).trim()
  const message = applyTemplate(step.params.mqttPayload || '', vars)
  const saveAs = (step.params.mqttSaveAs || 'mqttMsg').trim() || 'mqttMsg'
  if (!isValidVarName(saveAs)) throw new Error(`Invalid variable name: ${saveAs}`)

  const api = requireElectron()
  if (!api.automationMqttOp) throw new Error('MQTT IPC is unavailable')
  const res = await api.automationMqttOp({
    op,
    url,
    username: username || undefined,
    password: password || undefined,
    topic,
    replyTopic: replyTopic || undefined,
    message,
    qos: step.params.mqttQos,
    retain: step.params.mqttRetain,
    timeoutMs: step.params.mqttTimeoutMs,
  })
  if (!res.ok) throw new Error(res.error)
  if (op !== 'publish') {
    setVar(vars, saveAs, res.message)
    setVar(vars, `${saveAs}_topic`, res.topic)
  }
  log(`📡 MQTT ${op} OK on "${res.topic}"`)
  return {}
}

// ---------------------------------------------------------------------------
// 17. REDIS
// ---------------------------------------------------------------------------
export async function executeRedis(
  step: AutomationStep,
  vars: AutomationVars,
  log: BlockLog,
): Promise<BlockExecResult> {
  const op = step.params.redisOp ?? 'get'
  const url = applyTemplate(step.params.redisUrl || 'redis://127.0.0.1:6379', vars).trim()
  const key = applyTemplate(step.params.redisKey || '', vars).trim()
  const value = applyTemplate(step.params.redisValue || '', vars)
  const customCommand = applyTemplate(step.params.redisCommand || '', vars).trim()
  const customArgs = applyTemplate(step.params.redisArgs || '', vars).trim()
  const saveAs = (step.params.redisSaveAs || 'redisValue').trim() || 'redisValue'
  if (!isValidVarName(saveAs)) throw new Error(`Invalid variable name: ${saveAs}`)

  const api = requireElectron()
  if (!api.automationRedisOp) throw new Error('Redis IPC is unavailable')
  const res = await api.automationRedisOp({
    op,
    url,
    key: key || undefined,
    value,
    ttlSec: step.params.redisTtlSec,
    customCommand: customCommand || undefined,
    customArgs: customArgs || undefined,
    timeoutMs: step.params.redisTimeoutMs,
  })
  if (!res.ok) throw new Error(res.error)
  setVar(vars, saveAs, res.value)
  log(`🟥 Redis ${op} OK → ${saveAs}`)
  return {}
}

// ---------------------------------------------------------------------------
// 18. KAFKA
// ---------------------------------------------------------------------------
export async function executeKafka(
  step: AutomationStep,
  vars: AutomationVars,
  log: BlockLog,
): Promise<BlockExecResult> {
  const op = step.params.kafkaOp ?? 'produce'
  const brokers = applyTemplate(step.params.kafkaBrokers || '', vars).trim()
  const clientId = applyTemplate(step.params.kafkaClientId || 'zeus-rfid', vars).trim()
  const topic = applyTemplate(step.params.kafkaTopic || '', vars).trim()
  const key = applyTemplate(step.params.kafkaKey || '', vars)
  const value = applyTemplate(step.params.kafkaValue || '', vars)
  const groupId = applyTemplate(step.params.kafkaGroupId || 'zeus-group', vars).trim()
  const saveAs = (step.params.kafkaSaveAs || 'kafkaResult').trim() || 'kafkaResult'
  if (!isValidVarName(saveAs)) throw new Error(`Invalid variable name: ${saveAs}`)

  const api = requireElectron()
  if (!api.automationKafkaOp) throw new Error('Kafka IPC is unavailable')
  const res = await api.automationKafkaOp({
    op,
    brokers,
    clientId,
    topic,
    key: key || undefined,
    value,
    groupId,
    maxMessages: step.params.kafkaMaxMessages,
    fromBeginning: step.params.kafkaFromBeginning,
    timeoutMs: step.params.kafkaTimeoutMs,
  })
  if (!res.ok) throw new Error(res.error)
  if (op === 'consume_batch') {
    setVar(vars, saveAs, JSON.stringify(res.messages ?? []))
    setVar(vars, `${saveAs}_count`, String(res.count))
    log(`🧱 Kafka consumed ${res.count} message(s) from "${topic}"`)
  } else {
    setVar(vars, saveAs, String(res.count))
    log(`🧱 Kafka produced message to "${topic}"`)
  }
  return {}
}
