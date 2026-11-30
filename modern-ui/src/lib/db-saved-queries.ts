export interface SavedSqlQuery {
  id: string
  name: string
  folder: string
  sql: string
  description?: string
  pinned?: boolean
  updatedAt: number
}

const STORAGE_KEY = 'zeus-db-saved-queries-v1'

export function extractSqlParams(sql: string): string[] {
  const found = new Set<string>()
  const re = /\{\{\s*([a-zA-Z_][a-zA-Z0-9_.-]*)\s*\}\}/g
  let m: RegExpExecArray | null
  while ((m = re.exec(sql)) !== null) {
    if (m[1]) found.add(m[1])
  }
  return [...found]
}

export function interpolateSqlParams(
  sql: string,
  values: Record<string, string>,
): string {
  return sql.replace(/\{\{\s*([a-zA-Z_][a-zA-Z0-9_.-]*)\s*\}\}/g, (_m, key: string) => {
    return key in values ? values[key]! : ''
  })
}

export function loadSavedSqlQueries(): SavedSqlQuery[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (q): q is SavedSqlQuery =>
        Boolean(q && typeof q.id === 'string' && typeof q.name === 'string' && typeof q.sql === 'string'),
    )
  } catch {
    return []
  }
}

export function saveSavedSqlQueries(list: SavedSqlQuery[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
  } catch {
    /* ignore */
  }
}

export function upsertSavedSqlQuery(
  draft: Omit<SavedSqlQuery, 'id' | 'updatedAt'> & { id?: string },
): SavedSqlQuery[] {
  const list = loadSavedSqlQueries()
  const id = draft.id || `sq-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  const entry: SavedSqlQuery = {
    ...draft,
    id,
    name: draft.name.trim() || 'Untitled Query',
    folder: draft.folder.trim() || 'General',
    updatedAt: Date.now(),
  }
  const idx = list.findIndex((q) => q.id === id)
  const next = idx >= 0 ? list.map((q, i) => (i === idx ? entry : q)) : [entry, ...list]
  saveSavedSqlQueries(next)
  return next
}

export function deleteSavedSqlQuery(id: string): SavedSqlQuery[] {
  const next = loadSavedSqlQueries().filter((q) => q.id !== id)
  saveSavedSqlQueries(next)
  return next
}
