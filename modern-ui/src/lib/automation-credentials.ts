import { loadSavedDbConnections } from './db-saved-connections'
import {
  SAVED_CONNECTIONS_KEY,
  peekSavedConnections,
  parseSavedConnections,
  isObjectStoreConnection,
  type SavedExplorerConnection,
} from './sftp-saved-connections'

export type CredentialKind =
  | 'db'
  | 'sftp'
  | 's3'
  | 'ssh'
  | 'smtp'
  | 'ai_api'
  | 'mqtt'
  | 'redis'
  | 'kafka'
  | 'http_auth'

export interface AutomationCredential {
  id: string
  name: string
  kind: CredentialKind
  /** True when auto-derived from DB Tab or Files Tab saved connections */
  syncedFrom?: 'db-tab' | 'files-tab'
  data: Record<string, string>
  updatedAt: number
}

const STORAGE_KEY = 'zeus-automation-credentials-v1'
const listeners = new Set<() => void>()

function emit() {
  for (const fn of listeners) {
    try { fn() } catch { /* ignore */ }
  }
}

export function subscribeCredentials(fn: () => void): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

export function loadCustomCredentials(): AutomationCredential[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (c): c is AutomationCredential =>
        Boolean(c && typeof c.id === 'string' && typeof c.name === 'string' && typeof c.kind === 'string'),
    )
  } catch {
    return []
  }
}

export function saveCustomCredentials(list: AutomationCredential[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
  } catch {
    /* ignore */
  }
  emit()
}

export function upsertCredential(
  draft: Omit<AutomationCredential, 'id' | 'updatedAt' | 'syncedFrom'> & { id?: string },
): AutomationCredential {
  const list = loadCustomCredentials()
  const id = draft.id || `cred-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  const entry: AutomationCredential = {
    ...draft,
    id,
    name: draft.name.trim() || `${draft.kind.toUpperCase()} Credential`,
    updatedAt: Date.now(),
  }
  const idx = list.findIndex((c) => c.id === id)
  const next = idx >= 0 ? list.map((c, i) => (i === idx ? entry : c)) : [entry, ...list]
  saveCustomCredentials(next)
  return entry
}

export function deleteCredential(id: string): void {
  saveCustomCredentials(loadCustomCredentials().filter((c) => c.id !== id))
}

/**
 * Returns all custom automation credentials PLUS live synced credentials from
 * DB Tab saved connections and Files Tab (SFTP/FTP/S3) saved connections.
 */
export function loadAllCredentials(): AutomationCredential[] {
  const custom = loadCustomCredentials()
  const synced: AutomationCredential[] = []

  // Sync saved DB connections
  for (const db of loadSavedDbConnections()) {
    synced.push({
      id: `sync-db:${db.id}`,
      name: `${db.name} (DB Tab)`,
      kind: 'db',
      syncedFrom: 'db-tab',
      updatedAt: db.updatedAt,
      data: {
        engine: db.engine,
        host: db.host,
        port: String(db.port),
        user: db.user,
        password: db.password,
        database: db.database ?? '',
        ssl: db.ssl ? 'true' : 'false',
      },
    })
  }

  // Sync saved Files connections (SFTP / S3)
  let filesConns: SavedExplorerConnection[] = peekSavedConnections() ?? []
  if (filesConns.length === 0) {
    try {
      filesConns = parseSavedConnections(localStorage.getItem(SAVED_CONNECTIONS_KEY))
    } catch {
      filesConns = []
    }
  }
  for (const fc of filesConns) {
    if (isObjectStoreConnection(fc)) {
      synced.push({
        id: `sync-s3:${fc.id}`,
        name: `${fc.name || fc.bucket} (Files Tab)`,
        kind: 's3',
        syncedFrom: 'files-tab',
        updatedAt: fc.updatedAt ?? Date.now(),
        data: {
          bucket: fc.bucket,
          region: fc.region,
          accessKeyId: fc.accessKeyId,
          secretAccessKey: fc.secretAccessKey,
          sessionToken: fc.sessionToken ?? '',
          endpoint: fc.endpoint ?? '',
          prefix: fc.prefix ?? '',
        },
      })
    } else if (fc.protocol === 'sftp') {
      synced.push({
        id: `sync-sftp:${fc.id}`,
        name: `${fc.name || fc.host} (Files Tab)`,
        kind: 'sftp',
        syncedFrom: 'files-tab',
        updatedAt: fc.updatedAt ?? Date.now(),
        data: {
          host: fc.host,
          port: String(fc.port || 22),
          username: fc.user,
          password: fc.pass ?? '',
          privateKeyPath: fc.privateKeyPath ?? '',
          passphrase: fc.passphrase ?? '',
        },
      })
      synced.push({
        id: `sync-ssh:${fc.id}`,
        name: `${fc.name || fc.host} (Files Tab SSH)`,
        kind: 'ssh',
        syncedFrom: 'files-tab',
        updatedAt: fc.updatedAt ?? Date.now(),
        data: {
          host: fc.host,
          port: String(fc.port || 22),
          username: fc.user,
          password: fc.pass ?? '',
          privateKeyPath: fc.privateKeyPath ?? '',
        },
      })
    }
  }

  return [...custom, ...synced]
}

export function findCredentialById(id?: string): AutomationCredential | null {
  if (!id) return null
  return loadAllCredentials().find((c) => c.id === id) ?? null
}

export const CREDENTIAL_KIND_META: Record<
  CredentialKind,
  { label: string; fields: Array<{ key: string; label: string; secret?: boolean; placeholder?: string }> }
> = {
  db: {
    label: 'Database (MySQL / Postgres)',
    fields: [
      { key: 'engine', label: 'Engine', placeholder: 'mysql or postgres' },
      { key: 'host', label: 'Host', placeholder: '127.0.0.1' },
      { key: 'port', label: 'Port', placeholder: '3306' },
      { key: 'user', label: 'Username', placeholder: 'root' },
      { key: 'password', label: 'Password', secret: true },
      { key: 'database', label: 'Database', placeholder: 'app_db' },
    ],
  },
  sftp: {
    label: 'SFTP Server',
    fields: [
      { key: 'host', label: 'Host', placeholder: '10.0.0.5' },
      { key: 'port', label: 'Port', placeholder: '22' },
      { key: 'username', label: 'Username', placeholder: 'ubuntu' },
      { key: 'password', label: 'Password', secret: true },
      { key: 'privateKeyPath', label: 'Private Key Path', placeholder: '~/.ssh/id_ed25519' },
    ],
  },
  s3: {
    label: 'S3 / Object Storage',
    fields: [
      { key: 'bucket', label: 'Bucket', placeholder: 'my-bucket' },
      { key: 'region', label: 'Region', placeholder: 'us-east-1' },
      { key: 'accessKeyId', label: 'Access Key ID', placeholder: 'AKIA...' },
      { key: 'secretAccessKey', label: 'Secret Access Key', secret: true },
      { key: 'endpoint', label: 'Endpoint (optional)', placeholder: 'https://s3.custom.local' },
    ],
  },
  ssh: {
    label: 'SSH Host',
    fields: [
      { key: 'host', label: 'Host', placeholder: '10.0.0.5' },
      { key: 'port', label: 'Port', placeholder: '22' },
      { key: 'username', label: 'Username', placeholder: 'root' },
      { key: 'password', label: 'Password', secret: true },
      { key: 'privateKeyPath', label: 'Private Key Path' },
    ],
  },
  smtp: {
    label: 'SMTP / Email',
    fields: [
      { key: 'host', label: 'SMTP Host', placeholder: 'smtp.gmail.com' },
      { key: 'port', label: 'Port', placeholder: '587' },
      { key: 'user', label: 'Username' },
      { key: 'pass', label: 'Password', secret: true },
      { key: 'from', label: 'From Address', placeholder: 'ops@example.com' },
    ],
  },
  ai_api: {
    label: 'AI Provider API',
    fields: [
      { key: 'provider', label: 'Provider', placeholder: 'openai / anthropic / gemini / ollama' },
      { key: 'apiKey', label: 'API Key', secret: true },
      { key: 'baseUrl', label: 'Base URL (optional)', placeholder: 'http://localhost:11434' },
      { key: 'model', label: 'Default Model', placeholder: 'gpt-4o-mini' },
    ],
  },
  http_auth: {
    label: 'HTTP Auth',
    fields: [
      { key: 'authType', label: 'Type', placeholder: 'bearer / basic / apiKey' },
      { key: 'token', label: 'Token / API Key', secret: true },
      { key: 'username', label: 'Username (Basic)' },
      { key: 'password', label: 'Password (Basic)', secret: true },
      { key: 'headerName', label: 'Header Name (API Key)', placeholder: 'X-API-Key' },
    ],
  },
  mqtt: {
    label: 'MQTT Broker',
    fields: [
      { key: 'url', label: 'Broker URL', placeholder: 'mqtt://localhost:1883' },
      { key: 'username', label: 'Username' },
      { key: 'password', label: 'Password', secret: true },
    ],
  },
  redis: {
    label: 'Redis',
    fields: [
      { key: 'url', label: 'Connection URL', placeholder: 'redis://127.0.0.1:6379' },
      { key: 'password', label: 'Password', secret: true },
    ],
  },
  kafka: {
    label: 'Kafka Cluster',
    fields: [
      { key: 'brokers', label: 'Brokers (comma-separated)', placeholder: 'localhost:9092' },
      { key: 'username', label: 'SASL Username' },
      { key: 'password', label: 'SASL Password', secret: true },
    ],
  },
}
