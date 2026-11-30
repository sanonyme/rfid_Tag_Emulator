import type { WorkshopMessage } from '../lib/workshop-protocol'

export type NetScanStartPayload =
  | { mode: 'cidr'; cidr: string; concurrency?: number }
  | { mode: 'range'; start: string; end: string; concurrency?: number }
  | { mode: 'allSubnets'; concurrency?: number }

export type ReaderDiscoveryPayload =
  | { mode: 'cidr'; cidr: string; concurrency?: number; timeoutMs?: number }
  | { mode: 'range'; start: string; end: string; concurrency?: number; timeoutMs?: number }
  | { mode: 'allSubnets'; concurrency?: number; timeoutMs?: number }

export type ReaderVendor =
  | 'impinj'
  | 'zebra'
  | 'alien'
  | 'thingmagic'
  | 'caen'
  | 'nordicid'
  | 'honeywell'
  | 'sick'
  | 'feig'
  | 'kathrein'
  | 'csl'
  | 'invengo'
  | 'nedap'
  | 'turck'
  | 'balluff'
  | 'seuic'
  | 'siemens'
  | 'chainway'
  | 'bluebird'
  | 'chafon'
  | 'datalogic'
  | 'generic'
  | 'unknown'

export interface ElectronAPI {
  platform: string
  /** Resolve a dropped File to an absolute path (Electron desktop only). */
  getPathForFile?: (file: File) => string
  minimize: () => void
  maximize: () => void
  close: () => void
  
  // TCP Emulator
  tcpConnect: (host: string, port: number) => Promise<{ ok: boolean; message?: string; error?: string }>
  tcpDisconnect: () => void
  tcpSendTags: (tags: any[], driverCode: string, delayMs: number) => void
  tcpCancelSend: () => void
  tcpIsConnected: () => Promise<boolean>
  /** PNG as base64 from Labelary (main-process fetch; avoids renderer CORS on file://). */
  labelaryRender: (zpl: string, dpmm: number, widthIn: number, heightIn: number) => Promise<string>

  // TCP Events
  onTcpConnected: (callback: (message: string) => void) => void
  onTcpDisconnected: (callback: (message: string) => void) => void
  onTcpError: (callback: (message: string) => void) => void
  onTcpProgress: (callback: (message: string) => void) => void
  onTcpComplete: (callback: (message: string) => void) => void
  
  // Handheld Server (multi-port)
  handheldStart: (port: number) => void
  handheldStop: (port: number) => void
  handheldSendEpcs: (port: number, tags: any[], delayMs: number, verboseProgress?: boolean) => void
  handheldSendRecipe: (port: number, recipe: import('@/lib/handheld-tag-iterate').HandheldSendRecipe, delayMs: number, verboseProgress?: boolean) => void
  handheldIsRunning: (port: number) => Promise<boolean>
  handheldCancelSend: (port: number) => void
  
  // Handheld Events - callback receives (port, message)
  onHandheldStarted: (callback: (port: number, message: string) => void) => void
  onHandheldStopped: (callback: (port: number, message: string) => void) => void
  onHandheldError: (callback: (port: number, message: string) => void) => void
  onHandheldProgress: (callback: (port: number, message: string) => void) => void
  onHandheldComplete: (callback: (port: number, message: string) => void) => void
  
  // OCR
  ocrSend: (host: string, message: string) => void
  onOcrSuccess: (callback: (message: string) => void) => void
  onOcrError: (callback: (message: string) => void) => void

  // Custom Message
  customSend: (host: string, port: number, message: string) => void
  onCustomSuccess: (callback: (message: string) => void) => void
  onCustomError: (callback: (message: string) => void) => void

  // Custom TCP Server (Hercules-style)
  tcpServerStart?: (
    port: number,
    host?: string,
  ) => Promise<{
    ok: boolean
    status?: {
      running: boolean
      host: string
      port: number | null
      clients: { id: string; address: string; port: number; connectedAt: number }[]
    }
    error?: string
  }>
  tcpServerStop?: () => Promise<{
    ok: boolean
    status: {
      running: boolean
      host: string
      port: number | null
      clients: { id: string; address: string; port: number; connectedAt: number }[]
    }
  }>
  tcpServerStatus?: () => Promise<{
    running: boolean
    host: string
    port: number | null
    clients: { id: string; address: string; port: number; connectedAt: number }[]
  }>
  tcpServerSend?: (
    payload: string,
    options?: { clientId?: string; hex?: boolean; lineEnding?: 'none' | 'lf' | 'crlf' | 'cr' },
  ) => Promise<{ ok: boolean; sentCount?: number; byteLength?: number; hex?: string; error?: string }>
  tcpServerDisconnectClient?: (clientId: string) => Promise<{ ok: boolean; error?: string }>
  onTcpServerStatus?: (
    callback: (status: {
      running: boolean
      host: string
      port: number | null
      clients: { id: string; address: string; port: number; connectedAt: number }[]
    }) => void,
  ) => () => void
  onTcpServerClientConnected?: (
    callback: (client: { id: string; address: string; port: number; connectedAt: number }) => void,
  ) => () => void
  onTcpServerClientDisconnected?: (
    callback: (client: { id: string; address: string; port: number; connectedAt: number }) => void,
  ) => () => void
  onTcpServerData?: (
    callback: (event: {
      clientId: string
      address: string
      port: number
      text: string
      hex: string
      byteLength: number
      timestamp: number
    }) => void,
  ) => () => void
  onTcpServerError?: (
    callback: (event: {
      clientId?: string
      address?: string
      port?: number
      message: string
      timestamp: number
    }) => void,
  ) => () => void

  // Custom Persistent TCP Client (Hercules-style)
  tcpClientConnect?: (
    host: string,
    port: number,
  ) => Promise<{
    ok: boolean
    status?: { connected: boolean; host: string | null; port: number | null }
    error?: string
  }>
  tcpClientDisconnect?: () => Promise<{
    ok: boolean
    status: { connected: boolean; host: string | null; port: number | null }
  }>
  tcpClientStatus?: () => Promise<{
    connected: boolean
    host: string | null
    port: number | null
  }>
  tcpClientSend?: (
    payload: string,
    options?: { hex?: boolean; lineEnding?: 'none' | 'lf' | 'crlf' | 'cr' },
  ) => Promise<{ ok: boolean; byteLength?: number; hex?: string; error?: string }>
  tcpClientSendOnce?: (
    host: string,
    port: number,
    payload: string,
    options?: {
      hex?: boolean
      lineEnding?: 'none' | 'lf' | 'crlf' | 'cr'
      waitForResponse?: boolean
      timeoutMs?: number
    },
  ) => Promise<{
    ok: boolean
    byteLength?: number
    hex?: string
    responseText?: string
    responseHex?: string
    error?: string
  }>
  onTcpClientStatus?: (
    callback: (status: { connected: boolean; host: string | null; port: number | null }) => void,
  ) => () => void
  onTcpClientData?: (
    callback: (event: {
      host: string
      port: number
      text: string
      hex: string
      byteLength: number
      timestamp: number
    }) => void,
  ) => () => void
  onTcpClientDisconnected?: (
    callback: (event: { host: string | null; port: number | null; timestamp: number }) => void,
  ) => () => void
  onTcpClientError?: (
    callback: (event: { message: string; timestamp: number }) => void,
  ) => () => void

  // TDT 2.3 bridge
  tdtTranslate?: (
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
  ) => Promise<
    | {
        ok: true
        input: string
        inputLevel: 'HEX' | 'BINARY' | 'OTHER'
        scheme?: string
        fields: Record<string, string>
        outputs: Partial<
          Record<
            | 'BINARY'
            | 'HEX'
            | 'PURE_IDENTITY'
            | 'TAG_ENCODING'
            | 'LEGACY'
            | 'LEGACY_AI'
            | 'BARE_IDENTIFIER'
            | 'GS1_DIGITAL_LINK'
            | 'GS1_AI_JSON'
            | 'TEI',
            string
          >
        >
      }
    | { ok: false; error: string }
  >

  // Auto Updater
  checkForUpdate: () => void
  startDownload: () => void
  quitAndInstall: (silent?: boolean) => void
  /** Default true. When true, updates download automatically after a check finds one. */
  getAutoUpdateEnabled: () => Promise<boolean>
  setAutoUpdateEnabled: (enabled: boolean) => Promise<boolean>
  /** Default true. When true, silent updates apply quietly on exit without popups. */
  getSilentUpdatesEnabled: () => Promise<boolean>
  setSilentUpdatesEnabled: (enabled: boolean) => Promise<boolean>
  onCheckingForUpdate: (callback: () => void) => void
  onUpdateAvailable: (callback: (info: any) => void) => void
  onUpdateNotAvailable: (callback: (info: any) => void) => void
  onUpdateError: (callback: (message: string) => void) => void
  onDownloadProgress: (callback: (progress: any) => void) => void
  onUpdateDownloaded: (callback: (info: any) => void) => void

  // ALE API
  aleGetCredentialMeta: () => Promise<
    { ok: true; username: string; passwordIsHashed: boolean } | { ok: false }
  >
  aleGetBasicAuthHeader: () => Promise<
    { ok: true; username: string; header: string } | { ok: false; error?: string }
  >
  aleRequest: (url: string, options: any) => Promise<{
    ok: boolean, 
    status: number, 
    statusText: string, 
    data: string | null,
    headers?: Record<string, string>
  }>
  aleRequestBatch: (requests: { url: string; options?: Record<string, unknown> }[]) => Promise<{
    ok: boolean
    status: number
    statusText: string
    data: string | null
    headers?: Record<string, string>
  }[]>

  // ITX API (url/header/key persisted in userData on Save)
  getApiConfig: () => Promise<{ url: string; headerName: string; key: string }>
  saveApiConfig: (url: string, headerName: string, key: string) => Promise<void>
  itxApiRequest: (
    url: string,
    body: string,
    headerName: string,
    apiKey: string,
  ) => Promise<{
    ok: boolean
    status: number
    statusText: string
    data: string | null
    headers?: Record<string, string>
  }>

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
  ) => Promise<
    | { ok: true; databases: string[]; engine?: 'mysql' | 'postgres'; sessionId?: string }
    | { ok: false; error: string }
  >
  dbDisconnect: (sessionId?: string) => Promise<void>
  dbSwitchSession?: (sessionId: string) => Promise<{ ok: true; connected: boolean; engine: 'mysql' | 'postgres' }>
  dbListActiveSessions?: () => Promise<Array<{ sessionId: string; engine: 'mysql' | 'postgres'; hostLabel: string }>>
  dbGetProcesslist?: (sessionId?: string) => Promise<
    | {
        ok: true
        processes: Array<{
          id: number | string
          user: string
          host: string
          database: string
          command: string
          timeSec: number
          state: string
          info: string
        }>
      }
    | { ok: false; error: string }
  >
  dbKillQuery?: (pid: number | string, sessionId?: string) => Promise<{ ok: true } | { ok: false; error: string }>
  dbGetDiskUsage?: (database?: string, sessionId?: string) => Promise<
    | {
        ok: true
        tables: Array<{
          database: string
          table: string
          rows: number
          dataBytes: number
          indexBytes: number
          totalBytes: number
        }>
        totalBytes: number
      }
    | { ok: false; error: string }
  >
  dbGetFullSchemaDiff?: (database: string, sessionId?: string) => Promise<
    | {
        ok: true
        engine: 'mysql' | 'postgres'
        tables: Array<{
          name: string
          columns: Array<{
            name: string
            type: string
            nullable: boolean
            defaultValue: string | null
            key?: string
          }>
        }>
      }
    | { ok: false; error: string }
  >
  dbFetchForeignRow?: (
    database: string,
    table: string,
    column: string,
    value: unknown,
    sessionId?: string,
  ) => Promise<{ ok: true; row: Record<string, unknown> | null } | { ok: false; error: string }>
  dbExecBatchTx?: (
    database: string,
    statements: Array<{ sql: string; params?: unknown[] }>,
    sessionId?: string,
  ) => Promise<{ ok: true; executed: number } | { ok: false; error: string }>
  dbRunMultiQuery?: (script: string, database?: string, sessionId?: string) => Promise<
    | {
        ok: true
        results: Array<{
          sql: string
          columns: string[]
          rows: Record<string, unknown>[]
          affectedRows: number
          message: string
          durationMs: number
          error?: string
        }>
      }
    | { ok: false; error: string }
  >
  dbDumpTablesSql?: (
    database: string,
    tables: string[],
    opts?: { includeSchema?: boolean; includeData?: boolean; maxRowsPerTable?: number },
    sessionId?: string,
  ) => Promise<{ ok: true; sql: string; tableCount: number; rowCount: number } | { ok: false; error: string }>
  dbRestoreSqlContent?: (
    database: string,
    sqlContent: string,
    sessionId?: string,
  ) => Promise<{ ok: true; statementsRun: number } | { ok: false; error: string }>
  dbListDatabases: () => Promise<{ ok: true; databases: string[] } | { ok: false; error: string }>
  dbGetTables: (database: string) => Promise<{ ok: true; tables: { name: string; rows: number }[] } | { ok: false; error: string }>
  dbGetTableData: (
    database: string,
    table: string,
    limit?: number,
    offset?: number,
    filter?: { search?: string; sortColumn?: string; sortDir?: 'asc' | 'desc' },
  ) => Promise<
    | { ok: true; columns: string[]; rows: any[]; total: number; columnTypes: Record<string, string>; primaryKeys: string[] }
    | { ok: false; error: string }
  >
  dbExecuteQuery: (query: string, database?: string, maxRows?: number) => Promise<{ ok: true; columns: string[]; rows: any[]; affectedRows?: number; insertId?: number | string; message?: string } | { ok: false; error: string }>
  dbGetPrimaryKeys: (database: string, table: string) => Promise<string[]>
  automationRunScript: (payload: {
    scriptPath?: string
    inline?: boolean
    inlineScript?: string
    args?: string[]
    env?: Record<string, string>
    timeoutMs?: number
    cwd?: string
    ext?: string
  }) => Promise<{ ok: true; stdout: string; stderr: string; exitCode: number } | { ok: false; error: string }>
  automationOpenScriptsFolder: () => Promise<{ ok: true; path: string } | { ok: false; error: string }>
  automationGetScriptsDir: () => Promise<{ ok: true; path: string } | { ok: false; error: string }>
  dbUpdateCell: (database: string, table: string, primaryKeys: Record<string, any>, column: string, value: any) => Promise<{ ok: true; affectedRows: number } | { ok: false; error: string }>
  dbGetTableStructure: (
    database: string,
    table: string
  ) => Promise<
    | {
        ok: true
        columns: {
          name: string
          type: string
          nullable: boolean
          defaultValue: string | null
          key: string
          extra: string
          comment: string
        }[]
      }
    | { ok: false; error: string }
  >
  dbDeleteRow: (
    database: string,
    table: string,
    primaryKeys: Record<string, any>
  ) => Promise<{ ok: true; affectedRows: number } | { ok: false; error: string }>
  dbInsertRow: (
    database: string,
    table: string,
    values: Record<string, any>
  ) => Promise<{ ok: true; insertId: any } | { ok: false; error: string }>
  dbDeleteRows: (
    database: string,
    table: string,
    rows: Record<string, any>[]
  ) => Promise<{ ok: true; affectedRows: number } | { ok: false; error: string }>
  dbExportTable: (
    database: string,
    table: string
  ) => Promise<{ ok: true; columns: string[]; rows: any[]; total: number } | { ok: false; error: string }>
  dbExportDatabaseSql: (
    database: string
  ) => Promise<{ ok: true; sql: string } | { ok: false; error: string }>
  dbSaveExportTable: (
    database: string,
    table: string,
    format: 'csv' | 'sql'
  ) => Promise<
    | { ok: true; total: number; filePath: string }
    | { ok: false; cancelled: true }
    | { ok: false; error: string }
  >
  dbSaveExportDatabaseSql: (
    database: string
  ) => Promise<
    | { ok: true; tableCount: number; totalRows: number; filePath: string }
    | { ok: false; cancelled: true }
    | { ok: false; error: string }
  >
  dbSaveExportDatabaseCsv: (
    database: string
  ) => Promise<
    | { ok: true; tableCount: number; totalRows: number; folderPath: string }
    | { ok: false; cancelled: true }
    | { ok: false; error: string }
  >
  onDbExportProgress: (callback: (progress: import('@/lib/db-export-progress').DbExportProgressPayload) => void) => () => void
  dbImportRows: (
    database: string,
    table: string,
    rows: Record<string, any>[]
  ) => Promise<{ ok: true; inserted: number; skipped: number } | { ok: false; error: string }>
  dbGetDatabaseSchema: (
    database: string
  ) => Promise<
    | {
        ok: true
        tables: { name: string; columns: { name: string; type: string; key: string }[] }[]
        foreignKeys: {
          constraintName: string
          childTable: string
          childColumns: string[]
          parentTable: string
          parentColumns: string[]
        }[]
      }
    | { ok: false; error: string }
  >

  safeStoreSet: (key: string, value: string) => Promise<boolean>
  safeStoreGet: (key: string) => Promise<string | null>
  safeStoreDelete: (key: string) => Promise<void>

  adminLogin: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>
  adminLogout: () => Promise<{ ok: boolean }>
  adminIsAuthenticated: () => Promise<{ ok: boolean }>

  // SFTP (Electron main / ssh2, multi-session)
  sftpConnect: (
    host: string,
    port: number,
    username: string,
    password: string,
    auth?: { privateKeyPath?: string; passphrase?: string },
  ) => Promise<{ ok: true; sessionId: string } | { ok: false; error: string }>
  ftpConnect: (options: {
    host: string
    port?: number
    user: string
    password: string
    secure?: 'off' | 'explicit' | 'implicit'
  }) => Promise<{ ok: true; sessionId: string } | { ok: false; error: string }>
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
  }) => Promise<{ ok: true; sessionId: string } | { ok: false; error: string }>
  sftpDisconnect: (sessionId: string) => Promise<void>
  sftpReaddir: (
    sessionId: string,
    remotePath: string
  ) => Promise<
    | {
        ok: true
        entries: {
          name: string
          type: 'file' | 'folder'
          size?: number
          mtime?: number
          mode?: number
          uid?: number
          gid?: number
        }[]
      }
    | { ok: false; error: string }
  >
  sftpReadFile: (
    sessionId: string,
    remotePath: string
  ) => Promise<
    | { ok: true; text: string; isBinary: false; size: number }
    | { ok: true; isBinary: true; size: number; previewBase64: string }
    | { ok: false; error: string }
  >
  sftpWriteFile: (
    sessionId: string,
    remotePath: string,
    base64Data: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>
  sftpWriteTextFile: (
    sessionId: string,
    remotePath: string,
    text: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>
  sftpMkdir: (sessionId: string, remotePath: string) => Promise<{ ok: true } | { ok: false; error: string }>
  sftpRename: (
    sessionId: string,
    oldPath: string,
    newPath: string,
  ) => Promise<{ ok: true } | { ok: false; error: string }>
  sftpUnlink: (sessionId: string, remotePath: string) => Promise<{ ok: true } | { ok: false; error: string }>
  sftpRmrf: (sessionId: string, remotePath: string) => Promise<{ ok: true } | { ok: false; error: string }>
  sftpStat: (
    sessionId: string,
    remotePath: string,
  ) => Promise<
    | {
        ok: true
        stat: {
          path: string
          isDirectory: boolean
          size: number
          mode: number
          uid: number
          gid: number
          mtime?: number
        }
      }
    | { ok: false; error: string }
  >
  sftpCalculateSize: (
    sessionId: string,
    remotePath: string,
  ) => Promise<{ ok: true; size: number; fileCount: number } | { ok: false; error: string }>
  sftpSetAttributes: (
    sessionId: string,
    remotePath: string,
    attrs: { mode?: number; uid?: number; gid?: number },
    options?: { recursive?: boolean; addXToDirectories?: boolean },
  ) => Promise<{ ok: true } | { ok: false; error: string }>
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
  ) => Promise<
    | { ok: true; matchCount: number; cancelled: boolean; limitReached?: boolean }
    | { ok: false; error: string }
  >
  sftpFindCancel: (sessionId: string) => Promise<void>
  sftpDownloadSaveDialog: (
    sessionId: string,
    remotePath: string,
    operationId: string,
  ) => Promise<
    | { ok: true; localPath: string }
    | { ok: false; error: string; cancelled?: boolean }
  >
  sftpDownloadToPath: (
    sessionId: string,
    remotePath: string,
    localPath: string,
    operationId: string,
    localRoot?: string,
  ) => Promise<{ ok: true } | { ok: false; error: string }>
  sftpUploadFromLocal: (
    sessionId: string,
    localPath: string,
    remotePath: string,
    operationId: string,
    localRoot?: string,
  ) => Promise<{ ok: true } | { ok: false; error: string }>
  sftpCopyRemoteFile: (
    sessionId: string,
    remoteSrc: string,
    remoteDest: string,
    operationId: string,
  ) => Promise<{ ok: true } | { ok: false; error: string }>
  localPickFolder: () => Promise<{ ok: true; path: string } | { ok: false; cancelled?: boolean }>
  localPickFile: (options?: { title?: string; defaultPath?: string }) => Promise<{
    ok: boolean
    path?: string
    cancelled?: boolean
  }>
  localReaddir: (
    root: string,
    dirPath: string,
  ) => Promise<
    | {
        ok: true
        entries: {
          name: string
          type: 'file' | 'folder'
          size?: number
          mtime?: number
          mode?: number
        }[]
      }
    | { ok: false; error: string }
  >
  onSftpTransferProgress: (
    callback: (payload: { operationId: string; loaded: number; total: number }) => void,
  ) => () => void
  onSftpFindProgress: (
    callback: (payload: {
      operationId: string
      scannedDirs: number
      matchCount: number
      currentDir: string
      limitReached?: boolean
    }) => void,
  ) => () => void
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
  ) => () => void
  localWriteFileBase64: (
    root: string,
    filePath: string,
    base64Data: string,
  ) => Promise<{ ok: true } | { ok: false; error: string }>
  localPathParent: (
    root: string,
    cwd: string,
  ) => Promise<
    { ok: true; parent: string | null } | { ok: false; error: string }
  >

  // UDP Edge Discovery
  udpDiscoveryStart: (
    localPort: number,
    listenDurationMs: number,
  ) => Promise<{ ok: true } | { ok: false; error: string }>
  udpDiscoveryStop: () => Promise<{ ok: true }>
  udpDiscoverySendProbe: (
    targetIp: string,
    targetPort: number,
    message: string,
  ) => Promise<{ ok: true } | { ok: false; error: string }>
  udpDiscoveryIsRunning: () => Promise<boolean>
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
  ) => () => void
  onUdpDiscoveryRaw: (
    callback: (payload: { data: string; from: string; fromPort: number; timestamp: number }) => void,
  ) => () => void
  onUdpDiscoveryStarted: (callback: (payload: { port: number }) => void) => () => void
  onUdpDiscoveryStopped: (callback: (payload: { reason: string }) => void) => () => void
  onUdpDiscoveryError: (callback: (payload: { message: string }) => void) => () => void
  /** Public cloud endpoint only. Server database credentials never enter the renderer. */
  workshopConfig?: () => Promise<{ url: string }>
  readerDiscoveryStart: (
    payload: ReaderDiscoveryPayload,
  ) => Promise<{ ok: true; total: number } | { ok: false; error: string }>
  readerDiscoveryCancel: () => Promise<{ ok: true }>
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
  ) => () => void
  onReaderDiscoveryDone: (callback: (payload: { total: number; found: number }) => void) => () => void
  onReaderDiscoveryError: (callback: (payload: { message: string }) => void) => () => void

  netScanGetInterfaces: () => Promise<{
    ok: true
    interfaces: {
      name: string
      address: string
      netmask: string
      cidr: number
      networkCidr: string
    }[]
  }>
  netScanStart: (
    payload: NetScanStartPayload,
  ) => Promise<{ ok: true; total: number } | { ok: false; error: string }>
  netScanCancel: () => Promise<{ ok: true }>
  onNetScanHost: (
    callback: (payload: {
      ip: string
      alive: boolean
      hostname?: string | null
      done: number
      total: number
    }) => void,
  ) => () => void
  onNetScanDone: (callback: (payload: { total: number }) => void) => () => void
  onNetScanError: (callback: (payload: { message: string }) => void) => () => void

  // Admin Shell (multi-tab: sessionId required)
  shellStart?: (sessionId: string, cols?: number, rows?: number) => void
  shellWrite?: (sessionId: string, data: string) => void
  shellKill?: (sessionId: string) => void
  shellResize?: (sessionId: string, cols: number, rows: number) => void
  onShellData?: (callback: (sessionId: string, data: string) => void) => () => void
  onShellExit?: (callback: (sessionId: string, code: number | null, signal: string | null) => void) => () => void

  logAggregatorPickZip?: () => Promise<
    | { ok: true; path: string }
    | { ok: false; cancelled: true }
    | { ok: false; error: string }
  >
  logAggregatorPickOutput?: () => Promise<
    | { ok: true; path: string }
    | { ok: false; cancelled: true }
    | { ok: false; error: string }
  >
  logAggregatorRun?: (
    zipPath: string,
    outputDir: string,
  ) => Promise<
    | import('./log-aggregator').LogAggregatorResult
    | { ok: false; error: string }
  >
  logAggregatorShowOutput?: (
    outputDir: string,
  ) => Promise<{ ok: true } | { ok: false; error: string }>
  onLogAggregatorProgress?: (
    callback: (progress: import('./log-aggregator').LogAggregatorProgress) => void,
  ) => () => void

  popoutGetWindowInfo?: () => Promise<{
    role: 'main' | 'popout' | 'unknown'
    tabId: string | null
    poppedTabs: string[]
  }>
  popoutOpen?: (
    tabId: string,
    title: string,
    initState: { tabId: string; state: Record<string, unknown>; isAdmin?: boolean },
  ) => Promise<{ ok: boolean; focused?: boolean }>
  popoutDock?: (tabId: string) => Promise<{ ok: boolean }>
  popoutGetInitState?: () => Promise<{
    tabId: string
    state: Record<string, unknown>
    isAdmin?: boolean
  } | null>
  popoutList?: () => Promise<string[]>
  onPopoutClosed?: (callback: (tabId: string) => void) => () => void
  popoutBroadcastState?: (state: Record<string, unknown>, connected: boolean) => void
  onPopoutStateUpdate?: (
    callback: (state: Record<string, unknown>, connected: boolean) => void,
  ) => () => void

  // Checksum & Integrity
  fileCalculateChecksum?: (payload: { filePath?: string; base64Content?: string }) => Promise<{
    ok: boolean
    md5?: string
    sha256?: string
    sha1?: string
    size?: number
    error?: string
  }>

  // Local File Ops for File Nodes
  localReadFile?: (filePath: string, encoding?: string) => Promise<{
    ok: boolean
    content?: string
    error?: string
  }>
  localWriteFile?: (filePath: string, content: string, encoding?: string) => Promise<{
    ok: boolean
    error?: string
  }>
  localListFiles?: (dirPath: string, pattern?: string) => Promise<{
    ok: boolean
    files?: string[]
    filenames?: string[]
    error?: string
  }>

  // Automation Webhook Server
  automationWebhookStart?: (port?: number) => Promise<{
    ok: boolean
    port?: number
    error?: string
  }>
  automationWebhookStop?: () => Promise<{ ok: boolean }>
  automationWebhookStatus?: () => Promise<{
    ok: boolean
    running: boolean
    port?: number | null
  }>
  onAutomationWebhookReceived?: (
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
  ) => () => void

  // Automation File Watcher
  automationFileWatchStart?: (watchId: string, dirPath: string, pattern?: string) => Promise<{
    ok: boolean
    error?: string
  }>
  automationFileWatchStop?: (watchId: string) => Promise<{ ok: boolean }>
  onAutomationFileWatchEvent?: (
    callback: (event: {
      watchId: string
      eventType: string
      filename: string
      dirPath: string
      fullPath: string
      size: number
      timestamp: number
    }) => void,
  ) => () => void

  // Automation Power Nodes
  automationSshExec?: (payload: {
    host: string
    port?: number
    username: string
    password?: string
    privateKeyPath?: string
    passphrase?: string
    command: string
    timeoutMs?: number
  }) => Promise<
    | { ok: true; stdout: string; stderr: string; exitCode: number }
    | { ok: false; error: string }
  >
  automationNetProbe?: (payload: {
    mode: 'tcp' | 'http' | 'dns'
    host: string
    port?: number
    url?: string
    expectedStatus?: number
    timeoutMs?: number
  }) => Promise<
    | {
        ok: true
        alive: boolean
        latencyMs: number
        status?: number
        resolvedIp?: string
        addresses?: string[]
        detail: string
      }
    | { ok: false; error: string }
  >
  automationWsRequest?: (payload: {
    url: string
    headers?: Record<string, string>
    sendMessage?: string
    waitForMessage?: boolean
    matchRegex?: string
    timeoutMs?: number
  }) => Promise<{ ok: true; received?: string; latencyMs: number } | { ok: false; error: string }>
  automationCryptoHash?: (payload: {
    op: 'sha256' | 'sha512' | 'sha1' | 'md5' | 'hmacSha256' | 'hmacSha512' | 'randomToken'
    input?: string
    secret?: string
    byteLength?: number
  }) => Promise<{ ok: true; output: string } | { ok: false; error: string }>
  automationClipboardRead?: () => Promise<{ ok: boolean; text?: string; error?: string }>
  automationClipboardWrite?: (text: string) => Promise<{ ok: boolean; error?: string }>
  automationOpenTarget?: (payload: {
    mode: 'url' | 'file' | 'reveal'
    target: string
  }) => Promise<{ ok: boolean; error?: string }>
  automationDesktopNotify?: (payload: {
    title: string
    body: string
  }) => Promise<{ ok: boolean; error?: string }>
  automationExportReportPdf?: (payload: {
    html: string
    outputPath?: string
  }) => Promise<{ ok: true; path: string } | { ok: false; error: string }>
  automationSystemInfo?: (payload: {
    metric: 'summary' | 'cpu' | 'memory' | 'disk' | 'processes' | 'network' | 'publicIp'
    diskPath?: string
  }) => Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; error: string }>
  automationGitCmd?: (payload: {
    op: 'status' | 'pull' | 'push' | 'commit' | 'checkout' | 'log' | 'diff' | 'custom'
    repoPath: string
    branch?: string
    message?: string
    customArgs?: string
    timeoutMs?: number
  }) => Promise<{ ok: true; stdout: string; stderr: string; branch?: string; changed?: number } | { ok: false; error: string }>
  automationDockerCmd?: (payload: {
    op: 'ps' | 'logs' | 'start' | 'stop' | 'restart' | 'exec' | 'stats' | 'custom'
    container?: string
    command?: string
    tail?: number
    customArgs?: string
    timeoutMs?: number
  }) => Promise<{ ok: true; stdout: string; stderr: string; rows?: Record<string, unknown>[] } | { ok: false; error: string }>
  automationScreenshot?: (payload: {
    displayIndex?: number
    outputPath?: string
  }) => Promise<{ ok: true; path: string; width: number; height: number } | { ok: false; error: string }>
  automationRecordSource?: (payload: {
    displayIndex?: number
  }) => Promise<{ ok: true; sourceId: string; name: string } | { ok: false; error: string }>
  automationRecordSave?: (payload: {
    outputPath?: string
    base64: string
  }) => Promise<{ ok: true; path: string; bytes: number } | { ok: false; error: string }>
  automationBrowserRun?: (payload: {
    initialUrl?: string
    script: string
    headless?: boolean
    timeoutMs?: number
  }) => Promise<{ ok: true; url: string; title: string; extracted: Record<string, string>; screenshots: string[] } | { ok: false; error: string }>
  automationSpreadsheetOp?: (payload: {
    op: 'read' | 'write' | 'append'
    filePath: string
    sheetName?: string
    dataJson?: string
  }) => Promise<{ ok: true; data?: Record<string, unknown>[]; rowCount: number } | { ok: false; error: string }>
  automationArchiveOp?: (payload: {
    op: 'zip' | 'unzip' | 'list'
    sourcePath: string
    destPath?: string
  }) => Promise<{ ok: true; count: number; entries?: string[]; destPath?: string } | { ok: false; error: string }>
  automationEmailSend?: (payload: {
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
  }) => Promise<{ ok: true; messageId: string; accepted: string[] } | { ok: false; error: string }>
  automationEmailFetch?: (payload: {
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
  }) => Promise<
    | { ok: true; messages: { uid: number; from: string; subject: string; date: string; text: string }[]; highestUid: number }
    | { ok: false; error: string }
  >
  automationMqttOp?: (payload: {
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
  }) => Promise<{ ok: true; topic: string; message: string } | { ok: false; error: string }>
  automationRedisOp?: (payload: {
    op: 'get' | 'set' | 'del' | 'incr' | 'lpush' | 'rpop' | 'publish' | 'custom'
    url: string
    key?: string
    value?: string
    ttlSec?: number
    customCommand?: string
    customArgs?: string
    timeoutMs?: number
  }) => Promise<{ ok: true; value: string } | { ok: false; error: string }>
  automationKafkaOp?: (payload: {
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
  }) => Promise<
    | { ok: true; messages?: { offset: string; key: string; value: string }[]; count: number }
    | { ok: false; error: string }
  >
  automationSftpTransfer?: (payload: {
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
  }) => Promise<
    | { ok: true; message: string; entries?: Array<{ name: string; type: string; size: number }> }
    | { ok: false; error: string }
  >
  automationS3Op?: (payload: {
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
  }) => Promise<
    | { ok: true; message: string; content?: string; url?: string; keys?: string[] }
    | { ok: false; error: string }
  >
  sftpGrep?: (
    sessionId: string,
    dirPath: string,
    query: string,
    opts?: { regex?: boolean; caseSensitive?: boolean; maxMatches?: number },
  ) => Promise<
    | { ok: true; matches: Array<{ path: string; line: number; text: string }>; truncated: boolean }
    | { ok: false; error: string }
  >
  sftpArchiveOp?: (
    sessionId: string,
    payload: { op: 'compress' | 'extract'; paths: string[]; destPath: string; format?: 'tar.gz' | 'zip' },
  ) => Promise<{ ok: true; output: string } | { ok: false; error: string }>
  sftpTailStart?: (
    sessionId: string,
    tailId: string,
    remotePath: string,
    initialLines?: number,
  ) => Promise<{ ok: true } | { ok: false; error: string }>
  sftpTailStop?: (tailId: string) => Promise<{ ok: true }>
  onSftpTailData?: (cb: (payload: { tailId: string; chunk: string }) => void) => () => void
  onSftpTailEnd?: (cb: (payload: { tailId: string; reason?: string }) => void) => () => void
  sftpDiskUsage?: (
    sessionId: string,
    dirPath: string,
  ) => Promise<{ ok: true; entries: Array<{ name: string; path: string; bytes: number }>; totalBytes: number } | { ok: false; error: string }>
  s3DiskUsage?: (
    sessionId: string,
    dirPath: string,
  ) => Promise<{ ok: true; entries: Array<{ name: string; path: string; bytes: number }>; totalBytes: number } | { ok: false; error: string }>
  sftpCreateSymlink?: (
    sessionId: string,
    targetPath: string,
    linkPath: string,
  ) => Promise<{ ok: true } | { ok: false; error: string }>
  s3PresignUrl?: (
    sessionId: string,
    remotePath: string,
    expiresInSec?: number,
  ) => Promise<{ ok: true; url: string; expiresInSec: number } | { ok: false; error: string }>
  filesCrossCopy?: (payload: {
    srcProtocol: 'sftp' | 'ftp' | 'ftps' | 's3' | 's3compat'
    srcSessionId: string
    srcPath: string
    dstProtocol: 'sftp' | 'ftp' | 'ftps' | 's3' | 's3compat'
    dstSessionId: string
    dstPath: string
  }) => Promise<{ ok: true } | { ok: false; error: string }>
}


declare global {
  interface Window {
    electronAPI?: ElectronAPI
  }
}

