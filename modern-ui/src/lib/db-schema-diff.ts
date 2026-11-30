export interface DiffColumnSpec {
  name: string
  type: string
  nullable: boolean
  defaultValue: string | null
  key?: string
}

export interface DiffTableSpec {
  name: string
  columns: DiffColumnSpec[]
}

export type ColumnDiffKind = 'added' | 'removed' | 'modified' | 'unchanged'

export interface ColumnDiffItem {
  name: string
  kind: ColumnDiffKind
  source?: DiffColumnSpec
  target?: DiffColumnSpec
  changes: string[]
}

export interface TableDiffResult {
  tableName: string
  status: 'added' | 'removed' | 'modified' | 'identical'
  columnDiffs: ColumnDiffItem[]
  migrationSql: string[]
}

function qIdent(engine: 'mysql' | 'postgres', name: string): string {
  return engine === 'postgres'
    ? `"${name.replace(/"/g, '""')}"`
    : `\`${name.replace(/`/g, '``')}\``
}

function normalizeType(t: string): string {
  return t.trim().toLowerCase().replace(/\s+/g, ' ')
}

function formatDefaultClause(def: string | null): string {
  if (def === null || def === undefined) return ''
  const trimmed = String(def).trim()
  if (/^(current_timestamp|now\(\)|null|true|false|-?\d+(\.\d+)?)$/i.test(trimmed)) {
    return ` DEFAULT ${trimmed}`
  }
  return ` DEFAULT '${trimmed.replace(/'/g, "''")}'`
}

function formatColDef(engine: 'mysql' | 'postgres', col: DiffColumnSpec): string {
  return `${qIdent(engine, col.name)} ${col.type}${col.nullable ? ' NULL' : ' NOT NULL'}${formatDefaultClause(col.defaultValue)}`
}

/**
 * Diffs a source table schema (desired) against a target table schema (existing)
 * and generates migration SQL to evolve target -> source.
 */
export function diffTableSpecs(
  source: DiffTableSpec,
  target: DiffTableSpec,
  engine: 'mysql' | 'postgres' = 'mysql',
): TableDiffResult {
  const srcByName = new Map(source.columns.map((c) => [c.name, c]))
  const tgtByName = new Map(target.columns.map((c) => [c.name, c]))
  const allNames = [...new Set([...source.columns.map((c) => c.name), ...target.columns.map((c) => c.name)])]

  const columnDiffs: ColumnDiffItem[] = []
  const migrationSql: string[] = []
  const tbl = qIdent(engine, target.name)

  for (const name of allNames) {
    const s = srcByName.get(name)
    const t = tgtByName.get(name)
    if (s && !t) {
      columnDiffs.push({ name, kind: 'added', source: s, changes: [`Add ${s.type}`] })
      migrationSql.push(`ALTER TABLE ${tbl} ADD COLUMN ${formatColDef(engine, s)};`)
    } else if (!s && t) {
      columnDiffs.push({ name, kind: 'removed', target: t, changes: ['Drop column'] })
      migrationSql.push(`ALTER TABLE ${tbl} DROP COLUMN ${qIdent(engine, name)};`)
    } else if (s && t) {
      const changes: string[] = []
      if (normalizeType(s.type) !== normalizeType(t.type)) {
        changes.push(`type: ${t.type} → ${s.type}`)
      }
      if (s.nullable !== t.nullable) {
        changes.push(`nullable: ${t.nullable ? 'NULL' : 'NOT NULL'} → ${s.nullable ? 'NULL' : 'NOT NULL'}`)
      }
      if ((s.defaultValue ?? null) !== (t.defaultValue ?? null)) {
        changes.push(`default: ${t.defaultValue ?? 'none'} → ${s.defaultValue ?? 'none'}`)
      }
      if (changes.length > 0) {
        columnDiffs.push({ name, kind: 'modified', source: s, target: t, changes })
        if (engine === 'postgres') {
          if (normalizeType(s.type) !== normalizeType(t.type)) {
            migrationSql.push(`ALTER TABLE ${tbl} ALTER COLUMN ${qIdent(engine, name)} TYPE ${s.type};`)
          }
          if (s.nullable !== t.nullable) {
            migrationSql.push(
              `ALTER TABLE ${tbl} ALTER COLUMN ${qIdent(engine, name)} ${s.nullable ? 'DROP NOT NULL' : 'SET NOT NULL'};`,
            )
          }
          if ((s.defaultValue ?? null) !== (t.defaultValue ?? null)) {
            migrationSql.push(
              s.defaultValue === null
                ? `ALTER TABLE ${tbl} ALTER COLUMN ${qIdent(engine, name)} DROP DEFAULT;`
                : `ALTER TABLE ${tbl} ALTER COLUMN ${qIdent(engine, name)} SET${formatDefaultClause(s.defaultValue)};`,
            )
          }
        } else {
          migrationSql.push(`ALTER TABLE ${tbl} MODIFY COLUMN ${formatColDef(engine, s)};`)
        }
      } else {
        columnDiffs.push({ name, kind: 'unchanged', source: s, target: t, changes: [] })
      }
    }
  }

  const hasChanges = columnDiffs.some((c) => c.kind !== 'unchanged')
  return {
    tableName: target.name,
    status: hasChanges ? 'modified' : 'identical',
    columnDiffs,
    migrationSql,
  }
}

export function diffSchemas(
  sourceTables: DiffTableSpec[],
  targetTables: DiffTableSpec[],
  engine: 'mysql' | 'postgres' = 'mysql',
): TableDiffResult[] {
  const srcMap = new Map(sourceTables.map((t) => [t.name, t]))
  const tgtMap = new Map(targetTables.map((t) => [t.name, t]))
  const names = [...new Set([...sourceTables.map((t) => t.name), ...targetTables.map((t) => t.name)])].sort()

  const results: TableDiffResult[] = []
  for (const name of names) {
    const s = srcMap.get(name)
    const t = tgtMap.get(name)
    if (s && !t) {
      const colDefs = s.columns.map((c) => `  ${formatColDef(engine, c)}`).join(',\n')
      results.push({
        tableName: name,
        status: 'added',
        columnDiffs: s.columns.map((c) => ({ name: c.name, kind: 'added', source: c, changes: [`Add ${c.type}`] })),
        migrationSql: [`CREATE TABLE ${qIdent(engine, name)} (\n${colDefs}\n);`],
      })
    } else if (!s && t) {
      results.push({
        tableName: name,
        status: 'removed',
        columnDiffs: t.columns.map((c) => ({ name: c.name, kind: 'removed', target: c, changes: ['Drop table'] })),
        migrationSql: [`-- DROP TABLE ${qIdent(engine, name)};`],
      })
    } else if (s && t) {
      results.push(diffTableSpecs(s, t, engine))
    }
  }
  return results
}
