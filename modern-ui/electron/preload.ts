import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { NetScanStartPayload } from './net-scan-handler.js'
import type { ReaderDiscoveryPayload, ReaderVendor } from './reader-discovery-handler.js'

contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,
  minimize: () => ipcRenderer.send('window-minimize'),
  maximize: () => ipcRenderer.send('window-maximize'),
  close: () => ipcRenderer.send('window-close'),
  
  // TCP Emulator
  tcpConnect: (host: string, port: number) =>
    ipcRenderer.invoke('tcp-connect', host, port) as Promise<{ ok: boolean; message?: string; error?: string }>,
  tcpDisconnect: () => ipcRenderer.send('tcp-disconnect'),
  tcpSendTags: (tags: any[], driverCode: string, delayMs: number) => 
    ipcRenderer.send('tcp-send-tags', tags, driverCode, delayMs),
  tcpCancelSend: () => ipcRenderer.send('tcp-cancel-send'),
  tcpIsConnected: () => ipcRenderer.invoke('tcp-is-connected'),
  labelaryRender: (zpl: string, dpmm: number, widthIn: number, heightIn: number) =>
    ipcRenderer.invoke('labelary-render', zpl, dpmm, widthIn, heightIn),

  // TCP Event listeners
  onTcpConnected: (callback: (message: string) => void) => 
    ipcRenderer.on('tcp-connected', (_event, message) => callback(message)),
  onTcpDisconnected: (callback: (message: string) => void) => 
    ipcRenderer.on('tcp-disconnected', (_event, message) => callback(message)),
  onTcpError: (callback: (message: string) => void) => 
    ipcRenderer.on('tcp-error', (_event, message) => callback(message)),
  onTcpProgress: (callback: (message: string) => void) => 
    ipcRenderer.on('tcp-progress', (_event, message) => callback(message)),
  onTcpComplete: (callback: (message: string) => void) => 
    ipcRenderer.on('tcp-complete', (_event, message) => callback(message)),
  
  // Handheld Server (multi-port: pass port to all methods, events include port)
  handheldStart: (port: number) => ipcRenderer.send('handheld-start', port),
  handheldStop: (port: number) => ipcRenderer.send('handheld-stop', port),
  handheldSendEpcs: (port: number, tags: any[], delayMs: number, verboseProgress?: boolean) =>
    ipcRenderer.send('handheld-send-epcs', port, tags, delayMs, verboseProgress !== false),
  handheldSendRecipe: (port: number, recipe: unknown, delayMs: number, verboseProgress?: boolean) =>
    ipcRenderer.send('handheld-send-recipe', port, recipe, delayMs, verboseProgress !== false),
  handheldCancelSend: (port: number) => ipcRenderer.send('handheld-cancel-send', port),
  handheldIsRunning: (port: number) => ipcRenderer.invoke('handheld-is-running', port),
  
  // Handheld Event listeners - callback receives (port, message)
  onHandheldStarted: (callback: (port: number, message: string) => void) => 
    ipcRenderer.on('handheld-started', (_event, port: number, message: string) => callback(port, message)),
  onHandheldStopped: (callback: (port: number, message: string) => void) => 
    ipcRenderer.on('handheld-stopped', (_event, port: number, message: string) => callback(port, message)),
  onHandheldError: (callback: (port: number, message: string) => void) => 
    ipcRenderer.on('handheld-error', (_event, port: number, message: string) => callback(port, message)),
  onHandheldProgress: (callback: (port: number, message: string) => void) => 
    ipcRenderer.on('handheld-progress', (_event, port: number, message: string) => callback(port, message)),
  onHandheldComplete: (callback: (port: number, message: string) => void) => 
    ipcRenderer.on('handheld-complete', (_event, port: number, message: string) => callback(port, message)),
  
  // OCR
  ocrSend: (host: string, message: string) => ipcRenderer.send('ocr-send', host, message),
  onOcrSuccess: (callback: (message: string) => void) => 
    ipcRenderer.on('ocr-success', (_event, message) => callback(message)),
  onOcrError: (callback: (message: string) => void) => 
    ipcRenderer.on('ocr-error', (_event, message) => callback(message)),

  // Custom Message
  customSend: (host: string, port: number, message: string) => ipcRenderer.send('custom-send', host, port, message),
  onCustomSuccess: (callback: (message: string) => void) => 
    ipcRenderer.on('custom-success', (_event, message) => callback(message)),
  onCustomError: (callback: (message: string) => void) => 
    ipcRenderer.on('custom-error', (_event, message) => callback(message)),

  // Custom TCP Server (Hercules-style)
  tcpServerStart: (port: number, host?: string) =>
    ipcRenderer.invoke('tcp-server-start', port, host),
  tcpServerStop: () =>
    ipcRenderer.invoke('tcp-server-stop'),
  tcpServerStatus: () =>
    ipcRenderer.invoke('tcp-server-status'),
  tcpServerSend: (
    payload: string,
    options?: { clientId?: string; hex?: boolean; lineEnding?: 'none' | 'lf' | 'crlf' | 'cr' },
  ) => ipcRenderer.invoke('tcp-server-send', payload, options),
  tcpServerDisconnectClient: (clientId: string) =>
    ipcRenderer.invoke('tcp-server-disconnect-client', clientId),
  onTcpServerStatus: (
    callback: (status: {
      running: boolean
      host: string
      port: number | null
      clients: { id: string; address: string; port: number; connectedAt: number }[]
    }) => void,
  ) => {
    const handler = (_e: unknown, status: Parameters<typeof callback>[0]) => callback(status)
    ipcRenderer.on('tcp-server-status', handler)
    return () => ipcRenderer.removeListener('tcp-server-status', handler)
  },
  onTcpServerClientConnected: (
    callback: (client: { id: string; address: string; port: number; connectedAt: number }) => void,
  ) => {
    const handler = (_e: unknown, client: Parameters<typeof callback>[0]) => callback(client)
    ipcRenderer.on('tcp-server-client-connected', handler)
    return () => ipcRenderer.removeListener('tcp-server-client-connected', handler)
  },
  onTcpServerClientDisconnected: (
    callback: (client: { id: string; address: string; port: number; connectedAt: number }) => void,
  ) => {
    const handler = (_e: unknown, client: Parameters<typeof callback>[0]) => callback(client)
    ipcRenderer.on('tcp-server-client-disconnected', handler)
    return () => ipcRenderer.removeListener('tcp-server-client-disconnected', handler)
  },
  onTcpServerData: (
    callback: (event: {
      clientId: string
      address: string
      port: number
      text: string
      hex: string
      byteLength: number
      timestamp: number
    }) => void,
  ) => {
    const handler = (_e: unknown, event: Parameters<typeof callback>[0]) => callback(event)
    ipcRenderer.on('tcp-server-data', handler)
    return () => ipcRenderer.removeListener('tcp-server-data', handler)
  },
  onTcpServerError: (
    callback: (event: {
      clientId?: string
      address?: string
      port?: number
      message: string
      timestamp: number
    }) => void,
  ) => {
    const handler = (_e: unknown, event: Parameters<typeof callback>[0]) => callback(event)
    ipcRenderer.on('tcp-server-error', handler)
    return () => ipcRenderer.removeListener('tcp-server-error', handler)
  },

  // Custom Persistent TCP Client (Hercules-style)
  tcpClientConnect: (host: string, port: number) =>
    ipcRenderer.invoke('tcp-client-connect', host, port),
  tcpClientDisconnect: () =>
    ipcRenderer.invoke('tcp-client-disconnect'),
  tcpClientStatus: () =>
    ipcRenderer.invoke('tcp-client-status'),
  tcpClientSend: (
    payload: string,
    options?: { hex?: boolean; lineEnding?: 'none' | 'lf' | 'crlf' | 'cr' },
  ) => ipcRenderer.invoke('tcp-client-send', payload, options),
  tcpClientSendOnce: (
    host: string,
    port: number,
    payload: string,
    options?: {
      hex?: boolean
      lineEnding?: 'none' | 'lf' | 'crlf' | 'cr'
      waitForResponse?: boolean
      timeoutMs?: number
    },
  ) => ipcRenderer.invoke('tcp-client-send-once', host, port, payload, options),
  onTcpClientStatus: (
    callback: (status: { connected: boolean; host: string | null; port: number | null }) => void,
  ) => {
    const handler = (_e: unknown, status: Parameters<typeof callback>[0]) => callback(status)
    ipcRenderer.on('tcp-client-status', handler)
    return () => ipcRenderer.removeListener('tcp-client-status', handler)
  },
  onTcpClientData: (
    callback: (event: {
      host: string
      port: number
      text: string
      hex: string
      byteLength: number
      timestamp: number
    }) => void,
  ) => {
    const handler = (_e: unknown, event: Parameters<typeof callback>[0]) => callback(event)
    ipcRenderer.on('tcp-client-data', handler)
    return () => ipcRenderer.removeListener('tcp-client-data', handler)
  },
  onTcpClientDisconnected: (
    callback: (event: { host: string | null; port: number | null; timestamp: number }) => void,
  ) => {
    const handler = (_e: unknown, event: Parameters<typeof callback>[0]) => callback(event)
    ipcRenderer.on('tcp-client-disconnected', handler)
    return () => ipcRenderer.removeListener('tcp-client-disconnected', handler)
  },
  onTcpClientError: (
    callback: (event: { message: string; timestamp: number }) => void,
  ) => {
    const handler = (_e: unknown, event: Parameters<typeof callback>[0]) => callback(event)
    ipcRenderer.on('tcp-client-error', handler)
    return () => ipcRenderer.removeListener('tcp-client-error', handler)
  },

  // TDT 2.3 bridge
  tdtTranslate: (
    input: string,
    options?: {
      scheme?: string
      outputLevel?:
        | 'BINARY'
        | 'HEX'
        | 'PURE_IDENTITY'
        | 'TAG_ENCODING'
        | 'LEGACY'
        | 'LEGACY_AI'
        | 'BARE_IDENTIFIER'
        | 'GS1_DIGITAL_LINK'
        | 'GS1_AI_JSON'
        | 'TEI'
      filter?: number
      gcpLength?: number
      tagLength?: number
      uriStem?: string
      dataToggle?: number
    },
  ) => ipcRenderer.invoke('tdt-translate', input, options),

  // Auto Updater
  checkForUpdate: () => ipcRenderer.send('check-for-update'),
  startDownload: () => ipcRenderer.send('start-download'),
  quitAndInstall: (silent?: boolean) => ipcRenderer.send('quit-and-install', Boolean(silent)),
  getAutoUpdateEnabled: () => ipcRenderer.invoke('get-auto-update-enabled') as Promise<boolean>,
  setAutoUpdateEnabled: (enabled: boolean) =>
    ipcRenderer.invoke('set-auto-update-enabled', enabled) as Promise<boolean>,
  getSilentUpdatesEnabled: () => ipcRenderer.invoke('get-silent-updates-enabled') as Promise<boolean>,
  setSilentUpdatesEnabled: (enabled: boolean) =>
    ipcRenderer.invoke('set-silent-updates-enabled', enabled) as Promise<boolean>,
  
  onCheckingForUpdate: (callback: () => void) => 
    ipcRenderer.on('checking-for-update', () => callback()),
  onUpdateAvailable: (callback: (info: any) => void) => 
    ipcRenderer.on('update-available', (_event, info) => callback(info)),
  onUpdateNotAvailable: (callback: (info: any) => void) => 
    ipcRenderer.on('update-not-available', (_event, info) => callback(info)),
  onUpdateError: (callback: (message: string) => void) => 
    ipcRenderer.on('update-error', (_event, message) => callback(message)),
  onDownloadProgress: (callback: (progress: any) => void) => 
    ipcRenderer.on('download-progress', (_event, progress) => callback(progress)),
  onUpdateDownloaded: (callback: (info: any) => void) => 
    ipcRenderer.on('update-downloaded', (_event, info) => callback(info)),

  // ALE API
  aleGetCredentialMeta: () =>
    ipcRenderer.invoke('ale-get-credential-meta') as Promise<
      { ok: true; username: string; passwordIsHashed: boolean } | { ok: false }
    >,
  aleGetBasicAuthHeader: () =>
    ipcRenderer.invoke('ale-get-basic-auth-header') as Promise<
      { ok: true; username: string; header: string } | { ok: false; error?: string }
    >,
  aleRequest: (url: string, options: any) => ipcRenderer.invoke('ale-request', url, options),
  aleRequestBatch: (requests: { url: string; options?: Record<string, unknown> }[]) =>
    ipcRenderer.invoke('ale-request-batch', requests),

  // Inditex API (header/key from persisted config)
  getApiConfig: () => ipcRenderer.invoke('get-api-config'),
  saveApiConfig: (url: string, headerName: string, key: string) =>
    ipcRenderer.invoke('save-api-config', url, headerName, key),
  itxApiRequest: (url: string, body: string, headerName: string, apiKey: string) =>
    ipcRenderer.invoke('itx-api-request', url, body, headerName, apiKey),

  // Database
  dbConnect: (
    host: string,
    user: string,
    password: string,
    port?: number,
    options?: {
      engine?: 'mysql' | 'postgres'
      database?: string
      ssl?: boolean
      port?: number
      sessionId?: string
      sshTunnel?: {
        enabled?: boolean
        sshHost: string
        sshPort?: number
        sshUser: string
        sshPassword?: string
        sshPrivateKeyPath?: string
        sshPassphrase?: string
      }
    },
  ) => ipcRenderer.invoke('db-connect', host, user, password, port, options),
  dbDisconnect: (sessionId?: string) => ipcRenderer.invoke('db-disconnect', sessionId),
  dbSwitchSession: (sessionId: string) => ipcRenderer.invoke('db-switch-session', sessionId),
  dbListActiveSessions: () => ipcRenderer.invoke('db-list-active-sessions'),
  dbGetProcesslist: (sessionId?: string) => ipcRenderer.invoke('db-get-processlist', sessionId),
  dbKillQuery: (pid: number | string, sessionId?: string) =>
    ipcRenderer.invoke('db-kill-query', pid, sessionId),
  dbGetDiskUsage: (database?: string, sessionId?: string) =>
    ipcRenderer.invoke('db-get-disk-usage', database, sessionId),
  dbGetFullSchemaDiff: (database: string, sessionId?: string) =>
    ipcRenderer.invoke('db-get-full-schema-diff', database, sessionId),
  dbFetchForeignRow: (
    database: string,
    table: string,
    column: string,
    value: unknown,
    sessionId?: string,
  ) => ipcRenderer.invoke('db-fetch-foreign-row', database, table, column, value, sessionId),
  dbExecBatchTx: (
    database: string,
    statements: Array<{ sql: string; params?: unknown[] }>,
    sessionId?: string,
  ) => ipcRenderer.invoke('db-exec-batch-tx', database, statements, sessionId),
  dbRunMultiQuery: (script: string, database?: string, sessionId?: string) =>
    ipcRenderer.invoke('db-run-multi-query', script, database, sessionId),
  dbDumpTablesSql: (
    database: string,
    tables: string[],
    opts?: { includeSchema?: boolean; includeData?: boolean; maxRowsPerTable?: number },
    sessionId?: string,
  ) => ipcRenderer.invoke('db-dump-tables-sql', database, tables, opts, sessionId),
  dbRestoreSqlContent: (database: string, sqlContent: string, sessionId?: string) =>
    ipcRenderer.invoke('db-restore-sql-content', database, sqlContent, sessionId),
  dbListDatabases: () => ipcRenderer.invoke('db-list-databases'),
  dbGetTables: (database: string) => ipcRenderer.invoke('db-get-tables', database),
  dbGetTableData: (
    database: string,
    table: string,
    limit?: number,
    offset?: number,
    filter?: { search?: string; sortColumn?: string; sortDir?: 'asc' | 'desc' },
  ) => ipcRenderer.invoke('db-get-table-data', database, table, limit, offset, filter),
  dbExecuteQuery: (query: string, database?: string, maxRows?: number) =>
    ipcRenderer.invoke('db-execute-query', query, database, maxRows),
  dbGetPrimaryKeys: (database: string, table: string) => ipcRenderer.invoke('db-get-primary-keys', database, table),
  dbUpdateCell: (database: string, table: string, primaryKeys: Record<string, any>, column: string, value: any) =>
    ipcRenderer.invoke('db-update-cell', database, table, primaryKeys, column, value),
  dbGetTableStructure: (database: string, table: string) => ipcRenderer.invoke('db-get-table-structure', database, table),
  dbDeleteRow: (database: string, table: string, primaryKeys: Record<string, any>) =>
    ipcRenderer.invoke('db-delete-row', database, table, primaryKeys),
  dbInsertRow: (database: string, table: string, values: Record<string, any>) =>
    ipcRenderer.invoke('db-insert-row', database, table, values),
  dbDeleteRows: (database: string, table: string, rows: Record<string, any>[]) =>
    ipcRenderer.invoke('db-delete-rows', database, table, rows),
  dbExportTable: (database: string, table: string) => ipcRenderer.invoke('db-export-table', database, table),
  dbExportDatabaseSql: (database: string) => ipcRenderer.invoke('db-export-database-sql', database),
  dbSaveExportTable: (database: string, table: string, format: 'csv' | 'sql') =>
    ipcRenderer.invoke('db-save-export-table', database, table, format),
  dbSaveExportDatabaseSql: (database: string) => ipcRenderer.invoke('db-save-export-database-sql', database),
  dbSaveExportDatabaseCsv: (database: string) => ipcRenderer.invoke('db-save-export-database-csv', database),
  onDbExportProgress: (callback: (progress: import('../src/lib/db-export-progress.js').DbExportProgressPayload) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, progress: unknown) => {
      callback(progress as import('../src/lib/db-export-progress.js').DbExportProgressPayload)
    }
    ipcRenderer.on('db-export-progress', listener)
    return () => {
      ipcRenderer.removeListener('db-export-progress', listener)
    }
  },
  dbImportRows: (database: string, table: string, rows: Record<string, any>[]) =>
    ipcRenderer.invoke('db-import-rows', database, table, rows),
  dbGetDatabaseSchema: (database: string) => ipcRenderer.invoke('db-get-database-schema', database),

  // Automation building blocks
  automationRunScript: (payload: {
    scriptPath?: string
    inline?: boolean
    inlineScript?: string
    args?: string[]
    env?: Record<string, string>
    timeoutMs?: number
    cwd?: string
    ext?: string
  }) => ipcRenderer.invoke('automation-run-script', payload),
  automationOpenScriptsFolder: () => ipcRenderer.invoke('automation-open-scripts-folder'),
  automationGetScriptsDir: () => ipcRenderer.invoke('automation-get-scripts-dir'),

  sftpConnect: (
    host: string,
    port: number,
    username: string,
    password: string,
    auth?: { privateKeyPath?: string; passphrase?: string },
  ) => ipcRenderer.invoke('sftp-connect', host, port, username, password, auth),
  ftpConnect: (options: {
    host: string
    port?: number
    user: string
    password: string
    secure?: 'off' | 'explicit' | 'implicit'
  }) => ipcRenderer.invoke('ftp-connect', options),
  s3Connect: (options: {
    bucket: string
    region: string
    accessKeyId: string
    secretAccessKey: string
    sessionToken?: string
    prefix?: string
    endpoint?: string
    roleArn?: string
    roleSessionName?: string
    externalId?: string
    sourceIdentity?: string
  }) => ipcRenderer.invoke('s3-connect', options),
  sftpDisconnect: (sessionId: string) => ipcRenderer.invoke('sftp-disconnect', sessionId),
  sftpReaddir: (sessionId: string, remotePath: string) =>
    ipcRenderer.invoke('sftp-readdir', sessionId, remotePath),
  sftpReadFile: (sessionId: string, remotePath: string) =>
    ipcRenderer.invoke('sftp-read-file', sessionId, remotePath),
  sftpWriteFile: (sessionId: string, remotePath: string, base64Data: string) =>
    ipcRenderer.invoke('sftp-write-file', sessionId, remotePath, base64Data),
  sftpWriteTextFile: (sessionId: string, remotePath: string, text: string) =>
    ipcRenderer.invoke('sftp-write-text-file', sessionId, remotePath, text),
  sftpMkdir: (sessionId: string, remotePath: string) =>
    ipcRenderer.invoke('sftp-mkdir', sessionId, remotePath),
  sftpRename: (sessionId: string, oldPath: string, newPath: string) =>
    ipcRenderer.invoke('sftp-rename', sessionId, oldPath, newPath),
  sftpUnlink: (sessionId: string, remotePath: string) =>
    ipcRenderer.invoke('sftp-unlink', sessionId, remotePath),
  sftpRmrf: (sessionId: string, remotePath: string) =>
    ipcRenderer.invoke('sftp-rmrf', sessionId, remotePath),
  sftpStat: (sessionId: string, remotePath: string) =>
    ipcRenderer.invoke('sftp-stat', sessionId, remotePath),
  sftpCalculateSize: (sessionId: string, remotePath: string) =>
    ipcRenderer.invoke('sftp-calculate-size', sessionId, remotePath),
  sftpSetAttributes: (
    sessionId: string,
    remotePath: string,
    attrs: { mode?: number; uid?: number; gid?: number },
    options?: { recursive?: boolean; addXToDirectories?: boolean },
  ) => ipcRenderer.invoke('sftp-set-attributes', sessionId, remotePath, attrs, options),
  sftpFindFiles: (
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
  ) => ipcRenderer.invoke('sftp-find-files', sessionId, options, operationId),
  sftpFindCancel: (sessionId: string) => ipcRenderer.invoke('sftp-find-cancel', sessionId),
  sftpDownloadSaveDialog: (sessionId: string, remotePath: string, operationId: string) =>
    ipcRenderer.invoke('sftp-download-save-dialog', sessionId, remotePath, operationId),
  sftpDownloadToPath: (
    sessionId: string,
    remotePath: string,
    localPath: string,
    operationId: string,
    localRoot?: string,
  ) =>
    ipcRenderer.invoke('sftp-download-to-path', sessionId, remotePath, localPath, operationId, localRoot),
  sftpUploadFromLocal: (
    sessionId: string,
    localPath: string,
    remotePath: string,
    operationId: string,
    localRoot?: string,
  ) =>
    ipcRenderer.invoke('sftp-upload-from-local', sessionId, localPath, remotePath, operationId, localRoot),
  sftpCopyRemoteFile: (sessionId: string, remoteSrc: string, remoteDest: string, operationId: string) =>
    ipcRenderer.invoke('sftp-copy-remote-file', sessionId, remoteSrc, remoteDest, operationId),
  localPickFolder: () => ipcRenderer.invoke('local-pick-folder'),
  localPickFile: (options?: { title?: string; defaultPath?: string }) =>
    ipcRenderer.invoke('local-pick-file', options) as Promise<{ ok: boolean; path?: string; cancelled?: boolean }>,
  localReaddir: (root: string, dirPath: string) => ipcRenderer.invoke('local-readdir', root, dirPath),
  localWriteFileBase64: (root: string, filePath: string, base64Data: string) =>
    ipcRenderer.invoke('local-write-file-base64', root, filePath, base64Data),
  localPathParent: (root: string, cwd: string) => ipcRenderer.invoke('local-path-parent', root, cwd),

  netScanGetInterfaces: () => ipcRenderer.invoke('net-scan-get-interfaces'),
  netScanStart: (payload: NetScanStartPayload) => ipcRenderer.invoke('net-scan-start', payload),
  netScanCancel: () => ipcRenderer.invoke('net-scan-cancel'),
  onNetScanHost: (
    callback: (payload: {
      ip: string
      alive: boolean
      hostname?: string | null
      done: number
      total: number
    }) => void,
  ) => {
    const handler = (_e: unknown, payload: Parameters<typeof callback>[0]) => callback(payload)
    ipcRenderer.on('net-scan-host', handler)
    return () => ipcRenderer.removeListener('net-scan-host', handler)
  },
  onNetScanDone: (callback: (payload: { total: number }) => void) => {
    const handler = (_e: unknown, payload: { total: number }) => callback(payload)
    ipcRenderer.on('net-scan-done', handler)
    return () => ipcRenderer.removeListener('net-scan-done', handler)
  },
  onNetScanError: (callback: (payload: { message: string }) => void) => {
    const handler = (_e: unknown, payload: { message: string }) => callback(payload)
    ipcRenderer.on('net-scan-error', handler)
    return () => ipcRenderer.removeListener('net-scan-error', handler)
  },

  // UDP Edge Discovery
  udpDiscoveryStart: (localPort: number, listenDurationMs: number) =>
    ipcRenderer.invoke('udp-discovery-start', localPort, listenDurationMs),
  udpDiscoveryStop: () => ipcRenderer.invoke('udp-discovery-stop'),
  udpDiscoverySendProbe: (targetIp: string, targetPort: number, message: string) =>
    ipcRenderer.invoke('udp-discovery-send-probe', targetIp, targetPort, message),
  udpDiscoveryIsRunning: () => ipcRenderer.invoke('udp-discovery-is-running'),
  onUdpDiscoveryDevice: (
    callback: (device: {
      ip: string
      port: number
      guid: string
      mac: string
      version: string
      lastPDUpdate: string
      errors: string
      name: string
      raw: string
      discoveredAt: number
    }) => void,
  ) => {
    const handler = (_e: unknown, device: Parameters<typeof callback>[0]) => callback(device)
    ipcRenderer.on('udp-discovery-device', handler)
    return () => ipcRenderer.removeListener('udp-discovery-device', handler)
  },
  onUdpDiscoveryRaw: (
    callback: (payload: { data: string; from: string; fromPort: number; timestamp: number }) => void,
  ) => {
    const handler = (_e: unknown, payload: Parameters<typeof callback>[0]) => callback(payload)
    ipcRenderer.on('udp-discovery-raw', handler)
    return () => ipcRenderer.removeListener('udp-discovery-raw', handler)
  },
  onUdpDiscoveryStarted: (callback: (payload: { port: number }) => void) => {
    const handler = (_e: unknown, payload: { port: number }) => callback(payload)
    ipcRenderer.on('udp-discovery-started', handler)
    return () => ipcRenderer.removeListener('udp-discovery-started', handler)
  },
  onUdpDiscoveryStopped: (callback: (payload: { reason: string }) => void) => {
    const handler = (_e: unknown, payload: { reason: string }) => callback(payload)
    ipcRenderer.on('udp-discovery-stopped', handler)
    return () => ipcRenderer.removeListener('udp-discovery-stopped', handler)
  },
  onUdpDiscoveryError: (callback: (payload: { message: string }) => void) => {
    const handler = (_e: unknown, payload: { message: string }) => callback(payload)
    ipcRenderer.on('udp-discovery-error', handler)
    return () => ipcRenderer.removeListener('udp-discovery-error', handler)
  },
  workshopConfig: () => ipcRenderer.invoke('workshop-config'),
  readerDiscoveryStart: (payload: ReaderDiscoveryPayload) =>
    ipcRenderer.invoke('reader-discovery-start', payload),
  readerDiscoveryCancel: () => ipcRenderer.invoke('reader-discovery-cancel'),
  onReaderDiscoveryHost: (
    callback: (payload: {
      ip: string
      done: number
      total: number
      found: number
      openPorts: number[]
      reader?: {
        ip: string
        vendor: ReaderVendor
        vendorLabel: string
        confidence: 'low' | 'medium' | 'high'
        openPorts: number[]
        reason: string
        title?: string
        server?: string
        url?: string
      } | null
    }) => void,
  ) => {
    const handler = (_e: unknown, payload: Parameters<typeof callback>[0]) => callback(payload)
    ipcRenderer.on('reader-discovery-host', handler)
    return () => ipcRenderer.removeListener('reader-discovery-host', handler)
  },
  onReaderDiscoveryDone: (callback: (payload: { total: number; found: number }) => void) => {
    const handler = (_e: unknown, payload: { total: number; found: number }) => callback(payload)
    ipcRenderer.on('reader-discovery-done', handler)
    return () => ipcRenderer.removeListener('reader-discovery-done', handler)
  },
  onReaderDiscoveryError: (callback: (payload: { message: string }) => void) => {
    const handler = (_e: unknown, payload: { message: string }) => callback(payload)
    ipcRenderer.on('reader-discovery-error', handler)
    return () => ipcRenderer.removeListener('reader-discovery-error', handler)
  },

  onSftpTransferProgress: (
    callback: (payload: { operationId: string; loaded: number; total: number }) => void,
  ) => {
    const handler = (
      _e: unknown,
      payload: { operationId: string; loaded: number; total: number },
    ) => callback(payload)
    ipcRenderer.on('sftp-transfer-progress', handler)
    return () => ipcRenderer.removeListener('sftp-transfer-progress', handler)
  },

  onSftpFindProgress: (
    callback: (payload: {
      operationId: string
      scannedDirs: number
      matchCount: number
      currentDir: string
      limitReached?: boolean
    }) => void,
  ) => {
    const handler = (
      _e: unknown,
      payload: {
        operationId: string
        scannedDirs: number
        matchCount: number
        currentDir: string
        limitReached?: boolean
      },
    ) => callback(payload)
    ipcRenderer.on('sftp-find-progress', handler)
    return () => ipcRenderer.removeListener('sftp-find-progress', handler)
  },

  onSftpFindMatch: (
    callback: (payload: {
      operationId: string
      match: {
        path: string
        name: string
        type: 'file' | 'folder'
        size?: number
        mtime?: number
      }
    }) => void,
  ) => {
    const handler = (
      _e: unknown,
      payload: {
        operationId: string
        match: {
          path: string
          name: string
          type: 'file' | 'folder'
          size?: number
          mtime?: number
        }
      },
    ) => callback(payload)
    ipcRenderer.on('sftp-find-match', handler)
    return () => ipcRenderer.removeListener('sftp-find-match', handler)
  },

  safeStoreSet: (key: string, value: string) => ipcRenderer.invoke('safe-store-set', key, value),
  safeStoreGet: (key: string) => ipcRenderer.invoke('safe-store-get', key),
  safeStoreDelete: (key: string) => ipcRenderer.invoke('safe-store-delete', key),

  adminLogin: (username: string, password: string) =>
    ipcRenderer.invoke('admin-login', username, password) as Promise<{ ok: boolean; error?: string }>,
  adminLogout: () => ipcRenderer.invoke('admin-logout') as Promise<{ ok: boolean }>,
  adminIsAuthenticated: () =>
    ipcRenderer.invoke('admin-is-authenticated') as Promise<{ ok: boolean }>,

  // Admin Shell (multi-tab: sessionId required)
  shellStart: (sessionId: string, cols?: number, rows?: number) => ipcRenderer.send('shell-start', sessionId, cols, rows),
  shellWrite: (sessionId: string, data: string) => ipcRenderer.send('shell-write', sessionId, data),
  shellKill: (sessionId: string) => ipcRenderer.send('shell-kill', sessionId),
  shellResize: (sessionId: string, cols: number, rows: number) => ipcRenderer.send('shell-resize', sessionId, cols, rows),
  onShellData: (callback: (sessionId: string, data: string) => void) => {
    const handler = (_event: unknown, sessionId: string, data: string) => callback(sessionId, data)
    ipcRenderer.on('shell-data', handler)
    return () => ipcRenderer.removeListener('shell-data', handler)
  },
  onShellExit: (callback: (sessionId: string, code: number | null, signal: string | null) => void) => {
    const handler = (_event: unknown, sessionId: string, code: number | null, signal: string | null) => callback(sessionId, code, signal)
    ipcRenderer.on('shell-exit', handler)
    return () => ipcRenderer.removeListener('shell-exit', handler)
  },

  getPathForFile: (file: File) => webUtils.getPathForFile(file),

  logAggregatorPickZip: () => ipcRenderer.invoke('log-aggregator-pick-zip'),
  logAggregatorPickOutput: () => ipcRenderer.invoke('log-aggregator-pick-output'),
  logAggregatorRun: (zipPath: string, outputDir: string) =>
    ipcRenderer.invoke('log-aggregator-run', zipPath, outputDir),
  logAggregatorShowOutput: (outputDir: string) =>
    ipcRenderer.invoke('log-aggregator-show-output', outputDir),
  onLogAggregatorProgress: (
    callback: (progress: {
      phase: 'extract' | 'organize' | 'aggregate' | 'done'
      message: string
      current?: number
      total?: number
    }) => void,
  ) => {
    const handler = (_e: unknown, progress: Parameters<typeof callback>[0]) => callback(progress)
    ipcRenderer.on('log-aggregator-progress', handler)
    return () => ipcRenderer.removeListener('log-aggregator-progress', handler)
  },

  // Pop-out windows (multi-window)
  popoutGetWindowInfo: () =>
    ipcRenderer.invoke('popout-get-window-info') as Promise<{
      role: 'main' | 'popout' | 'unknown'
      tabId: string | null
      poppedTabs: string[]
    }>,
  popoutOpen: (tabId: string, title: string, initState: { tabId: string; state: Record<string, unknown>; isAdmin?: boolean }) =>
    ipcRenderer.invoke('popout-open', tabId, title, initState) as Promise<{ ok: boolean; focused?: boolean }>,
  popoutDock: (tabId: string) =>
    ipcRenderer.invoke('popout-dock', tabId) as Promise<{ ok: boolean }>,
  popoutGetInitState: () =>
    ipcRenderer.invoke('popout-get-init-state') as Promise<{
      tabId: string
      state: Record<string, unknown>
      isAdmin?: boolean
    } | null>,
  popoutList: () => ipcRenderer.invoke('popout-list') as Promise<string[]>,
  onPopoutClosed: (callback: (tabId: string) => void) => {
    const handler = (_e: unknown, tabId: string) => callback(tabId)
    ipcRenderer.on('popout-closed', handler)
    return () => ipcRenderer.removeListener('popout-closed', handler)
  },
  popoutBroadcastState: (state: Record<string, unknown>, connected: boolean) =>
    ipcRenderer.send('popout-broadcast-state', state, connected),
  onPopoutStateUpdate: (callback: (state: Record<string, unknown>, connected: boolean) => void) => {
    const handler = (_e: unknown, state: Record<string, unknown>, connected: boolean) =>
      callback(state, connected)
    ipcRenderer.on('popout-state-update', handler)
    return () => ipcRenderer.removeListener('popout-state-update', handler)
  },

  // Checksum & Integrity
  fileCalculateChecksum: (payload: { filePath?: string; base64Content?: string }) =>
    ipcRenderer.invoke('file-calculate-checksum', payload) as Promise<{
      ok: boolean
      md5?: string
      sha256?: string
      sha1?: string
      size?: number
      error?: string
    }>,

  // Local File Ops for File Nodes
  localReadFile: (filePath: string, encoding?: string) =>
    ipcRenderer.invoke('local-read-file', filePath, encoding) as Promise<{
      ok: boolean
      content?: string
      error?: string
    }>,
  localWriteFile: (filePath: string, content: string, encoding?: string) =>
    ipcRenderer.invoke('local-write-file', filePath, content, encoding) as Promise<{
      ok: boolean
      error?: string
    }>,
  localListFiles: (dirPath: string, pattern?: string) =>
    ipcRenderer.invoke('local-list-files', dirPath, pattern) as Promise<{
      ok: boolean
      files?: string[]
      filenames?: string[]
      error?: string
    }>,

  // Automation Webhook Server
  automationWebhookStart: (port?: number) =>
    ipcRenderer.invoke('automation-webhook-start', port) as Promise<{
      ok: boolean
      port?: number
      error?: string
    }>,
  automationWebhookStop: () =>
    ipcRenderer.invoke('automation-webhook-stop') as Promise<{ ok: boolean }>,
  automationWebhookStatus: () =>
    ipcRenderer.invoke('automation-webhook-status') as Promise<{
      ok: boolean
      running: boolean
      port?: number | null
    }>,
  onAutomationWebhookReceived: (
    callback: (event: {
      port: number
      method: string
      path: string
      query: Record<string, string>
      headers: Record<string, string | string[] | undefined>
      body: any
      rawBody: string
      timestamp: number
    }) => void,
  ) => {
    const handler = (_e: unknown, payload: Parameters<typeof callback>[0]) => callback(payload)
    ipcRenderer.on('automation-webhook-received', handler)
    return () => ipcRenderer.removeListener('automation-webhook-received', handler)
  },

  // Automation File Watcher
  automationFileWatchStart: (watchId: string, dirPath: string, pattern?: string) =>
    ipcRenderer.invoke('automation-file-watch-start', watchId, dirPath, pattern) as Promise<{
      ok: boolean
      error?: string
    }>,
  automationFileWatchStop: (watchId: string) =>
    ipcRenderer.invoke('automation-file-watch-stop', watchId) as Promise<{ ok: boolean }>,
  onAutomationFileWatchEvent: (
    callback: (event: {
      watchId: string
      eventType: string
      filename: string
      dirPath: string
      fullPath: string
      size: number
      timestamp: number
    }) => void,
  ) => {
    const handler = (_e: unknown, payload: Parameters<typeof callback>[0]) => callback(payload)
    ipcRenderer.on('automation-file-watch-event', handler)
    return () => ipcRenderer.removeListener('automation-file-watch-event', handler)
  },

  // Automation Power Nodes (SSH, Net Probe, WebSocket, Crypto, Clipboard, Open, Notify)
  automationSshExec: (payload: {
    host: string
    port?: number
    username: string
    password?: string
    privateKeyPath?: string
    passphrase?: string
    command: string
    timeoutMs?: number
  }) => ipcRenderer.invoke('automation-ssh-exec', payload),
  automationNetProbe: (payload: {
    mode: 'tcp' | 'http' | 'dns'
    host: string
    port?: number
    url?: string
    expectedStatus?: number
    timeoutMs?: number
  }) => ipcRenderer.invoke('automation-net-probe', payload),
  automationWsRequest: (payload: {
    url: string
    headers?: Record<string, string>
    sendMessage?: string
    waitForMessage?: boolean
    matchRegex?: string
    timeoutMs?: number
  }) => ipcRenderer.invoke('automation-ws-request', payload),
  automationCryptoHash: (payload: {
    op: 'sha256' | 'sha512' | 'sha1' | 'md5' | 'hmacSha256' | 'hmacSha512' | 'randomToken'
    input?: string
    secret?: string
    byteLength?: number
  }) => ipcRenderer.invoke('automation-crypto-hash', payload),
  automationClipboardRead: () => ipcRenderer.invoke('automation-clipboard-read'),
  automationClipboardWrite: (text: string) =>
    ipcRenderer.invoke('automation-clipboard-write', text),
  automationOpenTarget: (payload: { mode: 'url' | 'file' | 'reveal'; target: string }) =>
    ipcRenderer.invoke('automation-open-target', payload),
  automationDesktopNotify: (payload: { title: string; body: string }) =>
    ipcRenderer.invoke('automation-desktop-notify', payload),
  automationSystemInfo: (payload: {
    metric: 'summary' | 'cpu' | 'memory' | 'disk' | 'processes' | 'network' | 'publicIp'
    diskPath?: string
  }) => ipcRenderer.invoke('automation-system-info', payload),
  automationGitCmd: (payload: {
    op: 'status' | 'pull' | 'push' | 'commit' | 'checkout' | 'log' | 'diff' | 'custom'
    repoPath: string
    branch?: string
    message?: string
    customArgs?: string
    timeoutMs?: number
  }) => ipcRenderer.invoke('automation-git-cmd', payload),
  automationDockerCmd: (payload: {
    op: 'ps' | 'logs' | 'start' | 'stop' | 'restart' | 'exec' | 'stats' | 'custom'
    container?: string
    command?: string
    tail?: number
    customArgs?: string
    timeoutMs?: number
  }) => ipcRenderer.invoke('automation-docker-cmd', payload),
  automationScreenshot: (payload: { displayIndex?: number; outputPath?: string }) =>
    ipcRenderer.invoke('automation-screenshot', payload),
  automationRecordSource: (payload: { displayIndex?: number }) =>
    ipcRenderer.invoke('automation-record-source', payload),
  automationRecordSave: (payload: { outputPath?: string; base64: string }) =>
    ipcRenderer.invoke('automation-record-save', payload),
  automationBrowserRun: (payload: {
    initialUrl?: string
    script: string
    headless?: boolean
    timeoutMs?: number
  }) => ipcRenderer.invoke('automation-browser-run', payload),
  automationSpreadsheetOp: (payload: {
    op: 'read' | 'write' | 'append'
    filePath: string
    sheetName?: string
    dataJson?: string
  }) => ipcRenderer.invoke('automation-spreadsheet-op', payload),
  automationArchiveOp: (payload: { op: 'zip' | 'unzip' | 'list'; sourcePath: string; destPath?: string }) =>
    ipcRenderer.invoke('automation-archive-op', payload),
  automationExportReportPdf: (payload: { html: string; outputPath?: string }) =>
    ipcRenderer.invoke('automation-export-report-pdf', payload),
  automationEmailSend: (payload: {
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
  }) => ipcRenderer.invoke('automation-email-send', payload),
  automationEmailFetch: (payload: {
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
  }) => ipcRenderer.invoke('automation-email-fetch', payload),
  automationMqttOp: (payload: {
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
  }) => ipcRenderer.invoke('automation-mqtt-op', payload),
  automationRedisOp: (payload: {
    op: 'get' | 'set' | 'del' | 'incr' | 'lpush' | 'rpop' | 'publish' | 'custom'
    url: string
    key?: string
    value?: string
    ttlSec?: number
    customCommand?: string
    customArgs?: string
    timeoutMs?: number
  }) => ipcRenderer.invoke('automation-redis-op', payload),
  automationKafkaOp: (payload: {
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
  }) => ipcRenderer.invoke('automation-kafka-op', payload),
  automationSftpTransfer: (payload: {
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
  }) => ipcRenderer.invoke('automation-sftp-transfer', payload),
  automationS3Op: (payload: {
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
  }) => ipcRenderer.invoke('automation-s3-op', payload),
  sftpGrep: (
    sessionId: string,
    dirPath: string,
    query: string,
    opts?: { regex?: boolean; caseSensitive?: boolean; maxMatches?: number },
  ) => ipcRenderer.invoke('sftp-grep', sessionId, dirPath, query, opts),
  sftpArchiveOp: (
    sessionId: string,
    payload: { op: 'compress' | 'extract'; paths: string[]; destPath: string; format?: 'tar.gz' | 'zip' },
  ) => ipcRenderer.invoke('sftp-archive-op', sessionId, payload),
  sftpTailStart: (sessionId: string, tailId: string, remotePath: string, initialLines?: number) =>
    ipcRenderer.invoke('sftp-tail-start', sessionId, tailId, remotePath, initialLines),
  sftpTailStop: (tailId: string) => ipcRenderer.invoke('sftp-tail-stop', tailId),
  onSftpTailData: (cb: (payload: { tailId: string; chunk: string }) => void) => {
    const handler = (_e: unknown, payload: { tailId: string; chunk: string }) => cb(payload)
    ipcRenderer.on('sftp-tail-data', handler)
    return () => ipcRenderer.removeListener('sftp-tail-data', handler)
  },
  onSftpTailEnd: (cb: (payload: { tailId: string; reason?: string }) => void) => {
    const handler = (_e: unknown, payload: { tailId: string; reason?: string }) => cb(payload)
    ipcRenderer.on('sftp-tail-end', handler)
    return () => ipcRenderer.removeListener('sftp-tail-end', handler)
  },
  sftpDiskUsage: (sessionId: string, dirPath: string) =>
    ipcRenderer.invoke('sftp-disk-usage', sessionId, dirPath),
  s3DiskUsage: (sessionId: string, dirPath: string) =>
    ipcRenderer.invoke('s3-disk-usage', sessionId, dirPath),
  sftpCreateSymlink: (sessionId: string, targetPath: string, linkPath: string) =>
    ipcRenderer.invoke('sftp-create-symlink', sessionId, targetPath, linkPath),
  s3PresignUrl: (sessionId: string, remotePath: string, expiresInSec?: number) =>
    ipcRenderer.invoke('s3-presign-url', sessionId, remotePath, expiresInSec),
  filesCrossCopy: (payload: {
    srcProtocol: 'sftp' | 'ftp' | 'ftps' | 's3' | 's3compat'
    srcSessionId: string
    srcPath: string
    dstProtocol: 'sftp' | 'ftp' | 'ftps' | 's3' | 's3compat'
    dstSessionId: string
    dstPath: string
  }) => ipcRenderer.invoke('files-cross-copy', payload),
})


