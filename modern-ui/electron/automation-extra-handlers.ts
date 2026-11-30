import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { app, BrowserWindow, desktopCapturer, screen } from 'electron'
import {
  extractEmailBodySnippet,
  normalizeGitStatusPorcelain,
  parseBrowserScript,
  parseKafkaBrokers,
  parseNdjsonLines,
  parsePsOutput,
  parseTasklistCsv,
  splitCliArgs,
} from '../src/lib/automation-extra-parsers.js'

const execFileAsync = promisify(execFile)
const MAX_CLI_BYTES = 2 * 1024 * 1024

function clampTimeout(raw: unknown, def = 15_000, max = 120_000): number {
  const n = Number(raw)
  if (!Number.isFinite(n)) return def
  return Math.min(max, Math.max(500, Math.floor(n)))
}

async function sampleCpuPercent(): Promise<{ cores: number; usagePercent: number; model: string }> {
  const snap = () =>
    os.cpus().map((c) => {
      const total = Object.values(c.times).reduce((a, b) => a + b, 0)
      return { idle: c.times.idle, total }
    })
  const start = snap()
  await new Promise((r) => setTimeout(r, 500))
  const end = snap()
  let idleDiff = 0
  let totalDiff = 0
  for (let i = 0; i < Math.min(start.length, end.length); i++) {
    idleDiff += end[i]!.idle - start[i]!.idle
    totalDiff += end[i]!.total - start[i]!.total
  }
  const usagePercent = totalDiff > 0 ? Math.round(((totalDiff - idleDiff) / totalDiff) * 1000) / 10 : 0
  const cpus = os.cpus()
  return {
    cores: cpus.length,
    usagePercent,
    model: cpus[0]?.model || 'unknown',
  }
}

export async function runSystemInfo(payload: {
  metric: 'summary' | 'cpu' | 'memory' | 'disk' | 'processes' | 'network' | 'publicIp'
  diskPath?: string
}): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; error: string }> {
  try {
    const metric = payload.metric || 'summary'
    const out: Record<string, unknown> = {
      platform: os.platform(),
      arch: os.arch(),
      hostname: os.hostname(),
      uptimeSec: Math.round(os.uptime()),
    }

    if (metric === 'cpu' || metric === 'summary') {
      out.cpu = await sampleCpuPercent()
    }
    if (metric === 'memory' || metric === 'summary') {
      const total = os.totalmem()
      const free = os.freemem()
      const used = total - free
      out.memory = {
        totalBytes: total,
        freeBytes: free,
        usedBytes: used,
        usedPercent: total > 0 ? Math.round((used / total) * 1000) / 10 : 0,
      }
    }
    if (metric === 'disk' || metric === 'summary') {
      const target = (payload.diskPath || '').trim() || (process.platform === 'win32' ? 'C:\\' : '/')
      try {
        const st = await fs.promises.statfs(target)
        const totalBytes = st.bsize * st.blocks
        const freeBytes = st.bsize * st.bfree
        const usedBytes = Math.max(0, totalBytes - freeBytes)
        out.disk = {
          path: target,
          totalBytes,
          freeBytes,
          usedBytes,
          usedPercent: totalBytes > 0 ? Math.round((usedBytes / totalBytes) * 1000) / 10 : 0,
        }
      } catch (err) {
        if (metric === 'disk') throw err
      }
    }
    if (metric === 'network' || metric === 'summary') {
      const ifaces = os.networkInterfaces()
      const addrs: { iface: string; family: string; address: string; mac: string }[] = []
      for (const [iface, list] of Object.entries(ifaces)) {
        for (const item of list ?? []) {
          if (!item.internal) {
            addrs.push({ iface, family: item.family, address: item.address, mac: item.mac })
          }
        }
      }
      out.network = addrs
    }
    if (metric === 'processes') {
      if (process.platform === 'win32') {
        const { stdout } = await execFileAsync('tasklist', ['/fo', 'csv', '/nh'], {
          timeout: 10_000,
          windowsHide: true,
          maxBuffer: MAX_CLI_BYTES,
        })
        const list = parseTasklistCsv(stdout).slice(0, 100)
        out.processes = list
        out.processCount = list.length
      } else {
        const { stdout } = await execFileAsync('ps', ['-eo', 'pid,comm,%cpu,%mem'], {
          timeout: 10_000,
          maxBuffer: MAX_CLI_BYTES,
        })
        const list = parsePsOutput(stdout).slice(0, 100)
        out.processes = list
        out.processCount = list.length
      }
    }
    if (metric === 'publicIp') {
      const res = await fetch('https://api.ipify.org?format=json', {
        signal: AbortSignal.timeout(8000),
      })
      if (!res.ok) throw new Error(`ipify returned HTTP ${res.status}`)
      const json = (await res.json()) as { ip?: string }
      out.publicIp = json.ip || ''
    }

    return { ok: true, data: out }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export async function runGitCommand(payload: {
  op: 'status' | 'pull' | 'push' | 'commit' | 'checkout' | 'log' | 'diff' | 'custom'
  repoPath: string
  branch?: string
  message?: string
  customArgs?: string
  timeoutMs?: number
}): Promise<{ ok: true; stdout: string; stderr: string; branch?: string; changed?: number } | { ok: false; error: string }> {
  const repoPath = (payload.repoPath || '').trim()
  if (!repoPath) return { ok: false, error: 'Git repository path is required' }
  if (!fs.existsSync(repoPath)) return { ok: false, error: `Repository path not found: ${repoPath}` }

  const timeout = clampTimeout(payload.timeoutMs, 30_000, 180_000)
  const branch = (payload.branch || '').trim()
  const message = (payload.message || '').trim()

  let args: string[]
  switch (payload.op) {
    case 'status':
      args = ['status', '--porcelain=v1', '-b']
      break
    case 'pull':
      args = branch ? ['pull', 'origin', branch] : ['pull']
      break
    case 'push':
      args = branch ? ['push', 'origin', branch] : ['push']
      break
    case 'commit':
      if (!message) return { ok: false, error: 'Git commit message is required' }
      args = ['commit', '-m', message]
      break
    case 'checkout':
      if (!branch) return { ok: false, error: 'Git branch name is required' }
      args = ['checkout', branch]
      break
    case 'log':
      args = ['log', '-n', '20', '--oneline']
      break
    case 'diff':
      args = ['diff', '--stat']
      break
    case 'custom':
      args = splitCliArgs(payload.customArgs || '')
      if (args.length === 0) return { ok: false, error: 'Git custom arguments are required' }
      break
    default:
      return { ok: false, error: `Unsupported git operation: ${String(payload.op)}` }
  }

  try {
    const { stdout, stderr } = await execFileAsync('git', args, {
      cwd: repoPath,
      timeout,
      windowsHide: true,
      maxBuffer: MAX_CLI_BYTES,
    })
    if (payload.op === 'status') {
      const parsed = normalizeGitStatusPorcelain(stdout)
      return { ok: true, stdout: stdout.trim(), stderr: stderr.trim(), branch: parsed.branch, changed: parsed.changed }
    }
    return { ok: true, stdout: stdout.trim(), stderr: stderr.trim() }
  } catch (err: unknown) {
    const e = err as { stderr?: string; stdout?: string; message?: string }
    const detail = (e.stderr || e.stdout || e.message || String(err)).trim()
    return { ok: false, error: detail }
  }
}

export async function runDockerCommand(payload: {
  op: 'ps' | 'logs' | 'start' | 'stop' | 'restart' | 'exec' | 'stats' | 'custom'
  container?: string
  command?: string
  tail?: number
  customArgs?: string
  timeoutMs?: number
}): Promise<{ ok: true; stdout: string; stderr: string; rows?: Record<string, unknown>[] } | { ok: false; error: string }> {
  const container = (payload.container || '').trim()
  const timeout = clampTimeout(payload.timeoutMs, 30_000, 180_000)
  const tailLines = Math.min(5000, Math.max(1, Math.floor(Number(payload.tail ?? 100))))

  let args: string[]
  switch (payload.op) {
    case 'ps':
      args = ['ps', '-a', '--format', '{{json .}}']
      break
    case 'logs':
      if (!container) return { ok: false, error: 'Docker container name/ID is required' }
      args = ['logs', '--tail', String(tailLines), container]
      break
    case 'start':
    case 'stop':
    case 'restart':
      if (!container) return { ok: false, error: 'Docker container name/ID is required' }
      args = [payload.op, container]
      break
    case 'exec': {
      if (!container) return { ok: false, error: 'Docker container name/ID is required' }
      const cmdArgs = splitCliArgs(payload.command || '')
      if (cmdArgs.length === 0) return { ok: false, error: 'Docker exec command is required' }
      args = ['exec', container, ...cmdArgs]
      break
    }
    case 'stats':
      args = ['stats', '--no-stream', '--format', '{{json .}}', ...(container ? [container] : [])]
      break
    case 'custom':
      args = splitCliArgs(payload.customArgs || '')
      if (args.length === 0) return { ok: false, error: 'Docker custom arguments are required' }
      break
    default:
      return { ok: false, error: `Unsupported docker operation: ${String(payload.op)}` }
  }

  try {
    const { stdout, stderr } = await execFileAsync('docker', args, {
      timeout,
      windowsHide: true,
      maxBuffer: MAX_CLI_BYTES,
    })
    const rows = payload.op === 'ps' || payload.op === 'stats' ? parseNdjsonLines(stdout) : undefined
    return { ok: true, stdout: stdout.trim(), stderr: stderr.trim(), rows }
  } catch (err: unknown) {
    const e = err as { stderr?: string; stdout?: string; message?: string }
    const detail = (e.stderr || e.stdout || e.message || String(err)).trim()
    return { ok: false, error: detail }
  }
}

export async function captureDesktopScreenshot(payload: {
  displayIndex?: number
  outputPath?: string
}): Promise<{ ok: true; path: string; width: number; height: number } | { ok: false; error: string }> {
  try {
    const displays = screen.getAllDisplays()
    const idx = Math.min(Math.max(0, Math.floor(Number(payload.displayIndex ?? 0))), Math.max(0, displays.length - 1))
    const targetDisplay = displays[idx]
    const w = Math.round((targetDisplay?.size.width ?? 1920) * (targetDisplay?.scaleFactor ?? 1))
    const h = Math.round((targetDisplay?.size.height ?? 1080) * (targetDisplay?.scaleFactor ?? 1))

    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: Math.max(320, w), height: Math.max(240, h) },
    })
    const src = (targetDisplay ? sources.find((s) => s.display_id === String(targetDisplay.id)) : undefined) ?? sources[idx] ?? sources[0]
    if (!src) return { ok: false, error: 'No screen capture sources available' }

    const png = src.thumbnail.toPNG()
    const size = src.thumbnail.getSize()
    const outPath = (payload.outputPath || '').trim() || path.join(app.getPath('pictures'), `zeus-screenshot-${Date.now()}.png`)
    await fs.promises.mkdir(path.dirname(outPath), { recursive: true })
    await fs.promises.writeFile(outPath, png)
    return { ok: true, path: outPath, width: size.width, height: size.height }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export async function getDesktopRecordSource(payload: {
  displayIndex?: number
}): Promise<{ ok: true; sourceId: string; name: string } | { ok: false; error: string }> {
  try {
    const sources = await desktopCapturer.getSources({ types: ['screen'] })
    if (sources.length === 0) return { ok: false, error: 'No screen capture sources available' }
    const idx = Math.min(Math.max(0, Math.floor(Number(payload.displayIndex ?? 0))), sources.length - 1)
    const src = sources[idx]!
    return { ok: true, sourceId: src.id, name: src.name }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export async function saveDesktopRecording(payload: {
  outputPath?: string
  base64: string
}): Promise<{ ok: true; path: string; bytes: number } | { ok: false; error: string }> {
  try {
    const buf = Buffer.from(payload.base64, 'base64')
    const outPath = (payload.outputPath || '').trim() || path.join(app.getPath('videos'), `zeus-recording-${Date.now()}.webm`)
    await fs.promises.mkdir(path.dirname(outPath), { recursive: true })
    await fs.promises.writeFile(outPath, buf)
    return { ok: true, path: outPath, bytes: buf.length }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export async function runBrowserAutomation(payload: {
  initialUrl?: string
  script: string
  headless?: boolean
  timeoutMs?: number
}): Promise<{ ok: true; url: string; title: string; extracted: Record<string, string>; screenshots: string[] } | { ok: false; error: string }> {
  const timeoutMs = clampTimeout(payload.timeoutMs, 30_000, 180_000)
  const deadline = Date.now() + timeoutMs
  let commands
  try {
    commands = parseBrowserScript(payload.script || '')
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }

  let win: BrowserWindow | null = null
  try {
    win = new BrowserWindow({
      show: payload.headless === false,
      width: 1280,
      height: 800,
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        partition: 'automation-browser',
      },
    })

    const loadWithTimeout = async (url: string) => {
      const rem = Math.max(1000, deadline - Date.now())
      await Promise.race([
        win!.loadURL(url),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error(`Navigation timed out: ${url}`)), rem)),
      ])
    }

    if (payload.initialUrl?.trim()) {
      await loadWithTimeout(payload.initialUrl.trim())
    }

    const extracted: Record<string, string> = {}
    const screenshots: string[] = []

    for (const cmd of commands) {
      if (Date.now() > deadline) throw new Error('Browser automation script timed out')
      if (cmd.kind === 'goto') {
        await loadWithTimeout(cmd.arg1)
      } else if (cmd.kind === 'click') {
        await win.webContents.executeJavaScript(
          `(() => { const el = document.querySelector(${JSON.stringify(cmd.arg1)}); if (!el) throw new Error('Click target not found: ' + ${JSON.stringify(cmd.arg1)}); el.click(); })()`,
        )
      } else if (cmd.kind === 'type') {
        await win.webContents.executeJavaScript(
          `(() => { const el = document.querySelector(${JSON.stringify(cmd.arg1)}); if (!el) throw new Error('Type target not found: ' + ${JSON.stringify(cmd.arg1)}); el.focus(); if ('value' in el) { el.value = ${JSON.stringify(cmd.arg2 ?? '')}; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); } })()`,
        )
      } else if (cmd.kind === 'wait') {
        const ms = Number(cmd.arg1)
        if (/^\d+$/.test(cmd.arg1) && Number.isFinite(ms)) {
          await new Promise((r) => setTimeout(r, Math.min(60_000, Math.max(0, ms))))
        } else {
          while (Date.now() < deadline) {
            const found = await win.webContents.executeJavaScript(
              `Boolean(document.querySelector(${JSON.stringify(cmd.arg1)}))`,
            )
            if (found) break
            await new Promise((r) => setTimeout(r, 150))
          }
        }
      } else if (cmd.kind === 'extract') {
        const val = await win.webContents.executeJavaScript(
          `(() => { const el = document.querySelector(${JSON.stringify(cmd.arg1)}); return el ? (el.textContent || '').trim() : ''; })()`,
        )
        extracted[cmd.saveAs || 'extracted'] = String(val ?? '')
      } else if (cmd.kind === 'extractAttr') {
        const val = await win.webContents.executeJavaScript(
          `(() => { const el = document.querySelector(${JSON.stringify(cmd.arg1)}); return el ? (el.getAttribute(${JSON.stringify(cmd.arg2 ?? '')}) ?? '') : ''; })()`,
        )
        extracted[cmd.saveAs || 'extracted'] = String(val ?? '')
      } else if (cmd.kind === 'eval') {
        const val = await win.webContents.executeJavaScript(`Promise.resolve((() => (${cmd.arg1}))())`)
        extracted[cmd.saveAs || 'evalResult'] =
          val === undefined || val === null ? '' : typeof val === 'string' ? val : JSON.stringify(val)
      } else if (cmd.kind === 'screenshot') {
        const img = await win.webContents.capturePage()
        await fs.promises.mkdir(path.dirname(cmd.arg1), { recursive: true })
        await fs.promises.writeFile(cmd.arg1, img.toPNG())
        screenshots.push(cmd.arg1)
      }
    }

    const finalUrl = win.webContents.getURL()
    const title = win.webContents.getTitle()
    return { ok: true, url: finalUrl, title, extracted, screenshots }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  } finally {
    if (win && !win.isDestroyed()) {
      win.destroy()
    }
  }
}

export async function runSpreadsheetOp(payload: {
  op: 'read' | 'write' | 'append'
  filePath: string
  sheetName?: string
  dataJson?: string
}): Promise<{ ok: true; data?: Record<string, unknown>[]; rowCount: number } | { ok: false; error: string }> {
  const filePath = (payload.filePath || '').trim()
  if (!filePath) return { ok: false, error: 'Excel file path is required' }

  try {
    const ExcelJS = (await import('exceljs')).default
    const wb = new ExcelJS.Workbook()
    const sheetTitle = (payload.sheetName || '').trim() || 'Sheet1'

    if (payload.op === 'read') {
      if (!fs.existsSync(filePath)) return { ok: false, error: `Excel file not found: ${filePath}` }
      await wb.xlsx.readFile(filePath)
      const ws = (payload.sheetName?.trim() ? wb.getWorksheet(payload.sheetName.trim()) : undefined) ?? wb.worksheets[0]
      if (!ws) return { ok: true, data: [], rowCount: 0 }

      const headers: string[] = []
      const rows: Record<string, unknown>[] = []
      ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
        const vals = (row.values as unknown[]).slice(1)
        if (rowNumber === 1) {
          vals.forEach((v, i) => headers.push(String(v ?? `col${i + 1}`).trim() || `col${i + 1}`))
          return
        }
        const obj: Record<string, unknown> = {}
        const maxCols = Math.max(headers.length, vals.length)
        for (let c = 0; c < maxCols; c++) {
          const key = headers[c] ?? `col${c + 1}`
          const cellVal = vals[c]
          obj[key] =
            cellVal && typeof cellVal === 'object' && 'result' in (cellVal as Record<string, unknown>)
              ? (cellVal as { result: unknown }).result
              : cellVal ?? ''
        }
        rows.push(obj)
      })
      return { ok: true, data: rows, rowCount: rows.length }
    }

    const parsed = JSON.parse(payload.dataJson || '[]')
    if (!Array.isArray(parsed)) return { ok: false, error: 'Spreadsheet data must be a JSON array' }

    if (payload.op === 'append' && fs.existsSync(filePath)) {
      await wb.xlsx.readFile(filePath)
    }

    let ws = wb.getWorksheet(sheetTitle)
    const isNewSheet = !ws
    if (!ws) ws = wb.addWorksheet(sheetTitle)

    if (payload.op === 'write' && !isNewSheet) {
      wb.removeWorksheet(ws.id)
      ws = wb.addWorksheet(sheetTitle)
    }

    if (parsed.length > 0) {
      if (Array.isArray(parsed[0])) {
        for (const r of parsed) {
          if (Array.isArray(r)) ws.addRow(r)
        }
      } else {
        const existingHeaderRow = ws.rowCount >= 1 ? (ws.getRow(1).values as unknown[]).slice(1).map(String).filter(Boolean) : []
        const keys =
          existingHeaderRow.length > 0
            ? existingHeaderRow
            : Array.from(
                parsed.reduce<Set<string>>((acc, item) => {
                  if (item && typeof item === 'object') Object.keys(item as Record<string, unknown>).forEach((k) => acc.add(k))
                  return acc
                }, new Set()),
              )
        if (ws.rowCount === 0 && keys.length > 0) ws.addRow(keys)
        for (const item of parsed) {
          const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>
          ws.addRow(keys.map((k) => obj[k] ?? ''))
        }
      }
    }

    await fs.promises.mkdir(path.dirname(filePath), { recursive: true })
    await wb.xlsx.writeFile(filePath)
    return { ok: true, rowCount: parsed.length }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export async function runArchiveOp(payload: {
  op: 'zip' | 'unzip' | 'list'
  sourcePath: string
  destPath?: string
}): Promise<{ ok: true; count: number; entries?: string[]; destPath?: string } | { ok: false; error: string }> {
  const sourcePath = (payload.sourcePath || '').trim()
  if (!sourcePath) return { ok: false, error: 'Archive source path is required' }
  if (!fs.existsSync(sourcePath)) return { ok: false, error: `Source path not found: ${sourcePath}` }

  try {
    const JSZip = (await import('jszip')).default

    if (payload.op === 'list' || payload.op === 'unzip') {
      const buf = await fs.promises.readFile(sourcePath)
      const zip = await JSZip.loadAsync(buf)
      const entries = Object.keys(zip.files)
      if (payload.op === 'list') {
        return { ok: true, count: entries.length, entries }
      }
      const destPath = (payload.destPath || '').trim()
      if (!destPath) return { ok: false, error: 'Unzip destination directory is required' }
      const destRoot = path.resolve(destPath)
      const rootPrefix = destRoot.endsWith(path.sep) ? destRoot : destRoot + path.sep
      await fs.promises.mkdir(destRoot, { recursive: true })

      let count = 0
      for (const [entryName, zipEntry] of Object.entries(zip.files)) {
        const target = path.resolve(destRoot, entryName)
        if (target !== destRoot && !target.startsWith(rootPrefix)) {
          return { ok: false, error: `Refusing unsafe zip entry path: ${entryName}` }
        }
        if (zipEntry.dir) {
          await fs.promises.mkdir(target, { recursive: true })
        } else {
          await fs.promises.mkdir(path.dirname(target), { recursive: true })
          const content = await zipEntry.async('nodebuffer')
          await fs.promises.writeFile(target, content)
          count++
        }
      }
      return { ok: true, count, destPath: destRoot }
    }

    // op === 'zip'
    const destPath = (payload.destPath || '').trim() || `${sourcePath}.zip`
    const zip = new JSZip()
    let count = 0
    const st = await fs.promises.stat(sourcePath)
    if (st.isFile()) {
      zip.file(path.basename(sourcePath), await fs.promises.readFile(sourcePath))
      count = 1
    } else if (st.isDirectory()) {
      const walk = async (dir: string, relBase: string) => {
        const items = await fs.promises.readdir(dir, { withFileTypes: true })
        for (const it of items) {
          const full = path.join(dir, it.name)
          const rel = relBase ? `${relBase}/${it.name}` : it.name
          if (it.isDirectory()) {
            await walk(full, rel)
          } else if (it.isFile()) {
            zip.file(rel, await fs.promises.readFile(full))
            count++
          }
        }
      }
      await walk(sourcePath, '')
    }
    const outBuf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
    await fs.promises.mkdir(path.dirname(destPath), { recursive: true })
    await fs.promises.writeFile(destPath, outBuf)
    return { ok: true, count, destPath }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export async function exportReportPdf(payload: {
  html: string
  outputPath?: string
}): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  let win: BrowserWindow | null = null
  try {
    win = new BrowserWindow({
      show: false,
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    })
    await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(payload.html || '')}`)
    const pdfBuf = await win.webContents.printToPDF({ printBackground: true })
    const outPath = (payload.outputPath || '').trim() || path.join(app.getPath('documents'), `zeus-report-${Date.now()}.pdf`)
    await fs.promises.mkdir(path.dirname(outPath), { recursive: true })
    await fs.promises.writeFile(outPath, pdfBuf)
    return { ok: true, path: outPath }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  } finally {
    if (win && !win.isDestroyed()) {
      win.destroy()
    }
  }
}

export interface EmailMessageSummary {
  uid: number
  from: string
  subject: string
  date: string
  text: string
}

export async function runEmailSend(payload: {
  host: string
  port?: number
  secure?: boolean
  user?: string
  pass?: string
  from: string
  to: string
  subject: string
  body: string
  isHtml?: boolean
  attachments?: string[]
  timeoutMs?: number
}): Promise<{ ok: true; messageId: string; accepted: string[] } | { ok: false; error: string }> {
  const host = (payload.host || '').trim()
  const from = (payload.from || payload.user || '').trim()
  const to = (payload.to || '').trim()
  if (!host) return { ok: false, error: 'SMTP host is required' }
  if (!from) return { ok: false, error: 'From address is required' }
  if (!to) return { ok: false, error: 'Recipient (To) is required' }

  const port = Math.min(65535, Math.max(1, Number(payload.port) || 587))
  const timeoutMs = clampTimeout(payload.timeoutMs, 20_000, 120_000)
  const nodemailer = (await import('nodemailer')).default
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: Boolean(payload.secure ?? port === 465),
    auth: payload.user?.trim() ? { user: payload.user.trim(), pass: payload.pass ?? '' } : undefined,
    connectionTimeout: timeoutMs,
    greetingTimeout: timeoutMs,
    socketTimeout: timeoutMs,
  })

  try {
    const attachments = (payload.attachments ?? [])
      .map((p) => p.trim())
      .filter(Boolean)
      .map((filePath) => ({ path: filePath }))
    const info = await transporter.sendMail({
      from,
      to,
      subject: payload.subject ?? '',
      ...(payload.isHtml ? { html: payload.body ?? '' } : { text: payload.body ?? '' }),
      ...(attachments.length > 0 ? { attachments } : {}),
    })
    return {
      ok: true,
      messageId: String(info.messageId || ''),
      accepted: Array.isArray(info.accepted) ? info.accepted.map(String) : [],
    }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  } finally {
    transporter.close()
  }
}

export async function runEmailFetch(payload: {
  host: string
  port?: number
  secure?: boolean
  user: string
  pass: string
  mailbox?: string
  unseenOnly?: boolean
  subjectFilter?: string
  limit?: number
  sinceUid?: number
  timeoutMs?: number
}): Promise<{ ok: true; messages: EmailMessageSummary[]; highestUid: number } | { ok: false; error: string }> {
  const host = (payload.host || '').trim()
  const user = (payload.user || '').trim()
  if (!host) return { ok: false, error: 'IMAP host is required' }
  if (!user) return { ok: false, error: 'IMAP username is required' }

  const port = Math.min(65535, Math.max(1, Number(payload.port) || 993))
  const mailbox = (payload.mailbox || 'INBOX').trim() || 'INBOX'
  const limit = Math.min(50, Math.max(1, Math.floor(Number(payload.limit ?? 10))))
  const timeoutMs = clampTimeout(payload.timeoutMs, 20_000, 120_000)

  const { ImapFlow } = await import('imapflow')
  const client = new ImapFlow({
    host,
    port,
    secure: payload.secure !== false,
    auth: { user, pass: payload.pass ?? '' },
    logger: false,
    connectionTimeout: timeoutMs,
    greetingTimeout: timeoutMs,
    socketTimeout: timeoutMs,
  })

  try {
    await client.connect()
    const lock = await client.getMailboxLock(mailbox)
    try {
      const messages: EmailMessageSummary[] = []
      let highestUid = payload.sinceUid ?? 0
      const subjNeedle = (payload.subjectFilter || '').trim().toLowerCase()

      if (payload.sinceUid !== undefined && payload.sinceUid >= 0) {
        const range = `${payload.sinceUid + 1}:*`
        for await (const msg of client.fetch(range, { uid: true, envelope: true, source: true }, { uid: true })) {
          if (msg.uid <= payload.sinceUid) continue
          if (msg.uid > highestUid) highestUid = msg.uid
          const subj = msg.envelope?.subject || ''
          if (subjNeedle && !subj.toLowerCase().includes(subjNeedle)) continue
          const fromAddr = msg.envelope?.from?.[0]?.address || msg.envelope?.from?.[0]?.name || ''
          const text = msg.source ? extractEmailBodySnippet(msg.source.toString('utf8')) : ''
          messages.push({
            uid: msg.uid,
            from: String(fromAddr),
            subject: subj,
            date: msg.envelope?.date ? new Date(msg.envelope.date).toISOString() : '',
            text,
          })
          if (messages.length >= limit) break
        }
      } else {
        const searchCriteria = payload.unseenOnly ? { seen: false } : { all: true }
        const uidsResult = await client.search(searchCriteria, { uid: true })
        const uids = Array.isArray(uidsResult) ? uidsResult : []
        const tail = uids.slice(-limit)
        if (tail.length > 0) {
          for await (const msg of client.fetch(tail, { uid: true, envelope: true, source: true }, { uid: true })) {
            if (msg.uid > highestUid) highestUid = msg.uid
            const subj = msg.envelope?.subject || ''
            if (subjNeedle && !subj.toLowerCase().includes(subjNeedle)) continue
            const fromAddr = msg.envelope?.from?.[0]?.address || msg.envelope?.from?.[0]?.name || ''
            const text = msg.source ? extractEmailBodySnippet(msg.source.toString('utf8')) : ''
            messages.push({
              uid: msg.uid,
              from: String(fromAddr),
              subject: subj,
              date: msg.envelope?.date ? new Date(msg.envelope.date).toISOString() : '',
              text,
            })
          }
        }
      }

      return { ok: true, messages, highestUid }
    } finally {
      lock.release()
    }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  } finally {
    await client.logout().catch(() => client.close())
  }
}

export async function runMqttOp(payload: {
  op: 'publish' | 'subscribe_one' | 'request_reply'
  url: string
  username?: string
  password?: string
  topic: string
  replyTopic?: string
  message?: string
  qos?: 0 | 1 | 2
  retain?: boolean
  timeoutMs?: number
}): Promise<{ ok: true; topic: string; message: string } | { ok: false; error: string }> {
  const url = (payload.url || '').trim()
  const topic = (payload.topic || '').trim()
  if (!url) return { ok: false, error: 'MQTT broker URL is required' }
  if (!topic) return { ok: false, error: 'MQTT topic is required' }

  const qos = (payload.qos === 1 || payload.qos === 2 ? payload.qos : 0) as 0 | 1 | 2
  const timeoutMs = clampTimeout(payload.timeoutMs, 15_000, 120_000)
  const mqtt = await import('mqtt')

  const client = mqtt.connect(url, {
    username: payload.username?.trim() || undefined,
    password: payload.password || undefined,
    connectTimeout: timeoutMs,
    reconnectPeriod: 0,
  })

  try {
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error(`MQTT connect timed out after ${timeoutMs}ms`)), timeoutMs)
      client.once('connect', () => { clearTimeout(t); resolve() })
      client.once('error', (err) => { clearTimeout(t); reject(err) })
    })

    if (payload.op === 'publish') {
      await client.publishAsync(topic, payload.message ?? '', { qos, retain: Boolean(payload.retain) })
      return { ok: true, topic, message: payload.message ?? '' }
    }

    const listenTopic = payload.op === 'request_reply' ? (payload.replyTopic || '').trim() || topic : topic
    const msgPromise = new Promise<{ topic: string; message: string }>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error(`MQTT timed out waiting for message on ${listenTopic}`)), timeoutMs)
      client.once('message', (recTopic, buf) => {
        clearTimeout(t)
        resolve({ topic: recTopic, message: buf.toString('utf8') })
      })
    })
    await client.subscribeAsync(listenTopic, { qos })
    if (payload.op === 'request_reply') {
      await client.publishAsync(topic, payload.message ?? '', { qos, retain: Boolean(payload.retain) })
    }
    const received = await msgPromise
    return { ok: true, topic: received.topic, message: received.message }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  } finally {
    await client.endAsync(true).catch(() => {})
  }
}

export async function runRedisOp(payload: {
  op: 'get' | 'set' | 'del' | 'incr' | 'lpush' | 'rpop' | 'publish' | 'custom'
  url: string
  key?: string
  value?: string
  ttlSec?: number
  customCommand?: string
  customArgs?: string
  timeoutMs?: number
}): Promise<{ ok: true; value: string } | { ok: false; error: string }> {
  const url = (payload.url || '').trim() || 'redis://127.0.0.1:6379'
  const key = (payload.key || '').trim()
  const timeoutMs = clampTimeout(payload.timeoutMs, 10_000, 60_000)

  const Redis = (await import('ioredis')).default
  const client = new Redis(url, {
    connectTimeout: timeoutMs,
    commandTimeout: timeoutMs,
    lazyConnect: true,
    maxRetriesPerRequest: 1,
  })

  try {
    await client.connect()
    let result: unknown
    switch (payload.op) {
      case 'get':
        if (!key) return { ok: false, error: 'Redis key is required' }
        result = await client.get(key)
        break
      case 'set':
        if (!key) return { ok: false, error: 'Redis key is required' }
        if (payload.ttlSec && payload.ttlSec > 0) {
          result = await client.set(key, payload.value ?? '', 'EX', Math.floor(payload.ttlSec))
        } else {
          result = await client.set(key, payload.value ?? '')
        }
        break
      case 'del':
        if (!key) return { ok: false, error: 'Redis key is required' }
        result = await client.del(key)
        break
      case 'incr':
        if (!key) return { ok: false, error: 'Redis key is required' }
        result = await client.incr(key)
        break
      case 'lpush':
        if (!key) return { ok: false, error: 'Redis key is required' }
        result = await client.lpush(key, payload.value ?? '')
        break
      case 'rpop':
        if (!key) return { ok: false, error: 'Redis key is required' }
        result = await client.rpop(key)
        break
      case 'publish':
        if (!key) return { ok: false, error: 'Redis channel name is required' }
        result = await client.publish(key, payload.value ?? '')
        break
      case 'custom': {
        const cmd = (payload.customCommand || '').trim()
        if (!cmd) return { ok: false, error: 'Redis command name is required' }
        const args = splitCliArgs(payload.customArgs || '')
        result = await client.call(cmd, ...args)
        break
      }
      default:
        return { ok: false, error: `Unsupported Redis operation: ${String(payload.op)}` }
    }
    const serialized =
      result === null || result === undefined
        ? ''
        : typeof result === 'string'
          ? result
          : typeof result === 'number'
            ? String(result)
            : JSON.stringify(result)
    return { ok: true, value: serialized }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  } finally {
    await client.quit().catch(() => client.disconnect())
  }
}

export async function runKafkaOp(payload: {
  op: 'produce' | 'consume_batch'
  brokers: string
  clientId?: string
  topic: string
  key?: string
  value?: string
  groupId?: string
  maxMessages?: number
  fromBeginning?: boolean
  timeoutMs?: number
}): Promise<{ ok: true; messages?: { offset: string; key: string; value: string }[]; count: number } | { ok: false; error: string }> {
  const brokers = parseKafkaBrokers(payload.brokers || '')
  const topic = (payload.topic || '').trim()
  if (brokers.length === 0) return { ok: false, error: 'Kafka brokers are required' }
  if (!topic) return { ok: false, error: 'Kafka topic is required' }

  const timeoutMs = clampTimeout(payload.timeoutMs, 15_000, 120_000)
  const { Kafka, logLevel } = await import('kafkajs')
  const kafka = new Kafka({
    clientId: (payload.clientId || 'zeus-rfid-automation').trim(),
    brokers,
    connectionTimeout: timeoutMs,
    requestTimeout: timeoutMs,
    logLevel: logLevel.NOTHING,
  })

  if (payload.op === 'produce') {
    const producer = kafka.producer()
    try {
      await producer.connect()
      await producer.send({
        topic,
        messages: [{ key: payload.key || undefined, value: payload.value ?? '' }],
      })
      return { ok: true, count: 1 }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    } finally {
      await producer.disconnect().catch(() => {})
    }
  }

  const groupId = (payload.groupId || `zeus-consumer-${Date.now()}`).trim()
  const maxMessages = Math.min(200, Math.max(1, Math.floor(Number(payload.maxMessages ?? 10))))
  const consumer = kafka.consumer({ groupId })
  const messages: { offset: string; key: string; value: string }[] = []

  try {
    await consumer.connect()
    await consumer.subscribe({ topic, fromBeginning: Boolean(payload.fromBeginning) })
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => resolve(), Math.min(timeoutMs, 15_000))
      void consumer.run({
        eachMessage: async ({ message }) => {
          messages.push({
            offset: message.offset,
            key: message.key ? message.key.toString('utf8') : '',
            value: message.value ? message.value.toString('utf8') : '',
          })
          if (messages.length >= maxMessages) {
            clearTimeout(timer)
            resolve()
          }
        },
      }).catch(() => {
        clearTimeout(timer)
        resolve()
      })
    })
    return { ok: true, messages, count: messages.length }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  } finally {
    await consumer.disconnect().catch(() => {})
  }
}
