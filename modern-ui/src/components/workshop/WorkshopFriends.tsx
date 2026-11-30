import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  Ban,
  Check,
  Copy,
  Heart,
  Loader2,
  Lock,
  MessageCircle,
  MoreHorizontal,
  Send,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { CloudApi } from '@/lib/workshop-cloud'
import type { Identity } from '@/lib/workshop-cloud-model'
import type { FriendAction, FriendEntry, PrivateMessage } from '@/lib/workshop-social'
import { cn } from '@/lib/utils'
import { GAME_DIALOG } from './workshop-ui'

type RosterFilter = 'all' | 'online' | 'requests'

const BUTTON =
  'inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-all outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-45'

export function WorkshopFriends({
  open,
  onOpenChange,
  identity,
  online,
  endpoint,
  refreshToken,
  onBadge,
  onSignIn,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  identity: Identity | null
  online: boolean
  endpoint: string
  refreshToken: number
  onBadge: (count: number) => void
  onSignIn: () => void
}) {
  const [friends, setFriends] = useState<FriendEntry[]>([])
  const [selected, setSelected] = useState('')
  const [filter, setFilter] = useState<RosterFilter>('all')
  const [conversation, setConversation] = useState<{ peer: string; messages: PrivateMessage[] }>({
    peer: '',
    messages: [],
  })
  const [handle, setHandle] = useState('')
  const [draft, setDraft] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [revision, setRevision] = useState(0)
  const historyRef = useRef<HTMLDivElement>(null)

  const self = identity?.userId
  const active = friends.find((f) => f.userId === selected)
  const canConnect = !!self && online && !!endpoint

  useEffect(() => {
    setFriends([])
    setSelected('')
    setConversation({ peer: '', messages: [] })
    setNote('')
    setDraft('')
  }, [self])

  useEffect(() => {
    if (!canConnect) {
      onBadge(0)
      return
    }
    let alive = true
    let running = false
    const refresh = async () => {
      if (running) return
      running = true
      try {
        const api = new CloudApi(endpoint)
        const next = await api.friends()
        if (!alive) return
        const current = next.find((f) => f.userId === selected && f.status === 'friend')
        if (open && current) {
          const messages = await api.privateHistory(current.userId)
          if (!alive) return
          setConversation({ peer: current.userId, messages })
          next.forEach((f) => {
            if (f.userId === current.userId) f.unread = 0
          })
        }
        if (!alive) return
        setFriends(next)
        onBadge(next.reduce((n, f) => n + f.unread + (f.status === 'incoming' ? 1 : 0), 0))
      } catch (e) {
        if (alive && open) setNote(e instanceof Error ? e.message : 'Friends are temporarily unavailable')
      } finally {
        running = false
      }
    }
    void refresh()
    const timer = window.setInterval(() => void refresh(), 10000)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [self, canConnect, endpoint, open, selected, refreshToken, revision, onBadge])

  const messages = conversation.peer === selected ? conversation.messages : []
  const lastMessageId = messages[messages.length - 1]?.id
  useEffect(() => {
    const el = historyRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages.length, lastMessageId, selected])

  const action = async (kind: FriendAction, target: string) => {
    if (busy) return
    setBusy(true)
    setNote('')
    try {
      await new CloudApi(endpoint).friendAction(kind, target)
      setRevision((n) => n + 1)
      if (kind === 'request') {
        setHandle('')
        setNote('Friend request sent. They can accept it in their Friends window.')
      }
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not update friendship')
    } finally {
      setBusy(false)
    }
  }

  const send = async (e: FormEvent) => {
    e.preventDefault()
    if (!draft.trim() || !active || busy) return
    const target = active.userId
    setBusy(true)
    setNote('')
    try {
      await new CloudApi(endpoint).privateMessage(target, draft)
      setDraft('')
      setRevision((n) => n + 1)
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Message could not be sent')
    } finally {
      setBusy(false)
    }
  }

  const onlineCount = friends.filter((f) => f.status === 'friend' && f.online).length
  const requestCount = friends.filter((f) => f.status === 'incoming' || f.status === 'outgoing').length
  const filteredFriends = friends.filter((f) => {
    if (filter === 'online') return f.status === 'friend' && f.online
    if (filter === 'requests') return f.status === 'incoming' || f.status === 'outgoing'
    return true
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn(GAME_DIALOG, 'flex w-[calc(100vw-2rem)] max-w-[880px] flex-col')}>
        {/* ── Modern Studio Header ── */}
        <DialogHeader className="shrink-0 border-b border-border/60 bg-gradient-to-r from-primary/[0.07] via-card to-card px-5 py-4 pr-12">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/12 text-primary ring-1 ring-primary/20">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-base font-bold tracking-tight text-foreground">
                  Friends &amp; Messages
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  {self
                    ? 'End-to-end encrypted direct conversations that follow your account across devices.'
                    : 'Sign in to add friends and keep encrypted private conversations.'}
                </DialogDescription>
              </div>
            </div>

            {identity?.handle && (
              <div className="flex items-center gap-2">
                {canConnect && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-border/65 bg-muted/40 px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    {onlineCount} online
                  </span>
                )}
                <button
                  type="button"
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 font-mono text-[11px] font-semibold text-primary transition-colors hover:bg-primary/15"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText('@' + identity.handle)
                      setNote('Handle copied to clipboard.')
                    } catch {
                      setNote('@' + identity.handle)
                    }
                  }}
                >
                  <span>@{identity.handle}</span>
                  <Copy className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>
        </DialogHeader>

        {!canConnect ? (
          <div className="grid place-items-center bg-background/40 px-6 py-16 text-center">
            <div className="max-w-sm space-y-3">
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-rose-500/10 text-rose-500 ring-1 ring-rose-500/20">
                <Heart className="h-7 w-7" />
              </div>
              <h3 className="text-base font-bold text-foreground">
                {self ? 'Connect to a cloud room' : 'Sign in to connect with friends'}
              </h3>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {self
                  ? 'Open General or a crew room to see online friends and sync private messages.'
                  : 'Create a verified Workshop account to get a unique @handle, add friends, and send encrypted messages.'}
              </p>
              {!self && (
                <button
                  type="button"
                  className={cn(BUTTON, 'mt-2 bg-primary text-primary-foreground shadow-sm hover:bg-primary/90')}
                  onClick={() => {
                    onOpenChange(false)
                    onSignIn()
                  }}
                >
                  Sign in / create account
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 overflow-y-auto sm:h-[min(540px,calc(88dvh-130px))] sm:grid-cols-[276px_minmax(0,1fr)] sm:overflow-hidden">
            {/* ── Left Roster & Add-Friend Sidebar ── */}
            <aside className="flex flex-col border-b border-border/60 bg-muted/20 sm:min-h-0 sm:border-b-0 sm:border-r">
              <form
                className="space-y-2 border-b border-border/60 p-3.5"
                onSubmit={(e) => {
                  e.preventDefault()
                  void action('request', handle)
                }}
              >
                <label
                  className="block text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground"
                  htmlFor="workshop-friend-handle"
                >
                  Add by handle
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="workshop-friend-handle"
                    aria-label="Friend handle"
                    value={handle}
                    onChange={(e) => setHandle(e.target.value)}
                    maxLength={41}
                    placeholder="@their_handle"
                    required
                    className="h-9 min-w-0 flex-1 rounded-xl border border-border/75 bg-background px-3 font-mono text-xs text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                  />
                  <button
                    type="submit"
                    aria-label="Send friend request"
                    disabled={busy || !handle.trim()}
                    className={cn(BUTTON, 'w-9 shrink-0 bg-primary px-0 text-primary-foreground hover:bg-primary/90')}
                  >
                    <UserPlus className="h-4 w-4" />
                  </button>
                </div>
              </form>

              {/* Filter Pill Switcher */}
              <div className="flex gap-1 border-b border-border/50 px-3 py-2">
                {([
                  ['all', `All (${friends.length})`],
                  ['online', `Online (${onlineCount})`],
                  ['requests', `Requests${requestCount ? ` (${requestCount})` : ''}`],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilter(key)}
                    className={cn(
                      'flex-1 cursor-pointer rounded-lg px-2 py-1 text-[10.5px] font-semibold transition-colors',
                      filter === key
                        ? 'bg-primary text-primary-foreground shadow-2xs'
                        : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="max-h-52 flex-1 space-y-1 overflow-y-auto p-2 sm:max-h-none">
                {filteredFriends.length === 0 ? (
                  <div className="space-y-2 px-4 py-10 text-center text-xs leading-relaxed text-muted-foreground">
                    <Heart className="mx-auto h-6 w-6 text-rose-400/50" />
                    <p>
                      {friends.length === 0
                        ? 'Share your @handle or add someone above to start your friends list.'
                        : 'No friends match this filter.'}
                    </p>
                  </div>
                ) : (
                  filteredFriends.map((f) => {
                    const isSelected = selected === f.userId
                    return (
                      <button
                        key={f.userId}
                        type="button"
                        aria-label={`${f.name} @${f.handle} ${f.status}`}
                        onClick={() => {
                          setSelected(f.userId)
                          setDraft('')
                          setNote('')
                        }}
                        className={cn(
                          'flex w-full cursor-pointer items-center gap-2.5 rounded-xl border p-2.5 text-left transition-all outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                          isSelected
                            ? 'border-primary/45 bg-card shadow-2xs ring-1 ring-primary/15'
                            : 'border-transparent hover:bg-card/65',
                        )}
                      >
                        <span
                          className={cn(
                            'relative grid h-9 w-9 shrink-0 place-items-center rounded-xl text-xs font-bold',
                            isSelected
                              ? 'bg-primary text-primary-foreground'
                              : 'bg-primary/12 text-primary',
                          )}
                        >
                          {f.name[0]?.toUpperCase() || 'E'}
                          {f.status === 'friend' && (
                            <i
                              className={cn(
                                'absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-card',
                                f.online ? 'bg-emerald-500' : 'bg-muted-foreground/45',
                              )}
                            />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <b className="block truncate text-xs font-semibold text-foreground">{f.name}</b>
                          <span className="block truncate text-[10.5px] text-muted-foreground">
                            {f.status === 'incoming'
                              ? 'Wants to be friends'
                              : f.status === 'outgoing'
                                ? 'Request sent'
                                : f.status === 'blocked'
                                  ? 'Blocked'
                                  : '@' + f.handle}
                          </span>
                        </span>
                        {f.unread > 0 && (
                          <span className="rounded-full bg-primary px-1.5 text-[10px] font-bold leading-5 text-primary-foreground">
                            {f.unread}
                          </span>
                        )}
                        {f.status === 'incoming' && (
                          <span className="h-2 w-2 rounded-full bg-rose-500 ring-2 ring-rose-500/20" />
                        )}
                      </button>
                    )
                  })
                )}
              </div>
            </aside>

            {/* ── Right Conversation Thread Studio ── */}
            <section className="flex min-h-[380px] min-w-0 flex-col bg-background/40 sm:min-h-0">
              {!active ? (
                <div className="grid flex-1 place-items-center p-8 text-center">
                  <div className="max-w-xs space-y-2.5">
                    <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-primary/10 text-primary">
                      <MessageCircle className="h-7 w-7" />
                    </div>
                    <p className="text-sm font-bold text-foreground">Select a conversation</p>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Choose a friend on the left to chat across rooms or leave encrypted messages while they&apos;re offline.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {/* Thread Header */}
                  <div className="flex shrink-0 items-center gap-3 border-b border-border/60 bg-card px-4 py-3">
                    <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/12 text-xs font-bold text-primary">
                      {active.name[0]?.toUpperCase() || 'E'}
                      {active.status === 'friend' && (
                        <i
                          className={cn(
                            'absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-card',
                            active.online ? 'bg-emerald-500' : 'bg-muted-foreground/45',
                          )}
                        />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-foreground">{active.name}</p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        <span className="font-mono">@{active.handle}</span> ·{' '}
                        {active.status === 'friend'
                          ? active.online
                            ? 'Online now'
                            : 'Offline · messages will wait'
                          : active.crew}
                      </p>
                    </div>
                    {active.status === 'friend' && (
                      <details className="relative text-xs">
                        <summary
                          className="grid h-8 w-8 cursor-pointer list-none place-items-center rounded-lg border border-border/60 bg-background text-muted-foreground hover:bg-accent hover:text-foreground [&::-webkit-details-marker]:hidden"
                          aria-label="Friend options"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </summary>
                        <div className="absolute right-0 z-20 mt-1.5 w-44 rounded-xl border border-border/75 bg-popover p-1 shadow-lg">
                          <button
                            type="button"
                            disabled={busy}
                            className={cn(BUTTON, 'h-8 w-full justify-start rounded-lg px-2.5 hover:bg-accent')}
                            onClick={() => void action('remove', active.handle)}
                          >
                            Remove friend
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            className={cn(
                              BUTTON,
                              'h-8 w-full justify-start rounded-lg px-2.5 text-destructive hover:bg-destructive/10',
                            )}
                            onClick={() => void action('block', active.handle)}
                          >
                            <Ban className="h-3.5 w-3.5" />
                            Block player
                          </button>
                        </div>
                      </details>
                    )}
                  </div>

                  {active.status === 'incoming' ? (
                    <div className="grid flex-1 place-items-center p-6 text-center">
                      <div className="max-w-xs space-y-3 rounded-2xl border border-border/65 bg-card p-6 shadow-2xs">
                        <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-rose-500/10 text-rose-500">
                          <Heart className="h-6 w-6" />
                        </div>
                        <p className="text-sm font-bold text-foreground">{active.name} wants to be friends</p>
                        <p className="text-xs text-muted-foreground">Accept to see when they&apos;re online and message privately.</p>
                        <div className="flex justify-center gap-2 pt-1">
                          <button
                            type="button"
                            disabled={busy}
                            className={cn(BUTTON, 'bg-primary text-primary-foreground hover:bg-primary/90')}
                            onClick={() => void action('accept', active.handle)}
                          >
                            <Check className="h-4 w-4" />
                            Accept
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            className={cn(BUTTON, 'border border-border bg-background hover:bg-accent')}
                            onClick={() => void action('decline', active.handle)}
                          >
                            <X className="h-4 w-4" />
                            Decline
                          </button>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          className="cursor-pointer pt-1 text-[11px] text-muted-foreground underline underline-offset-4 hover:text-destructive"
                          onClick={() => void action('block', active.handle)}
                        >
                          Block this player
                        </button>
                      </div>
                    </div>
                  ) : active.status === 'outgoing' ? (
                    <div className="grid flex-1 place-items-center p-6 text-center">
                      <div className="max-w-xs space-y-2.5 rounded-2xl border border-border/65 bg-card p-6 shadow-2xs">
                        <p className="text-sm font-bold text-foreground">Request sent to @{active.handle}</p>
                        <p className="text-xs text-muted-foreground">You can start messaging as soon as they accept.</p>
                        <button
                          type="button"
                          disabled={busy}
                          className={cn(BUTTON, 'mt-2 border border-border bg-background hover:bg-accent')}
                          onClick={() => void action('decline', active.handle)}
                        >
                          Cancel request
                        </button>
                      </div>
                    </div>
                  ) : active.status === 'blocked' ? (
                    <div className="grid flex-1 place-items-center p-6 text-center">
                      <div className="max-w-xs space-y-2.5 rounded-2xl border border-border/65 bg-card p-6 shadow-2xs">
                        <Ban className="mx-auto h-8 w-8 text-muted-foreground" />
                        <p className="text-sm font-bold text-foreground">This player is blocked</p>
                        <button
                          type="button"
                          disabled={busy}
                          className={cn(BUTTON, 'mt-2 border border-border bg-background hover:bg-accent')}
                          onClick={() => void action('unblock', active.handle)}
                        >
                          Unblock
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Message Feed */}
                      <div
                        ref={historyRef}
                        role="log"
                        aria-label="Private conversation"
                        className="max-h-[300px] flex-1 space-y-2.5 overflow-y-auto p-4 sm:max-h-none"
                      >
                        {messages.length === 0 ? (
                          <div className="grid h-full min-h-40 place-items-center text-center">
                            <p className="rounded-full border border-border/60 bg-card px-4 py-1.5 text-xs text-muted-foreground">
                              A fresh conversation — say hello!
                            </p>
                          </div>
                        ) : (
                          messages.map((m) => {
                            const mine = m.from === self
                            return (
                              <div key={m.id} className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
                                <div
                                  className={cn(
                                    'max-w-[82%] rounded-2xl px-3.5 py-2.5 shadow-2xs',
                                    mine
                                      ? 'rounded-br-md bg-primary text-primary-foreground'
                                      : 'rounded-bl-md border border-border/65 bg-card text-foreground',
                                  )}
                                >
                                  <p className="whitespace-pre-wrap break-words text-xs leading-relaxed">{m.text}</p>
                                  <time
                                    className={cn(
                                      'mt-1 block text-right font-mono text-[9.5px]',
                                      mine ? 'text-primary-foreground/75' : 'text-muted-foreground',
                                    )}
                                  >
                                    {new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                  </time>
                                </div>
                              </div>
                            )
                          })
                        )}
                      </div>

                      {/* Composer */}
                      <form onSubmit={send} className="shrink-0 border-t border-border/60 bg-card p-3.5">
                        <div className="flex items-end gap-2">
                          <textarea
                            aria-label="Private message"
                            rows={2}
                            maxLength={1000}
                            value={draft}
                            onChange={(e) => setDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                                e.preventDefault()
                                e.currentTarget.form?.requestSubmit()
                              }
                            }}
                            placeholder={`Message @${active.handle}…`}
                            className="min-h-14 min-w-0 flex-1 resize-none rounded-xl border border-border/75 bg-background px-3 py-2 text-xs text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                          />
                          <button
                            type="submit"
                            aria-label="Send private message"
                            disabled={busy || !draft.trim()}
                            className={cn(
                              BUTTON,
                              'h-10 w-10 shrink-0 rounded-xl bg-primary px-0 text-primary-foreground shadow-sm hover:bg-primary/90',
                            )}
                          >
                            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                          </button>
                        </div>
                        <div className="mt-2 flex items-center justify-between text-[10px] text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <Lock className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                            Encrypted · synced across devices · last 50 messages
                          </span>
                          <span className="font-mono">Enter to send</span>
                        </div>
                      </form>
                    </>
                  )}
                </>
              )}
            </section>
          </div>
        )}

        {note && (
          <p role="status" className="shrink-0 border-t border-border/60 bg-muted/30 px-5 py-2.5 text-xs text-muted-foreground">
            {note}
          </p>
        )}
      </DialogContent>
    </Dialog>
  )
}
