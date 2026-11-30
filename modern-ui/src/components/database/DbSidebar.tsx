import { forwardRef, useEffect, useMemo, useState, type MouseEvent as ReactMouseEvent } from 'react'
import { cn } from '@/lib/utils'
import {
  Activity,
  ChevronRight,
  Database,
  GitCompare,
  HardDrive,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  SearchX,
  Shield,
  Table2,
  Timer,
  Unlock,
  Unplug,
  X,
} from 'lucide-react'
import { DB_ENV_STYLES, type DbEnvBadge } from '@/lib/db-saved-connections'
import { IconAction } from './DbSurfaces'
import { SYSTEM_DATABASES, type DbNode, type TableInfo } from './db-tab-shared'

interface VisibleDb {
  db: DbNode
  /** Tables to render (filtered subset while searching). */
  tables: TableInfo[] | undefined
  /** Search hit inside the table list — render expanded regardless of tree state. */
  forceExpand: boolean
}

export interface DbSidebarProps {
  width: number
  host: string
  engine?: 'mysql' | 'postgres'
  envBadge?: DbEnvBadge
  sshEnabled?: boolean
  databases: DbNode[]
  selectedDb: string
  selectedTable: string
  readOnly: boolean
  refreshing: boolean
  autoRefresh: boolean
  autoRefreshSec: number
  showAutoRefreshMenu: boolean
  onToggleReadOnly: () => void
  onRefresh: () => void
  onToggleAutoRefreshMenu: () => void
  onAutoRefreshChange: (enabled: boolean) => void
  onAutoRefreshSecChange: (sec: number) => void
  onDisconnect: () => void
  onToggleDatabase: (dbName: string) => void
  onSelectTable: (dbName: string, tableName: string) => void
  onPaneContextMenu: (e: ReactMouseEvent) => void
  onDatabaseContextMenu: (e: ReactMouseEvent, dbName: string) => void
  onTableContextMenu: (e: ReactMouseEvent, dbName: string, tableName: string) => void
  onOpenMonitor?: () => void
  onOpenSchemaDiff?: () => void
  onOpenDumpRestore?: () => void
}

export const DbSidebar = forwardRef<HTMLDivElement, DbSidebarProps>(function DbSidebar(
  {
    width,
    host,
    engine = 'mysql',
    envBadge,
    sshEnabled,
    databases,
    selectedDb,
    selectedTable,
    readOnly,
    refreshing,
    autoRefresh,
    autoRefreshSec,
    showAutoRefreshMenu,
    onToggleReadOnly,
    onRefresh,
    onToggleAutoRefreshMenu,
    onAutoRefreshChange,
    onAutoRefreshSecChange,
    onDisconnect,
    onToggleDatabase,
    onSelectTable,
    onPaneContextMenu,
    onDatabaseContextMenu,
    onTableContextMenu,
    onOpenMonitor,
    onOpenSchemaDiff,
    onOpenDumpRestore,
  },
  ref,
) {
  const [filter, setFilter] = useState('')
  const [refreshSecDraft, setRefreshSecDraft] = useState(String(autoRefreshSec))

  useEffect(() => {
    if (!showAutoRefreshMenu) return
    setRefreshSecDraft(String(autoRefreshSec))
    // Snapshot only when the menu opens so typing (including clearing) is not overwritten.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showAutoRefreshMenu])

  const { userDbs, systemDbs } = useMemo(() => {
    const q = filter.trim().toLowerCase()
    const visible: VisibleDb[] = []
    for (const db of databases) {
      if (!q) {
        visible.push({ db, tables: db.tables, forceExpand: false })
        continue
      }
      if (db.name.toLowerCase().includes(q)) {
        visible.push({ db, tables: db.tables, forceExpand: false })
        continue
      }
      const matching = db.tables?.filter((t) => t.name.toLowerCase().includes(q))
      if (matching && matching.length > 0) {
        visible.push({ db, tables: matching, forceExpand: true })
      }
    }
    return {
      userDbs: visible.filter((v) => !SYSTEM_DATABASES.has(v.db.name)),
      systemDbs: visible.filter((v) => SYSTEM_DATABASES.has(v.db.name)),
    }
  }, [databases, filter])

  const renderDb = ({ db, tables, forceExpand }: VisibleDb, isSystem: boolean) => {
    const expanded = db.expanded || forceExpand
    return (
      <div key={db.name}>
        <button
          type="button"
          onClick={() => onToggleDatabase(db.name)}
          onContextMenu={(e) => onDatabaseContextMenu(e, db.name)}
          className={cn(
            'flex w-full cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs transition-colors hover:bg-muted/60',
            'outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary/35',
            selectedDb === db.name
              ? 'bg-primary/10 font-semibold text-foreground'
              : db.expanded && 'bg-muted/40',
          )}
        >
          {db.loading ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-primary" />
          ) : (
            <ChevronRight
              className={cn(
                'h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform duration-200 ease-out motion-reduce:transition-none',
                expanded && 'rotate-90 text-foreground',
              )}
            />
          )}
          <Database className={cn('h-3.5 w-3.5 shrink-0', isSystem ? 'text-muted-foreground/60' : 'text-amber-500')} />
          <span className={cn('min-w-0 flex-1 truncate text-left font-medium', isSystem && 'text-muted-foreground')}>
            {db.name}
          </span>
          {db.tables !== undefined && (
            <span className="shrink-0 rounded-full bg-muted/70 px-1.5 py-px font-mono text-[10px] tabular-nums text-muted-foreground">
              {db.tables.length}
            </span>
          )}
        </button>
        <div
          className={cn(
            'grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none',
            expanded && tables ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
          )}
        >
          <div className={cn('min-h-0 overflow-hidden', !(expanded && tables) && 'pointer-events-none')}>
            <div
              className={cn(
                'my-0.5 ml-3 origin-top space-y-0.5 border-l border-border/50 pl-2.5 pr-0.5',
                'transition-opacity duration-200 ease-out motion-reduce:transition-none',
                expanded && tables ? 'opacity-100' : 'opacity-0',
              )}
              onContextMenu={(e) => onDatabaseContextMenu(e, db.name)}
            >
              {tables && tables.length === 0 ? (
                <p className="px-2 py-1 text-[11px] italic text-muted-foreground">No tables</p>
              ) : (
                tables?.map((t) => {
                  const isSelected = selectedDb === db.name && selectedTable === t.name
                  return (
                    <button
                      key={t.name}
                      type="button"
                      onClick={() => onSelectTable(db.name, t.name)}
                      onContextMenu={(e) => onTableContextMenu(e, db.name, t.name)}
                      className={cn(
                        'flex w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-xs transition-colors',
                        'outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary/35',
                        isSelected
                          ? 'bg-primary/15 font-semibold text-primary'
                          : 'text-foreground hover:bg-muted/60',
                      )}
                    >
                      <Table2
                        className={cn(
                          'h-3.5 w-3.5 shrink-0',
                          isSelected ? 'text-primary' : 'text-sky-500/85',
                        )}
                      />
                      <span className="min-w-0 flex-1 truncate text-left">{t.name}</span>
                      <span
                        className={cn(
                          'ml-auto shrink-0 pl-1 font-mono text-[10px] tabular-nums',
                          isSelected ? 'text-primary/80' : 'text-muted-foreground/65',
                        )}
                      >
                        {t.rows.toLocaleString()}
                      </span>
                    </button>
                  )
                })
              )}
            </div>
          </div>
        </div>
      </div>
    )
  }

  const noResults = filter.trim() && userDbs.length === 0 && systemDbs.length === 0
  const envStyle = envBadge ? DB_ENV_STYLES[envBadge] : null

  return (
    <aside
      ref={ref}
      className="flex shrink-0 min-w-0 flex-col overflow-hidden border-r border-border/60 bg-card/85"
      style={{ width, minWidth: width, maxWidth: width }}
      data-tour="tour-db-sidebar"
    >
      {/* Row 1 (EXACT h-11 = 44px — aligned flush with Right Stage Table Toolbar) */}
      <div className="flex h-11 shrink-0 items-center justify-between gap-1.5 border-b border-border/50 bg-card/70 px-3">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary/12 text-primary">
            <Database className="h-3.5 w-3.5" />
          </div>
          <span className="truncate text-xs font-semibold text-foreground">Databases</span>
          <span className="shrink-0 rounded-full bg-muted px-1.5 py-px font-mono text-[10px] tabular-nums text-muted-foreground">
            {databases.length}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <IconAction
            icon={readOnly ? Lock : Unlock}
            label={readOnly ? 'Read-only mode — click to allow edits' : 'Edits enabled — click to lock'}
            active={readOnly}
            activeClassName="text-amber-600 dark:text-amber-400 bg-amber-500/12"
            onClick={onToggleReadOnly}
          />
          <IconAction
            icon={RefreshCw}
            label="Refresh databases"
            onClick={onRefresh}
            disabled={refreshing}
            spinning={refreshing}
          />
          <div className="relative">
            <IconAction
              icon={Timer}
              label={autoRefresh ? `Auto-refresh every ${autoRefreshSec}s` : 'Auto-refresh'}
              active={autoRefresh}
              onClick={(e) => {
                e.stopPropagation()
                onToggleAutoRefreshMenu()
              }}
            />
            {showAutoRefreshMenu && (
              <div
                className="absolute right-0 top-full z-50 mt-1.5 w-48 rounded-xl border border-border/70 bg-popover/95 p-1 shadow-2xl backdrop-blur-sm animate-in fade-in-0 zoom-in-95 duration-100"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-2.5 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80">
                  Auto-refresh
                </div>
                <button
                  onClick={() => {
                    onAutoRefreshChange(!autoRefresh)
                    onToggleAutoRefreshMenu()
                  }}
                  className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-accent"
                >
                  <span>{autoRefresh ? 'Disable' : 'Enable'}</span>
                  {autoRefresh && <span className="text-[10px] font-semibold text-primary">ON</span>}
                </button>
                <div className="-mx-1 my-1 border-t border-border/50" />
                <div className="px-2.5 py-1 text-[10px] text-muted-foreground">Interval (seconds)</div>
                <div className="flex gap-1 px-2 py-1">
                  {[3, 5, 10, 15, 30].map((s) => (
                    <button
                      key={s}
                      onClick={() => {
                        onAutoRefreshSecChange(s)
                        if (!autoRefresh) onAutoRefreshChange(true)
                        onToggleAutoRefreshMenu()
                      }}
                      className={cn(
                        'flex-1 cursor-pointer rounded-md py-1 text-[10px] transition-colors',
                        autoRefreshSec === s && autoRefresh
                          ? 'bg-primary/15 font-semibold text-primary'
                          : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                      )}
                    >
                      {s}s
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5 px-2 py-1">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={refreshSecDraft}
                    onChange={(e) => {
                      const raw = e.target.value.replace(/[^\d]/g, '')
                      setRefreshSecDraft(raw)
                      if (raw === '') return
                      const v = parseInt(raw, 10)
                      if (v >= 1 && v <= 300) onAutoRefreshSecChange(v)
                    }}
                    onBlur={() => {
                      if (refreshSecDraft.trim() === '') {
                        setRefreshSecDraft('3')
                        onAutoRefreshSecChange(3)
                      }
                    }}
                    className="h-6 w-12 flex-1 rounded-md border border-border/60 bg-background px-1.5 font-mono text-[10px] focus:outline-none focus:ring-1 focus:ring-primary/50"
                  />
                  <button
                    onClick={() => {
                      const parsed = parseInt(refreshSecDraft, 10)
                      const v =
                        refreshSecDraft.trim() === '' || !Number.isFinite(parsed)
                          ? 3
                          : Math.min(300, Math.max(1, parsed))
                      setRefreshSecDraft(String(v))
                      onAutoRefreshSecChange(v)
                      if (!autoRefresh) onAutoRefreshChange(true)
                      onToggleAutoRefreshMenu()
                    }}
                    className="h-6 cursor-pointer rounded-md bg-primary/15 px-2 text-[10px] font-medium text-primary transition-colors hover:bg-primary/25"
                  >
                    Apply
                  </button>
                </div>
              </div>
            )}
          </div>
          <IconAction
            icon={Unplug}
            label={`Disconnect from ${engine === 'postgres' ? 'PostgreSQL' : 'MySQL'}`}
            destructive
            onClick={onDisconnect}
          />
        </div>
      </div>

      {/* Row 2 (EXACT h-10 = 40px — aligned flush with Right Stage WHERE / Safe Staging Bar) */}
      <div className="flex h-10 shrink-0 items-center border-b border-border/50 bg-muted/15 px-2.5">
        <div className="relative w-full">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter databases & tables…"
            className="h-7 w-full rounded-lg border border-border/60 bg-background pl-8 pr-7 text-xs text-foreground outline-none transition-shadow focus:border-primary focus:ring-1 focus:ring-primary/35"
          />
          {filter && (
            <button
              onClick={() => setFilter('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded p-0.5 text-muted-foreground hover:text-foreground"
              title="Clear filter"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Tree */}
      <div
        className="min-h-0 w-full flex-1 overflow-x-hidden overflow-y-auto overscroll-contain [scrollbar-gutter:stable]"
        onContextMenu={onPaneContextMenu}
      >
        <div className="w-full min-w-0 space-y-0.5 p-2" onContextMenu={onPaneContextMenu}>
          {noResults ? (
            <div className="flex flex-col items-center gap-2 py-8 text-center text-muted-foreground">
              <SearchX className="h-5 w-5 opacity-45" />
              <p className="text-xs">No databases or loaded tables match</p>
            </div>
          ) : (
            <>
              {userDbs.map((v) => renderDb(v, false))}
              {systemDbs.length > 0 && (
                <>
                  {userDbs.length > 0 && (
                    <div className="flex items-center gap-2 px-2 pb-1 pt-2.5">
                      <span className="text-[9.5px] font-semibold uppercase tracking-wider text-muted-foreground/65">
                        System
                      </span>
                      <div className="flex-1 border-t border-border/45" />
                    </div>
                  )}
                  {systemDbs.map((v) => renderDb(v, true))}
                </>
              )}
            </>
          )}
        </div>
      </div>

      {/* Footer (EXACT h-9 = 36px — host status + quick power tools) */}
      <div className="flex h-9 shrink-0 items-center justify-between gap-1.5 border-t border-border/50 bg-muted/20 px-2.5">
        <div className="flex min-w-0 items-center gap-1.5 text-[11px]">
          <span className="relative flex h-2 w-2 shrink-0">
            <span
              className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60"
              style={{ backgroundColor: 'hsl(var(--success))' }}
            />
            <span
              className="relative inline-flex h-2 w-2 rounded-full"
              style={{ backgroundColor: 'hsl(var(--success))' }}
            />
          </span>
          <span className="truncate font-mono text-[11px] font-medium text-foreground/90" title={host}>
            {host}
          </span>
          {sshEnabled && (
            <span title="Connected via SSH tunnel">
              <Shield className="h-3 w-3 shrink-0 text-emerald-500" />
            </span>
          )}
          {envStyle && (
            <span className={cn('shrink-0 rounded border px-1 py-px text-[8.5px] font-bold', envStyle.badgeClass)}>
              {envStyle.label}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          {onOpenMonitor && <IconAction icon={Activity} label="Server monitor & disk usage" side="top" onClick={onOpenMonitor} />}
          {onOpenSchemaDiff && <IconAction icon={GitCompare} label="Schema diff & migration SQL" side="top" onClick={onOpenSchemaDiff} />}
          {onOpenDumpRestore && <IconAction icon={HardDrive} label="Backup dump & restore (.sql)" side="top" onClick={onOpenDumpRestore} />}
        </div>
      </div>
    </aside>
  )
})
