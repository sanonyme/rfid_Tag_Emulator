import crypto from 'crypto'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { Client as SshClient, type ClientChannel } from 'ssh2'
import {
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { getSftpSessionRaw, sftpDownloadToLocalFile, sftpUploadFromLocalFile } from './sftp-handler.js'
import { getS3SessionRaw, s3DownloadToLocalFile, s3UploadFromLocalFile } from './s3-handler.js'
import { ftpDownloadToLocalFile, ftpUploadFromLocalFile } from './ftp-handler.js'
import { normalizeRemotePath } from '../src/lib/sftp-remote-path.js'
import { uiDirToPrefix, uiPathToKey } from '../src/lib/s3-path.js'

function shellQuote(arg: string): string {
  return `'${arg.replace(/'/g, `'\\''`)}'`
}

function execSshCommand(
  client: SshClient,
  command: string,
  timeoutMs = 30_000,
): Promise<{ stdout: string; stderr: string; code: number }> {
  return new Promise((resolve, reject) => {
    let settled = false
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true
        reject(new Error(`Remote command timed out after ${timeoutMs}ms`))
      }
    }, timeoutMs)

    client.exec(command, (err, stream) => {
      if (err) {
        clearTimeout(timer)
        if (!settled) { settled = true; reject(err) }
        return
      }
      let stdout = ''
      let stderr = ''
      stream.on('data', (chunk: Buffer) => {
        if (stdout.length < 4 * 1024 * 1024) stdout += chunk.toString('utf8')
      })
      stream.stderr.on('data', (chunk: Buffer) => {
        if (stderr.length < 512 * 1024) stderr += chunk.toString('utf8')
      })
      stream.on('close', (code: number | null) => {
        clearTimeout(timer)
        if (!settled) {
          settled = true
          resolve({ stdout, stderr, code: code ?? 0 })
        }
      })
    })
  })
}

// --- 1. Remote Content Search (grep over SSH) ---

export interface SftpGrepMatch {
  path: string
  line: number
  text: string
}

export async function sftpGrep(
  sessionId: string,
  dirPath: string,
  query: string,
  opts?: { regex?: boolean; caseSensitive?: boolean; maxMatches?: number },
): Promise<{ ok: true; matches: SftpGrepMatch[]; truncated: boolean } | { ok: false; error: string }> {
  const raw = getSftpSessionRaw(sessionId)
  if (!raw) return { ok: false, error: 'SFTP session not connected' }
  const q = query.trim()
  if (!q) return { ok: false, error: 'Search query is empty' }

  const root = normalizeRemotePath(dirPath || '/')
  const maxMatches = Math.min(1000, Math.max(10, opts?.maxMatches ?? 300))
  const flags = [
    '-rnI',
    opts?.caseSensitive ? '' : '-i',
    opts?.regex ? '-E' : '-F',
    '-m',
    '50',
  ]
    .filter(Boolean)
    .join(' ')

  const cmd = `grep ${flags} -- ${shellQuote(q)} ${shellQuote(root)} 2>/dev/null | head -n ${maxMatches + 1}`
  try {
    const { stdout } = await execSshCommand(raw.client, cmd, 30_000)
    const lines = stdout.split(/\r?\n/).filter(Boolean)
    const truncated = lines.length > maxMatches
    const matches: SftpGrepMatch[] = []
    for (const rawLine of lines.slice(0, maxMatches)) {
      const m = rawLine.match(/^(.+?):(\d+):(.*)$/)
      if (m) {
        matches.push({
          path: m[1]!,
          line: parseInt(m[2]!, 10) || 1,
          text: m[3]!.slice(0, 400),
        })
      }
    }
    return { ok: true, matches, truncated }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

// --- 2. Remote Compress & Extract ---

export async function sftpArchiveOp(
  sessionId: string,
  payload: {
    op: 'compress' | 'extract'
    paths: string[]
    destPath: string
    format?: 'tar.gz' | 'zip'
  },
): Promise<{ ok: true; output: string } | { ok: false; error: string }> {
  const raw = getSftpSessionRaw(sessionId)
  if (!raw) return { ok: false, error: 'SFTP session not connected' }
  const paths = (payload.paths ?? []).map((p) => normalizeRemotePath(p)).filter(Boolean)
  const dest = normalizeRemotePath(payload.destPath || '')
  if (paths.length === 0 || !dest) return { ok: false, error: 'Source and destination paths are required' }

  try {
    let cmd: string
    if (payload.op === 'compress') {
      const baseDir = path.posix.dirname(paths[0]!)
      const relNames = paths.map((p) => path.posix.relative(baseDir, p) || path.posix.basename(p))
      if (payload.format === 'zip') {
        cmd = `cd ${shellQuote(baseDir)} && zip -r ${shellQuote(dest)} ${relNames.map(shellQuote).join(' ')}`
      } else {
        cmd = `tar -czf ${shellQuote(dest)} -C ${shellQuote(baseDir)} ${relNames.map(shellQuote).join(' ')}`
      }
    } else {
      const src = paths[0]!
      const lower = src.toLowerCase()
      if (lower.endsWith('.zip')) {
        cmd = `mkdir -p ${shellQuote(dest)} && unzip -o ${shellQuote(src)} -d ${shellQuote(dest)}`
      } else {
        cmd = `mkdir -p ${shellQuote(dest)} && tar -xzf ${shellQuote(src)} -C ${shellQuote(dest)}`
      }
    }
    const { stdout, stderr, code } = await execSshCommand(raw.client, cmd, 120_000)
    if (code !== 0) {
      return { ok: false, error: (stderr || stdout || `Command exited with code ${code}`).trim() }
    }
    return { ok: true, output: (stdout || stderr || 'Done').trim() }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

// --- 3. Live Remote Log Tail (tail -f) ---

const activeTails = new Map<string, ClientChannel>()

export function sftpTailStart(
  sessionId: string,
  tailId: string,
  remotePath: string,
  initialLines: number,
  onData: (chunk: string) => void,
  onEnd: (reason?: string) => void,
): Promise<{ ok: true } | { ok: false; error: string }> {
  sftpTailStop(tailId)
  const raw = getSftpSessionRaw(sessionId)
  if (!raw) return Promise.resolve({ ok: false, error: 'SFTP session not connected' })

  const p = normalizeRemotePath(remotePath)
  const lines = Math.min(2000, Math.max(10, Math.floor(initialLines || 120)))
  const cmd = `tail -n ${lines} -f ${shellQuote(p)}`

  return new Promise((resolve) => {
    raw.client.exec(cmd, (err, stream) => {
      if (err) {
        resolve({ ok: false, error: err.message || 'Failed to start tail' })
        return
      }
      activeTails.set(tailId, stream)
      stream.on('data', (chunk: Buffer) => onData(chunk.toString('utf8')))
      stream.stderr.on('data', (chunk: Buffer) => onData(`[stderr] ${chunk.toString('utf8')}`))
      stream.on('close', () => {
        activeTails.delete(tailId)
        onEnd('Stream closed')
      })
      resolve({ ok: true })
    })
  })
}

export function sftpTailStop(tailId: string): void {
  const ch = activeTails.get(tailId)
  if (!ch) return
  activeTails.delete(tailId)
  try {
    ch.signal?.('TERM')
    ch.close()
  } catch {
    /* ignore */
  }
}

// --- 4. Remote Disk Usage (SFTP & S3) ---

export interface DiskUsageEntry {
  name: string
  path: string
  bytes: number
}

export async function sftpDiskUsage(
  sessionId: string,
  dirPath: string,
): Promise<{ ok: true; entries: DiskUsageEntry[]; totalBytes: number } | { ok: false; error: string }> {
  const raw = getSftpSessionRaw(sessionId)
  if (!raw) return { ok: false, error: 'SFTP session not connected' }
  const root = normalizeRemotePath(dirPath || '/')
  const cmd = `du -sk ${shellQuote(root)}/* ${shellQuote(root)}/.[!.]* 2>/dev/null | sort -rn | head -n 60`
  try {
    const { stdout } = await execSshCommand(raw.client, cmd, 30_000)
    const entries: DiskUsageEntry[] = []
    for (const line of stdout.split(/\r?\n/)) {
      const m = line.trim().match(/^(\d+)\s+(.+)$/)
      if (!m) continue
      const bytes = (parseInt(m[1]!, 10) || 0) * 1024
      const full = m[2]!.trim()
      entries.push({ name: path.posix.basename(full), path: full, bytes })
    }
    const totalBytes = entries.reduce((s, e) => s + e.bytes, 0)
    return { ok: true, entries, totalBytes }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

export async function s3DiskUsage(
  sessionId: string,
  dirPath: string,
): Promise<{ ok: true; entries: DiskUsageEntry[]; totalBytes: number } | { ok: false; error: string }> {
  const raw = getS3SessionRaw(sessionId)
  if (!raw) return { ok: false, error: 'S3 session not connected' }
  const prefix = uiDirToPrefix(dirPath || '/', raw.prefix)
  try {
    const sizes = new Map<string, number>()
    let token: string | undefined
    let scanned = 0
    do {
      const res = await raw.client.send(
        new ListObjectsV2Command({
          Bucket: raw.bucket,
          Prefix: prefix || undefined,
          ContinuationToken: token,
          MaxKeys: 1000,
        }),
      )
      for (const obj of res.Contents ?? []) {
        const key = obj.Key ?? ''
        if (!key || key === prefix) continue
        const rel = prefix ? key.slice(prefix.length) : key
        const top = rel.split('/')[0] || rel
        sizes.set(top, (sizes.get(top) ?? 0) + (obj.Size ?? 0))
        scanned++
      }
      token = res.IsTruncated && scanned < 20_000 ? res.NextContinuationToken : undefined
    } while (token)

    const entries: DiskUsageEntry[] = [...sizes.entries()]
      .map(([name, bytes]) => ({
        name,
        path: path.posix.join(dirPath || '/', name),
        bytes,
      }))
      .sort((a, b) => b.bytes - a.bytes)
      .slice(0, 60)

    return { ok: true, entries, totalBytes: entries.reduce((s, e) => s + e.bytes, 0) }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

// --- 5. Remote Symlink ---

export async function sftpCreateSymlink(
  sessionId: string,
  targetPath: string,
  linkPath: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const raw = getSftpSessionRaw(sessionId)
  if (!raw) return { ok: false, error: 'SFTP session not connected' }
  const tgt = normalizeRemotePath(targetPath)
  const lnk = normalizeRemotePath(linkPath)
  return new Promise((resolve) => {
    raw.sftp.symlink(tgt, lnk, (err) => {
      if (err) resolve({ ok: false, error: err.message || 'Symlink failed' })
      else resolve({ ok: true })
    })
  })
}

// --- 6. Pure AWS SigV4 Presigned S3 GET URL Generator ---

function hmac(key: crypto.BinaryLike, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest()
}

function sha256Hex(data: string): string {
  return crypto.createHash('sha256').update(data, 'utf8').digest('hex')
}

function encodeRfc3986(str: string): string {
  return encodeURIComponent(str).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
}

export function buildS3PresignedGetUrl(opts: {
  bucket: string
  key: string
  region: string
  accessKeyId: string
  secretAccessKey: string
  sessionToken?: string
  endpoint?: string
  forcePathStyle?: boolean
  expiresInSec: number
  now?: Date
}): string {
  const expires = Math.min(604_800, Math.max(60, Math.floor(opts.expiresInSec || 3600)))
  const now = opts.now ?? new Date()
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '')
  const dateStamp = amzDate.slice(0, 8)
  const credentialScope = `${dateStamp}/${opts.region}/s3/aws4_request`

  const encodedKey = opts.key
    .split('/')
    .map(encodeRfc3986)
    .join('/')

  let baseUrl: URL
  let canonicalUri: string
  if (opts.endpoint?.trim()) {
    baseUrl = new URL(opts.endpoint.trim())
    const basePath = baseUrl.pathname.replace(/\/+$/, '')
    canonicalUri = `${basePath}/${encodeRfc3986(opts.bucket)}/${encodedKey}`
  } else if (opts.forcePathStyle) {
    baseUrl = new URL(`https://s3.${opts.region}.amazonaws.com`)
    canonicalUri = `/${encodeRfc3986(opts.bucket)}/${encodedKey}`
  } else {
    baseUrl = new URL(`https://${opts.bucket}.s3.${opts.region}.amazonaws.com`)
    canonicalUri = `/${encodedKey}`
  }

  const hostHeader = baseUrl.host
  const queryParams: Array<[string, string]> = [
    ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
    ['X-Amz-Credential', `${opts.accessKeyId}/${credentialScope}`],
    ['X-Amz-Date', amzDate],
    ['X-Amz-Expires', String(expires)],
    ['X-Amz-SignedHeaders', 'host'],
  ]
  if (opts.sessionToken) {
    queryParams.push(['X-Amz-Security-Token', opts.sessionToken])
  }
  queryParams.sort((a, b) => a[0].localeCompare(b[0]))

  const canonicalQuery = queryParams
    .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
    .join('&')

  const canonicalHeaders = `host:${hostHeader}\n`
  const canonicalRequest = [
    'GET',
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    'host',
    'UNSIGNED-PAYLOAD',
  ].join('\n')

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n')

  const kDate = hmac(`AWS4${opts.secretAccessKey}`, dateStamp)
  const kRegion = hmac(kDate, opts.region)
  const kService = hmac(kRegion, 's3')
  const kSigning = hmac(kService, 'aws4_request')
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex')

  return `${baseUrl.protocol}//${hostHeader}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`
}

export async function s3PresignUrl(
  sessionId: string,
  remotePath: string,
  expiresInSec = 3600,
): Promise<{ ok: true; url: string; expiresInSec: number } | { ok: false; error: string }> {
  const raw = getS3SessionRaw(sessionId)
  if (!raw) return { ok: false, error: 'S3 session not connected' }
  const key = uiPathToKey(remotePath, raw.prefix)
  if (!key) return { ok: false, error: 'Invalid object path' }
  try {
    const url = buildS3PresignedGetUrl({
      bucket: raw.bucket,
      key,
      region: raw.region,
      accessKeyId: raw.accessKeyId,
      secretAccessKey: raw.secretAccessKey,
      sessionToken: raw.sessionToken,
      endpoint: raw.endpoint,
      forcePathStyle: raw.forcePathStyle,
      expiresInSec,
    })
    return { ok: true, url, expiresInSec }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

// --- 7. Server-to-Server Cross-Session Copy ---

export async function filesCrossCopy(payload: {
  srcProtocol: 'sftp' | 'ftp' | 'ftps' | 's3' | 's3compat'
  srcSessionId: string
  srcPath: string
  dstProtocol: 'sftp' | 'ftp' | 'ftps' | 's3' | 's3compat'
  dstSessionId: string
  dstPath: string
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const tmpFile = path.join(os.tmpdir(), `zeus-xcopy-${crypto.randomUUID()}`)
  try {
    const dlRes =
      payload.srcProtocol === 's3' || payload.srcProtocol === 's3compat'
        ? await s3DownloadToLocalFile(payload.srcSessionId, payload.srcPath, tmpFile)
        : payload.srcProtocol === 'ftp' || payload.srcProtocol === 'ftps'
          ? await ftpDownloadToLocalFile(payload.srcSessionId, payload.srcPath, tmpFile)
          : await sftpDownloadToLocalFile(payload.srcSessionId, payload.srcPath, tmpFile)
    if (!dlRes.ok) return dlRes

    const ulRes =
      payload.dstProtocol === 's3' || payload.dstProtocol === 's3compat'
        ? await s3UploadFromLocalFile(payload.dstSessionId, tmpFile, payload.dstPath)
        : payload.dstProtocol === 'ftp' || payload.dstProtocol === 'ftps'
          ? await ftpUploadFromLocalFile(payload.dstSessionId, tmpFile, payload.dstPath)
          : await sftpUploadFromLocalFile(payload.dstSessionId, tmpFile, payload.dstPath)
    return ulRes
  } finally {
    await fs.promises.unlink(tmpFile).catch(() => {})
  }
}

// --- 8. Standalone Automation SFTP_TRANSFER & S3_OBJECT Executors ---

export async function runAutomationSftpTransfer(payload: {
  host: string
  port?: number
  username: string
  password?: string
  privateKeyPath?: string
  passphrase?: string
  operation: 'upload' | 'download' | 'list' | 'delete' | 'mkdir'
  localPath?: string
  remotePath: string
  timeoutMs?: number
}): Promise<{ ok: true; message: string; entries?: Array<{ name: string; type: string; size: number }> } | { ok: false; error: string }> {
  const host = payload.host?.trim()
  const username = payload.username?.trim()
  if (!host || !username) return { ok: false, error: 'SFTP host and username are required' }

  let privateKey: Buffer | undefined
  if (payload.privateKeyPath?.trim()) {
    try {
      privateKey = await fs.promises.readFile(payload.privateKeyPath.trim())
    } catch (e) {
      return { ok: false, error: `Could not read private key: ${e instanceof Error ? e.message : String(e)}` }
    }
  }

  const client = new SshClient()
  try {
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => {
        try { client.end() } catch { /* ignore */ }
        reject(new Error('SFTP connection timed out'))
      }, payload.timeoutMs ?? 20_000)
      client.once('ready', () => { clearTimeout(t); resolve() })
      client.once('error', (err) => { clearTimeout(t); reject(err) })
      client.connect({
        host,
        port: payload.port || 22,
        username,
        ...(privateKey
          ? { privateKey, ...(payload.passphrase ? { passphrase: payload.passphrase } : {}) }
          : { password: payload.password ?? '' }),
        readyTimeout: payload.timeoutMs ?? 20_000,
      })
    })

    const sftp = await new Promise<import('ssh2').SFTPWrapper>((resolve, reject) => {
      client.sftp((err, wrapper) => (err ? reject(err) : resolve(wrapper)))
    })

    const remotePath = normalizeRemotePath(payload.remotePath || '/')

    if (payload.operation === 'list') {
      const list = await new Promise<import('ssh2').FileEntry[]>((resolve, reject) => {
        sftp.readdir(remotePath, (err, entries) => (err ? reject(err) : resolve(entries)))
      })
      const entries = list.map((e) => ({
        name: e.filename,
        type: (e.attrs.mode & 0o170000) === 0o040000 ? 'folder' : 'file',
        size: e.attrs.size ?? 0,
      }))
      return { ok: true, message: `Listed ${entries.length} entries in ${remotePath}`, entries }
    }

    if (payload.operation === 'upload') {
      if (!payload.localPath?.trim()) return { ok: false, error: 'Local path is required for upload' }
      await new Promise<void>((resolve, reject) => {
        sftp.fastPut(payload.localPath!.trim(), remotePath, (err) => (err ? reject(err) : resolve()))
      })
      return { ok: true, message: `Uploaded ${payload.localPath} → ${remotePath}` }
    }

    if (payload.operation === 'download') {
      if (!payload.localPath?.trim()) return { ok: false, error: 'Local path is required for download' }
      await fs.promises.mkdir(path.dirname(payload.localPath.trim()), { recursive: true })
      await new Promise<void>((resolve, reject) => {
        sftp.fastGet(remotePath, payload.localPath!.trim(), (err) => (err ? reject(err) : resolve()))
      })
      return { ok: true, message: `Downloaded ${remotePath} → ${payload.localPath}` }
    }

    if (payload.operation === 'mkdir') {
      await new Promise<void>((resolve, reject) => {
        sftp.mkdir(remotePath, (err) => (err ? reject(err) : resolve()))
      })
      return { ok: true, message: `Created remote directory ${remotePath}` }
    }

    // delete
    await new Promise<void>((resolve, reject) => {
      sftp.unlink(remotePath, (err) => (err ? reject(err) : resolve()))
    })
    return { ok: true, message: `Deleted ${remotePath}` }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  } finally {
    try { client.end() } catch { /* ignore */ }
  }
}

export async function runAutomationS3Op(payload: {
  bucket: string
  region: string
  accessKeyId: string
  secretAccessKey: string
  sessionToken?: string
  endpoint?: string
  operation: 'list' | 'get' | 'put' | 'delete' | 'presign'
  key: string
  content?: string
  localPath?: string
  expiresInSec?: number
}): Promise<{ ok: true; message: string; content?: string; url?: string; keys?: string[] } | { ok: false; error: string }> {
  const bucket = payload.bucket?.trim()
  const region = payload.region?.trim() || 'us-east-1'
  const key = (payload.key ?? '').replace(/^\/+/, '')
  if (!bucket || !payload.accessKeyId?.trim() || !payload.secretAccessKey) {
    return { ok: false, error: 'S3 bucket, accessKeyId, and secretAccessKey are required' }
  }

  const endpoint = payload.endpoint?.trim() || undefined
  const client = new S3Client({
    region,
    credentials: {
      accessKeyId: payload.accessKeyId.trim(),
      secretAccessKey: payload.secretAccessKey,
      ...(payload.sessionToken?.trim() ? { sessionToken: payload.sessionToken.trim() } : {}),
    },
    ...(endpoint ? { endpoint, forcePathStyle: true } : {}),
  })

  try {
    if (payload.operation === 'presign') {
      if (!key) return { ok: false, error: 'Object key is required' }
      const url = buildS3PresignedGetUrl({
        bucket,
        key,
        region,
        accessKeyId: payload.accessKeyId.trim(),
        secretAccessKey: payload.secretAccessKey,
        sessionToken: payload.sessionToken?.trim() || undefined,
        endpoint,
        forcePathStyle: Boolean(endpoint),
        expiresInSec: payload.expiresInSec ?? 3600,
      })
      return { ok: true, message: `Generated presigned URL for s3://${bucket}/${key}`, url }
    }

    if (payload.operation === 'list') {
      const res = await client.send(
        new ListObjectsV2Command({ Bucket: bucket, Prefix: key || undefined, MaxKeys: 500 }),
      )
      const keys = (res.Contents ?? []).map((o) => o.Key ?? '').filter(Boolean)
      return { ok: true, message: `Listed ${keys.length} object(s)`, keys }
    }

    if (payload.operation === 'get') {
      if (!key) return { ok: false, error: 'Object key is required' }
      const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }))
      const bytes = res.Body ? await res.Body.transformToByteArray() : new Uint8Array()
      if (payload.localPath?.trim()) {
        await fs.promises.mkdir(path.dirname(payload.localPath.trim()), { recursive: true })
        await fs.promises.writeFile(payload.localPath.trim(), bytes)
        return { ok: true, message: `Downloaded s3://${bucket}/${key} → ${payload.localPath}` }
      }
      const text = Buffer.from(bytes).toString('utf8')
      return { ok: true, message: `Fetched ${bytes.length} bytes from s3://${bucket}/${key}`, content: text }
    }

    if (payload.operation === 'put') {
      if (!key) return { ok: false, error: 'Object key is required' }
      const body = payload.localPath?.trim()
        ? await fs.promises.readFile(payload.localPath.trim())
        : Buffer.from(payload.content ?? '', 'utf8')
      await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body }))
      return { ok: true, message: `Uploaded ${body.length} bytes to s3://${bucket}/${key}` }
    }

    // delete
    if (!key) return { ok: false, error: 'Object key is required' }
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }))
    return { ok: true, message: `Deleted s3://${bucket}/${key}` }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  } finally {
    try { client.destroy() } catch { /* ignore */ }
  }
}
