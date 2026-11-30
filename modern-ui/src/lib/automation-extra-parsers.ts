export interface BrowserScriptCommand {
  kind: 'goto' | 'click' | 'type' | 'wait' | 'extract' | 'extractAttr' | 'eval' | 'screenshot'
  arg1: string
  arg2?: string
  saveAs?: string
  line: number
}

/**
 * Quote-aware CLI argument splitter (single quotes, double quotes, backslash escapes).
 * Never uses shell interpolation.
 */
export function splitCliArgs(input: string): string[] {
  const args: string[] = []
  let current = ''
  let inSingle = false
  let inDouble = false
  let escaped = false
  let hasToken = false

  for (let i = 0; i < input.length; i++) {
    const ch = input[i]!
    if (escaped) {
      current += ch
      escaped = false
      hasToken = true
      continue
    }
    if (ch === '\\' && !inSingle) {
      escaped = true
      hasToken = true
      continue
    }
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle
      hasToken = true
      continue
    }
    if (ch === '"' && !inSingle) {
      inDouble = !inDouble
      hasToken = true
      continue
    }
    if (!inSingle && !inDouble && /\s/.test(ch)) {
      if (hasToken) {
        args.push(current)
        current = ''
        hasToken = false
      }
      continue
    }
    current += ch
    hasToken = true
  }
  if (escaped) current += '\\'
  if (hasToken) args.push(current)
  return args
}

function splitOutputArrow(rest: string): { expr: string; saveAs?: string } {
  const match = rest.match(/^(.*?)\s*->\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*$/)
  if (!match) return { expr: rest.trim() }
  return { expr: match[1]!.trim(), saveAs: match[2] }
}

/** Parses line-based browser automation commands (`goto`, `click`, `type`, `wait`, `extract`, `extractAttr`, `eval`, `screenshot`). */
export function parseBrowserScript(script: string): BrowserScriptCommand[] {
  const commands: BrowserScriptCommand[] = []
  const lines = script.replace(/\r\n/g, '\n').split('\n')

  for (let idx = 0; idx < lines.length; idx++) {
    const raw = lines[idx]!.trim()
    if (!raw || raw.startsWith('#') || raw.startsWith('//')) continue
    const lineNo = idx + 1

    const spaceIdx = raw.search(/\s/)
    const cmdRaw = (spaceIdx === -1 ? raw : raw.slice(0, spaceIdx)).toLowerCase()
    const rest = spaceIdx === -1 ? '' : raw.slice(spaceIdx + 1).trim()

    if (cmdRaw === 'goto') {
      if (!rest) throw new Error(`Line ${lineNo}: goto requires a URL`)
      commands.push({ kind: 'goto', arg1: splitCliArgs(rest)[0] ?? rest, line: lineNo })
    } else if (cmdRaw === 'click') {
      if (!rest) throw new Error(`Line ${lineNo}: click requires a CSS selector`)
      commands.push({ kind: 'click', arg1: splitCliArgs(rest)[0] ?? rest, line: lineNo })
    } else if (cmdRaw === 'type') {
      const tokens = splitCliArgs(rest)
      if (tokens.length < 2) throw new Error(`Line ${lineNo}: type requires <selector> <text>`)
      commands.push({ kind: 'type', arg1: tokens[0]!, arg2: tokens.slice(1).join(' '), line: lineNo })
    } else if (cmdRaw === 'wait') {
      if (!rest) throw new Error(`Line ${lineNo}: wait requires ms or CSS selector`)
      commands.push({ kind: 'wait', arg1: splitCliArgs(rest)[0] ?? rest, line: lineNo })
    } else if (cmdRaw === 'extract') {
      const { expr, saveAs } = splitOutputArrow(rest)
      const sel = splitCliArgs(expr)[0] ?? expr
      if (!sel) throw new Error(`Line ${lineNo}: extract requires a CSS selector`)
      commands.push({ kind: 'extract', arg1: sel, saveAs: saveAs || 'extracted', line: lineNo })
    } else if (cmdRaw === 'extractattr') {
      const { expr, saveAs } = splitOutputArrow(rest)
      const tokens = splitCliArgs(expr)
      if (tokens.length < 2) throw new Error(`Line ${lineNo}: extractAttr requires <selector> <attr>`)
      commands.push({ kind: 'extractAttr', arg1: tokens[0]!, arg2: tokens[1]!, saveAs: saveAs || 'extracted', line: lineNo })
    } else if (cmdRaw === 'eval') {
      const { expr, saveAs } = splitOutputArrow(rest)
      if (!expr) throw new Error(`Line ${lineNo}: eval requires a JavaScript expression`)
      commands.push({ kind: 'eval', arg1: expr, saveAs: saveAs || 'evalResult', line: lineNo })
    } else if (cmdRaw === 'screenshot') {
      if (!rest) throw new Error(`Line ${lineNo}: screenshot requires an output path`)
      commands.push({ kind: 'screenshot', arg1: splitCliArgs(rest)[0] ?? rest, line: lineNo })
    } else {
      throw new Error(`Line ${lineNo}: unknown browser command "${cmdRaw}"`)
    }
  }
  return commands
}

export interface ProcessEntry {
  pid: number
  name: string
  memoryKb?: number
  cpuPercent?: number
  memPercent?: number
}

export function parseTasklistCsv(csv: string): ProcessEntry[] {
  const entries: ProcessEntry[] = []
  for (const line of csv.replace(/\r\n/g, '\n').split('\n')) {
    const trimmed = line.trim()
    if (!trimmed) continue
    const cols = trimmed.match(/"([^"]*)"/g)?.map((c) => c.slice(1, -1))
    if (!cols || cols.length < 5) continue
    const pid = parseInt(cols[1]!, 10)
    const memDigits = cols[4]!.replace(/[^\d]/g, '')
    const memoryKb = parseInt(memDigits, 10)
    if (Number.isFinite(pid)) {
      entries.push({
        pid,
        name: cols[0]!,
        memoryKb: Number.isFinite(memoryKb) ? memoryKb : undefined,
      })
    }
  }
  return entries
}

export function parsePsOutput(out: string): ProcessEntry[] {
  const entries: ProcessEntry[] = []
  const lines = out.replace(/\r\n/g, '\n').split('\n').slice(1)
  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed) continue
    const m = trimmed.match(/^(\d+)\s+(\S+)\s+([\d.]+)\s+([\d.]+)$/)
    if (!m) continue
    entries.push({
      pid: parseInt(m[1]!, 10),
      name: m[2]!,
      cpuPercent: parseFloat(m[3]!),
      memPercent: parseFloat(m[4]!),
    })
  }
  return entries
}

export function normalizeGitStatusPorcelain(stdout: string): {
  branch: string
  changed: number
  files: string[]
} {
  const lines = stdout.replace(/\r\n/g, '\n').split('\n').filter(Boolean)
  let branch = ''
  const files: string[] = []
  for (const line of lines) {
    if (line.startsWith('## ')) {
      const rest = line.slice(3)
      branch = rest.split('...')[0]?.trim() || rest.trim()
    } else {
      files.push(line)
    }
  }
  return { branch, changed: files.length, files }
}

export function parseNdjsonLines(stdout: string): Record<string, unknown>[] {
  const rows: Record<string, unknown>[] = []
  for (const line of stdout.replace(/\r\n/g, '\n').split('\n')) {
    const trimmed = line.trim()
    if (!trimmed) continue
    try {
      const obj = JSON.parse(trimmed)
      if (obj && typeof obj === 'object') rows.push(obj as Record<string, unknown>)
    } catch {
      // Ignore malformed lines
    }
  }
  return rows
}

/** Splits comma- or whitespace-separated Kafka broker host:port pairs. */
export function parseKafkaBrokers(raw: string): string[] {
  return raw
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

/** Extracts a readable body snippet from an RFC822 message source without external MIME parsers. */
export function extractEmailBodySnippet(rawSource: string, maxChars = 4000): string {
  const normalized = rawSource.replace(/\r\n/g, '\n')
  const sep = normalized.indexOf('\n\n')
  const body = sep >= 0 ? normalized.slice(sep + 2) : normalized
  return body.trim().slice(0, maxChars)
}
