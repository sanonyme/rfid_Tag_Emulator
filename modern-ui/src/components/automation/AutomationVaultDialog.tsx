import { useState, useEffect } from 'react'
import { Key, Lock, Plus, Trash2, Eye, EyeOff, Copy, ShieldCheck, Layers, Check } from 'lucide-react'
import { toast } from 'sonner'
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../ui/select'
import type { VaultEntry } from '@/lib/automation-vault'
import { ENV_PROFILE_COLORS, type EnvProfile, type EnvProfileColor } from '@/lib/automation-env-profiles'
import { cn } from '@/lib/utils'

interface AutomationVaultDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  envVars: VaultEntry[]
  secrets: VaultEntry[]
  onSaveEnvVars: (entries: VaultEntry[]) => void
  onSaveSecrets: (entries: VaultEntry[]) => Promise<void> | void
  profiles?: EnvProfile[]
  activeProfileId?: string | null
  onSaveProfiles?: (profiles: EnvProfile[], activeId: string | null) => void
}

export function AutomationVaultDialog({
  open,
  onOpenChange,
  envVars,
  secrets,
  onSaveEnvVars,
  onSaveSecrets,
  profiles = [],
  activeProfileId = null,
  onSaveProfiles,
}: AutomationVaultDialogProps) {
  const [tab, setTab] = useState<'env' | 'secrets' | 'profiles'>('env')
  const [draftEnv, setDraftEnv] = useState<VaultEntry[]>(envVars)
  const [draftSecrets, setDraftSecrets] = useState<VaultEntry[]>(secrets)
  const [draftProfiles, setDraftProfiles] = useState<EnvProfile[]>(profiles)
  const [draftActiveProfileId, setDraftActiveProfileId] = useState<string | null>(activeProfileId)
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(activeProfileId ?? profiles[0]?.id ?? null)
  const [revealedKeys, setRevealedKeys] = useState<Set<number>>(new Set())

  useEffect(() => {
    if (open) {
      setDraftEnv(envVars)
      setDraftSecrets(secrets)
      setDraftProfiles(profiles.map((p) => ({ ...p, vars: p.vars.map((v) => ({ ...v })) })))
      setDraftActiveProfileId(activeProfileId)
      setSelectedProfileId(activeProfileId ?? profiles[0]?.id ?? null)
      setRevealedKeys(new Set())
    }
  }, [open, envVars, secrets, profiles, activeProfileId])

  const handleSaveAll = async () => {
    const cleanEnv = draftEnv
      .map((e) => ({ key: e.key.trim(), value: e.value }))
      .filter((e) => e.key.length > 0)
    const cleanSecrets = draftSecrets
      .map((e) => ({ key: e.key.trim(), value: e.value }))
      .filter((e) => e.key.length > 0)

    const invalid = [...cleanEnv, ...cleanSecrets].find((e) => !/^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(e.key))
    if (invalid) {
      toast.error(`Invalid key "${invalid.key}" — use letters, numbers, _ or -`)
      return
    }

    onSaveEnvVars(cleanEnv)
    await onSaveSecrets(cleanSecrets)
    if (onSaveProfiles) {
      const cleanProfiles = draftProfiles.map((p) => ({
        ...p,
        name: p.name.trim() || 'Profile',
        vars: p.vars.map((e) => ({ key: e.key.trim(), value: e.value })).filter((e) => e.key.length > 0),
      }))
      const validActive =
        draftActiveProfileId && cleanProfiles.some((p) => p.id === draftActiveProfileId)
          ? draftActiveProfileId
          : null
      onSaveProfiles(cleanProfiles, validActive)
    }
    toast.success(`Saved ${cleanEnv.length} env var(s) and ${cleanSecrets.length} secret(s)`)
    onOpenChange(false)
  }

  const copyToken = (prefix: 'env' | 'secret', key: string) => {
    const k = key.trim()
    if (!k) return
    const token = `{{${prefix}.${k}}}`
    void navigator.clipboard.writeText(token)
    toast.success(`Copied ${token}`)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col p-0 gap-0 overflow-hidden bg-background">
        <DialogHeader className="p-4 pr-12 border-b border-border/50 shrink-0">
          <DialogTitle className="flex items-center gap-2 text-base">
            <Key className="h-4 w-4 text-primary" />
            Environment Variables &amp; Secrets Vault
          </DialogTitle>
          <DialogDescription className="text-xs">
            Reference values anywhere in any workflow node with{' '}
            <code className="font-mono text-primary">{'{{env.KEY}}'}</code> or{' '}
            <code className="font-mono text-amber-600 dark:text-amber-400">{'{{secret.KEY}}'}</code>.
          </DialogDescription>
        </DialogHeader>

        <Tabs value={tab} onValueChange={(v) => setTab(v as 'env' | 'secrets' | 'profiles')} className="flex flex-1 min-h-0 flex-col">
          <div className="border-b border-border/40 bg-muted/20 px-4 pt-2 shrink-0">
            <TabsList className="h-8">
              <TabsTrigger value="env" className="text-xs gap-1.5">
                Env Vars ({draftEnv.length})
              </TabsTrigger>
              <TabsTrigger value="secrets" className="text-xs gap-1.5">
                <Lock className="h-3 w-3" />
                Secrets ({draftSecrets.length})
              </TabsTrigger>
              {onSaveProfiles && (
                <TabsTrigger value="profiles" className="text-xs gap-1.5">
                  <Layers className="h-3 w-3" />
                  Profiles ({draftProfiles.length})
                </TabsTrigger>
              )}
            </TabsList>
          </div>

          <TabsContent value="env" className="flex-1 min-h-[260px] max-h-[50vh] overflow-y-auto p-4 space-y-2.5 mt-0">
            {draftEnv.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                No environment variables yet. Add shared URLs, ports, paths, or defaults below.
              </div>
            ) : (
              draftEnv.map((entry, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <Input
                    value={entry.key}
                    onChange={(e) =>
                      setDraftEnv((prev) => prev.map((x, i) => (i === idx ? { ...x, key: e.target.value } : x)))
                    }
                    placeholder="API_BASE_URL"
                    className="h-8 w-44 font-mono text-xs"
                  />
                  <Input
                    value={entry.value}
                    onChange={(e) =>
                      setDraftEnv((prev) => prev.map((x, i) => (i === idx ? { ...x, value: e.target.value } : x)))
                    }
                    placeholder="https://api.example.com"
                    className="h-8 flex-1 font-mono text-xs"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 shrink-0"
                    title="Copy {{env.KEY}}"
                    onClick={() => copyToken('env', entry.key)}
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 shrink-0 text-destructive"
                    onClick={() => setDraftEnv((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-xs"
              onClick={() => setDraftEnv((prev) => [...prev, { key: '', value: '' }])}
            >
              <Plus className="h-3.5 w-3.5" /> Add Environment Variable
            </Button>
          </TabsContent>

          <TabsContent value="secrets" className="flex-1 min-h-[260px] max-h-[50vh] overflow-y-auto p-4 space-y-2.5 mt-0">
            <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-3 py-2 text-[11px] text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>
                Secrets are encrypted by OS credential storage, masked in the Variable Inspector, redacted from logs, and never exported in workflow JSON.
              </span>
            </div>

            {draftSecrets.length === 0 ? (
              <div className="py-8 text-center text-xs text-muted-foreground">
                No secrets stored yet. Add API tokens, SSH passwords, or webhook URLs below.
              </div>
            ) : (
              draftSecrets.map((entry, idx) => {
                const shown = revealedKeys.has(idx)
                return (
                  <div key={idx} className="flex items-center gap-2">
                    <Input
                      value={entry.key}
                      onChange={(e) =>
                        setDraftSecrets((prev) => prev.map((x, i) => (i === idx ? { ...x, key: e.target.value } : x)))
                      }
                      placeholder="SLACK_WEBHOOK"
                      className="h-8 w-44 font-mono text-xs"
                    />
                    <Input
                      type={shown ? 'text' : 'password'}
                      value={entry.value}
                      onChange={(e) =>
                        setDraftSecrets((prev) => prev.map((x, i) => (i === idx ? { ...x, value: e.target.value } : x)))
                      }
                      placeholder="Secret value"
                      className="h-8 flex-1 font-mono text-xs"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0"
                      title={shown ? 'Hide secret' : 'Show secret'}
                      onClick={() =>
                        setRevealedKeys((prev) => {
                          const next = new Set(prev)
                          if (next.has(idx)) next.delete(idx)
                          else next.add(idx)
                          return next
                        })
                      }
                    >
                      {shown ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0"
                      title="Copy {{secret.KEY}}"
                      onClick={() => copyToken('secret', entry.key)}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0 text-destructive"
                      onClick={() => setDraftSecrets((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )
              })
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-xs"
              onClick={() => setDraftSecrets((prev) => [...prev, { key: '', value: '' }])}
            >
              <Plus className="h-3.5 w-3.5" /> Add Encrypted Secret
            </Button>
          </TabsContent>

          {onSaveProfiles && (() => {
            const currentProfile = draftProfiles.find((p) => p.id === selectedProfileId) ?? draftProfiles[0] ?? null
            return (
              <TabsContent value="profiles" className="flex-1 min-h-[260px] max-h-[50vh] overflow-y-auto p-4 space-y-3 mt-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={draftActiveProfileId === null ? 'secondary' : 'outline'}
                    className="h-7 text-xs"
                    onClick={() => setDraftActiveProfileId(null)}
                  >
                    Default (Base only)
                  </Button>
                  {draftProfiles.map((p) => {
                    const colorMeta = ENV_PROFILE_COLORS.find((c) => c.value === p.color)
                    const isSelected = currentProfile?.id === p.id
                    const isActive = draftActiveProfileId === p.id
                    return (
                      <Button
                        key={p.id}
                        type="button"
                        size="sm"
                        variant={isSelected ? 'secondary' : 'outline'}
                        className={cn('h-7 gap-1.5 text-xs', isActive && 'ring-1 ring-primary')}
                        onClick={() => setSelectedProfileId(p.id)}
                      >
                        <span className={cn('h-2 w-2 rounded-full', colorMeta?.dotClass ?? 'bg-blue-500')} />
                        {p.name}
                        {isActive && <Check className="h-3 w-3 text-primary" />}
                      </Button>
                    )
                  })}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 gap-1 text-xs"
                    onClick={() => {
                      const next: EnvProfile = {
                        id: crypto.randomUUID(),
                        name: draftProfiles.length === 0 ? 'Dev' : draftProfiles.length === 1 ? 'Staging' : 'Prod',
                        color: draftProfiles.length === 0 ? 'emerald' : draftProfiles.length === 1 ? 'amber' : 'rose',
                        vars: [],
                      }
                      setDraftProfiles((prev) => [...prev, next])
                      setSelectedProfileId(next.id)
                    }}
                  >
                    <Plus className="h-3 w-3" /> New Profile
                  </Button>
                </div>

                {!currentProfile ? (
                  <div className="py-8 text-center text-xs text-muted-foreground">
                    Create Dev, Staging, or Prod profiles to override <code className="font-mono">{'{{env.*}}'}</code> variables with one click.
                  </div>
                ) : (
                  <div className="space-y-3 rounded-lg border border-border/50 bg-muted/15 p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Input
                        value={currentProfile.name}
                        onChange={(e) =>
                          setDraftProfiles((prev) =>
                            prev.map((p) => (p.id === currentProfile.id ? { ...p, name: e.target.value } : p)),
                          )
                        }
                        placeholder="Profile name (e.g. Prod)"
                        className="h-8 w-44 text-xs font-medium"
                      />
                      <Select
                        value={currentProfile.color}
                        onValueChange={(v) =>
                          setDraftProfiles((prev) =>
                            prev.map((p) => (p.id === currentProfile.id ? { ...p, color: v as EnvProfileColor } : p)),
                          )
                        }
                      >
                        <SelectTrigger className="h-8 w-28 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {ENV_PROFILE_COLORS.map((c) => (
                            <SelectItem key={c.value} value={c.value} className="text-xs">
                              <span className="inline-flex items-center gap-1.5">
                                <span className={cn('h-2 w-2 rounded-full', c.dotClass)} />
                                {c.label}
                              </span>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        type="button"
                        size="sm"
                        variant={draftActiveProfileId === currentProfile.id ? 'default' : 'outline'}
                        className="h-8 text-xs"
                        onClick={() =>
                          setDraftActiveProfileId(
                            draftActiveProfileId === currentProfile.id ? null : currentProfile.id,
                          )
                        }
                      >
                        {draftActiveProfileId === currentProfile.id ? 'Active' : 'Set Active'}
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="ml-auto h-8 w-8 text-destructive"
                        title="Delete profile"
                        onClick={() => {
                          const next = draftProfiles.filter((p) => p.id !== currentProfile.id)
                          setDraftProfiles(next)
                          if (draftActiveProfileId === currentProfile.id) setDraftActiveProfileId(null)
                          setSelectedProfileId(next[0]?.id ?? null)
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>

                    <div className="space-y-2">
                      {currentProfile.vars.map((entry, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <Input
                            value={entry.key}
                            onChange={(e) =>
                              setDraftProfiles((prev) =>
                                prev.map((p) =>
                                  p.id === currentProfile.id
                                    ? {
                                        ...p,
                                        vars: p.vars.map((x, i) => (i === idx ? { ...x, key: e.target.value } : x)),
                                      }
                                    : p,
                                ),
                              )
                            }
                            placeholder="API_BASE_URL"
                            className="h-8 w-44 font-mono text-xs"
                          />
                          <Input
                            value={entry.value}
                            onChange={(e) =>
                              setDraftProfiles((prev) =>
                                prev.map((p) =>
                                  p.id === currentProfile.id
                                    ? {
                                        ...p,
                                        vars: p.vars.map((x, i) => (i === idx ? { ...x, value: e.target.value } : x)),
                                      }
                                    : p,
                                ),
                              )
                            }
                            placeholder="Override value"
                            className="h-8 flex-1 font-mono text-xs"
                          />
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-destructive"
                            onClick={() =>
                              setDraftProfiles((prev) =>
                                prev.map((p) =>
                                  p.id === currentProfile.id
                                    ? { ...p, vars: p.vars.filter((_, i) => i !== idx) }
                                    : p,
                                ),
                              )
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      ))}
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 gap-1 text-xs"
                        onClick={() =>
                          setDraftProfiles((prev) =>
                            prev.map((p) =>
                              p.id === currentProfile.id ? { ...p, vars: [...p.vars, { key: '', value: '' }] } : p,
                            ),
                          )
                        }
                      >
                        <Plus className="h-3 w-3" /> Add Override
                      </Button>
                    </div>
                  </div>
                )}
              </TabsContent>
            )
          })()}
        </Tabs>

        <DialogFooter className="p-3 border-t border-border/50 bg-muted/10 flex items-center justify-between shrink-0">
          <Label className="text-[11px] font-normal text-muted-foreground">
            Available in every run automatically
          </Label>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" className="h-8 text-xs" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="button" size="sm" className="h-8 text-xs" onClick={() => void handleSaveAll()}>
              Save Vault
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
