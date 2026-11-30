import { useEffect, useMemo, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Label } from '../ui/label'
import { Textarea } from '../ui/textarea'
import { Bookmark, Folder, Play, Plus, Search, Trash2, Pin } from 'lucide-react'
import {
  deleteSavedSqlQuery,
  extractSqlParams,
  interpolateSqlParams,
  loadSavedSqlQueries,
  upsertSavedSqlQuery,
  type SavedSqlQuery,
} from '@/lib/db-saved-queries'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'

export function DbSavedQueriesDialog({
  open,
  onOpenChange,
  currentSql,
  onInsertSql,
  onRunSql,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentSql: string
  onInsertSql: (sql: string) => void
  onRunSql: (sql: string) => void
}) {
  const [queries, setQueries] = useState<SavedSqlQuery[]>(() => loadSavedSqlQueries())
  const [search, setSearch] = useState('')
  const [selectedFolder, setSelectedFolder] = useState<string>('ALL')
  const [editing, setEditing] = useState<{ id?: string; name: string; folder: string; sql: string; description: string } | null>(null)
  const [paramTarget, setParamTarget] = useState<{ query: SavedSqlQuery; params: string[]; values: Record<string, string> } | null>(null)

  useEffect(() => {
    if (open) setQueries(loadSavedSqlQueries())
  }, [open])

  const folders = useMemo(() => {
    const set = new Set(queries.map((q) => q.folder || 'General'))
    return ['ALL', ...[...set].sort()]
  }, [queries])

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return queries
      .filter((item) => {
        if (selectedFolder !== 'ALL' && (item.folder || 'General') !== selectedFolder) return false
        if (q && !item.name.toLowerCase().includes(q) && !item.sql.toLowerCase().includes(q)) return false
        return true
      })
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.updatedAt - a.updatedAt)
  }, [queries, search, selectedFolder])

  const handleSave = () => {
    if (!editing || !editing.name.trim() || !editing.sql.trim()) {
      toast.error('Query name and SQL are required')
      return
    }
    const next = upsertSavedSqlQuery({
      id: editing.id,
      name: editing.name,
      folder: editing.folder || 'General',
      sql: editing.sql,
      description: editing.description || undefined,
    })
    setQueries(next)
    setEditing(null)
    toast.success(`Saved query "${editing.name}"`)
  }

  const triggerRun = (item: SavedSqlQuery) => {
    const params = extractSqlParams(item.sql)
    if (params.length > 0) {
      setParamTarget({
        query: item,
        params,
        values: Object.fromEntries(params.map((p) => [p, ''])),
      })
      return
    }
    onRunSql(item.sql)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl max-h-[85vh] flex flex-col gap-0 p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-5 pb-3 pr-14 border-b border-border/50 shrink-0">
          <DialogTitle className="flex items-center gap-2 text-base">
            <Bookmark className="h-4 w-4 text-primary" />
            Saved SQL Queries
          </DialogTitle>
          <DialogDescription className="text-xs">
            Organize reusable queries with <code className="font-mono">{'{{param}}'}</code> placeholders.
          </DialogDescription>
        </DialogHeader>

        {paramTarget ? (
          <div className="p-5 space-y-4 overflow-y-auto">
            <div className="text-sm font-semibold">Enter Parameters for &ldquo;{paramTarget.query.name}&rdquo;</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {paramTarget.params.map((p) => (
                <div key={p} className="space-y-1">
                  <Label className="font-mono text-xs">{`{{${p}}}`}</Label>
                  <Input
                    value={paramTarget.values[p] ?? ''}
                    onChange={(e) =>
                      setParamTarget((cur) =>
                        cur ? { ...cur, values: { ...cur.values, [p]: e.target.value } } : null,
                      )
                    }
                    placeholder={`Value for ${p}`}
                    className="h-8 font-mono text-xs"
                  />
                </div>
              ))}
            </div>
            <pre className="rounded-lg border border-border/50 bg-muted/30 p-3 font-mono text-[11px] overflow-x-auto">
              {interpolateSqlParams(paramTarget.query.sql, paramTarget.values)}
            </pre>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setParamTarget(null)}>Back</Button>
              <Button
                size="sm"
                onClick={() => {
                  const finalSql = interpolateSqlParams(paramTarget.query.sql, paramTarget.values)
                  onRunSql(finalSql)
                  setParamTarget(null)
                  onOpenChange(false)
                }}
              >
                <Play className="mr-1.5 h-3.5 w-3.5 fill-current" />
                Run Query
              </Button>
            </div>
          </div>
        ) : editing ? (
          <div className="p-5 space-y-3 overflow-y-auto">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Name</Label>
                <Input
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  placeholder="Failed orders last 24h"
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Folder</Label>
                <Input
                  value={editing.folder}
                  onChange={(e) => setEditing({ ...editing, folder: e.target.value })}
                  placeholder="Operations"
                  className="h-8 text-xs"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">SQL (supports {`{{param}}`} placeholders)</Label>
              <Textarea
                value={editing.sql}
                onChange={(e) => setEditing({ ...editing, sql: e.target.value })}
                rows={8}
                className="font-mono text-xs"
                placeholder="SELECT * FROM orders WHERE status = '{{status}}' LIMIT 100;"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setEditing(null)}>Cancel</Button>
              <Button size="sm" onClick={handleSave}>Save Query</Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-1 min-h-0 overflow-hidden">
            {/* Folder list */}
            <div className="w-44 shrink-0 border-r border-border/50 bg-muted/15 p-2 space-y-0.5 overflow-y-auto">
              {folders.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setSelectedFolder(f)}
                  className={cn(
                    'flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors',
                    selectedFolder === f
                      ? 'bg-primary/15 font-semibold text-primary'
                      : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                  )}
                >
                  <Folder className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{f === 'ALL' ? `All (${queries.length})` : f}</span>
                </button>
              ))}
            </div>

            {/* Queries list */}
            <div className="flex-1 min-w-0 flex flex-col">
              <div className="flex items-center gap-2 border-b border-border/40 p-2.5">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search saved queries…"
                    className="h-7 pl-8 text-xs"
                  />
                </div>
                <Button
                  size="sm"
                  className="h-7 gap-1 text-xs"
                  onClick={() =>
                    setEditing({
                      name: '',
                      folder: selectedFolder === 'ALL' ? 'General' : selectedFolder,
                      sql: currentSql || 'SELECT * FROM ',
                      description: '',
                    })
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Save Current
                </Button>
              </div>

              <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
                {visible.length === 0 ? (
                  <div className="py-12 text-center text-xs text-muted-foreground">
                    No saved queries yet. Click &ldquo;Save Current&rdquo; to bookmark your SQL with reusable parameters.
                  </div>
                ) : (
                  visible.map((item) => {
                    const params = extractSqlParams(item.sql)
                    return (
                      <div
                        key={item.id}
                        className="rounded-xl border border-border/50 bg-card/70 p-2.5 space-y-1.5 hover:border-border"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {item.pinned && <Pin className="h-3 w-3 shrink-0 text-amber-500" />}
                            <span className="truncate text-xs font-semibold text-foreground">{item.name}</span>
                            <span className="rounded bg-muted px-1.5 py-px text-[9.5px] text-muted-foreground">
                              {item.folder}
                            </span>
                            {params.length > 0 && (
                              <span className="rounded bg-primary/15 px-1.5 py-px font-mono text-[9.5px] text-primary">
                                {params.length} param{params.length === 1 ? '' : 's'}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-6 px-2 text-[10.5px]"
                              onClick={() => {
                                onInsertSql(item.sql)
                                onOpenChange(false)
                              }}
                            >
                              Load
                            </Button>
                            <Button
                              size="sm"
                              className="h-6 gap-1 px-2 text-[10.5px]"
                              onClick={() => triggerRun(item)}
                            >
                              <Play className="h-2.5 w-2.5 fill-current" />
                              Run
                            </Button>
                            <button
                              type="button"
                              onClick={() =>
                                setQueries(
                                  upsertSavedSqlQuery({ ...item, pinned: !item.pinned }),
                                )
                              }
                              className={cn(
                                'rounded p-1 hover:bg-muted',
                                item.pinned ? 'text-amber-500' : 'text-muted-foreground',
                              )}
                              title="Pin query"
                            >
                              <Pin className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setQueries(deleteSavedSqlQuery(item.id))}
                              className="rounded p-1 text-destructive hover:bg-destructive/15"
                              title="Delete query"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                        <pre className="max-h-16 overflow-hidden text-ellipsis rounded bg-muted/35 px-2 py-1 font-mono text-[10.5px] text-muted-foreground">
                          {item.sql}
                        </pre>
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          </div>
        )}

        <DialogFooter className="border-t border-border/50 px-6 py-3 shrink-0">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
