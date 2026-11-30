import { useEffect, useState } from 'react'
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
import { KeyRound, Plus, Trash2, Link2, Save, Check } from 'lucide-react'
import {
  CREDENTIAL_KIND_META,
  deleteCredential,
  loadAllCredentials,
  subscribeCredentials,
  upsertCredential,
  type AutomationCredential,
  type CredentialKind,
} from '@/lib/automation-credentials'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'

const ALL_KINDS = Object.keys(CREDENTIAL_KIND_META) as CredentialKind[]

export function AutomationCredentialsDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [creds, setCreds] = useState<AutomationCredential[]>([])
  const [filterKind, setFilterKind] = useState<CredentialKind | 'all'>('all')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [kind, setKind] = useState<CredentialKind>('sftp')
  const [name, setName] = useState('')
  const [data, setData] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!open) return
    setCreds(loadAllCredentials())
    return subscribeCredentials(() => setCreds(loadAllCredentials()))
  }, [open])

  const resetForm = (nextKind: CredentialKind = 'sftp') => {
    setEditingId(null)
    setKind(nextKind)
    setName('')
    setData({})
  }

  const startEdit = (c: AutomationCredential) => {
    if (c.syncedFrom) return
    setEditingId(c.id)
    setKind(c.kind)
    setName(c.name)
    setData({ ...c.data })
  }

  const handleSave = () => {
    if (!name.trim()) {
      toast.error('Enter a credential name')
      return
    }
    upsertCredential({
      id: editingId ?? undefined,
      name: name.trim(),
      kind,
      data,
    })
    toast.success(editingId ? 'Credential updated' : 'Credential saved')
    resetForm(kind)
  }

  const visible = filterKind === 'all' ? creds : creds.filter((c) => c.kind === filterKind)
  const customList = visible.filter((c) => !c.syncedFrom)
  const syncedList = visible.filter((c) => c.syncedFrom)
  const meta = CREDENTIAL_KIND_META[kind]

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl h-[82vh] flex flex-col gap-0 p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-5 pb-3 pr-14 border-b border-border/50 shrink-0">
          <DialogTitle className="flex items-center gap-2 text-base">
            <KeyRound className="h-4 w-4 text-primary" />
            Central Credentials Store
          </DialogTitle>
          <DialogDescription className="text-xs">
            Reuse credentials across workflow nodes. Saved profiles from the <strong>Database</strong> and{' '}
            <strong>Files (SFTP/S3)</strong> tabs automatically appear here.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-1 min-h-0 overflow-hidden">
          {/* Left list */}
          <div className="flex w-72 shrink-0 flex-col border-r border-border/50 bg-muted/15">
            <div className="flex items-center gap-1.5 border-b border-border/40 p-2.5">
              <select
                value={filterKind}
                onChange={(e) => setFilterKind(e.target.value as CredentialKind | 'all')}
                className="h-7 flex-1 rounded-md border border-border/60 bg-background px-2 text-xs"
              >
                <option value="all">All types ({creds.length})</option>
                {ALL_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {CREDENTIAL_KIND_META[k].label}
                  </option>
                ))}
              </select>
              <Button size="sm" variant="outline" className="h-7 px-2 gap-1 text-xs" onClick={() => resetForm(kind)}>
                <Plus className="h-3 w-3" />
                New
              </Button>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-3">
              <div className="space-y-1">
                <div className="px-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Custom ({customList.length})
                </div>
                {customList.length === 0 ? (
                  <p className="px-2 py-2 text-[11px] text-muted-foreground">No custom credentials yet.</p>
                ) : (
                  customList.map((c) => (
                    <div
                      key={c.id}
                      onClick={() => startEdit(c)}
                      className={cn(
                        'group flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 cursor-pointer transition-colors text-xs',
                        editingId === c.id
                          ? 'border-primary/60 bg-primary/10'
                          : 'border-transparent hover:bg-muted/60',
                      )}
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium">{c.name}</div>
                        <div className="text-[10px] text-muted-foreground uppercase">{c.kind}</div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          deleteCredential(c.id)
                          if (editingId === c.id) resetForm(kind)
                          toast.success('Credential deleted')
                        }}
                        className="rounded p-1 text-muted-foreground opacity-0 group-hover:opacity-100 hover:bg-destructive/15 hover:text-destructive"
                        title="Delete"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              {syncedList.length > 0 && (
                <div className="space-y-1">
                  <div className="flex items-center gap-1 px-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <Link2 className="h-3 w-3 text-emerald-500" />
                    Auto-Synced ({syncedList.length})
                  </div>
                  {syncedList.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-lg border border-border/40 bg-background/60 px-2.5 py-1.5 text-xs"
                    >
                      <div className="truncate font-medium">{c.name}</div>
                      <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                        <span className="uppercase">{c.kind}</span>
                        <span className="text-emerald-600 dark:text-emerald-400">
                          {c.syncedFrom === 'db-tab' ? 'DB Tab' : 'Files Tab'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right editor */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">
                {editingId ? 'Edit Credential' : 'Create New Credential'}
              </h3>
              {editingId && (
                <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => resetForm(kind)}>
                  Cancel edit
                </Button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <Label className="text-xs">Credential Type</Label>
                <select
                  value={kind}
                  disabled={Boolean(editingId)}
                  onChange={(e) => {
                    setKind(e.target.value as CredentialKind)
                    setData({})
                  }}
                  className="h-8 w-full rounded-md border border-border/60 bg-background px-2 text-xs disabled:opacity-60"
                >
                  {ALL_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {CREDENTIAL_KIND_META[k].label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Display Name</Label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Production S3 Bucket"
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <div className="rounded-xl border border-border/50 bg-muted/15 p-4 space-y-3">
              <div className="text-[11px] font-semibold text-muted-foreground">
                {meta.label} Fields
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {meta.fields.map((f) => (
                  <div key={f.key} className="space-y-1">
                    <Label className="text-xs">{f.label}</Label>
                    <Input
                      type={f.secret ? 'password' : 'text'}
                      value={data[f.key] ?? ''}
                      onChange={(e) => setData((prev) => ({ ...prev, [f.key]: e.target.value }))}
                      placeholder={f.placeholder}
                      className="h-8 font-mono text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end">
              <Button size="sm" className="gap-1.5" onClick={handleSave}>
                {editingId ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
                {editingId ? 'Update Credential' : 'Save Credential'}
              </Button>
            </div>
          </div>
        </div>

        <DialogFooter className="border-t border-border/50 px-6 py-3 shrink-0">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
