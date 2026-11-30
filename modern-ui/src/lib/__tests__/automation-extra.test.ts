import { describe, it, expect, beforeEach } from 'vitest'
import { KV_STORAGE_KEY, runKvOp } from '../automation-kv'
import {
  buildAiRequest,
  buildReportHtml,
  diffLinesLcs,
  executeCompare,
  executeRateLimit,
  parseAiResponse,
} from '../automation-extra-blocks'
import {
  extractEmailBodySnippet,
  normalizeGitStatusPorcelain,
  parseBrowserScript,
  parseKafkaBrokers,
  parseNdjsonLines,
  parsePsOutput,
  parseTasklistCsv,
  splitCliArgs,
} from '../automation-extra-parsers'
import { AutomationStopSignal } from '../automation-template'
import type { AutomationStep } from '../automation-types'

function installLocalStorageFallback(): void {
  if (typeof globalThis.localStorage !== 'undefined') return
  const map = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => { map.set(k, String(v)) },
      removeItem: (k: string) => { map.delete(k) },
      clear: () => { map.clear() },
    },
  })
}

function makeStep(type: AutomationStep['type'], params: AutomationStep['params']): AutomationStep {
  return { id: 'test-step', type, name: type, params }
}

describe('Phase 6: KV store, rate limit, diff, AI prompt, report builder', () => {
  beforeEach(() => {
    installLocalStorageFallback()
    localStorage.removeItem(KV_STORAGE_KEY)
  })

  it('supports KV set, get, incr, append, listKeys, delete, and clearNamespace', () => {
    expect(runKvOp({ op: 'set', namespace: 'demo', key: 'k1', value: 'hello' })).toEqual({ value: 'hello' })
    expect(runKvOp({ op: 'get', namespace: 'demo', key: 'k1' })).toEqual({ value: 'hello' })
    expect(runKvOp({ op: 'append', namespace: 'demo', key: 'k1', value: ' world' })).toEqual({ value: 'hello world' })
    expect(runKvOp({ op: 'incr', namespace: 'demo', key: 'cnt', value: '3' })).toEqual({ value: '3' })
    expect(runKvOp({ op: 'incr', namespace: 'demo', key: 'cnt' })).toEqual({ value: '4' })

    const listed = runKvOp({ op: 'listKeys', namespace: 'demo' })
    expect(JSON.parse(listed.value)).toEqual(['k1', 'cnt'])
    expect(listed.count).toBe(2)

    expect(runKvOp({ op: 'delete', namespace: 'demo', key: 'k1' })).toEqual({ value: 'true' })
    expect(runKvOp({ op: 'clearNamespace', namespace: 'demo' })).toEqual({ value: '1', count: 1 })
    expect(runKvOp({ op: 'get', namespace: 'demo', key: 'cnt' })).toEqual({ value: '' })
  })

  it('enforces sliding-window rate limits with stopSequence and setVar policies', async () => {
    const vars: Record<string, string> = {}
    const logs: string[] = []
    const stepStop = makeStep('RATE_LIMIT', {
      rlMode: 'rateLimit',
      rlKey: 'alerts',
      rlMaxHits: 2,
      rlWindowSec: 60,
      rlOnExceed: 'stopSequence',
      rlSaveAs: 'limited',
    })

    await executeRateLimit(stepStop, vars, (m) => logs.push(m))
    expect(vars.limited).toBe('false')
    await executeRateLimit(stepStop, vars, (m) => logs.push(m))
    expect(vars.limited).toBe('false')
    await expect(executeRateLimit(stepStop, vars, (m) => logs.push(m))).rejects.toBeInstanceOf(AutomationStopSignal)

    const stepSetVar = makeStep('RATE_LIMIT', {
      rlMode: 'rateLimit',
      rlKey: 'alerts',
      rlMaxHits: 2,
      rlWindowSec: 60,
      rlOnExceed: 'setVar',
      rlSaveAs: 'limited',
    })
    await executeRateLimit(stepSetVar, vars, (m) => logs.push(m))
    expect(vars.limited).toBe('true')
  })

  it('computes LCS line diff and normalized JSON compare results', async () => {
    const same = diffLinesLcs('a\nb', 'a\nb')
    expect(same.equal).toBe(true)
    expect(same.added).toBe(0)
    expect(same.removed).toBe(0)

    const changed = diffLinesLcs('alpha\nbeta\ngamma', 'alpha\nbeta2\ngamma\ndelta')
    expect(changed.equal).toBe(false)
    expect(changed.removed).toBe(1)
    expect(changed.added).toBe(2)
    expect(changed.diff).toContain('- beta')
    expect(changed.diff).toContain('+ beta2')
    expect(changed.diff).toContain('+ delta')

    const vars: Record<string, string> = {}
    await executeCompare(
      makeStep('COMPARE', {
        compareMode: 'json',
        compareLeft: '{"b":2,"a":1}',
        compareRight: '{"a":1,"b":2}',
        compareSaveAs: 'cmp',
      }),
      vars,
      () => {},
    )
    expect(vars.cmp_equal).toBe('true')
  })

  it('builds Gemini 3.8 Flash REST requests with x-goog-api-key and parses provider responses', () => {
    const req = buildAiRequest({
      provider: 'gemini',
      model: '',
      apiKey: 'gm-test-key',
      system: 'Be brief',
      prompt: 'Hi',
      jsonMode: true,
    })
    expect(req.url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent')
    expect(req.headers['x-goog-api-key']).toBe('gm-test-key')
    const body = JSON.parse(req.body)
    expect(body.generationConfig.responseMimeType).toBe('application/json')
    expect(body.systemInstruction.parts[0].text).toBe('Be brief')

    const parsedGemini = parseAiResponse(
      'gemini',
      JSON.stringify({
        candidates: [{ content: { parts: [{ text: 'Hello ' }, { text: 'world' }] } }],
        usageMetadata: { totalTokenCount: 42 },
      }),
    )
    expect(parsedGemini).toEqual({ text: 'Hello world', tokens: 42 })

    const parsedOpenAi = parseAiResponse(
      'openai',
      JSON.stringify({ choices: [{ message: { content: 'ok' } }], usage: { total_tokens: 7 } }),
    )
    expect(parsedOpenAi).toEqual({ text: 'ok', tokens: 7 })
  })

  it('builds XSS-escaped HTML reports with sections and JSON tables', () => {
    const html = buildReportHtml({
      title: 'Run <Summary>',
      subtitle: 'Nightly',
      sections: 'Line 1\n\n<script>alert(1)</script>',
      tableJson: JSON.stringify([{ tag: 'E200', count: 5 }]),
    })
    expect(html).toContain('<h1>Run &lt;Summary&gt;</h1>')
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(html).not.toContain('<script>alert(1)')
    expect(html).toContain('<th>tag</th><th>count</th>')
    expect(html).toContain('<td>E200</td><td>5</td>')
  })
})

describe('Phase 7: CLI arg splitting, browser script & system/git/docker parsers', () => {
  it('splits quoted CLI arguments cleanly without shell', () => {
    expect(splitCliArgs('commit -m "fix: handle spaces" --author=\'Ada Lovelace\'')).toEqual([
      'commit',
      '-m',
      'fix: handle spaces',
      '--author=Ada Lovelace',
    ])
    expect(splitCliArgs('')).toEqual([])
  })

  it('parses browser automation line scripts with extraction variables', () => {
    const cmds = parseBrowserScript(`
      # Login flow
      goto https://example.com/login
      type #user admin@example.com
      click button[type="submit"]
      wait .dashboard
      extract h1.welcome -> heading
      extractAttr a.docs href -> docsUrl
      eval document.title -> pageTitle
      screenshot C:\\tmp\\shot.png
    `)
    expect(cmds).toHaveLength(8)
    expect(cmds[0]).toMatchObject({ kind: 'goto', arg1: 'https://example.com/login' })
    expect(cmds[1]).toMatchObject({ kind: 'type', arg1: '#user', arg2: 'admin@example.com' })
    expect(cmds[4]).toMatchObject({ kind: 'extract', arg1: 'h1.welcome', saveAs: 'heading' })
    expect(cmds[5]).toMatchObject({ kind: 'extractAttr', arg1: 'a.docs', arg2: 'href', saveAs: 'docsUrl' })
    expect(cmds[6]).toMatchObject({ kind: 'eval', arg1: 'document.title', saveAs: 'pageTitle' })
  })

  it('parses Windows tasklist CSV and Unix ps output', () => {
    const win = parseTasklistCsv('"node.exe","1234","Console","1","45,120 K"\n"code.exe","99","Console","1","120,000 K"')
    expect(win).toEqual([
      { pid: 1234, name: 'node.exe', memoryKb: 45120 },
      { pid: 99, name: 'code.exe', memoryKb: 120000 },
    ])

    const unix = parsePsOutput('  PID COMMAND         %CPU %MEM\n  421 node            12.5  3.1\n')
    expect(unix).toEqual([{ pid: 421, name: 'node', cpuPercent: 12.5, memPercent: 3.1 }])
  })

  it('parses git status porcelain and docker NDJSON output', () => {
    const git = normalizeGitStatusPorcelain('## main...origin/main\n M src/app.ts\n?? new.ts\n')
    expect(git).toEqual({ branch: 'main', changed: 2, files: [' M src/app.ts', '?? new.ts'] })

    const docker = parseNdjsonLines('{"Names":"web","State":"running"}\n{"Names":"db","State":"exited"}\n')
    expect(docker).toEqual([
      { Names: 'web', State: 'running' },
      { Names: 'db', State: 'exited' },
    ])
  })
})

describe('Phase 8: Email & Kafka parser helpers', () => {
  it('parses Kafka broker lists and extracts RFC822 body snippets', () => {
    expect(parseKafkaBrokers('broker1:9092, broker2:9092\nbroker3:9093')).toEqual([
      'broker1:9092',
      'broker2:9092',
      'broker3:9093',
    ])

    const rawMail = 'From: a@b.com\r\nSubject: Hi\r\n\r\nFirst line\r\nSecond line'
    expect(extractEmailBodySnippet(rawMail)).toBe('First line\nSecond line')
  })
})


