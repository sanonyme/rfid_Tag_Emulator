import { useEffect, useState, type FormEvent } from 'react'
import { Check, ChevronRight, Copy, Crown, Loader2, LogOut, Mail, Server, ShieldCheck } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { CloudApi, isWorkshopStaging, workshopEndpoint, type VerificationChallenge } from '@/lib/workshop-cloud'
import { CREWS, type Identity } from '@/lib/workshop-cloud-model'
import { normalizeHandle } from '@/lib/workshop-social'
import type { WorkshopProfile } from '@/lib/workshop-profile'
import { cn } from '@/lib/utils'
import { ElfPortrait } from './WorkshopCharacter'
import { WorkshopAdmin } from './WorkshopAdmin'
import { GAME_DIALOG } from './workshop-ui'

const FIELD =
  'h-10 w-full rounded-xl border border-border/80 bg-background px-3 text-sm text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/15'
const BUTTON =
  'inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold outline-none transition-all focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-50'

type HandleStatus = 'idle' | 'checking' | 'available' | 'taken' | 'invalid'

export function WorkshopAccount({
  open,
  onOpenChange,
  identity,
  online,
  endpoint,
  name,
  profile,
  onPrepare,
  onAccountChanged,
  onEndpoint,
  onGuestCrewChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  identity: Identity | null
  online: boolean
  endpoint: string
  name: string
  profile: WorkshopProfile
  onPrepare: () => void
  onAccountChanged: () => void
  onEndpoint: (url: string) => void
  onGuestCrewChange: () => void
}) {
  const [signup, setSignup] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [handle, setHandle] = useState('')
  const [handleStatus, setHandleStatus] = useState<HandleStatus>('idle')
  const [handleNote, setHandleNote] = useState('')
  const [crew, setCrew] = useState<string>(CREWS[0])
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [server, setServer] = useState<string | null>(null)
  const [verification, setVerification] = useState<VerificationChallenge | null>(null)
  const [code, setCode] = useState('')
  const [adminOpen, setAdminOpen] = useState(false)

  useEffect(() => {
    if (!signup || verification) {
      setHandleStatus('idle')
      setHandleNote('')
      return
    }
    const normalized = normalizeHandle(handle)
    if (!handle.trim()) {
      setHandleStatus('idle')
      setHandleNote('')
      return
    }
    if (!normalized) {
      setHandleStatus('invalid')
      setHandleNote('3–40 characters, start with a letter, letters/numbers/underscores only.')
      return
    }
    if (!endpoint || !online) {
      setHandleStatus('idle')
      setHandleNote('Connect to a Workshop server to check availability.')
      return
    }
    let cancelled = false
    setHandleStatus('checking')
    setHandleNote('Checking availability…')
    const timer = window.setTimeout(() => {
      void new CloudApi(endpoint)
        .handleAvailable(normalized, email)
        .then((result) => {
          if (cancelled) return
          setHandleStatus(result.available ? 'available' : 'taken')
          setHandleNote(
            result.available ? `@${result.handle} is available.` : (result.reason ?? 'That username is taken.'),
          )
        })
        .catch((error) => {
          if (cancelled) return
          setHandleStatus('idle')
          setHandleNote(error instanceof Error ? error.message : 'Could not check username')
        })
    }, 400)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [handle, email, signup, verification, endpoint, online])

  const authenticate = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setNote('')
    try {
      onPrepare()
      const api = new CloudApi(endpoint)
      if (verification && signup) {
        await api.verifySignup(verification.requestId, code, profile, password)
      } else {
        const normalized = signup ? normalizeHandle(handle) : null
        if (signup && !normalized) {
          throw new Error('Choose a username: 3–40 characters, start with a letter, letters/numbers/underscores only.')
        }
        if (signup && handleStatus === 'taken') throw new Error(handleNote || 'That username is taken. Try another.')
        const next = await api.login(
          signup,
          { email, password, crew, name, ...(normalized ? { handle: normalized } : {}) },
          profile,
        )
        if (next) {
          setVerification(next)
          setSignup(true)
          setCode('')
          setNote('Code sent. Your account will be created after verification.')
          return
        }
      }
      setVerification(null)
      setCode('')
      setPassword('')
      onAccountChanged()
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Sign in failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(GAME_DIALOG, 'w-[calc(100vw-2rem)] max-w-md overflow-y-auto')}
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        <DialogHeader className="border-b border-border/60 bg-gradient-to-r from-primary/[0.08] via-card to-card px-6 py-4 pr-12">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/12 text-primary ring-1 ring-primary/20">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold tracking-tight text-foreground">
                {identity?.userId ? 'Your Workshop account' : 'Workshop Account'}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                {identity?.userId
                  ? 'Your elf, wardrobe, and friends sync across devices.'
                  : 'Play freely as a guest, or sign in to sync your collection.'}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 p-6">
          {identity?.userId ? (
            <div className="space-y-4">
              {/* Visual Identity Card with live Elf Portrait */}
              <div className="flex items-center gap-3.5 rounded-2xl border border-border/70 bg-muted/25 p-4">
                <div className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-xl border border-border/65 bg-gradient-to-b from-sky-100 to-slate-100 dark:from-[#162936] dark:to-[#13222b]">
                  <ElfPortrait appearance={profile.appearance} equipped={profile.equipped} size={56} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate font-bold text-foreground">{identity.name}</p>
                    {identity.king && <Crown className="h-3.5 w-3.5 shrink-0 text-amber-500" />}
                  </div>
                  {identity.handle && (
                    <p className="break-all font-mono text-xs font-medium text-primary">@{identity.handle}</p>
                  )}
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {identity.crew}
                    {identity.king ? ` · King ${identity.king}` : ''}
                  </p>
                </div>
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                  <Check className="h-4 w-4" />
                </span>
              </div>

              <p className="text-xs leading-relaxed text-muted-foreground">
                Your crew and granted titles are managed by the Workshop owner.
              </p>

              <div className="space-y-2">
                {identity.handle && (
                  <button
                    type="button"
                    className={cn(BUTTON, 'w-full border border-border bg-background hover:bg-accent')}
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText('@' + identity.handle)
                        setNote('Handle copied. Share it so friends can find you.')
                      } catch {
                        setNote('Your handle is @' + identity.handle)
                      }
                    }}
                  >
                    <Copy className="h-4 w-4" />
                    Copy my handle
                  </button>
                )}
                {identity.isAdmin && (
                  <button
                    type="button"
                    className={cn(
                      BUTTON,
                      'w-full border border-amber-500/45 bg-amber-500/10 text-amber-700 hover:bg-amber-500/15 dark:text-amber-300',
                    )}
                    onClick={() => setAdminOpen(true)}
                  >
                    <ShieldCheck className="h-4 w-4" />
                    Admin tools
                  </button>
                )}
                <button
                  type="button"
                  className={cn(BUTTON, 'w-full border border-border bg-background hover:bg-accent')}
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true)
                    try {
                      onPrepare()
                      await new CloudApi(endpoint).logout(profile)
                      onAccountChanged()
                    } catch (e) {
                      setNote(String(e))
                    } finally {
                      setBusy(false)
                    }
                  }}
                >
                  <LogOut className="h-4 w-4" />
                  Log out
                </button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Logging out returns to your guest collection. Your account and friends stay safely saved.
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-1 rounded-xl border border-border/60 bg-muted/50 p-1">
                <button
                  type="button"
                  aria-pressed={!signup}
                  className={cn(
                    BUTTON,
                    'h-9 rounded-lg text-xs',
                    !signup ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
                  )}
                  onClick={() => {
                    setSignup(false)
                    setNote('')
                  }}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  aria-pressed={signup}
                  className={cn(
                    BUTTON,
                    'h-9 rounded-lg text-xs',
                    signup ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
                  )}
                  onClick={() => {
                    setSignup(true)
                    setNote('')
                  }}
                >
                  Create account
                </button>
              </div>

              <form onSubmit={authenticate} className="space-y-3.5">
                {verification && signup ? (
                  <div className="space-y-3 rounded-2xl border border-primary/30 bg-primary/[0.05] p-4">
                    <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                      <Mail className="h-4.5 w-4.5 text-primary" />
                      Check your inbox
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      We sent an eight-digit code to <strong className="text-foreground">{verification.email}</strong>.
                      Enter it below within 10 minutes to create your account
                      {normalizeHandle(handle) ? (
                        <>
                          {' '}
                          as <strong className="font-mono text-foreground">@{normalizeHandle(handle)}</strong>
                        </>
                      ) : null}
                      .
                    </p>
                    <label className="block space-y-1.5 text-xs font-semibold">
                      <span>Verification code</span>
                      <input
                        autoFocus
                        className={cn(FIELD, 'text-center font-mono text-xl tracking-[0.25em]')}
                        aria-label="Verification code"
                        autoComplete="one-time-code"
                        inputMode="numeric"
                        pattern="[0-9]{8}"
                        maxLength={8}
                        value={code}
                        onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                        required
                      />
                    </label>
                    <div className="flex items-center gap-4 pt-1">
                      <button
                        type="button"
                        disabled={busy}
                        className="cursor-pointer text-xs font-semibold text-primary underline underline-offset-4 disabled:opacity-50"
                        onClick={async () => {
                          if (Date.now() < verification.resendAfter) {
                            setNote('Please wait one minute before resending.')
                            return
                          }
                          setBusy(true)
                          setNote('')
                          try {
                            const normalized = normalizeHandle(handle)
                            if (!normalized) throw new Error('Choose a username before requesting another code.')
                            const next = await new CloudApi(endpoint).login(
                              true,
                              { email, password, crew, name, handle: normalized },
                              profile,
                            )
                            if (next) {
                              setVerification(next)
                              setCode('')
                              setNote('A fresh code was sent. Only the newest code works.')
                            }
                          } catch (e) {
                            setNote(e instanceof Error ? e.message : 'Could not resend code')
                          } finally {
                            setBusy(false)
                          }
                        }}
                      >
                        Resend code
                      </button>
                      <button
                        type="button"
                        className="cursor-pointer text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
                        onClick={() => {
                          setVerification(null)
                          setCode('')
                          setNote('')
                        }}
                      >
                        Change email
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <label className="block space-y-1.5 text-xs font-semibold">
                      <span>Email</span>
                      <input
                        className={FIELD}
                        type="email"
                        autoComplete="username"
                        aria-label="Email"
                        placeholder="you@company.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                      />
                    </label>
                    <label className="block space-y-1.5 text-xs font-semibold">
                      <span>Password</span>
                      <input
                        className={FIELD}
                        type="password"
                        minLength={10}
                        maxLength={256}
                        autoComplete={signup ? 'new-password' : 'current-password'}
                        aria-label="Password"
                        placeholder="At least 10 characters"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                      />
                    </label>
                    {signup && (
                      <label className="block space-y-1.5 text-xs font-semibold">
                        <span>Username</span>
                        <div className="relative">
                          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground">
                            @
                          </span>
                          <input
                            className={cn(FIELD, 'pl-7 font-mono lowercase')}
                            aria-label="Username"
                            autoComplete="nickname"
                            spellCheck={false}
                            maxLength={40}
                            placeholder="your_handle"
                            value={handle}
                            onChange={(e) => setHandle(e.target.value.replace(/[^a-zA-Z0-9_@]/g, '').replace(/^@+/, ''))}
                            required
                          />
                        </div>
                        <span
                          className={cn(
                            'block text-[11px] font-normal',
                            handleStatus === 'available' && 'text-emerald-700 dark:text-emerald-300',
                            (handleStatus === 'taken' || handleStatus === 'invalid') &&
                              'text-amber-700 dark:text-amber-300',
                            (handleStatus === 'idle' || handleStatus === 'checking') && 'text-muted-foreground',
                          )}
                        >
                          {handleStatus === 'checking' ? (
                            <span className="inline-flex items-center gap-1.5">
                              <Loader2 className="h-3 w-3 animate-spin" />
                              {handleNote}
                            </span>
                          ) : (
                            handleNote || 'Friends find you by this permanent @handle.'
                          )}
                        </span>
                      </label>
                    )}
                    {signup && (
                      <label className="block space-y-1.5 text-xs font-semibold">
                        <span>Your crew</span>
                        <select
                          className={FIELD}
                          aria-label="Signup crew"
                          value={crew}
                          onChange={(e) => setCrew(e.target.value)}
                        >
                          {CREWS.map((c) => (
                            <option key={c}>{c}</option>
                          ))}
                        </select>
                        <span className="block text-[11px] font-normal text-muted-foreground">
                          Choose once. The game owner can update this later.
                        </span>
                      </label>
                    )}
                    {signup && (
                      <p className="text-[11px] leading-relaxed text-muted-foreground">
                        We&apos;ll email you a verification code before creating the account.
                      </p>
                    )}
                  </>
                )}

                {!online && (
                  <p className="text-xs text-muted-foreground">
                    Home stays on this device. Switch to General to sign in.
                  </p>
                )}

                <button
                  className={cn(BUTTON, 'w-full bg-primary text-primary-foreground shadow-sm hover:bg-primary/90')}
                  type="submit"
                  disabled={
                    busy ||
                    !online ||
                    (signup &&
                      !verification &&
                      (handleStatus === 'taken' || handleStatus === 'invalid' || handleStatus === 'checking'))
                  }
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ChevronRight className="h-4 w-4" />}
                  {busy
                    ? 'Connecting…'
                    : verification
                      ? 'Verify email & create account'
                      : signup
                        ? 'Send verification code'
                        : 'Sign in'}
                </button>
              </form>

              <div className="space-y-3 border-t border-border/60 pt-4">
                <button
                  className={cn(BUTTON, 'w-full border border-border bg-background hover:bg-accent')}
                  type="button"
                  onClick={() => onOpenChange(false)}
                >
                  Continue as guest
                </button>
                <label className="flex items-center justify-between gap-3 rounded-xl border border-border/55 bg-muted/25 px-3 py-2 text-xs text-muted-foreground">
                  <span>
                    <strong className="font-semibold text-foreground">Guest crew</strong>
                    <span className="block text-[10.5px]">Saved locally on this device</span>
                  </span>
                  <select
                    className="h-8 max-w-[155px] rounded-lg border border-border bg-background px-2 text-xs font-medium text-foreground"
                    aria-label="Guest crew"
                    defaultValue={localStorage.getItem('workshop-guest-crew') ?? ''}
                    onChange={(e) => {
                      localStorage.setItem('workshop-guest-crew', e.target.value)
                      onGuestCrewChange()
                    }}
                  >
                    <option value="">Unaffiliated</option>
                    {CREWS.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
              </div>
            </>
          )}

          {note && (
            <p
              role="status"
              className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-800 dark:text-amber-200"
            >
              {note}
            </p>
          )}

          {identity?.isAdmin && (
            <WorkshopAdmin open={adminOpen} onOpenChange={setAdminOpen} endpoint={endpoint} identity={identity} />
          )}

          {online && (
            <details className="rounded-xl border border-border/60 bg-muted/20 p-3" open={!endpoint || undefined}>
              <summary className="flex cursor-pointer list-none items-center gap-2 text-xs font-semibold text-foreground">
                <Server className="h-3.5 w-3.5 text-primary" />
                Workshop server
                <span className="ml-auto rounded-full bg-background px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground ring-1 ring-border/60">
                  {!endpoint ? 'Not connected' : isWorkshopStaging(endpoint) ? 'Staging' : 'Configured'}
                </span>
              </summary>
              <div className="mt-3 space-y-2.5">
                {isWorkshopStaging(endpoint) && (
                  <p role="status" className="rounded-lg bg-amber-400 px-3 py-2 text-xs font-semibold text-amber-950">
                    Staging — not production.
                  </p>
                )}
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Everyone should use the same server address. Leave blank to play solo locally.
                </p>
                <input
                  className={FIELD}
                  aria-label="Workshop server URL"
                  placeholder="https://workshop.yourcompany.com"
                  value={server ?? endpoint}
                  onChange={(e) => setServer(e.target.value)}
                />
                <button
                  className={cn(BUTTON, 'w-full border border-border bg-background hover:bg-accent')}
                  type="button"
                  onClick={async () => {
                    const previous = localStorage.getItem('workshop-cloud-url')
                    try {
                      localStorage.setItem('workshop-cloud-url', (server ?? endpoint).trim())
                      const url = await workshopEndpoint()
                      onEndpoint(url)
                      setNote(url ? 'Server address saved.' : 'Playing solo on this device.')
                    } catch (e) {
                      if (previous === null) localStorage.removeItem('workshop-cloud-url')
                      else localStorage.setItem('workshop-cloud-url', previous)
                      setNote(e instanceof Error ? e.message : 'Invalid server address')
                    }
                  }}
                >
                  Save server address
                </button>
              </div>
            </details>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
