export type DbEnvBadge = 'dev' | 'staging' | 'prod' | 'local'

export interface DbSshTunnelConfig {
  enabled: boolean
  sshHost: string
  sshPort: number
  sshUser: string
  sshPassword?: string
  sshPrivateKeyPath?: string
  sshPassphrase?: string
}

export interface SavedDbConnection {
  id: string
  name: string
  engine: 'mysql' | 'postgres'
  host: string
  port: number
  user: string
  password: string
  database?: string
  ssl?: boolean
  env?: DbEnvBadge
  sshTunnel?: DbSshTunnelConfig
  updatedAt: number
}

const STORAGE_KEY = 'zeus-db-saved-connections-v1'
const listeners = new Set<() => void>()

function emit() {
  for (const fn of listeners) {
    try { fn() } catch { /* ignore */ }
  }
}

export function subscribeSavedDbConnections(fn: () => void): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

export function loadSavedDbConnections(): SavedDbConnection[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (x): x is SavedDbConnection =>
        Boolean(x && typeof x.id === 'string' && typeof x.host === 'string'),
    )
  } catch {
    return []
  }
}

export function saveSavedDbConnections(list: SavedDbConnection[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
  } catch {
    /* ignore quota errors */
  }
  emit()
}

export function upsertSavedDbConnection(
  draft: Omit<SavedDbConnection, 'id' | 'updatedAt'> & { id?: string },
): SavedDbConnection {
  const existing = loadSavedDbConnections()
  const now = Date.now()
  const id = draft.id || `db-${now}-${Math.random().toString(36).slice(2, 7)}`
  const entry: SavedDbConnection = {
    ...draft,
    id,
    name: draft.name.trim() || `${draft.host}:${draft.port}`,
    updatedAt: now,
  }
  const idx = existing.findIndex((c) => c.id === id)
  const next = idx >= 0
    ? existing.map((c, i) => (i === idx ? entry : c))
    : [entry, ...existing]
  saveSavedDbConnections(next)
  return entry
}

export function removeSavedDbConnection(id: string): void {
  const next = loadSavedDbConnections().filter((c) => c.id !== id)
  saveSavedDbConnections(next)
}

export const DB_ENV_STYLES: Record<DbEnvBadge, { label: string; badgeClass: string; dotClass: string }> = {
  local: { label: 'LOCAL', badgeClass: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30', dotClass: 'bg-slate-400' },
  dev: { label: 'DEV', badgeClass: 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30', dotClass: 'bg-blue-500' },
  staging: { label: 'STG', badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35', dotClass: 'bg-amber-500' },
  prod: { label: 'PROD', badgeClass: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/40', dotClass: 'bg-rose-500' },
}
