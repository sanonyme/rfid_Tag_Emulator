declare const __ZEUS_EMBED_WORKSHOP_URL__: string
import { app, BrowserWindow, clipboard, dialog, ipcMain, Notification, safeStorage, shell } from 'electron'
import fs from 'node:fs'
import os from 'node:os'
import path from 'path'
import { fileURLToPath } from 'url'
import * as pty from 'node-pty'
import electronUpdater from 'electron-updater'
const { autoUpdater } = electronUpdater

// Isolate Chromium localStorage / session before ready.
// Release Console sets ZEUS_USER_DATA_DIR per player. A second plain `npm run dev`
// without that env would otherwise share userData and clobber E2E chat keys.
{
  if (process.env.ZEUS_USER_DATA_DIR) {
    app.setPath('userData', process.env.ZEUS_USER_DATA_DIR)
  } else if (!app.isPackaged) {
    const base = app.getPath('userData')
    const lockFile = path.join(base, 'zeus-primary-instance.pid')
    const pidAlive = (pid: number) => {
      try { process.kill(pid, 0); return true } catch { return false }
    }
    let primary = true
    try {
      if (fs.existsSync(lockFile)) {
        const prev = Number(fs.readFileSync(lockFile, 'utf8'))
        if (Number.isFinite(prev) && prev !== process.pid && pidAlive(prev)) primary = false
      }
      if (primary) {
        fs.mkdirSync(base, { recursive: true })
        fs.writeFileSync(lockFile, String(process.pid))
        const release = () => { try { if (fs.readFileSync(lockFile, 'utf8') === String(process.pid)) fs.unlinkSync(lockFile) } catch { /* already gone */ } }
        app.on('will-quit', release)
        process.on('exit', release)
      }
    } catch {
      primary = false
    }
    if (!primary) {
      const alt = path.join(os.tmpdir(), `zeus-dev-player-${process.pid}`)
      fs.mkdirSync(alt, { recursive: true })
      app.setPath('userData', alt)
    }
  }
}
import { TCPEmulatorHandler, HandheldServerHandler, sendOCRMessage, sendCustomMessage } from './tcp-handler.js'
import {
  startTcpServer,
  stopTcpServer,
  getTcpServerStatus,
  sendToTcpServerClients,
  disconnectTcpServerClient,
  shutdownTcpServerSync,
  type TcpServerSendOptions,
} from './tcp-server-handler.js'
import {
  connectCustomTcpClient,
  disconnectCustomTcpClient,
  disconnectCustomTcpClientSync,
  getCustomTcpClientStatus,
  sendCustomTcpClientData,
  sendOneShotTcpMessage,
  type CustomTcpClientSendOptions,
  type OneShotTcpOptions,
} from './tcp-client-handler.js'
import type { HandheldSendRecipe } from '../src/lib/handheld-tag-iterate.js'
import {
  grantAdminSession,
  isAdminSender,
  revokeAdminSession,
  verifyAdminCredentials,
} from './admin-session.js'
import {
  dbConnect,
  dbDisconnect,
  dbSwitchSession,
  dbListActiveSessions,
  dbListDatabases,
  dbGetTables,
  dbGetTableData,
  dbExecuteQuery,
  dbGetPrimaryKeys,
  dbUpdateCell,
  dbGetTableStructure,
  dbDeleteRow,
  dbInsertRow,
  dbDeleteRows,
  dbExportTable,
  dbExportDatabaseSql,
  dbGetDatabaseSchema,
  getDbConnection,
  getDbEngine,
  dbImportRows,
  type DbConnectOptions,
} from './db-handler.js'
import {
  dbGetProcesslist,
  dbKillQuery,
  dbGetDiskUsage,
  dbGetFullSchemaForDiff,
  dbFetchForeignRow,
  dbExecBatchTransaction,
  dbRunMultiQuery,
  dbDumpTablesSql,
  dbRestoreSqlContent,
} from './db-extended-handler.js'
import {
  sftpGrep,
  sftpArchiveOp,
  sftpTailStart,
  sftpTailStop,
  sftpDiskUsage,
  s3DiskUsage,
  sftpCreateSymlink,
  s3PresignUrl,
  filesCrossCopy,
  runAutomationSftpTransfer,
  runAutomationS3Op,
} from './files-extended-handler.js'
import {
  streamDatabaseCsvToFolder,
  streamDatabaseSqlToFile,
  streamTableExportToFile,
  type DbExportProgress,
} from './db-export-stream.js'
import {
  ensureScriptsDir,
  openScriptsFolder,
  runAutomationScript,
} from './automation-blocks-handler.js'
import {
  openSystemTarget,
  runCryptoHash,
  runNetworkProbe,
  runSshExec,
  runWebSocketRequest,
  showDesktopNotification,
} from './automation-power-handlers.js'
import {
  captureDesktopScreenshot,
  exportReportPdf,
  getDesktopRecordSource,
  runArchiveOp,
  runBrowserAutomation,
  runDockerCommand,
  runEmailFetch,
  runEmailSend,
  runGitCommand,
  runKafkaOp,
  runMqttOp,
  runRedisOp,
  runSpreadsheetOp,
  runSystemInfo,
  saveDesktopRecording,
} from './automation-extra-handlers.js'
import {
  sftpConnect,
  getActiveSftpSessionId,
  type SftpConnectAuth,
  sftpDisconnect,
  sftpDisconnectAll,
  sftpReaddir,
  sftpReadFile,
  sftpWriteFile,
  sftpWriteTextFile,
  sftpMkdir,
  sftpRename,
  sftpUnlink,
  sftpRmrf,
  sftpDownloadToLocalFile,
  sftpUploadFromLocalFile,
  sftpCopyRemoteFile,
  sftpStat,
  sftpCalculateSize,
  sftpSetAttributes,
  sftpFindFiles,
  cancelSftpFind,
} from './sftp-handler.js'
import {
  cancelS3Find,
  getActiveS3SessionId,
  hasS3Session,
  s3CalculateSize,
  s3Connect,
  s3CopyRemoteFile,
  s3Disconnect,
  s3DisconnectAll,
  s3DownloadToLocalFile,
  s3FindFiles,
  s3Mkdir,
  s3ReadFile,
  s3Readdir,
  s3Rename,
  s3Rmrf,
  s3SetAttributes,
  s3Stat,
  s3Unlink,
  s3UploadFromLocalFile,
  s3WriteFile,
  s3WriteTextFile,
  type S3ConnectOptions,
} from './s3-handler.js'
import {
  cancelFtpFind,
  getActiveFtpSessionId,
  ftpCalculateSize,
  ftpConnect,
  ftpCopyRemoteFile,
  ftpDisconnect,
  ftpDisconnectAll,
  ftpDownloadToLocalFile,
  ftpFindFiles,
  ftpMkdir,
  ftpReadFile,
  ftpReaddir,
  ftpRename,
  ftpRmrf,
  ftpSetAttributes,
  ftpStat,
  ftpUnlink,
  ftpUploadFromLocalFile,
  ftpWriteFile,
  ftpWriteTextFile,
  hasFtpSession,
  type FtpConnectOptions,
} from './ftp-handler.js'
import { localReaddir, localWriteFileBase64, localParentDir, assertPathUnderRoot } from './local-fs-handler.js'
import {
  getAleCredentials,
  hasAleCredentials,
  makeAleBasicAuthHeader,
  passwordLooksHashed,
  resolveAleSecret,
} from './ale-credentials.js'
import {
  cancelNetScan,
  getIpv4Interfaces,
  startNetScan,
  type NetScanStartPayload,
} from './net-scan-handler.js'
import { tdtBridgeTranslate } from './tdt-handler.js'
import {
  startUdpDiscovery,
  stopUdpDiscovery,
  sendUdpProbe,
  isUdpDiscoveryRunning,
} from './udp-discovery-handler.js'
import {
  startReaderDiscovery,
  cancelReaderDiscovery,
  type ReaderDiscoveryPayload,
} from './reader-discovery-handler.js'
import {
  getAppPreferences,
  setAutoUpdateEnabled,
  setSilentUpdatesEnabled,
  AUTO_UPDATE_CHECK_INTERVAL_MS,
} from './app-preferences.js'
import { decorateUpdateInfo, isSilentUpdateInfo } from '../src/lib/silent-update.js'
import { runLogAggregator } from './log-aggregator-handler.js'
import {
  configurePopoutWindows,
  registerPopoutIpc,
  closeAllPopoutWindows,
} from './popout-windows.js'
import { broadcastToAllWindows } from './window-broadcast.js'

import dotenv from 'dotenv'
import fs from 'fs'
import crypto from 'crypto'
import http from 'http'

// --- Automation Webhook & File Watcher Services ---
let automationWebhookServer: http.Server | null = null
let automationWebhookPort: number | null = null
const automationFileWatchers = new Map<string, fs.FSWatcher>()

// Dev: load .env from project root. Packaged: load .env from same folder as exe (user places it there)
if (app.isPackaged) {
  const envPath = path.join(path.dirname(app.getPath('exe')), '.env')
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath })
  }
} else {
  dotenv.config()
}

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// Auto-updater logging
autoUpdater.logger = console
// @ts-expect-error electron-updater logger transport typing
autoUpdater.logger.transports = {
  file: {
    level: 'info',
    // Mock the file transport if needed or let electron-updater handle it
  }
}

// TCP handlers
let tcpHandler: TCPEmulatorHandler | null = null
const handheldHandlers = new Map<number, HandheldServerHandler>()

// Shell/terminal (admin) - multi-tab support
const shellProcesses = new Map<string, pty.IPty>()

// Check if we're in dev mode - Vite sets VITE_DEV_SERVER_URL when running dev server
const isDev = process.env.VITE_DEV_SERVER_URL !== undefined || !app.isPackaged

let mainWindow: BrowserWindow | null = null

type GithubFeed = {
  provider: 'github'
  owner: string
  repo: string
  releaseType: 'release'
}

function resolveFeed(owner: string, repo: string): GithubFeed | null {
  const feedOwner = owner.trim()
  const feedRepo = repo.trim()
  if (!feedOwner || !feedRepo) return null
  return {
    provider: 'github',
    owner: feedOwner,
    repo: feedRepo,
    releaseType: 'release',
  }
}

const primaryFeed =
  resolveFeed(__ZEUS_EMBED_RELEASE_OWNER__, __ZEUS_EMBED_RELEASE_REPO__) ??
  resolveFeed(process.env.ZEUS_RELEASE_OWNER ?? '', process.env.ZEUS_RELEASE_REPO ?? '')

const secondaryFeed =
  resolveFeed(__ZEUS_EMBED_SECOND_RELEASE_OWNER__, __ZEUS_EMBED_SECOND_RELEASE_REPO__) ??
  resolveFeed(process.env.ZEUS_SECOND_RELEASE_OWNER ?? '', process.env.ZEUS_SECOND_RELEASE_REPO ?? '')

const updateCheckState = {
  inProgress: false,
  usedFallback: false,
}

let periodicUpdateInterval: ReturnType<typeof setInterval> | null = null

function applyUpdateFeed(feed: GithubFeed | null, label: string): boolean {
  if (!feed) return false
  try {
    // `setFeedURL` accepts provider-specific options; github feed is used here.
    autoUpdater.setFeedURL(feed as any)
    console.log(`Auto-updater feed set to ${label}: ${feed.owner}/${feed.repo}`)
    return true
  } catch (error) {
    console.warn(`Failed to apply ${label} feed`, error)
    return false
  }
}

function createWindow() {
  // Prevent creating duplicate windows
  if (mainWindow && !mainWindow.isDestroyed()) {
    console.log('Window already exists, focusing it...')
    mainWindow.focus()
    return mainWindow
  }

  console.log('Creating Electron window...')
  console.log('Dev mode:', isDev)
  console.log('VITE_DEV_SERVER_URL:', process.env.VITE_DEV_SERVER_URL)

  const isLinux = process.platform === 'linux'

  mainWindow = new BrowserWindow({
    width: 1360,
    height: 980,
    minWidth: 800,
    minHeight: 600,
    frame: isLinux, // Keep frame on Linux for better compatibility
    icon: path.join(__dirname, '../resources/ZeusIcon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
      nodeIntegration: false,
      contextIsolation: true,
    },
    title: 'edge RFID Tag Emulator',
    show: false, // Don't show until ready
    backgroundColor: '#0f172a', // Dark background while loading
    titleBarStyle: isLinux ? 'default' : 'hidden', // Default titlebar on Linux
    thickFrame: !isLinux, // Windows/macOS: enables Aero Snap with -webkit-app-region drag
  })

  // Show window when page is fully loaded
  mainWindow.webContents.once('did-finish-load', () => {
    console.log('Page fully loaded, showing window')
    console.log('OPEN_DEVTOOLS env var:', process.env.OPEN_DEVTOOLS)

    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show()
      mainWindow.focus()

      // Only open DevTools if explicitly requested via OPEN_DEVTOOLS=true
      const shouldOpenDevTools = process.env.OPEN_DEVTOOLS === 'true' || process.env.OPEN_DEVTOOLS === '1'

      console.log('Should open DevTools:', shouldOpenDevTools)

      if (shouldOpenDevTools) {
        setTimeout(() => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.openDevTools({ mode: 'right' })
          }
        }, 500)
      }
    }
  })

  // Log any load errors
  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription) => {
    console.error('Failed to load:', errorCode, errorDescription)
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show() // Show even on error so user can see what happened
    }
  })

  // Clean up reference when closed
  mainWindow.on('closed', () => {
    console.log('Window closed')
    mainWindow = null
  })

  // Keyboard shortcut to toggle DevTools: F12 or Ctrl+Shift+I
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.key === 'F12' || (input.control && input.shift && input.key === 'I')) {
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.webContents.isDevToolsOpened()) {
          mainWindow.webContents.closeDevTools()
        } else {
          mainWindow.webContents.openDevTools({ mode: 'right' })
        }
      }
    }
  })

  // In dev mode, load from Vite dev server
  if (process.env.VITE_DEV_SERVER_URL) {
    console.log('Loading from Vite dev server:', process.env.VITE_DEV_SERVER_URL)
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL)
  } else {
    // In production, load from built files
    const filePath = path.join(__dirname, '../dist/index.html')
    console.log('Loading from file:', filePath)
    mainWindow.loadFile(filePath)
  }

  return mainWindow
}

// Disable hardware acceleration to save resources/processes
// app.disableHardwareAcceleration()

// Add flags to reduce process count and memory usage
app.commandLine.appendSwitch('disable-site-isolation-trials')
app.commandLine.appendSwitch('disable-features', 'OutOfBlinkCors')
app.commandLine.appendSwitch('renderer-process-limit', '1')

app.whenReady().then(() => {
  console.log('App ready, creating window...')
  const window = createWindow()

  if (window) {
    // Initialize TCP handlers
    tcpHandler = new TCPEmulatorHandler()
    configurePopoutWindows({
      mainWindow: window,
      isDev,
      viteDevServerUrl: process.env.VITE_DEV_SERVER_URL,
    })
    registerPopoutIpc()
  }

  // Window control IPC handlers
  ipcMain.on('window-minimize', () => {
    console.log('IPC: window-minimize received')
    const win = BrowserWindow.getFocusedWindow()
    if (win) {
      console.log('Minimizing window')
      win.minimize()
    }
  })

  ipcMain.on('window-maximize', () => {
    console.log('IPC: window-maximize received')
    const win = BrowserWindow.getFocusedWindow()
    if (win) {
      if (win.isMaximized()) {
        console.log('Unmaximizing window')
        win.unmaximize()
      } else {
        console.log('Maximizing window')
        win.maximize()
      }
    }
  })

  ipcMain.on('window-close', () => {
    console.log('IPC: window-close received')
    const win = BrowserWindow.getFocusedWindow()
    if (win) {
      console.log('Closing window')
      win.close()
    }
  })

  // TCP Emulator IPC handlers
  ipcMain.handle('tcp-connect', async (_event, host: string, port: number) => {
    console.log(`TCP connect request: ${host}:${port}`)
    if (!tcpHandler) return { ok: false, error: 'TCP handler not ready' }
    return tcpHandler.connect(host, port)
  })

  ipcMain.on('tcp-disconnect', () => {
    console.log('TCP disconnect request')
    tcpHandler?.disconnect()
  })

  ipcMain.on('tcp-send-tags', async (_event, tags: any[], driverCode: string, delayMs: number) => {
    console.log(`Sending ${tags.length} tags with driver ${driverCode}`)
    await tcpHandler?.sendTags(tags, driverCode, delayMs)
  })

  ipcMain.on('tcp-cancel-send', () => {
    console.log('TCP cancel send request')
    tcpHandler?.cancelSend()
  })

  ipcMain.handle('tcp-is-connected', () => {
    return tcpHandler?.getConnectionStatus() || false
  })

  ipcMain.handle(
    'labelary-render',
    async (_event, zpl: string, dpmm: number, widthIn: number, heightIn: number) => {
      const body = typeof zpl === 'string' ? zpl.trim() : ''
      if (!body) throw new Error('ZPL is empty')
      const w = Number(widthIn)
      const h = Number(heightIn)
      if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
        throw new Error('Invalid label dimensions')
      }
      const d = [6, 8, 12, 24].includes(Number(dpmm)) ? Number(dpmm) : 8
      const url = `http://api.labelary.com/v1/printers/${d}dpmm/labels/${w}x${h}/0/`
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          Accept: 'image/png',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body,
      })
      if (!res.ok) {
        const t = await res.text()
        throw new Error((t || `HTTP ${res.status}`).slice(0, 900))
      }
      const buf = Buffer.from(await res.arrayBuffer())
      return buf.toString('base64')
    },
  )

  // Handheld Server IPC handlers (multi-port support)
  ipcMain.on('handheld-start', (_event, port: number) => {
    const p = typeof port === 'number' ? port : 10472
    console.log(`Handheld server start request on port ${p}`)
    let handler = handheldHandlers.get(p)
    if (!handler) {
      handler = new HandheldServerHandler(p)
      handheldHandlers.set(p, handler)
    }
    handler.start()
  })

  ipcMain.on('handheld-stop', (_event, port: number) => {
    const p = typeof port === 'number' ? port : 10472
    console.log(`Handheld server stop request on port ${p}`)
    const handler = handheldHandlers.get(p)
    if (handler) {
      handler.stop()
      handheldHandlers.delete(p)
    }
  })

  ipcMain.on(
    'handheld-send-epcs',
    async (_event, port: number, tags: any[], delayMs: number, verboseProgress?: boolean) => {
      const p = typeof port === 'number' ? port : 10472
      const verbose = verboseProgress !== false
      console.log(`Sending ${tags.length} EPCs to handheld on port ${p}`)
      const handler = handheldHandlers.get(p)
      if (handler) {
        await handler.sendEpcs(tags, delayMs, verbose)
      } else {
        broadcastToAllWindows('handheld-complete', p, 'No server running on port ' + p)
      }
    }
  )

  ipcMain.on(
    'handheld-send-recipe',
    async (_event, port: number, recipe: unknown, delayMs: number, verboseProgress?: boolean) => {
      const p = typeof port === 'number' ? port : 10472
      const verbose = verboseProgress !== false
      const handler = handheldHandlers.get(p)
      if (handler) {
        await handler.sendFromRecipe(recipe as HandheldSendRecipe, delayMs, verbose)
      } else {
        broadcastToAllWindows('handheld-complete', p, 'No server running on port ' + p)
      }
    }
  )

  ipcMain.handle('handheld-is-running', (_event, port: number) => {
    const p = typeof port === 'number' ? port : 10472
    const handler = handheldHandlers.get(p)
    return handler?.isRunning() ?? false
  })

  ipcMain.on('handheld-cancel-send', (_event, port: number) => {
    const p = typeof port === 'number' ? port : 10472
    console.log(`Handheld cancel send request on port ${p}`)
    handheldHandlers.get(p)?.cancelSend()
  })

  // OCR IPC handlers
  ipcMain.on('ocr-send', (_event, host: string, message: string) => {
    console.log(`OCR: Received request to send to ${host}: ${message}`)
    sendOCRMessage(host, message)
      .then(() => console.log('OCR: Send completed'))
      .catch((err) => console.error('OCR: Send error:', err))
  })

  // Custom Message IPC handlers
  ipcMain.on('custom-send', (_event, host: string, port: number, message: string) => {
    console.log(`Custom: Received request to send to ${host}:${port}: ${message}`)
    sendCustomMessage(host, port, message)
      .then(() => console.log('Custom: Send completed'))
      .catch((err) => console.error('Custom: Send error:', err))
  })

  // Custom TCP Server IPC handlers (Hercules-style)
  ipcMain.handle('tcp-server-start', async (_event, port: number, host?: string) => {
    return startTcpServer(port, host)
  })
  ipcMain.handle('tcp-server-stop', async () => {
    return stopTcpServer()
  })
  ipcMain.handle('tcp-server-status', async () => {
    return getTcpServerStatus()
  })
  ipcMain.handle('tcp-server-send', async (_event, payload: string, options?: TcpServerSendOptions) => {
    return sendToTcpServerClients(payload, options)
  })
  ipcMain.handle('tcp-server-disconnect-client', async (_event, clientId: string) => {
    return disconnectTcpServerClient(clientId)
  })

  // Custom Persistent TCP Client IPC handlers (Hercules-style)
  ipcMain.handle('tcp-client-connect', async (_event, host: string, port: number) => {
    return connectCustomTcpClient(host, port)
  })
  ipcMain.handle('tcp-client-disconnect', async () => {
    return disconnectCustomTcpClient()
  })
  ipcMain.handle('tcp-client-status', async () => {
    return getCustomTcpClientStatus()
  })
  ipcMain.handle('tcp-client-send', async (_event, payload: string, options?: CustomTcpClientSendOptions) => {
    return sendCustomTcpClientData(payload, options)
  })
  ipcMain.handle(
    'tcp-client-send-once',
    async (_event, host: string, port: number, payload: string, options?: OneShotTcpOptions) => {
      return sendOneShotTcpMessage(host, port, payload, options)
    },
  )

  ipcMain.handle('tdt-translate', async (_event, input: string, options?: Parameters<typeof tdtBridgeTranslate>[1]) => {
    return tdtBridgeTranslate(input, options)
  })

  // Database IPC handlers
  ipcMain.handle(
    'db-connect',
    async (
      _event,
      host: string,
      user: string,
      password: string,
      port?: number,
      options?: DbConnectOptions,
    ) => {
      const engine = options?.engine ?? 'mysql'
      console.log(`DB: Connect request to ${host}:${port ?? (engine === 'postgres' ? 5432 : 3306)} as ${user} (${engine})`)
      return dbConnect(host, user, password, port, options)
    },
  )

  ipcMain.handle('db-disconnect', async (_event, sessionId?: string) => {
    console.log('DB: Disconnect request', sessionId ?? '(active)')
    return dbDisconnect(sessionId)
  })

  ipcMain.handle('db-switch-session', async (_event, sessionId: string) => dbSwitchSession(sessionId))
  ipcMain.handle('db-list-active-sessions', async () => dbListActiveSessions())
  ipcMain.handle('db-get-processlist', async (_event, sessionId?: string) => dbGetProcesslist(sessionId))
  ipcMain.handle('db-kill-query', async (_event, pid: number | string, sessionId?: string) =>
    dbKillQuery(pid, sessionId),
  )
  ipcMain.handle('db-get-disk-usage', async (_event, database?: string, sessionId?: string) =>
    dbGetDiskUsage(database, sessionId),
  )
  ipcMain.handle('db-get-full-schema-diff', async (_event, database: string, sessionId?: string) =>
    dbGetFullSchemaForDiff(database, sessionId),
  )
  ipcMain.handle(
    'db-fetch-foreign-row',
    async (_event, database: string, table: string, column: string, value: unknown, sessionId?: string) =>
      dbFetchForeignRow(database, table, column, value, sessionId),
  )
  ipcMain.handle(
    'db-exec-batch-tx',
    async (_event, database: string, statements: Array<{ sql: string; params?: unknown[] }>, sessionId?: string) =>
      dbExecBatchTransaction(database, statements, sessionId),
  )
  ipcMain.handle('db-run-multi-query', async (_event, script: string, database?: string, sessionId?: string) =>
    dbRunMultiQuery(script, database, sessionId),
  )
  ipcMain.handle(
    'db-dump-tables-sql',
    async (
      _event,
      database: string,
      tables: string[],
      opts?: { includeSchema?: boolean; includeData?: boolean; maxRowsPerTable?: number },
      sessionId?: string,
    ) => dbDumpTablesSql(database, tables, opts, sessionId),
  )
  ipcMain.handle('db-restore-sql-content', async (_event, database: string, sqlContent: string, sessionId?: string) =>
    dbRestoreSqlContent(database, sqlContent, sessionId),
  )

  ipcMain.handle('db-list-databases', async () => {
    return dbListDatabases()
  })

  ipcMain.handle('db-get-tables', async (_event, database: string) => {
    console.log(`DB: Get tables for ${database}`)
    return dbGetTables(database)
  })

  ipcMain.handle('db-get-table-data', async (
    _event,
    database: string,
    table: string,
    limit?: number,
    offset?: number,
    filter?: { search?: string; sortColumn?: string; sortDir?: 'asc' | 'desc' },
  ) => {
    console.log(`DB: Get data for ${database}.${table}`)
    return dbGetTableData(database, table, limit, offset, filter)
  })

  ipcMain.handle('db-execute-query', async (_event, query: string, database?: string, maxRows?: number) => {
    console.log(`DB: Execute query on ${database || 'default'}`)
    return dbExecuteQuery(query, database, maxRows)
  })

  ipcMain.handle('db-get-primary-keys', async (_event, database: string, table: string) => {
    return dbGetPrimaryKeys(database, table)
  })

  ipcMain.handle('db-update-cell', async (_event, database: string, table: string, primaryKeys: Record<string, any>, column: string, value: any) => {
    console.log(`DB: Update ${database}.${table}.${column}`)
    return dbUpdateCell(database, table, primaryKeys, column, value)
  })

  ipcMain.handle('db-get-table-structure', async (_event, database: string, table: string) => {
    return dbGetTableStructure(database, table)
  })

  ipcMain.handle('db-delete-row', async (_event, database: string, table: string, primaryKeys: Record<string, any>) => {
    console.log(`DB: Delete row ${database}.${table}`)
    return dbDeleteRow(database, table, primaryKeys)
  })

  ipcMain.handle('db-insert-row', async (_event, database: string, table: string, values: Record<string, any>) => {
    console.log(`DB: Insert row ${database}.${table}`)
    return dbInsertRow(database, table, values)
  })

  ipcMain.handle('db-delete-rows', async (_event, database: string, table: string, rows: Record<string, any>[]) => {
    console.log(`DB: Bulk delete ${database}.${table} (${rows?.length ?? 0} row(s))`)
    return dbDeleteRows(database, table, rows ?? [])
  })

  ipcMain.handle('db-export-table', async (_event, database: string, table: string) => {
    console.log(`DB: Export table ${database}.${table}`)
    return dbExportTable(database, table)
  })

  ipcMain.handle('db-export-database-sql', async (_event, database: string) => {
    console.log(`DB: Export database SQL ${database}`)
    return dbExportDatabaseSql(database)
  })

  ipcMain.handle(
    'db-save-export-table',
    async (event, database: string, table: string, format: 'csv' | 'sql') => {
      const win = BrowserWindow.fromWebContents(event.sender)
      const ext = format === 'csv' ? 'csv' : 'sql'
      const { canceled, filePath } = await dialog.showSaveDialog(win ?? undefined, {
        defaultPath: `${database}_${table}.${ext}`,
        filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
      })
      if (canceled || !filePath) return { ok: false as const, cancelled: true as const }

      const emit = (progress: DbExportProgress) => event.sender.send('db-export-progress', progress)
      emit({ message: `Preparing ${table}…` })

      const conn = getDbConnection()
      if (conn) {
        const result = await streamTableExportToFile(conn, database, table, filePath, format, emit)
        return result.ok
          ? { ok: true as const, total: result.total, filePath }
          : result
      }

      // PostgreSQL (and any non-mysql2 connection): in-memory export fallback
      if (getDbEngine() === 'postgres') {
        const data = await dbExportTable(database, table)
        if (!data.ok) return data
        const { formatCsvRow, formatSqlInserts } = await import('../src/lib/db-export-format.js')
        const body =
          format === 'csv'
            ? [data.columns.join(','), ...data.rows.map((r) => formatCsvRow(data.columns, r))].join('\n') + '\n'
            : formatSqlInserts(table, data.columns, data.rows)
        await fs.promises.writeFile(filePath, body, 'utf8')
        return { ok: true as const, total: data.total, filePath }
      }

      return { ok: false as const, error: 'Not connected' }
    },
  )

  ipcMain.handle('db-save-export-database-sql', async (event, database: string) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const { canceled, filePath } = await dialog.showSaveDialog(win ?? undefined, {
      defaultPath: `${database}_dump.sql`,
      filters: [{ name: 'SQL', extensions: ['sql'] }],
    })
    if (canceled || !filePath) return { ok: false as const, cancelled: true as const }

    const emit = (progress: DbExportProgress) => event.sender.send('db-export-progress', progress)
    emit({ message: `Preparing ${database} dump…` })

    const conn = getDbConnection()
    if (conn) {
      const result = await streamDatabaseSqlToFile(conn, database, filePath, dbGetTables, emit)
      return result.ok
        ? { ok: true as const, tableCount: result.tableCount, totalRows: result.totalRows, filePath }
        : result
    }

    if (getDbEngine() === 'postgres') {
      const result = await dbExportDatabaseSql(database)
      if (!result.ok) return result
      await fs.promises.writeFile(filePath, result.sql, 'utf8')
      return { ok: true as const, tableCount: 0, totalRows: 0, filePath }
    }

    return { ok: false as const, error: 'Not connected' }
  })

  ipcMain.handle('db-save-export-database-csv', async (event, database: string) => {
    const conn = getDbConnection()
    if (!conn) {
      if (getDbEngine() === 'postgres') {
        return { ok: false as const, error: 'Full-database CSV folder export is currently MySQL-only. Export tables individually instead.' }
      }
      return { ok: false as const, error: 'Not connected' }
    }
    const win = BrowserWindow.fromWebContents(event.sender)
    const { canceled, filePaths } = await dialog.showOpenDialog(win ?? undefined, {
      title: `Choose folder for ${database} CSV exports`,
      properties: ['openDirectory', 'createDirectory'],
    })
    const folderPath = filePaths?.[0]
    if (canceled || !folderPath) return { ok: false as const, cancelled: true as const }

    const emit = (progress: DbExportProgress) => event.sender.send('db-export-progress', progress)
    emit({ message: `Exporting tables from ${database}…` })
    const result = await streamDatabaseCsvToFolder(conn, database, folderPath, dbGetTables, emit)
    return result.ok
      ? { ok: true as const, tableCount: result.tableCount, totalRows: result.totalRows, folderPath }
      : result
  })

  ipcMain.handle('db-import-rows', async (_event, database: string, table: string, rows: Record<string, any>[]) => {
    console.log(`DB: Import rows ${database}.${table} (${rows?.length ?? 0} row(s))`)
    return dbImportRows(database, table, rows ?? [])
  })

  ipcMain.handle('db-get-database-schema', async (_event, database: string) => {
    console.log(`DB: Get schema for ${database}`)
    return dbGetDatabaseSchema(database)
  })

  const resolveRemoteSession = (
    rawSessionId: string,
  ): { kind: 's3' | 'ftp' | 'sftp'; id: string } => {
    const id = (rawSessionId || '').trim()
    if (id === 'default:s3') return { kind: 's3', id: getActiveS3SessionId() ?? id }
    if (id === 'default:ftp') return { kind: 'ftp', id: getActiveFtpSessionId() ?? id }
    if (id === 'default:sftp') return { kind: 'sftp', id: getActiveSftpSessionId() ?? id }
    if (!id || id === 'default') {
      const sftpId = getActiveSftpSessionId()
      if (sftpId) return { kind: 'sftp', id: sftpId }
      const ftpId = getActiveFtpSessionId()
      if (ftpId) return { kind: 'ftp', id: ftpId }
      const s3Id = getActiveS3SessionId()
      if (s3Id) return { kind: 's3', id: s3Id }
      return { kind: 'sftp', id }
    }
    if (hasS3Session(id)) return { kind: 's3', id }
    if (hasFtpSession(id)) return { kind: 'ftp', id }
    return { kind: 'sftp', id }
  }
  const dispatchRemote = <T>(
    sessionId: string,
    handlers: { s3: (id: string) => T; ftp: (id: string) => T; sftp: (id: string) => T },
  ): T => {
    const resolved = resolveRemoteSession(sessionId)
    if (resolved.kind === 's3') return handlers.s3(resolved.id)
    if (resolved.kind === 'ftp') return handlers.ftp(resolved.id)
    return handlers.sftp(resolved.id)
  }
  const remoteDownload = (sessionId: string, remotePath: string, localPath: string, onProgress?: (loaded: number, total: number) => void) =>
    dispatchRemote(sessionId, {
      s3: (id) => s3DownloadToLocalFile(id, remotePath, localPath, onProgress),
      ftp: (id) => ftpDownloadToLocalFile(id, remotePath, localPath, onProgress),
      sftp: (id) => sftpDownloadToLocalFile(id, remotePath, localPath, onProgress),
    })
  const remoteUpload = (sessionId: string, localPath: string, remotePath: string, onProgress?: (loaded: number, total: number) => void) =>
    dispatchRemote(sessionId, {
      s3: (id) => s3UploadFromLocalFile(id, localPath, remotePath, onProgress),
      ftp: (id) => ftpUploadFromLocalFile(id, localPath, remotePath, onProgress),
      sftp: (id) => sftpUploadFromLocalFile(id, localPath, remotePath, onProgress),
    })
  const remoteCopy = (sessionId: string, src: string, dest: string, onProgress?: (loaded: number, total: number) => void) =>
    dispatchRemote(sessionId, {
      s3: (id) => s3CopyRemoteFile(id, src, dest, onProgress),
      ftp: (id) => ftpCopyRemoteFile(id, src, dest, onProgress),
      sftp: (id) => sftpCopyRemoteFile(id, src, dest, onProgress),
    })

  // SFTP (ssh2) + FTP/FTPS + S3 (same explorer IPC after connect)
  ipcMain.handle(
    'sftp-connect',
    async (
      _event,
      host: string,
      port: number,
      username: string,
      password: string,
      auth?: SftpConnectAuth,
    ) => {
      console.log(`SFTP: Connect ${host}:${port} as ${username}`)
      return sftpConnect(host, port, username, password, auth)
    }
  )
  ipcMain.handle('ftp-connect', async (_event, options: FtpConnectOptions) => {
    console.log(`FTP: Connect ${options?.host ?? ''}:${options?.port ?? 21} as ${options?.user ?? ''}`)
    return ftpConnect(options)
  })
  ipcMain.handle('s3-connect', async (_event, options: S3ConnectOptions) => {
    console.log(`S3: Connect ${options?.bucket ?? ''}`)
    return s3Connect(options)
  })
  ipcMain.handle('sftp-disconnect', async (_event, sessionId: string) => {
    console.log(`SFTP: Disconnect ${sessionId}`)
    await sftpDisconnect(sessionId)
    await s3Disconnect(sessionId)
    await ftpDisconnect(sessionId)
  })
  ipcMain.handle('sftp-readdir', async (_event, sessionId: string, remotePath: string) =>
    dispatchRemote(sessionId, {
      s3: (id) => s3Readdir(id, remotePath),
      ftp: (id) => ftpReaddir(id, remotePath),
      sftp: (id) => sftpReaddir(id, remotePath),
    }),
  )
  ipcMain.handle('sftp-read-file', async (_event, sessionId: string, remotePath: string) =>
    dispatchRemote(sessionId, {
      s3: (id) => s3ReadFile(id, remotePath),
      ftp: (id) => ftpReadFile(id, remotePath),
      sftp: (id) => sftpReadFile(id, remotePath),
    }),
  )
  ipcMain.handle(
    'sftp-write-file',
    async (_event, sessionId: string, remotePath: string, base64Data: string) =>
      dispatchRemote(sessionId, {
        s3: (id) => s3WriteFile(id, remotePath, base64Data),
        ftp: (id) => ftpWriteFile(id, remotePath, base64Data),
        sftp: (id) => sftpWriteFile(id, remotePath, base64Data),
      }),
  )
  ipcMain.handle(
    'sftp-write-text-file',
    async (_event, sessionId: string, remotePath: string, text: string) =>
      dispatchRemote(sessionId, {
        s3: (id) => s3WriteTextFile(id, remotePath, text),
        ftp: (id) => ftpWriteTextFile(id, remotePath, text),
        sftp: (id) => sftpWriteTextFile(id, remotePath, text),
      }),
  )
  ipcMain.handle('sftp-mkdir', async (_event, sessionId: string, remotePath: string) =>
    dispatchRemote(sessionId, {
      s3: (id) => s3Mkdir(id, remotePath),
      ftp: (id) => ftpMkdir(id, remotePath),
      sftp: (id) => sftpMkdir(id, remotePath),
    }),
  )
  ipcMain.handle('sftp-rename', async (_event, sessionId: string, oldPath: string, newPath: string) =>
    dispatchRemote(sessionId, {
      s3: (id) => s3Rename(id, oldPath, newPath),
      ftp: (id) => ftpRename(id, oldPath, newPath),
      sftp: (id) => sftpRename(id, oldPath, newPath),
    }),
  )
  ipcMain.handle('sftp-unlink', async (_event, sessionId: string, remotePath: string) =>
    dispatchRemote(sessionId, {
      s3: (id) => s3Unlink(id, remotePath),
      ftp: (id) => ftpUnlink(id, remotePath),
      sftp: (id) => sftpUnlink(id, remotePath),
    }),
  )
  ipcMain.handle('sftp-rmrf', async (_event, sessionId: string, remotePath: string) =>
    dispatchRemote(sessionId, {
      s3: (id) => s3Rmrf(id, remotePath),
      ftp: (id) => ftpRmrf(id, remotePath),
      sftp: (id) => sftpRmrf(id, remotePath),
    }),
  )
  ipcMain.handle('sftp-stat', async (_event, sessionId: string, remotePath: string) =>
    dispatchRemote(sessionId, {
      s3: (id) => s3Stat(id, remotePath),
      ftp: (id) => ftpStat(id, remotePath),
      sftp: (id) => sftpStat(id, remotePath),
    }),
  )
  ipcMain.handle('sftp-calculate-size', async (_event, sessionId: string, remotePath: string) =>
    dispatchRemote(sessionId, {
      s3: (id) => s3CalculateSize(id, remotePath),
      ftp: (id) => ftpCalculateSize(id, remotePath),
      sftp: (id) => sftpCalculateSize(id, remotePath),
    }),
  )
  ipcMain.handle(
    'sftp-set-attributes',
    async (
      _event,
      sessionId: string,
      remotePath: string,
      attrs: { mode?: number; uid?: number; gid?: number },
      options?: { recursive?: boolean; addXToDirectories?: boolean },
    ) =>
      dispatchRemote(sessionId, {
        s3: () => s3SetAttributes(),
        ftp: () => ftpSetAttributes(),
        sftp: (id) => sftpSetAttributes(id, remotePath, attrs, options),
      }),
  )

  ipcMain.handle(
    'sftp-find-files',
    async (
      event,
      sessionId: string,
      options: {
        rootPath: string
        pattern: string
        recursive: boolean
        caseSensitive: boolean
        filesOnly: boolean
        foldersOnly: boolean
      },
      operationId: string,
    ) => {
      const callbacks = {
        onProgress: (payload: {
          scannedDirs: number
          matchCount: number
          currentDir: string
          limitReached?: boolean
        }) => {
          event.sender.send('sftp-find-progress', { operationId, ...payload })
        },
        onMatch: (match: { path: string; name: string; type: 'file' | 'folder'; size?: number; mtime?: number }) => {
          event.sender.send('sftp-find-match', { operationId, match })
        },
      }
      return dispatchRemote(sessionId, {
        s3: (id) => s3FindFiles(id, options, callbacks),
        ftp: (id) => ftpFindFiles(id, options, callbacks),
        sftp: (id) => sftpFindFiles(id, options, callbacks),
      })
    },
  )
  ipcMain.handle('sftp-find-cancel', (_event, sessionId: string) => {
    cancelSftpFind(sessionId)
    cancelS3Find(sessionId)
    cancelFtpFind(sessionId)
  })

  ipcMain.handle(
    'sftp-download-save-dialog',
    async (event, sessionId: string, remotePath: string, operationId: string) => {
      const win = BrowserWindow.fromWebContents(event.sender)
      const base = path.posix.basename(String(remotePath).replace(/\\/g, '/')) || 'download'
      const { canceled, filePath } = await dialog.showSaveDialog(win ?? undefined, {
        defaultPath: base,
        buttonLabel: 'Save',
      })
      if (canceled || !filePath) {
        return { ok: false as const, cancelled: true as const }
      }
      const r = await remoteDownload(sessionId, remotePath, filePath, (loaded, total) => {
        event.sender.send('sftp-transfer-progress', { operationId, loaded, total })
      })
      return r.ok ? { ok: true as const, localPath: filePath } : r
    },
  )

  ipcMain.handle(
    'sftp-download-to-path',
    async (
      event,
      sessionId: string,
      remotePath: string,
      localPath: string,
      operationId: string,
      localRoot?: string,
    ) => {
      const safe =
        localRoot?.trim()
          ? assertPathUnderRoot(localRoot.trim(), localPath)
          : path.resolve(localPath)
      if (!safe) return { ok: false as const, error: 'Path outside local root' }
      return remoteDownload(sessionId, remotePath, safe, (loaded, total) => {
        event.sender.send('sftp-transfer-progress', { operationId, loaded, total })
      })
    },
  )

  ipcMain.handle(
    'sftp-upload-from-local',
    async (
      event,
      sessionId: string,
      localPath: string,
      remotePath: string,
      operationId: string,
      localRoot?: string,
    ) => {
      const safe =
        localRoot?.trim()
          ? assertPathUnderRoot(localRoot.trim(), localPath)
          : path.resolve(localPath)
      if (!safe) return { ok: false as const, error: 'Path outside local root' }
      return remoteUpload(sessionId, safe, remotePath, (loaded, total) => {
        event.sender.send('sftp-transfer-progress', { operationId, loaded, total })
      })
    },
  )

  ipcMain.handle(
    'sftp-copy-remote-file',
    async (event, sessionId: string, remoteSrc: string, remoteDest: string, operationId: string) => {
      return remoteCopy(sessionId, remoteSrc, remoteDest, (loaded, total) => {
        event.sender.send('sftp-transfer-progress', { operationId, loaded, total })
      })
    },
  )

  ipcMain.handle('local-pick-folder', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const { canceled, filePaths } = await dialog.showOpenDialog(win ?? undefined, {
      properties: ['openDirectory', 'createDirectory'],
    })
    if (canceled || !filePaths?.[0]) return { ok: false as const, cancelled: true as const }
    return { ok: true as const, path: filePaths[0] }
  })

  ipcMain.handle(
    'local-pick-file',
    async (event, options?: { title?: string; defaultPath?: string }) => {
      const win = BrowserWindow.fromWebContents(event.sender)
      const { canceled, filePaths } = await dialog.showOpenDialog(win ?? undefined, {
        title: options?.title || 'Select File to Compare',
        defaultPath: options?.defaultPath,
        properties: ['openFile'],
      })
      if (canceled || !filePaths?.[0]) return { ok: false as const, cancelled: true as const }
      return { ok: true as const, path: filePaths[0] }
    },
  )

  ipcMain.handle('local-readdir', async (_event, root: string, dirPath: string) =>
    localReaddir(root, dirPath),
  )

  ipcMain.handle(
    'local-write-file-base64',
    async (_event, root: string, filePath: string, base64Data: string) =>
      localWriteFileBase64(root, filePath, base64Data),
  )

  ipcMain.handle('local-path-parent', async (_event, root: string, cwd: string) =>
    localParentDir(root, cwd),
  )

  ipcMain.handle('log-aggregator-pick-zip', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const { canceled, filePaths } = await dialog.showOpenDialog(win ?? undefined, {
      properties: ['openFile'],
      filters: [{ name: 'Zip archives', extensions: ['zip'] }],
    })
    if (canceled || !filePaths?.[0]) return { ok: false as const, cancelled: true as const }
    return { ok: true as const, path: filePaths[0] }
  })

  ipcMain.handle('log-aggregator-pick-output', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const { canceled, filePaths } = await dialog.showOpenDialog(win ?? undefined, {
      properties: ['openDirectory', 'createDirectory'],
    })
    if (canceled || !filePaths?.[0]) return { ok: false as const, cancelled: true as const }
    return { ok: true as const, path: filePaths[0] }
  })

  ipcMain.handle('log-aggregator-run', async (event, zipPath: string, outputDir: string) => {
    if (!isAdminSender(event.sender)) {
      return { ok: false as const, error: 'Admin login required' }
    }
    return runLogAggregator(zipPath, outputDir, (progress) => {
      event.sender.send('log-aggregator-progress', progress)
    })
  })

  ipcMain.handle('log-aggregator-show-output', async (_event, outputDir: string) => {
    const err = await shell.openPath(outputDir)
    if (err) return { ok: false as const, error: err }
    return { ok: true as const }
  })

  ipcMain.handle('net-scan-get-interfaces', () => ({ ok: true as const, interfaces: getIpv4Interfaces() }))
  ipcMain.handle('net-scan-start', async (event, payload: NetScanStartPayload) =>
    startNetScan(event.sender, payload),
  )
  ipcMain.handle('net-scan-cancel', () => {
    cancelNetScan()
    return { ok: true as const }
  })

  // --- Checksum & Integrity Verification ---
  ipcMain.handle(
    'file-calculate-checksum',
    async (_event, payload: { filePath?: string; base64Content?: string }) => {
      try {
        let buf: Buffer
        if (payload.base64Content) {
          buf = Buffer.from(payload.base64Content, 'base64')
        } else if (payload.filePath && fs.existsSync(payload.filePath)) {
          buf = await fs.promises.readFile(payload.filePath)
        } else {
          return { ok: false as const, error: 'No valid file path or base64 content provided' }
        }
        const md5 = crypto.createHash('md5').update(buf).digest('hex')
        const sha256 = crypto.createHash('sha256').update(buf).digest('hex')
        const sha1 = crypto.createHash('sha1').update(buf).digest('hex')
        return { ok: true as const, md5, sha256, sha1, size: buf.length }
      } catch (e: any) {
        return { ok: false as const, error: e?.message || String(e) }
      }
    },
  )

  // --- Local File Operations for File Nodes ---
  ipcMain.handle(
    'local-read-file',
    async (_event, filePath: string, encoding: BufferEncoding = 'utf-8') => {
      try {
        if (!fs.existsSync(filePath)) {
          return { ok: false as const, error: `File not found: ${filePath}` }
        }
        const content = await fs.promises.readFile(filePath, { encoding })
        return { ok: true as const, content }
      } catch (e: any) {
        return { ok: false as const, error: e?.message || String(e) }
      }
    },
  )

  ipcMain.handle(
    'local-write-file',
    async (_event, filePath: string, content: string, encoding: BufferEncoding = 'utf-8') => {
      try {
        await fs.promises.mkdir(path.dirname(filePath), { recursive: true })
        await fs.promises.writeFile(filePath, content, { encoding })
        return { ok: true as const }
      } catch (e: any) {
        return { ok: false as const, error: e?.message || String(e) }
      }
    },
  )

  ipcMain.handle(
    'local-list-files',
    async (_event, dirPath: string, pattern?: string) => {
      try {
        if (!fs.existsSync(dirPath)) {
          return { ok: false as const, error: `Directory not found: ${dirPath}` }
        }
        const filenames = await fs.promises.readdir(dirPath)
        let matches = filenames
        if (pattern && pattern.trim()) {
          const p = pattern.trim().toLowerCase()
          if (p.startsWith('*.')) {
            const ext = p.slice(1)
            matches = filenames.filter((f) => f.toLowerCase().endsWith(ext))
          } else if (p.includes('*')) {
            const regex = new RegExp('^' + p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i')
            matches = filenames.filter((f) => regex.test(f))
          } else {
            matches = filenames.filter((f) => f.toLowerCase().includes(p))
          }
        }
        return {
          ok: true as const,
          files: matches.map((name) => path.join(dirPath, name)),
          filenames: matches,
        }
      } catch (e: any) {
        return { ok: false as const, error: e?.message || String(e) }
      }
    },
  )

  // --- Automation Webhook Inbound Server ---
  ipcMain.handle('automation-webhook-start', async (event, port: number = 8989) => {
    if (automationWebhookServer) {
      if (automationWebhookPort === port) {
        return { ok: true as const, port: automationWebhookPort, message: 'Already listening' }
      }
      try {
        automationWebhookServer.close()
      } catch {
        /* noop */
      }
      automationWebhookServer = null
      automationWebhookPort = null
    }

    return new Promise<{ ok: boolean; port?: number; error?: string }>((resolve) => {
      try {
        const server = http.createServer((req, res) => {
          res.setHeader('Access-Control-Allow-Origin', '*')
          res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With')

          if (req.method === 'OPTIONS') {
            res.writeHead(204)
            res.end()
            return
          }

          const chunks: Buffer[] = []
          req.on('data', (c) => chunks.push(c))
          req.on('end', () => {
            const rawBody = Buffer.concat(chunks).toString('utf-8')
            let parsedBody: any = rawBody
            try {
              if (rawBody.trim().startsWith('{') || rawBody.trim().startsWith('[')) {
                parsedBody = JSON.parse(rawBody)
              }
            } catch {
              /* keep string */
            }

            const parsedUrl = new URL(req.url || '/', `http://localhost:${port}`)
            const queryParams: Record<string, string> = {}
            parsedUrl.searchParams.forEach((v, k) => {
              queryParams[k] = v
            })

            const payload = {
              port,
              method: req.method || 'POST',
              path: parsedUrl.pathname,
              query: queryParams,
              headers: req.headers,
              body: parsedBody,
              rawBody,
              timestamp: Date.now(),
            }

            event.sender.send('automation-webhook-received', payload)

            res.writeHead(200, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ ok: true, received: true, timestamp: Date.now() }))
          })
        })

        server.on('error', (err: any) => {
          automationWebhookServer = null
          automationWebhookPort = null
          resolve({ ok: false, error: err?.message || 'Server error' })
        })

        server.listen(port, '0.0.0.0', () => {
          automationWebhookServer = server
          automationWebhookPort = port
          resolve({ ok: true, port })
        })
      } catch (e: any) {
        resolve({ ok: false, error: e?.message || String(e) })
      }
    })
  })

  ipcMain.handle('automation-webhook-stop', async () => {
    if (automationWebhookServer) {
      try {
        automationWebhookServer.close()
      } catch {
        /* noop */
      }
      automationWebhookServer = null
      automationWebhookPort = null
    }
    return { ok: true as const }
  })

  ipcMain.handle('automation-webhook-status', () => {
    return {
      ok: true as const,
      running: Boolean(automationWebhookServer),
      port: automationWebhookPort,
    }
  })

  // --- Automation File Watcher ---
  ipcMain.handle(
    'automation-file-watch-start',
    async (event, watchId: string, dirPath: string, pattern?: string) => {
      try {
        if (!fs.existsSync(dirPath)) {
          return { ok: false as const, error: `Directory does not exist: ${dirPath}` }
        }
        if (automationFileWatchers.has(watchId)) {
          try {
            automationFileWatchers.get(watchId)?.close()
          } catch {
            /* noop */
          }
          automationFileWatchers.delete(watchId)
        }

        const debounceMap = new Map<string, NodeJS.Timeout>()

        const watcher = fs.watch(dirPath, (eventType, filename) => {
          if (!filename) return
          if (pattern && pattern.trim()) {
            const p = pattern.trim().toLowerCase()
            if (p.startsWith('*.')) {
              if (!filename.toLowerCase().endsWith(p.slice(1))) return
            } else if (p.includes('*')) {
              const regex = new RegExp(
                '^' + p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$',
                'i',
              )
              if (!regex.test(filename)) return
            } else if (!filename.toLowerCase().includes(p)) {
              return
            }
          }

          const fullPath = path.join(dirPath, filename)
          const key = `${eventType}:${fullPath}`
          if (debounceMap.has(key)) {
            clearTimeout(debounceMap.get(key)!)
          }
          debounceMap.set(
            key,
            setTimeout(async () => {
              debounceMap.delete(key)
              let size = 0
              try {
                const st = await fs.promises.stat(fullPath)
                size = st.size
              } catch {
                /* deleted */
              }

              event.sender.send('automation-file-watch-event', {
                watchId,
                eventType,
                filename,
                dirPath,
                fullPath,
                size,
                timestamp: Date.now(),
              })
            }, 300),
          )
        })

        automationFileWatchers.set(watchId, watcher)
        return { ok: true as const }
      } catch (e: any) {
        return { ok: false as const, error: e?.message || String(e) }
      }
    },
  )

  ipcMain.handle('automation-file-watch-stop', async (_event, watchId: string) => {
    if (automationFileWatchers.has(watchId)) {
      try {
        automationFileWatchers.get(watchId)?.close()
      } catch {
        /* noop */
      }
      automationFileWatchers.delete(watchId)
    }
    return { ok: true as const }
  })

  // UDP Edge Discovery
  ipcMain.handle('udp-discovery-start', (event, localPort: number, listenDurationMs: number) =>
    startUdpDiscovery(event.sender, localPort, listenDurationMs),
  )
  ipcMain.handle('udp-discovery-stop', () => {
    stopUdpDiscovery()
    return { ok: true as const }
  })
  ipcMain.handle(
    'udp-discovery-send-probe',
    (_event, targetIp: string, targetPort: number, message: string) =>
      sendUdpProbe(targetIp, targetPort, message),
  )
  ipcMain.handle('udp-discovery-is-running', () => isUdpDiscoveryRunning())
  ipcMain.handle('workshop-config', () => ({ url: process.env.WORKSHOP_URL || __ZEUS_EMBED_WORKSHOP_URL__ || '' }))
  ipcMain.handle('reader-discovery-start', async (event, payload: ReaderDiscoveryPayload) =>
    startReaderDiscovery(event.sender, payload),
  )
  ipcMain.handle('reader-discovery-cancel', () => {
    cancelReaderDiscovery()
    return { ok: true as const }
  })

  const getSecretsPath = () => path.join(app.getPath('userData'), 'secrets.json')

  ipcMain.handle('safe-store-set', async (_event, key: string, value: string) => {
    const encrypted = safeStorage.encryptString(value)
    const base64 = encrypted.toString('base64')
    const secretsPath = getSecretsPath()
    let data: Record<string, string> = {}
    if (fs.existsSync(secretsPath)) {
      try {
        const raw = fs.readFileSync(secretsPath, 'utf-8')
        data = JSON.parse(raw)
        if (!data || typeof data !== 'object') data = {}
      } catch {
        data = {}
      }
    }
    data[key] = base64
    fs.writeFileSync(secretsPath, JSON.stringify(data), 'utf-8')
    return true
  })

  ipcMain.handle('safe-store-get', async (_event, key: string) => {
    const secretsPath = getSecretsPath()
    if (!fs.existsSync(secretsPath)) return null
    try {
      const raw = fs.readFileSync(secretsPath, 'utf-8')
      const data = JSON.parse(raw) as Record<string, string>
      const base64 = data?.[key]
      if (base64 === undefined || base64 === null) return null
      return safeStorage.decryptString(Buffer.from(base64, 'base64'))
    } catch {
      return null
    }
  })

  ipcMain.handle('safe-store-delete', async (_event, key: string) => {
    const secretsPath = getSecretsPath()
    if (!fs.existsSync(secretsPath)) return
    try {
      const raw = fs.readFileSync(secretsPath, 'utf-8')
      const data = JSON.parse(raw) as Record<string, string>
      if (!data || typeof data !== 'object') return
      delete data[key]
      fs.writeFileSync(secretsPath, JSON.stringify(data), 'utf-8')
    } catch {
      /* ignore */
    }
  })

  ipcMain.handle('admin-login', (event, username: string, password: string) => {
    if (!verifyAdminCredentials(username, password)) {
      return { ok: false, error: 'Invalid username or password' }
    }
    grantAdminSession(event.sender)
    return { ok: true }
  })

  ipcMain.handle('admin-logout', (event) => {
    revokeAdminSession(event.sender)
    return { ok: true }
  })

  ipcMain.handle('admin-is-authenticated', (event) => {
    return { ok: isAdminSender(event.sender) }
  })

  // Automation building blocks (script)
  ipcMain.handle('automation-run-script', async (event, payload) => {
    if (!isAdminSender(event.sender)) {
      return { ok: false as const, error: 'Admin login required to run scripts' }
    }
    return runAutomationScript(payload)
  })
  ipcMain.handle('automation-open-scripts-folder', async () => {
    const info = openScriptsFolder()
    if (!info.ok) return info
    ensureScriptsDir()
    const err = await shell.openPath(info.path)
    if (err) return { ok: false as const, error: err }
    return { ok: true as const, path: info.path }
  })
  ipcMain.handle('automation-get-scripts-dir', () => {
    try {
      return { ok: true as const, path: ensureScriptsDir() }
    } catch (e: any) {
      return { ok: false as const, error: e?.message || String(e) }
    }
  })

  // Automation Power Handlers (SSH, Network Probe, WebSocket, Crypto, Clipboard, Open, Desktop Notify)
  ipcMain.handle('automation-ssh-exec', (_event, payload) => runSshExec(payload))
  ipcMain.handle('automation-net-probe', (_event, payload) => runNetworkProbe(payload))
  ipcMain.handle('automation-ws-request', (_event, payload) => runWebSocketRequest(payload))
  ipcMain.handle('automation-crypto-hash', (_event, payload) => runCryptoHash(payload))
  ipcMain.handle('automation-clipboard-read', () => ({ ok: true as const, text: clipboard.readText() }))
  ipcMain.handle('automation-clipboard-write', (_event, text: string) => {
    clipboard.writeText(String(text ?? ''))
    return { ok: true as const }
  })
  ipcMain.handle('automation-open-target', (_event, payload) => openSystemTarget(payload))
  ipcMain.handle('automation-desktop-notify', (_event, payload) => showDesktopNotification(payload))
  ipcMain.handle('automation-system-info', (_event, payload) => runSystemInfo(payload))
  ipcMain.handle('automation-git-cmd', (_event, payload) => runGitCommand(payload))
  ipcMain.handle('automation-docker-cmd', (_event, payload) => runDockerCommand(payload))
  ipcMain.handle('automation-screenshot', (_event, payload) => captureDesktopScreenshot(payload))
  ipcMain.handle('automation-record-source', (_event, payload) => getDesktopRecordSource(payload))
  ipcMain.handle('automation-record-save', (_event, payload) => saveDesktopRecording(payload))
  ipcMain.handle('automation-browser-run', (_event, payload) => runBrowserAutomation(payload))
  ipcMain.handle('automation-spreadsheet-op', (_event, payload) => runSpreadsheetOp(payload))
  ipcMain.handle('automation-archive-op', (_event, payload) => runArchiveOp(payload))
  ipcMain.handle('automation-export-report-pdf', (_event, payload) => exportReportPdf(payload))
  ipcMain.handle('automation-email-send', (_event, payload) => runEmailSend(payload))
  ipcMain.handle('automation-email-fetch', (_event, payload) => runEmailFetch(payload))
  ipcMain.handle('automation-mqtt-op', (_event, payload) => runMqttOp(payload))
  ipcMain.handle('automation-redis-op', (_event, payload) => runRedisOp(payload))
  ipcMain.handle('automation-kafka-op', (_event, payload) => runKafkaOp(payload))
  ipcMain.handle('automation-sftp-transfer', (_event, payload) => runAutomationSftpTransfer(payload))
  ipcMain.handle('automation-s3-op', (_event, payload) => runAutomationS3Op(payload))

  // Extended Files Tab Handlers (Grep, Remote Archive, Live Tail, Disk Usage, Symlink, S3 Presign, Cross-Copy)
  ipcMain.handle('sftp-grep', (_event, sessionId: string, dirPath: string, query: string, opts?: { regex?: boolean; caseSensitive?: boolean; maxMatches?: number }) =>
    sftpGrep(sessionId, dirPath, query, opts),
  )
  ipcMain.handle('sftp-archive-op', (_event, sessionId: string, payload: { op: 'compress' | 'extract'; paths: string[]; destPath: string; format?: 'tar.gz' | 'zip' }) =>
    sftpArchiveOp(sessionId, payload),
  )
  ipcMain.handle('sftp-tail-start', (event, sessionId: string, tailId: string, remotePath: string, initialLines?: number) =>
    sftpTailStart(
      sessionId,
      tailId,
      remotePath,
      initialLines ?? 120,
      (chunk) => {
        if (!event.sender.isDestroyed()) event.sender.send('sftp-tail-data', { tailId, chunk })
      },
      (reason) => {
        if (!event.sender.isDestroyed()) event.sender.send('sftp-tail-end', { tailId, reason })
      },
    ),
  )
  ipcMain.handle('sftp-tail-stop', (_event, tailId: string) => {
    sftpTailStop(tailId)
    return { ok: true as const }
  })
  ipcMain.handle('sftp-disk-usage', (_event, sessionId: string, dirPath: string) =>
    sftpDiskUsage(sessionId, dirPath),
  )
  ipcMain.handle('s3-disk-usage', (_event, sessionId: string, dirPath: string) =>
    s3DiskUsage(sessionId, dirPath),
  )
  ipcMain.handle('sftp-create-symlink', (_event, sessionId: string, targetPath: string, linkPath: string) =>
    sftpCreateSymlink(sessionId, targetPath, linkPath),
  )
  ipcMain.handle('s3-presign-url', (_event, sessionId: string, remotePath: string, expiresInSec?: number) =>
    s3PresignUrl(sessionId, remotePath, expiresInSec),
  )
  ipcMain.handle('files-cross-copy', (_event, payload) => filesCrossCopy(payload))

  // Admin Shell/Terminal IPC handlers (node-pty, multi-tab support)
  ipcMain.on('shell-start', (event, sessionId: string, cols: number = 80, rows: number = 24) => {
    if (!isAdminSender(event.sender)) {
      mainWindow?.webContents.send('shell-exit', sessionId, 1, 'Admin required')
      return
    }
    const existing = shellProcesses.get(sessionId)
    if (existing) {
      existing.kill()
      shellProcesses.delete(sessionId)
    }
    const isWin = process.platform === 'win32'
    const shell = isWin ? (process.env.COMSPEC || 'cmd.exe') : (process.env.SHELL || '/bin/bash')
    const args = isWin ? [] : ['-l']
    const proc = pty.spawn(shell, args, {
      name: 'xterm-256color',
      cols: cols || 80,
      rows: rows || 24,
      cwd: process.cwd(),
      env: process.env as Record<string, string>,
    })
    shellProcesses.set(sessionId, proc)
    proc.onData((data: string) => {
      mainWindow?.webContents.send('shell-data', sessionId, data)
    })
    proc.onExit(({ exitCode, signal }) => {
      shellProcesses.delete(sessionId)
      mainWindow?.webContents.send('shell-exit', sessionId, exitCode, signal)
    })
  })

  ipcMain.on('shell-write', (event, sessionId: string, data: string) => {
    if (!isAdminSender(event.sender)) return
    const proc = shellProcesses.get(sessionId)
    if (proc) proc.write(data)
  })

  ipcMain.on('shell-resize', (event, sessionId: string, cols: number, rows: number) => {
    if (!isAdminSender(event.sender)) return
    const proc = shellProcesses.get(sessionId)
    if (proc) proc.resize(cols, rows)
  })

  ipcMain.on('shell-kill', (event, sessionId: string) => {
    if (!isAdminSender(event.sender)) return
    const proc = shellProcesses.get(sessionId)
    if (proc) {
      proc.kill()
      shellProcesses.delete(sessionId)
    }
  })

  let lastUpdateCheckTrigger: 'manual' | 'startup' | 'periodic' = 'startup'

  function runUpdateCheck(trigger: 'manual' | 'startup' | 'periodic') {
    lastUpdateCheckTrigger = trigger
    console.log(`Checking for updates (${trigger})...`)
    // When auto-update is off, downloads only start from Settings (start-download).
    // When on, update-available triggers downloadUpdate().
    autoUpdater.autoDownload = false

    if (isDev) {
      console.log('Skipping update check in dev mode')
      mainWindow?.webContents.send('update-not-available')
      return
    }

    if (updateCheckState.inProgress) {
      console.log('Update check already in progress, skipping duplicate request')
      return
    }

    updateCheckState.inProgress = true
    updateCheckState.usedFallback = false
    if (!applyUpdateFeed(primaryFeed, 'primary')) {
      console.warn('Primary update feed not configured; using default app-update.yml feed')
    }

    void autoUpdater.checkForUpdates().catch((err: any) => {
      console.error('Update check failed to start:', err)
    })
  }

  function schedulePeriodicUpdateChecks() {
    if (periodicUpdateInterval) {
      clearInterval(periodicUpdateInterval)
      periodicUpdateInterval = null
    }
    if (isDev || !app.isPackaged) return
    periodicUpdateInterval = setInterval(() => {
      runUpdateCheck('periodic')
    }, AUTO_UPDATE_CHECK_INTERVAL_MS)
    console.log(
      `[auto-update] Background checks every ${AUTO_UPDATE_CHECK_INTERVAL_MS / 3600000}h (packaged app)`
    )
  }

  ipcMain.handle('get-auto-update-enabled', () => getAppPreferences().autoUpdateEnabled)
  ipcMain.handle('set-auto-update-enabled', (_event, enabled: boolean) => {
    setAutoUpdateEnabled(Boolean(enabled))
    return getAppPreferences().autoUpdateEnabled
  })
  ipcMain.handle('get-silent-updates-enabled', () => getAppPreferences().silentUpdatesEnabled)
  ipcMain.handle('set-silent-updates-enabled', (_event, enabled: boolean) => {
    setSilentUpdatesEnabled(Boolean(enabled))
    return getAppPreferences().silentUpdatesEnabled
  })

  // Auto Updater IPC handlers
  ipcMain.on('check-for-update', () => {
    runUpdateCheck('manual')
  })

  ipcMain.on('start-download', () => {
    console.log('User requested download...')
    autoUpdater.downloadUpdate()
  })

  ipcMain.on('quit-and-install', (_event, silent?: boolean) => {
    console.log('Quitting and installing update...', { silent: Boolean(silent) })
    autoUpdater.quitAndInstall(Boolean(silent), !silent)
  })

  // Auto Updater Events
  autoUpdater.on('checking-for-update', () => {
    console.log('Checking for update...')
    mainWindow?.webContents.send('checking-for-update')
  })

  autoUpdater.on('update-available', (info) => {
    updateCheckState.inProgress = false
    const prefs = getAppPreferences()
    const isSilent = prefs.silentUpdatesEnabled && isSilentUpdateInfo(info as any)
    console.log('Update available:', info, { isSilent, trigger: lastUpdateCheckTrigger })
    mainWindow?.webContents.send(
      'update-available',
      decorateUpdateInfo(info as any, {
        silent: isSilent,
        manual: lastUpdateCheckTrigger === 'manual',
      }),
    )
    if (!isDev && app.isPackaged && prefs.autoUpdateEnabled) {
      console.log('[auto-update] Auto-download enabled — starting download')
      void autoUpdater.downloadUpdate().catch((e) => {
        console.error('[auto-update] Automatic download failed:', e)
      })
    }
  })

  autoUpdater.on('update-not-available', (info) => {
    updateCheckState.inProgress = false
    console.log('Update not available:', info)
    mainWindow?.webContents.send('update-not-available', info)
  })

  autoUpdater.on('error', (err) => {
    if (updateCheckState.inProgress && !updateCheckState.usedFallback && secondaryFeed) {
      updateCheckState.usedFallback = true
      console.warn('Primary update feed failed, retrying with secondary feed...', err)
      const applied = applyUpdateFeed(secondaryFeed, 'secondary')
      if (applied) {
        void autoUpdater.checkForUpdates().catch((retryErr: any) => {
          updateCheckState.inProgress = false
          console.error('Secondary update check failed to start:', retryErr)
          mainWindow?.webContents.send('update-error', retryErr?.message ?? 'Secondary update check failed')
        })
        return
      }
    }

    updateCheckState.inProgress = false
    console.error('Update error:', err)
    mainWindow?.webContents.send('update-error', err.message)
  })

  // Auto-check once after launch in production; then repeat on an interval.
  setTimeout(() => runUpdateCheck('startup'), 4000)
  schedulePeriodicUpdateChecks()

  // API config path (persisted in userData)
  const getApiConfigPath = () => path.join(app.getPath('userData'), 'api-config.json')

  // ITX API — url/header/key persisted in userData only when user clicks Save
  ipcMain.handle('get-api-config', () => {
    try {
      const configPath = getApiConfigPath()
      if (fs.existsSync(configPath)) {
        const raw = fs.readFileSync(configPath, 'utf-8')
        const config = JSON.parse(raw) as { url?: string; headerName?: string; key?: string }
        return {
          url: config.url ?? '',
          headerName: config.headerName ?? '',
          key: config.key ?? '',
        }
      }
    } catch (e) {
      console.error('Failed to read API config:', e)
    }
    return { url: '', headerName: '', key: '' }
  })

  ipcMain.handle(
    'save-api-config',
    (_event, url: string, headerName: string, key: string) => {
      try {
        const configPath = getApiConfigPath()
        fs.writeFileSync(
          configPath,
          JSON.stringify({ url: url.trim(), headerName: headerName.trim(), key }),
          'utf-8',
        )
      } catch (e) {
        console.error('Failed to save API config:', e)
      }
    },
  )

  ipcMain.handle(
    'itx-api-request',
    async (_event, url: string, body: string, headerName: string, apiKey: string) => {
    const trimmedUrl = url.trim()
    const trimmedHeader = headerName.trim()
    if (!trimmedUrl) {
      return {
        ok: false,
        status: 0,
        statusText: 'Missing URL',
        data: 'Enter the request URL above.',
        headers: {},
      }
    }
    if (!trimmedHeader) {
      return {
        ok: false,
        status: 0,
        statusText: 'Missing header name',
        data: 'Enter the auth header name above.',
        headers: {},
      }
    }
    if (!apiKey.trim()) {
      return {
        ok: false,
        status: 0,
        statusText: 'Missing API key',
        data: 'Enter your API key above.',
        headers: {},
      }
    }
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        [trimmedHeader]: apiKey,
      }
      const response = await fetch(trimmedUrl, {
        method: 'POST',
        headers,
        body: body || '{}',
      })
      const text = await response.text()
      const resHeaders: Record<string, string> = {}
      response.headers.forEach((val, key) => { resHeaders[key] = val })
      return {
        ok: response.ok,
        status: response.status,
        statusText: response.statusText,
        data: text,
        headers: resHeaders
      }
    } catch (error: any) {
      console.error('ITX API Error:', error)
      return {
        ok: false,
        status: 0,
        statusText: error.message || 'Request failed',
        data: null,
        headers: {}
      }
    }
  })

  type AleRequestPayload = { url: string; options?: Record<string, unknown> }

  const runAleRequest = async (url: string, options: Record<string, unknown> = {}) => {
    if (url.includes('/ALE/api/auth') && options.body) {
      try {
        const body = JSON.parse(String(options.body))
        const creds = getAleCredentials()
        if (
          creds &&
          (body.username === 'use_env_vars' || body.password === 'use_env_vars')
        ) {
          body.username = creds.username
          body.password = resolveAleSecret(creds.password)
          options.body = JSON.stringify(body)
        }
      } catch (e) {
        console.error('Failed to parse auth body for injection', e)
      }
    }

    const ALE_TIMEOUT_MS =
      typeof options.timeoutMs === 'number' && options.timeoutMs > 0
        ? (options.timeoutMs as number)
        : 8_000
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), ALE_TIMEOUT_MS)

    try {
      const response = await fetch(url, { ...options, signal: controller.signal })
      clearTimeout(timeoutId)
      const text = await response.text()
      const headers: Record<string, string> = {}
      response.headers.forEach((val, key) => {
        headers[key] = val
      })

      const getSetCookie = (response.headers as Headers & { getSetCookie?: () => string[] })
        .getSetCookie
      if (typeof getSetCookie === 'function') {
        const cookies = getSetCookie.call(response.headers)
        if (cookies.length > 0) {
          headers['set-cookie'] = cookies
            .map((line: string) => line.split(';')[0]?.trim())
            .filter(Boolean)
            .join('; ')
        }
      } else if (headers['set-cookie']) {
        headers['set-cookie'] = headers['set-cookie'].split(';')[0]?.trim() ?? headers['set-cookie']
      }

      return {
        ok: response.ok,
        status: response.status,
        statusText: response.statusText,
        data: text,
        headers,
      }
    } catch (error: unknown) {
      clearTimeout(timeoutId)
      const err = error as { message?: string; name?: string }
      console.error('ALE Request Error:', err)
      let msg = err.message || 'Request failed'
      if (err.name === 'AbortError') {
        msg = `Connection timed out after ${ALE_TIMEOUT_MS / 1000}s. Check that the server is reachable at the given IP and port (try http://IP:port in a browser).`
      } else if (msg.includes('ECONNREFUSED')) {
        msg = 'Connection refused. Server may be down, or the port is wrong (try 80, 8080, or 8081).'
      } else if (msg.includes('ETIMEDOUT') || msg.includes('ENOTFOUND')) {
        msg = 'Host unreachable. Check network, firewall, and that the IP is correct.'
      }
      return {
        ok: false,
        status: 0,
        statusText: msg,
        data: null,
        headers: {},
      }
    }
  }

  // ALE API Proxy to bypass CORS (single request)
  ipcMain.handle('ale-get-credential-meta', () => {
    const creds = getAleCredentials()
    if (!creds) return { ok: false as const }
    return {
      ok: true as const,
      username: creds.username,
      passwordIsHashed: passwordLooksHashed(creds.password),
    }
  })

  ipcMain.handle('ale-get-basic-auth-header', () => {
    const creds = getAleCredentials()
    if (!creds) return { ok: false as const, error: 'Missing Edge credentials in environment' }
    return {
      ok: true as const,
      username: creds.username,
      header: makeAleBasicAuthHeader(creds.username, creds.password),
    }
  })

  ipcMain.handle('ale-request', async (_event, url: string, options: Record<string, unknown>) => {
    return runAleRequest(url, options ?? {})
  })

  /** Run multiple Edge HTTP calls in the main process with one IPC round-trip (like Bruno in parallel). */
  ipcMain.handle('ale-request-batch', async (_event, requests: AleRequestPayload[]) => {
    return Promise.all(
      requests.map(({ url, options }) => runAleRequest(url, (options ?? {}) as Record<string, unknown>)),
    )
  })

  autoUpdater.on('download-progress', (progressObj) => {
    let log_message = "Download speed: " + progressObj.bytesPerSecond
    log_message = log_message + ' - Downloaded ' + progressObj.percent + '%'
    log_message = log_message + ' (' + progressObj.transferred + "/" + progressObj.total + ')'
    console.log(log_message)
    mainWindow?.webContents.send('download-progress', progressObj)
  })

  autoUpdater.on('update-downloaded', (info) => {
    const prefs = getAppPreferences()
    const isSilent = prefs.silentUpdatesEnabled && isSilentUpdateInfo(info as any)
    autoUpdater.autoInstallOnAppQuit = true
    autoUpdater.autoRunAppAfterInstall = !isSilent
    console.log('Update downloaded:', info, { isSilent, trigger: lastUpdateCheckTrigger })
    mainWindow?.webContents.send(
      'update-downloaded',
      decorateUpdateInfo(info as any, {
        silent: isSilent,
        manual: lastUpdateCheckTrigger === 'manual',
      }),
    )
  })
})

// On macOS, re-create window when dock icon is clicked
app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    console.log('No windows, creating new one...')
    createWindow()
  }
})

app.on('window-all-closed', () => {
  if (periodicUpdateInterval) {
    clearInterval(periodicUpdateInterval)
    periodicUpdateInterval = null
  }
  // Clean up TCP handlers
  tcpHandler?.shutdown()
  shutdownTcpServerSync()
  disconnectCustomTcpClientSync()
  Array.from(handheldHandlers.values()).forEach(handler => handler.shutdown())
  handheldHandlers.clear()
  shellProcesses.forEach((proc) => proc.kill())
  shellProcesses.clear()
  closeAllPopoutWindows()
  stopUdpDiscovery()
  cancelReaderDiscovery()
  dbDisconnect()
  void sftpDisconnectAll()
  void s3DisconnectAll()
  void ftpDisconnectAll()
  if (automationWebhookServer) {
    try {
      automationWebhookServer.close()
    } catch {
      /* noop */
    }
    automationWebhookServer = null
  }
  for (const watcher of automationFileWatchers.values()) {
    try {
      watcher.close()
    } catch {
      /* noop */
    }
  }
  automationFileWatchers.clear()

  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', () => {
  // Clean up TCP handlers before quitting
  tcpHandler?.shutdown()
  shutdownTcpServerSync()
  disconnectCustomTcpClientSync()
  Array.from(handheldHandlers.values()).forEach(handler => handler.shutdown())
  handheldHandlers.clear()
  shellProcesses.forEach((proc) => proc.kill())
  shellProcesses.clear()
  closeAllPopoutWindows()
  stopUdpDiscovery()
  cancelReaderDiscovery()
  dbDisconnect()
  void sftpDisconnectAll()
  void s3DisconnectAll()
  void ftpDisconnectAll()
})
// trigger rebuild 2
