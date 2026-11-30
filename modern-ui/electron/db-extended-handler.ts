import { getDbSessionContext, type DbSessionContext } from './db-handler.js'
import { quoteIdent, toPgText } from './db-engine.js'
import { assertSafeSqlIdentifier } from './db-sql-utils.js'
import { formatSqlInsertValue } from '../src/lib/db-export-format.js'
import type { DiffTableSpec } from '../src/lib/db-schema-diff.js'

function sanitizeVal(val: unknown): unknown {
  if (val === null || val === undefined) return null
  if (typeof val === 'bigint') return Number(val)
  if (Buffer.isBuffer(val)) return val.toString('hex')
  if (val instanceof Date) return val.toISOString()
  return val
}

function sanitizeRow(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const k of Object.keys(row)) out[k] = sanitizeVal(row[k])
  return out
}

async function execOnCtx(
  ctx: DbSessionContext,
  sql: string,
  params: unknown[] = [],
): Promise<{ rows: Record<string, unknown>[]; columns: string[]; affectedRows: number }> {
  if (ctx.engine === 'postgres') {
    if (!ctx.pgClient) throw new Error('Not connected')
    const run = ctx.pgQueryTail.then(() => ctx.pgClient!.query(toPgText(sql), params))
    ctx.pgQueryTail = run.then(() => undefined, () => undefined)
    const res = await run
    const rows = (res.rows ?? []).map((r) => sanitizeRow(r as Record<string, unknown>))
    const columns = (res.fields ?? []).map((f) => f.name)
    return { rows, columns, affectedRows: res.rowCount ?? 0 }
  }
  if (!ctx.mysqlConn) throw new Error('Not connected')
  const [result, fields] = await ctx.mysqlConn.query(sql, params as never)
  if (Array.isArray(result)) {
    const rows = (result as Record<string, unknown>[]).map(sanitizeRow)
    const columns = Array.isArray(fields)
      ? (fields as Array<{ name: string }>).map((f) => f.name)
      : rows[0]
        ? Object.keys(rows[0])
        : []
    return { rows, columns, affectedRows: rows.length }
  }
  const affectedRows = parseInt(String((result as { affectedRows?: unknown }).affectedRows ?? '0'), 10) || 0
  return { rows: [], columns: [], affectedRows }
}

async function selectDbOnCtx(ctx: DbSessionContext, database?: string): Promise<void> {
  if (!database?.trim()) return
  const safe = assertSafeSqlIdentifier(database.trim())
  if (!safe) throw new Error('Invalid database name')
  if (ctx.engine === 'postgres') {
    await execOnCtx(ctx, `SET search_path TO ${quoteIdent('postgres', safe)}`)
  } else {
    await execOnCtx(ctx, `USE \`${safe}\``)
  }
  ctx.currentDatabase = safe
}

/**
 * Splits a multi-statement SQL script into individual statements while respecting
 * single/double/backtick quotes and `--` / `/* ... * /` comments.
 */
export function splitSqlStatements(script: string): string[] {
  const out: string[] = []
  let cur = ''
  let inSingle = false
  let inDouble = false
  let inBacktick = false
  let inLineComment = false
  let inBlockComment = false

  for (let i = 0; i < script.length; i++) {
    const ch = script[i]!
    const next = script[i + 1]

    if (inLineComment) {
      cur += ch
      if (ch === '\n') inLineComment = false
      continue
    }
    if (inBlockComment) {
      cur += ch
      if (ch === '*' && next === '/') {
        cur += '/'
        i++
        inBlockComment = false
      }
      continue
    }
    if (inSingle) {
      cur += ch
      if (ch === '\\' && next !== undefined) {
        cur += next
        i++
      } else if (ch === "'" && next === "'") {
        cur += "'"
        i++
      } else if (ch === "'") {
        inSingle = false
      }
      continue
    }
    if (inDouble) {
      cur += ch
      if (ch === '\\' && next !== undefined) {
        cur += next
        i++
      } else if (ch === '"' && next === '"') {
        cur += '"'
        i++
      } else if (ch === '"') {
        inDouble = false
      }
      continue
    }
    if (inBacktick) {
      cur += ch
      if (ch === '`') inBacktick = false
      continue
    }

    if (ch === '-' && next === '-') {
      inLineComment = true
      cur += ch
      continue
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true
      cur += ch
      continue
    }
    if (ch === "'") {
      inSingle = true
      cur += ch
      continue
    }
    if (ch === '"') {
      inDouble = true
      cur += ch
      continue
    }
    if (ch === '`') {
      inBacktick = true
      cur += ch
      continue
    }
    if (ch === ';') {
      const trimmed = cur.trim()
      if (trimmed) out.push(trimmed)
      cur = ''
      continue
    }
    cur += ch
  }
  const last = cur.trim()
  if (last) out.push(last)
  return out
}

export interface DbProcessRow {
  id: number | string
  user: string
  host: string
  database: string
  command: string
  timeSec: number
  state: string
  info: string
}

export async function dbGetProcesslist(
  sessionId?: string,
): Promise<{ ok: true; processes: DbProcessRow[] } | { ok: false; error: string }> {
  const ctx = getDbSessionContext(sessionId)
  if (!ctx || (!ctx.mysqlConn && !ctx.pgClient)) return { ok: false, error: 'Not connected' }
  try {
    if (ctx.engine === 'postgres') {
      const { rows } = await execOnCtx(
        ctx,
        `SELECT pid AS id,
                COALESCE(usename, '') AS "user",
                COALESCE(client_addr::text, 'local') AS host,
                COALESCE(datname, '') AS database,
                COALESCE(state, '') AS command,
                COALESCE(EXTRACT(EPOCH FROM (now() - query_start))::int, 0) AS time_sec,
                COALESCE(wait_event, state, '') AS state,
                COALESCE(query, '') AS info
         FROM pg_stat_activity
         ORDER BY query_start DESC NULLS LAST
         LIMIT 200`,
      )
      return {
        ok: true,
        processes: rows.map((r) => ({
          id: Number(r.id) || String(r.id ?? ''),
          user: String(r.user ?? ''),
          host: String(r.host ?? ''),
          database: String(r.database ?? ''),
          command: String(r.command ?? ''),
          timeSec: Number(r.time_sec ?? 0) || 0,
          state: String(r.state ?? ''),
          info: String(r.info ?? ''),
        })),
      }
    }
    const { rows } = await execOnCtx(ctx, 'SHOW FULL PROCESSLIST')
    return {
      ok: true,
      processes: rows.map((r) => ({
        id: Number(r.Id) || String(r.Id ?? ''),
        user: String(r.User ?? ''),
        host: String(r.Host ?? ''),
        database: String(r.db ?? ''),
        command: String(r.Command ?? ''),
        timeSec: Number(r.Time ?? 0) || 0,
        state: String(r.State ?? ''),
        info: String(r.Info ?? ''),
      })),
    }
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export async function dbKillQuery(
  pid: number | string,
  sessionId?: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = getDbSessionContext(sessionId)
  if (!ctx || (!ctx.mysqlConn && !ctx.pgClient)) return { ok: false, error: 'Not connected' }
  const idNum = Number(pid)
  if (!Number.isInteger(idNum) || idNum <= 0) return { ok: false, error: 'Invalid process ID' }
  try {
    if (ctx.engine === 'postgres') {
      await execOnCtx(ctx, 'SELECT pg_cancel_backend(?)', [idNum])
    } else {
      await execOnCtx(ctx, `KILL QUERY ${idNum}`)
    }
    return { ok: true }
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export interface DbDiskUsageRow {
  database: string
  table: string
  rows: number
  dataBytes: number
  indexBytes: number
  totalBytes: number
}

export async function dbGetDiskUsage(
  database?: string,
  sessionId?: string,
): Promise<{ ok: true; tables: DbDiskUsageRow[]; totalBytes: number } | { ok: false; error: string }> {
  const ctx = getDbSessionContext(sessionId)
  if (!ctx || (!ctx.mysqlConn && !ctx.pgClient)) return { ok: false, error: 'Not connected' }
  try {
    if (ctx.engine === 'postgres') {
      const hasDb = Boolean(database?.trim())
      const { rows } = await execOnCtx(
        ctx,
        `SELECT n.nspname AS db_name,
                c.relname AS tbl_name,
                GREATEST(COALESCE(c.reltuples, 0), 0)::bigint AS row_est,
                pg_relation_size(c.oid)::bigint AS data_bytes,
                pg_indexes_size(c.oid)::bigint AS index_bytes,
                pg_total_relation_size(c.oid)::bigint AS total_bytes
         FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE c.relkind = 'r'
           AND n.nspname NOT IN ('pg_catalog', 'information_schema', 'pg_toast')
           ${hasDb ? 'AND n.nspname = ?' : ''}
         ORDER BY pg_total_relation_size(c.oid) DESC
         LIMIT 250`,
        hasDb ? [database!.trim()] : [],
      )
      const tables: DbDiskUsageRow[] = rows.map((r) => ({
        database: String(r.db_name ?? ''),
        table: String(r.tbl_name ?? ''),
        rows: Number(r.row_est ?? 0) || 0,
        dataBytes: Number(r.data_bytes ?? 0) || 0,
        indexBytes: Number(r.index_bytes ?? 0) || 0,
        totalBytes: Number(r.total_bytes ?? 0) || 0,
      }))
      return { ok: true, tables, totalBytes: tables.reduce((s, t) => s + t.totalBytes, 0) }
    }

    const hasDb = Boolean(database?.trim())
    const { rows } = await execOnCtx(
      ctx,
      `SELECT TABLE_SCHEMA AS db_name,
              TABLE_NAME AS tbl_name,
              COALESCE(TABLE_ROWS, 0) AS row_est,
              COALESCE(DATA_LENGTH, 0) AS data_bytes,
              COALESCE(INDEX_LENGTH, 0) AS index_bytes,
              COALESCE(DATA_LENGTH, 0) + COALESCE(INDEX_LENGTH, 0) AS total_bytes
       FROM information_schema.TABLES
       WHERE TABLE_SCHEMA NOT IN ('information_schema', 'mysql', 'performance_schema', 'sys')
         ${hasDb ? 'AND TABLE_SCHEMA = ?' : ''}
       ORDER BY (COALESCE(DATA_LENGTH, 0) + COALESCE(INDEX_LENGTH, 0)) DESC
       LIMIT 250`,
      hasDb ? [database!.trim()] : [],
    )
    const tables: DbDiskUsageRow[] = rows.map((r) => ({
      database: String(r.db_name ?? ''),
      table: String(r.tbl_name ?? ''),
      rows: Number(r.row_est ?? 0) || 0,
      dataBytes: Number(r.data_bytes ?? 0) || 0,
      indexBytes: Number(r.index_bytes ?? 0) || 0,
      totalBytes: Number(r.total_bytes ?? 0) || 0,
    }))
    return { ok: true, tables, totalBytes: tables.reduce((s, t) => s + t.totalBytes, 0) }
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export async function dbGetFullSchemaForDiff(
  database: string,
  sessionId?: string,
): Promise<{ ok: true; engine: 'mysql' | 'postgres'; tables: DiffTableSpec[] } | { ok: false; error: string }> {
  const ctx = getDbSessionContext(sessionId)
  if (!ctx || (!ctx.mysqlConn && !ctx.pgClient)) return { ok: false, error: 'Not connected' }
  const safeDb = assertSafeSqlIdentifier(database)
  if (!safeDb) return { ok: false, error: 'Invalid database name' }
  try {
    const byTable = new Map<string, DiffTableSpec>()
    if (ctx.engine === 'postgres') {
      const { rows } = await execOnCtx(
        ctx,
        `SELECT table_name, column_name, data_type, udt_name, character_maximum_length, is_nullable, column_default
         FROM information_schema.columns
         WHERE table_schema = ?
         ORDER BY table_name, ordinal_position`,
        [safeDb],
      )
      for (const r of rows) {
        const tbl = String(r.table_name)
        let spec = byTable.get(tbl)
        if (!spec) {
          spec = { name: tbl, columns: [] }
          byTable.set(tbl, spec)
        }
        const dt = String(r.data_type ?? r.udt_name ?? 'text')
        const len = r.character_maximum_length ? `(${r.character_maximum_length})` : ''
        spec.columns.push({
          name: String(r.column_name),
          type: `${dt}${len}`,
          nullable: String(r.is_nullable).toUpperCase() === 'YES',
          defaultValue: r.column_default === null ? null : String(r.column_default),
        })
      }
    } else {
      const { rows } = await execOnCtx(
        ctx,
        `SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT, COLUMN_KEY
         FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = ?
         ORDER BY TABLE_NAME, ORDINAL_POSITION`,
        [safeDb],
      )
      for (const r of rows) {
        const tbl = String(r.TABLE_NAME)
        let spec = byTable.get(tbl)
        if (!spec) {
          spec = { name: tbl, columns: [] }
          byTable.set(tbl, spec)
        }
        spec.columns.push({
          name: String(r.COLUMN_NAME),
          type: String(r.COLUMN_TYPE ?? ''),
          nullable: String(r.IS_NULLABLE).toUpperCase() === 'YES',
          defaultValue: r.COLUMN_DEFAULT === null ? null : String(r.COLUMN_DEFAULT),
          key: r.COLUMN_KEY ? String(r.COLUMN_KEY) : undefined,
        })
      }
    }
    return { ok: true, engine: ctx.engine, tables: [...byTable.values()] }
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export async function dbFetchForeignRow(
  database: string,
  table: string,
  column: string,
  value: unknown,
  sessionId?: string,
): Promise<{ ok: true; row: Record<string, unknown> | null } | { ok: false; error: string }> {
  const ctx = getDbSessionContext(sessionId)
  if (!ctx || (!ctx.mysqlConn && !ctx.pgClient)) return { ok: false, error: 'Not connected' }
  const safeDb = assertSafeSqlIdentifier(database)
  const safeTbl = assertSafeSqlIdentifier(table)
  const safeCol = assertSafeSqlIdentifier(column)
  if (!safeDb || !safeTbl || !safeCol) return { ok: false, error: 'Invalid identifier' }
  try {
    await selectDbOnCtx(ctx, safeDb)
    const sql = `SELECT * FROM ${quoteIdent(ctx.engine, safeTbl)} WHERE ${quoteIdent(ctx.engine, safeCol)} = ? LIMIT 1`
    const { rows } = await execOnCtx(ctx, sql, [value])
    return { ok: true, row: rows[0] ?? null }
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export async function dbExecBatchTransaction(
  database: string,
  statements: Array<{ sql: string; params?: unknown[] }>,
  sessionId?: string,
): Promise<{ ok: true; executed: number } | { ok: false; error: string }> {
  const ctx = getDbSessionContext(sessionId)
  if (!ctx || (!ctx.mysqlConn && !ctx.pgClient)) return { ok: false, error: 'Not connected' }
  if (statements.length === 0) return { ok: true, executed: 0 }
  try {
    await selectDbOnCtx(ctx, database)
    if (ctx.engine === 'postgres') {
      await execOnCtx(ctx, 'BEGIN')
      try {
        for (const st of statements) {
          await execOnCtx(ctx, st.sql, st.params ?? [])
        }
        await execOnCtx(ctx, 'COMMIT')
      } catch (err) {
        await execOnCtx(ctx, 'ROLLBACK').catch(() => {})
        throw err
      }
    } else {
      await ctx.mysqlConn!.beginTransaction()
      try {
        for (const st of statements) {
          await ctx.mysqlConn!.query(st.sql, (st.params ?? []) as never)
        }
        await ctx.mysqlConn!.commit()
      } catch (err) {
        await ctx.mysqlConn!.rollback().catch(() => {})
        throw err
      }
    }
    return { ok: true, executed: statements.length }
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export interface MultiQueryResultItem {
  sql: string
  columns: string[]
  rows: Record<string, unknown>[]
  affectedRows: number
  message: string
  durationMs: number
  error?: string
}

export async function dbRunMultiQuery(
  script: string,
  database?: string,
  sessionId?: string,
): Promise<{ ok: true; results: MultiQueryResultItem[] } | { ok: false; error: string }> {
  const ctx = getDbSessionContext(sessionId)
  if (!ctx || (!ctx.mysqlConn && !ctx.pgClient)) return { ok: false, error: 'Not connected' }
  const stmts = splitSqlStatements(script)
  if (stmts.length === 0) return { ok: false, error: 'No SQL statements found' }
  try {
    await selectDbOnCtx(ctx, database)
    const results: MultiQueryResultItem[] = []
    for (const stmt of stmts) {
      const t0 = performance.now()
      try {
        const res = await execOnCtx(ctx, stmt)
        const durationMs = Math.round(performance.now() - t0)
        results.push({
          sql: stmt,
          columns: res.columns,
          rows: res.rows.slice(0, 5000),
          affectedRows: res.affectedRows,
          message:
            res.columns.length > 0
              ? `${res.rows.length} row(s) in ${durationMs}ms`
              : `OK · ${res.affectedRows} row(s) affected (${durationMs}ms)`,
          durationMs,
        })
      } catch (err: unknown) {
        results.push({
          sql: stmt,
          columns: [],
          rows: [],
          affectedRows: 0,
          message: '',
          durationMs: Math.round(performance.now() - t0),
          error: err instanceof Error ? err.message : String(err),
        })
        break
      }
    }
    return { ok: true, results }
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export async function dbDumpTablesSql(
  database: string,
  tables: string[],
  opts: { includeSchema?: boolean; includeData?: boolean; maxRowsPerTable?: number } = {},
  sessionId?: string,
): Promise<{ ok: true; sql: string; tableCount: number; rowCount: number } | { ok: false; error: string }> {
  const ctx = getDbSessionContext(sessionId)
  if (!ctx || (!ctx.mysqlConn && !ctx.pgClient)) return { ok: false, error: 'Not connected' }
  const safeDb = assertSafeSqlIdentifier(database)
  if (!safeDb) return { ok: false, error: 'Invalid database name' }
  const includeSchema = opts.includeSchema !== false
  const includeData = opts.includeData !== false
  const maxRows = Math.min(50_000, Math.max(100, opts.maxRowsPerTable ?? 10_000))

  try {
    await selectDbOnCtx(ctx, safeDb)
    const chunks: string[] = [
      `-- Zeus Database Dump (${ctx.engine.toUpperCase()})`,
      `-- Database/Schema: ${safeDb}`,
      `-- Generated: ${new Date().toISOString()}`,
      '',
    ]
    let totalRows = 0
    let exportedTables = 0

    for (const rawTbl of tables) {
      const safeTbl = assertSafeSqlIdentifier(rawTbl)
      if (!safeTbl) continue
      exportedTables++
      chunks.push(`-- Table: ${safeTbl}`)

      if (includeSchema) {
        if (ctx.engine === 'mysql') {
          const { rows } = await execOnCtx(ctx, `SHOW CREATE TABLE \`${safeTbl}\``)
          const ddl = rows[0]?.['Create Table'] ?? Object.values(rows[0] ?? {})[1]
          if (ddl) {
            chunks.push(`DROP TABLE IF EXISTS \`${safeTbl}\`;`)
            chunks.push(`${String(ddl)};`)
          }
        } else {
          const { rows } = await execOnCtx(
            ctx,
            `SELECT column_name, data_type, is_nullable, column_default
             FROM information_schema.columns
             WHERE table_schema = ? AND table_name = ?
             ORDER BY ordinal_position`,
            [safeDb, safeTbl],
          )
          const defs = rows.map((r) => {
            const nullPart = String(r.is_nullable).toUpperCase() === 'YES' ? '' : ' NOT NULL'
            const defPart = r.column_default ? ` DEFAULT ${String(r.column_default)}` : ''
            return `  ${quoteIdent('postgres', String(r.column_name))} ${String(r.data_type)}${nullPart}${defPart}`
          })
          chunks.push(`CREATE TABLE IF NOT EXISTS ${quoteIdent('postgres', safeTbl)} (\n${defs.join(',\n')}\n);`)
        }
        chunks.push('')
      }

      if (includeData) {
        const { rows, columns } = await execOnCtx(
          ctx,
          `SELECT * FROM ${quoteIdent(ctx.engine, safeTbl)} LIMIT ${maxRows}`,
        )
        if (rows.length > 0 && columns.length > 0) {
          const colList = columns.map((c) => quoteIdent(ctx.engine, c)).join(', ')
          const qTbl = quoteIdent(ctx.engine, safeTbl)
          for (const row of rows) {
            const vals = columns.map((c) => formatSqlInsertValue(row[c])).join(', ')
            chunks.push(`INSERT INTO ${qTbl} (${colList}) VALUES (${vals});`)
          }
          totalRows += rows.length
          chunks.push('')
        }
      }
    }

    return { ok: true, sql: chunks.join('\n'), tableCount: exportedTables, rowCount: totalRows }
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export async function dbRestoreSqlContent(
  database: string,
  sqlContent: string,
  sessionId?: string,
): Promise<{ ok: true; statementsRun: number } | { ok: false; error: string }> {
  const stmts = splitSqlStatements(sqlContent)
  if (stmts.length === 0) return { ok: false, error: 'SQL file contains no statements' }
  const res = await dbExecBatchTransaction(
    database,
    stmts.map((s) => ({ sql: s })),
    sessionId,
  )
  if (!res.ok) return res
  return { ok: true, statementsRun: res.executed }
}
