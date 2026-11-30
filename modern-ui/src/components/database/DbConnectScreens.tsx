import { useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Button } from '../ui/button'
import {
  AlertCircle,
  Bookmark,
  ChevronDown,
  Database,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  PlugZap,
  Server,
  Shield,
  Trash2,
  User,
  Wifi,
} from 'lucide-react'
import {
  DB_ENV_STYLES,
  loadSavedDbConnections,
  removeSavedDbConnection,
  subscribeSavedDbConnections,
  upsertSavedDbConnection,
  type DbEnvBadge,
  type DbSshTunnelConfig,
  type SavedDbConnection,
} from '@/lib/db-saved-connections'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'

/** Shown while the emulator itself is not connected to a reader host. */
export function DbNoHostScreen({
  onDirectHost,
}: {
  onDirectHost: (host: string) => void
  onApplySavedProfile?: (profile: SavedDbConnection) => void
}) {
  const [showIp, setShowIp] = useState(false)
  const [ip, setIp] = useState('')

  const submit = () => {
    const next = ip.trim()
    if (!next) return
    onDirectHost(next)
  }

  return (
    <div
      className="flex flex-col items-center justify-center h-full gap-5 text-muted-foreground"
      data-tour="tour-database"
    >
      <div className="relative">
        <div className="w-20 h-20 rounded-2xl bg-muted/40 ring-1 ring-border/40 flex items-center justify-center">
          <Database className="w-9 h-9 opacity-40" />
        </div>
        <div className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-background ring-1 ring-border/60 flex items-center justify-center">
          <Wifi className="w-3.5 h-3.5 text-amber-500" />
        </div>
      </div>
      <div className="text-center space-y-1">
        <p className="text-lg font-semibold text-foreground">Not Connected</p>
        <p className="text-sm max-w-sm">
          Connect to an IP with the connection button above, then come back here to browse the MySQL database on that host.
        </p>
      </div>
      {!showIp ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 gap-1.5 rounded-lg text-xs"
          onClick={() => setShowIp(true)}
        >
          <Server className="h-3.5 w-3.5" />
          Connect by IP
        </Button>
      ) : (
        <div className="flex w-full max-w-xs items-center gap-1.5">
          <input
            autoFocus
            value={ip}
            onChange={(e) => setIp(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit()
              if (e.key === 'Escape') setShowIp(false)
            }}
            placeholder="192.168.1.10"
            className="h-8 min-w-0 flex-1 rounded-lg border border-border/50 bg-background/60 px-2.5 font-mono text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
            aria-label="Database host IP"
          />
          <Button
            type="button"
            size="sm"
            className="h-8 shrink-0 px-2.5 text-xs"
            disabled={!ip.trim()}
            onClick={submit}
          >
            Continue
          </Button>
        </div>
      )}
    </div>
  )
}

export type DbEngineChoice = 'mysql' | 'postgres'

interface DbLoginScreenProps {
  host: string
  dbEngine: DbEngineChoice
  dbPort: string
  dbName: string
  dbSsl: boolean
  dbUser: string
  dbPass: string
  rememberCreds: boolean
  connecting: boolean
  credsLoaded: boolean
  error: string
  onEngineChange: (v: DbEngineChoice) => void
  onPortChange: (v: string) => void
  onDbNameChange: (v: string) => void
  onSslChange: (v: boolean) => void
  onUserChange: (v: string) => void
  onPassChange: (v: string) => void
  onRememberChange: (v: boolean) => void
  onConnect: () => void
  onChangeHost?: () => void
  envBadge?: DbEnvBadge
  onEnvBadgeChange?: (env: DbEnvBadge) => void
  sshTunnel?: DbSshTunnelConfig
  onSshTunnelChange?: (next: DbSshTunnelConfig) => void
  onApplySavedProfile?: (profile: SavedDbConnection) => void
}

/** Original centered database sign-in card with smooth, non-clipping SSH tunnel expansion. */
export function DbLoginScreen({
  host,
  dbEngine,
  dbPort,
  dbName,
  dbSsl,
  dbUser,
  dbPass,
  rememberCreds,
  connecting,
  credsLoaded,
  error,
  onEngineChange,
  onPortChange,
  onDbNameChange,
  onSslChange,
  onUserChange,
  onPassChange,
  onRememberChange,
  onConnect,
  onChangeHost,
  envBadge = 'dev',
  onEnvBadgeChange,
  sshTunnel,
  onSshTunnelChange,
  onApplySavedProfile,
}: DbLoginScreenProps) {
  const reducedMotion = useReducedMotion()
  const [showPass, setShowPass] = useState(false)
  const [showSshPass, setShowSshPass] = useState(false)
  const [tunnelOpen, setTunnelOpen] = useState(Boolean(sshTunnel?.enabled))
  const [savedProfiles, setSavedProfiles] = useState<SavedDbConnection[]>(() => loadSavedDbConnections())
  const [profileName, setProfileName] = useState('')
  const needsDbName = dbEngine === 'postgres'
  const canConnect =
    !connecting &&
    credsLoaded &&
    dbUser.trim().length > 0 &&
    (!needsDbName || dbName.trim().length > 0)

  useEffect(() => subscribeSavedDbConnections(() => setSavedProfiles(loadSavedDbConnections())), [])

  useEffect(() => {
    if (sshTunnel?.enabled) setTunnelOpen(true)
  }, [sshTunnel?.enabled])

  const activeTunnel: DbSshTunnelConfig = sshTunnel ?? {
    enabled: false,
    sshHost: '',
    sshPort: 22,
    sshUser: '',
    sshPassword: '',
    sshPrivateKeyPath: '',
  }

  const handleSaveProfile = () => {
    const saved = upsertSavedDbConnection({
      name: profileName.trim() || `${host}:${dbPort}`,
      engine: dbEngine,
      host,
      port: parseInt(dbPort, 10) || (dbEngine === 'postgres' ? 5432 : 3306),
      user: dbUser,
      password: dbPass,
      database: dbName || undefined,
      ssl: dbSsl,
      env: envBadge,
      sshTunnel: activeTunnel.enabled ? activeTunnel : undefined,
    })
    setProfileName('')
    toast.success(`Saved DB profile "${saved.name}"`)
  }

  const toggleTunnelAccordion = () => {
    const nextOpen = !tunnelOpen
    setTunnelOpen(nextOpen)
    if (nextOpen && onSshTunnelChange && !activeTunnel.enabled) {
      onSshTunnelChange({ ...activeTunnel, enabled: true })
    }
  }

  return (
    /* Separate outer scroll viewport + inner min-h-full centering prevents top clipping when SSH expands */
    <div className="h-full overflow-y-auto" data-tour="tour-db-mysql-connect">
      <div className="flex min-h-full items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-border/50 bg-card/80 shadow-elev-sm ring-1 ring-border/20 backdrop-blur-sm p-6">
          <div className="flex flex-col items-center gap-3 mb-6">
            <div className="w-14 h-14 rounded-2xl bg-primary/10 ring-1 ring-primary/20 flex items-center justify-center">
              <Database className="w-7 h-7 text-primary" />
            </div>
            <div className="text-center space-y-1">
              <h2 className="text-lg font-semibold leading-none">Database Explorer</h2>
              <p className="text-xs text-muted-foreground">
                Sign in to {dbEngine === 'postgres' ? 'PostgreSQL' : 'MySQL'} on the reader host
              </p>
            </div>

            <div className="flex w-full rounded-lg bg-muted/40 p-0.5 ring-1 ring-border/40">
              {([
                { id: 'mysql' as const, label: 'MySQL' },
                { id: 'postgres' as const, label: 'PostgreSQL' },
              ]).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onEngineChange(opt.id)}
                  className={
                    dbEngine === opt.id
                      ? 'flex-1 cursor-pointer rounded-md bg-background px-2 py-1.5 text-xs font-semibold text-foreground shadow-sm ring-1 ring-border/50'
                      : 'flex-1 cursor-pointer rounded-md px-2 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground'
                  }
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-muted/50 ring-1 ring-border/40 px-2.5 py-1 text-xs font-mono text-foreground/90">
              <Server className="w-3 h-3 shrink-0 text-muted-foreground" />
              <span className="truncate">{host}</span>
              <span className="text-muted-foreground/70">:</span>
              <input
                id="db-port"
                type="number"
                min={1}
                max={65535}
                value={dbPort}
                onChange={(e) => onPortChange(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && canConnect && onConnect()}
                className="h-5 w-[4.25rem] rounded-md border border-border/40 bg-background/70 px-1.5 text-center font-mono text-xs text-foreground tabular-nums focus:outline-none focus:ring-2 focus:ring-primary/40"
                aria-label="Database port"
                title="Database port"
              />
              {activeTunnel.enabled && (
                <span className="rounded-full bg-emerald-500/15 px-1.5 py-px font-sans text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                  via SSH
                </span>
              )}
              {onChangeHost && (
                <button
                  type="button"
                  onClick={onChangeHost}
                  className="ml-0.5 cursor-pointer text-[10px] font-sans text-muted-foreground hover:text-foreground"
                >
                  Change
                </button>
              )}
            </div>
          </div>

          <div className="space-y-3.5">
            {needsDbName && (
              <div className="space-y-1.5">
                <label htmlFor="db-name" className="text-xs font-medium text-muted-foreground">
                  Database
                </label>
                <input
                  id="db-name"
                  type="text"
                  value={dbName}
                  onChange={(e) => onDbNameChange(e.target.value)}
                  placeholder="e.g. lebanon_energy"
                  className="w-full h-9 px-3 text-sm rounded-lg border border-border/50 bg-background/60 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/40 font-mono transition-shadow"
                  onKeyDown={(e) => e.key === 'Enter' && canConnect && onConnect()}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="db-user" className="text-xs font-medium text-muted-foreground">Username</label>
              <div className="relative">
                <User className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                <input
                  id="db-user"
                  type="text"
                  value={dbUser}
                  onChange={(e) => onUserChange(e.target.value)}
                  placeholder="e.g. admin"
                  autoComplete="username"
                  className="w-full h-9 pl-9 pr-3 text-sm rounded-lg border border-border/50 bg-background/60 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/40 font-mono transition-shadow"
                  onKeyDown={(e) => e.key === 'Enter' && canConnect && onConnect()}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="db-pass" className="text-xs font-medium text-muted-foreground">Password</label>
              <div className="relative">
                <KeyRound className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                <input
                  id="db-pass"
                  type={showPass ? 'text' : 'password'}
                  value={dbPass}
                  onChange={(e) => onPassChange(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  className="w-full h-9 pl-9 pr-9 text-sm rounded-lg border border-border/50 bg-background/60 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/40 font-mono transition-shadow"
                  onKeyDown={(e) => e.key === 'Enter' && canConnect && onConnect()}
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer p-1 rounded-md text-muted-foreground hover:text-foreground transition-colors"
                  title={showPass ? 'Hide password' : 'Show password'}
                >
                  {showPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {needsDbName && (
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={dbSsl}
                  onChange={(e) => onSslChange(e.target.checked)}
                  className="rounded border-border/50 accent-primary w-3.5 h-3.5"
                />
                <span className="text-xs text-muted-foreground">Use SSL (prefer / allow self-signed)</span>
              </label>
            )}

            <label className="flex items-center gap-2 cursor-pointer select-none pt-0.5">
              <input
                type="checkbox"
                checked={rememberCreds}
                onChange={(e) => onRememberChange(e.target.checked)}
                className="rounded border-border/50 accent-primary w-3.5 h-3.5"
              />
              <span className="text-xs text-muted-foreground">Remember credentials on this device</span>
            </label>

            {onEnvBadgeChange && (
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="text-[11px] font-medium text-muted-foreground">Environment</span>
                <div className="flex items-center gap-1">
                  {(['local', 'dev', 'staging', 'prod'] as DbEnvBadge[]).map((env) => (
                    <button
                      key={env}
                      type="button"
                      onClick={() => onEnvBadgeChange(env)}
                      className={cn(
                        'cursor-pointer rounded-md border px-2 py-0.5 text-[10px] font-semibold transition-all',
                        envBadge === env
                          ? DB_ENV_STYLES[env].badgeClass
                          : 'border-border/50 text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {DB_ENV_STYLES[env].label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* SSH Tunnel / Jump Host Accordion — smooth AnimatePresence, zero overflow glitch */}
            {onSshTunnelChange && (
              <div className="rounded-lg border border-border/50 bg-muted/20">
                <button
                  type="button"
                  aria-expanded={tunnelOpen}
                  onClick={toggleTunnelAccordion}
                  className="flex w-full cursor-pointer items-center justify-between px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  <span className="flex items-center gap-1.5">
                    <Shield className={cn('h-3.5 w-3.5', activeTunnel.enabled && 'text-emerald-500')} />
                    SSH Tunnel / Jump Host
                    {activeTunnel.enabled && (
                      <span className="rounded bg-emerald-500/15 px-1.5 py-px text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                        ON
                      </span>
                    )}
                  </span>
                  <ChevronDown className={cn('h-3.5 w-3.5 transition-transform duration-200', tunnelOpen && 'rotate-180')} />
                </button>

                <AnimatePresence initial={false}>
                  {tunnelOpen && (
                    <motion.div
                      key="ssh-accordion-body"
                      initial={reducedMotion ? false : { opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                      transition={{ duration: 0.18 }}
                      className="overflow-hidden"
                    >
                      <div className="space-y-2.5 border-t border-border/40 p-3 text-xs">
                        <label className="flex items-center gap-2 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={activeTunnel.enabled}
                            onChange={(e) => onSshTunnelChange({ ...activeTunnel, enabled: e.target.checked })}
                            className="rounded border-border/50 accent-primary w-3.5 h-3.5"
                          />
                          <span className="text-foreground/90">Route database connection through SSH jump host</span>
                        </label>

                        {activeTunnel.enabled && (
                          <div className="grid grid-cols-3 gap-2 pt-0.5">
                            <div className="col-span-2 space-y-1">
                              <label htmlFor="db-ssh-host" className="block text-[10px] font-medium text-muted-foreground">
                                SSH Host
                              </label>
                              <input
                                id="db-ssh-host"
                                type="text"
                                value={activeTunnel.sshHost}
                                onChange={(e) => onSshTunnelChange({ ...activeTunnel, sshHost: e.target.value })}
                                placeholder="192.168.10.2"
                                className="h-8 w-full rounded-md border border-border/50 bg-background px-2 font-mono text-xs focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/40"
                              />
                            </div>
                            <div className="space-y-1">
                              <label htmlFor="db-ssh-port" className="block text-[10px] font-medium text-muted-foreground">
                                SSH Port
                              </label>
                              <input
                                id="db-ssh-port"
                                type="number"
                                min={1}
                                max={65535}
                                value={activeTunnel.sshPort || 22}
                                onChange={(e) =>
                                  onSshTunnelChange({
                                    ...activeTunnel,
                                    sshPort: parseInt(e.target.value, 10) || 22,
                                  })
                                }
                                placeholder="22"
                                className="h-8 w-full rounded-md border border-border/50 bg-background px-2 font-mono text-xs focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/40"
                              />
                            </div>
                            <div className="space-y-1">
                              <label htmlFor="db-ssh-user" className="block text-[10px] font-medium text-muted-foreground">
                                SSH User
                              </label>
                              <input
                                id="db-ssh-user"
                                type="text"
                                value={activeTunnel.sshUser}
                                onChange={(e) => onSshTunnelChange({ ...activeTunnel, sshUser: e.target.value })}
                                placeholder="root"
                                className="h-8 w-full rounded-md border border-border/50 bg-background px-2 font-mono text-xs focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/40"
                              />
                            </div>
                            <div className="col-span-2 space-y-1">
                              <label htmlFor="db-ssh-pass" className="block text-[10px] font-medium text-muted-foreground">
                                SSH Password
                              </label>
                              <div className="relative">
                                <input
                                  id="db-ssh-pass"
                                  type={showSshPass ? 'text' : 'password'}
                                  value={activeTunnel.sshPassword ?? ''}
                                  onChange={(e) => onSshTunnelChange({ ...activeTunnel, sshPassword: e.target.value })}
                                  placeholder="Optional if using key"
                                  className="h-8 w-full rounded-md border border-border/50 bg-background pl-2 pr-7 font-mono text-xs focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/40"
                                />
                                <button
                                  type="button"
                                  tabIndex={-1}
                                  onClick={() => setShowSshPass((v) => !v)}
                                  className="absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer p-0.5 text-muted-foreground hover:text-foreground"
                                  aria-label={showSshPass ? 'Hide SSH password' : 'Show SSH password'}
                                >
                                  {showSshPass ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                                </button>
                              </div>
                            </div>
                            <div className="col-span-3 space-y-1">
                              <label htmlFor="db-ssh-key" className="block text-[10px] font-medium text-muted-foreground">
                                Private key path (optional)
                              </label>
                              <input
                                id="db-ssh-key"
                                type="text"
                                value={activeTunnel.sshPrivateKeyPath ?? ''}
                                onChange={(e) =>
                                  onSshTunnelChange({ ...activeTunnel, sshPrivateKeyPath: e.target.value })
                                }
                                placeholder="C:\Users\you\.ssh\id_ed25519"
                                className="h-8 w-full rounded-md border border-border/50 bg-background px-2 font-mono text-xs focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/40"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-destructive/10 ring-1 ring-destructive/20 text-destructive text-xs">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-px" />
                <span className="break-words min-w-0">{error}</span>
              </div>
            )}

            <div className="flex gap-2 mt-1">
              <Button onClick={onConnect} disabled={!canConnect} className="flex-1 gap-2">
                {connecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <PlugZap className="w-4 h-4" />}
                {connecting ? 'Connecting…' : 'Connect to Database'}
              </Button>
              {onApplySavedProfile && (
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="shrink-0"
                  title="Save as reusable DB profile (also synced to Automation Credentials)"
                  disabled={!dbUser.trim()}
                  onClick={handleSaveProfile}
                >
                  <Bookmark className="h-4 w-4" />
                </Button>
              )}
            </div>

            {onApplySavedProfile && savedProfiles.length > 0 && (
              <div className="pt-2 border-t border-border/40 space-y-1.5">
                <div className="flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <span>Saved Profiles ({savedProfiles.length})</span>
                  <input
                    type="text"
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    placeholder="Label for new save…"
                    className="h-6 w-32 rounded border border-border/40 bg-background/60 px-2 text-[10px] font-normal normal-case"
                  />
                </div>
                <div className="max-h-28 overflow-y-auto space-y-1">
                  {savedProfiles.map((p) => {
                    const envStyle = DB_ENV_STYLES[p.env ?? 'dev']
                    return (
                      <div
                        key={p.id}
                        onClick={() => onApplySavedProfile(p)}
                        className="group flex items-center gap-2 rounded-lg border border-border/40 bg-muted/20 px-2 py-1.5 text-xs cursor-pointer hover:border-primary/40 hover:bg-muted/40"
                      >
                        <span className={cn('rounded border px-1 py-px text-[9px] font-bold', envStyle.badgeClass)}>
                          {envStyle.label}
                        </span>
                        <span className="truncate font-medium text-foreground flex-1">{p.name}</span>
                        <span className="font-mono text-[10px] text-muted-foreground">{p.engine}</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            removeSavedDbConnection(p.id)
                          }}
                          className="opacity-0 group-hover:opacity-100 rounded p-0.5 text-destructive hover:bg-destructive/15"
                          title="Delete saved profile"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
