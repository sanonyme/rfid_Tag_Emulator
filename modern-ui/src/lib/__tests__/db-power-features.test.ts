import { describe, it, expect, beforeEach } from 'vitest'
import { diffSchemas, diffTableSpecs, type DiffTableSpec } from '../db-schema-diff'
import {
  extractSqlParams,
  interpolateSqlParams,
  loadSavedSqlQueries,
  upsertSavedSqlQuery,
  deleteSavedSqlQuery,
} from '../db-saved-queries'
import {
  loadSavedDbConnections,
  upsertSavedDbConnection,
  removeSavedDbConnection,
  subscribeSavedDbConnections,
} from '../db-saved-connections'
import {
  applyVisualFiltersToRows,
  buildVisualFilterSqlWhere,
  type VisualFilterChip,
} from '@/components/database/DbVisualFilterBar'

describe('DB Power Features', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  describe('Schema Diff & ALTER TABLE generator', () => {
    it('detects added, removed, and modified columns for MySQL', () => {
      const source: DiffTableSpec = {
        name: 'orders',
        columns: [
          { name: 'id', type: 'bigint', nullable: false, defaultValue: null },
          { name: 'status', type: 'varchar(64)', nullable: false, defaultValue: 'pending' },
          { name: 'notes', type: 'text', nullable: true, defaultValue: null },
        ],
      }
      const target: DiffTableSpec = {
        name: 'orders',
        columns: [
          { name: 'id', type: 'int', nullable: false, defaultValue: null },
          { name: 'status', type: 'varchar(64)', nullable: false, defaultValue: 'pending' },
          { name: 'legacy_flag', type: 'tinyint(1)', nullable: true, defaultValue: '0' },
        ],
      }
      const res = diffTableSpecs(source, target, 'mysql')
      expect(res.status).toBe('modified')
      expect(res.columnDiffs.find((c) => c.name === 'notes')?.kind).toBe('added')
      expect(res.columnDiffs.find((c) => c.name === 'legacy_flag')?.kind).toBe('removed')
      expect(res.columnDiffs.find((c) => c.name === 'id')?.kind).toBe('modified')
      expect(res.migrationSql.some((s) => s.includes('ADD COLUMN `notes`'))).toBe(true)
      expect(res.migrationSql.some((s) => s.includes('DROP COLUMN `legacy_flag`'))).toBe(true)
      expect(res.migrationSql.some((s) => s.includes('MODIFY COLUMN `id` bigint'))).toBe(true)
    })

    it('generates PostgreSQL CREATE TABLE & ALTER TABLE statements', () => {
      const src: DiffTableSpec[] = [
        { name: 'events', columns: [{ name: 'id', type: 'uuid', nullable: false, defaultValue: null }] },
      ]
      const tgt: DiffTableSpec[] = []
      const diffs = diffSchemas(src, tgt, 'postgres')
      expect(diffs).toHaveLength(1)
      expect(diffs[0]!.status).toBe('added')
      expect(diffs[0]!.migrationSql[0]).toContain('CREATE TABLE "events"')
    })
  })

  describe('Saved Parameterized Queries', () => {
    it('extracts and interpolates {{param}} placeholders', () => {
      const sql = "SELECT * FROM orders WHERE tenant = '{{tenant}}' AND total >= {{min_total}} AND tenant != '{{tenant}}'"
      expect(extractSqlParams(sql)).toEqual(['tenant', 'min_total'])
      expect(interpolateSqlParams(sql, { tenant: 'acme', min_total: '50' })).toBe(
        "SELECT * FROM orders WHERE tenant = 'acme' AND total >= 50 AND tenant != 'acme'",
      )
    })

    it('persists, updates, and deletes saved SQL queries', () => {
      const saved = upsertSavedSqlQuery({ name: 'Top Orders', folder: 'Sales', sql: 'SELECT * FROM orders LIMIT 10' })
      expect(saved).toHaveLength(1)
      expect(loadSavedSqlQueries()[0]?.folder).toBe('Sales')
      deleteSavedSqlQuery(saved[0]!.id)
      expect(loadSavedSqlQueries()).toHaveLength(0)
    })
  })

  describe('Saved DB Connections & Pub/Sub', () => {
    it('stores SSH tunnel config, env badge, and notifies subscribers', () => {
      let calls = 0
      const unsub = subscribeSavedDbConnections(() => { calls++ })
      const entry = upsertSavedDbConnection({
        name: 'Prod Replica',
        engine: 'postgres',
        host: '10.0.0.12',
        port: 5432,
        user: 'readonly',
        password: 'secret',
        database: 'warehouse',
        env: 'prod',
        sshTunnel: { enabled: true, sshHost: 'bastion.internal', sshPort: 22, sshUser: 'ops' },
      })
      expect(calls).toBe(1)
      const list = loadSavedDbConnections()
      expect(list).toHaveLength(1)
      expect(list[0]?.env).toBe('prod')
      expect(list[0]?.sshTunnel?.sshHost).toBe('bastion.internal')
      removeSavedDbConnection(entry.id)
      expect(loadSavedDbConnections()).toHaveLength(0)
      unsub()
    })
  })

  describe('Visual Filter Builder', () => {
    it('filters rows client-side and builds engine-safe SQL WHERE clauses', () => {
      const rows = [
        { id: 1, status: 'active', total: 120, note: 'vip' },
        { id: 2, status: 'closed', total: 40, note: null },
        { id: 3, status: 'active', total: 25, note: 'rush' },
      ]
      const filters: VisualFilterChip[] = [
        { id: 'f1', column: 'status', op: '=', value: 'active' },
        { id: 'f2', column: 'total', op: '>', value: '50' },
      ]
      const filtered = applyVisualFiltersToRows(rows, filters)
      expect(filtered).toHaveLength(1)
      expect(filtered[0]?.id).toBe(1)

      const mysqlWhere = buildVisualFilterSqlWhere(filters, 'mysql')
      expect(mysqlWhere).toBe("`status` = 'active' AND `total` > 50")
      const pgWhere = buildVisualFilterSqlWhere(
        [{ id: 'f3', column: 'note', op: 'is_null', value: '' }],
        'postgres',
      )
      expect(pgWhere).toBe('"note" IS NULL')
    })
  })
})
