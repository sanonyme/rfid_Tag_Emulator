import type { ReactNode } from 'react'
import { ArrowLeftRight, Check, Hourglass, Lock, PartyPopper } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { ITEM_BY_ID, RARITY_INFO, type ItemDef } from '@/lib/workshop-items'
import { bagStacks, type WorkshopProfile } from '@/lib/workshop-profile'
import { WORKSHOP_TRADE_MAX_ITEMS } from '@/lib/workshop-protocol'
import { sameItems, type TradeCloseReason, type TradeSession } from '@/lib/workshop-trade'
import { RARITY_TEXT } from './workshop-theme'
import { EmptySlot, GAME_DIALOG, ItemIcon, ItemSlot, PixelButton, RarityTag } from './workshop-ui'

type Props = {
  open: boolean
  session: TradeSession | null
  profile: WorkshopProfile
  onOffer: (uids: string[]) => void
  onLockIn: () => void
  onClose: () => void
}

const CLOSED_TEXT: Record<TradeCloseReason, (partner: string) => string> = {
  declined: (p) => `${p} declined the trade.`,
  cancelled: (p) => `The trade with ${p} was cancelled.`,
  timeout: () => 'The trade timed out.',
  left: (p) => `${p} left the workshop floor.`,
  busy: (p) => `${p} is busy with another trade.`,
  invalid: () => "That trade included an item this version of Zeus doesn't know.",
}

function defs(ids: readonly string[]): ItemDef[] {
  return ids.flatMap((id) => {
    const def = ITEM_BY_ID.get(id)
    return def ? [def] : []
  })
}

export function WorkshopTrade({ open, session, profile, onOffer, onLockIn, onClose }: Props) {
  return (
    <Dialog open={open && session !== null} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className={cn(GAME_DIALOG, 'w-[calc(100vw-24px)] max-w-[700px] overflow-y-auto')}>
        {session && (
          <TradeBody
            session={session}
            profile={profile}
            onOffer={onOffer}
            onLockIn={onLockIn}
            onClose={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function TradeBody({
  session,
  profile,
  onOffer,
  onLockIn,
  onClose,
}: Omit<Props, 'open' | 'session'> & { session: TradeSession }) {
  const partner = session.partnerName

  if (session.phase === 'done') {
    const got = defs(session.theirs)
    const gave = defs(session.mineItems)
    return (
      <div className="relative overflow-hidden px-6 pb-6 pt-7 text-center">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_70%_at_50%_0%,rgba(245,158,11,0.16),transparent)]"
        />
        <div className="relative mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-500/35 bg-amber-500/15 text-amber-600 dark:text-amber-300">
          <PartyPopper className="h-6 w-6" />
        </div>
        <DialogTitle className="mt-3 text-lg font-bold tracking-tight text-foreground">
          Trade complete!
        </DialogTitle>
        <DialogDescription className="mt-1 text-xs text-muted-foreground">
          You and {partner} swapped items.
        </DialogDescription>
        <div className="mt-5 grid grid-cols-1 gap-3 text-left sm:grid-cols-2">
          <ItemList title="You received" items={got} empty="Nothing (a generous gift!)" />
          <ItemList title="You gave" items={gave} empty="Nothing" />
        </div>
        <PixelButton tone="go" className="mt-6 px-7" onClick={onClose}>
          Nice!
        </PixelButton>
      </div>
    )
  }

  if (session.phase !== 'open') {
    const text =
      session.phase === 'closed' && session.reason
        ? CLOSED_TEXT[session.reason](partner)
        : `Waiting for ${partner}…`
    return (
      <div className="px-6 pb-6 pt-7 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-border/70 bg-muted/40 text-primary">
          <ArrowLeftRight className="h-5 w-5" />
        </div>
        <DialogTitle className="mt-3 text-base font-bold tracking-tight text-foreground">
          Trade with {partner}
        </DialogTitle>
        <DialogDescription className="mt-1 text-xs text-muted-foreground">{text}</DialogDescription>
        <PixelButton className="mt-5 px-6" onClick={onClose}>
          Close
        </PixelButton>
      </div>
    )
  }

  const offered = new Set(session.mine)
  const mineEntries = session.mine.flatMap((uid) => {
    const entry = profile.bag.find((e) => e.uid === uid)
    const def = entry && ITEM_BY_ID.get(entry.item)
    return entry && def ? [{ uid, def }] : []
  })
  const theirs = defs(session.theirs)
  const theyLocked =
    session.theirReady !== null &&
    sameItems(session.theirReady.give, session.theirs) &&
    sameItems(session.theirReady.get, session.mineItems)
  const full = session.mine.length >= WORKSHOP_TRADE_MAX_ITEMS
  const stacks = bagStacks(profile)
    .map((s) => ({ ...s, free: s.entries.filter((e) => !offered.has(e.uid)) }))
    .filter((s) => s.free.length > 0)
  const nothing = session.mine.length === 0 && session.theirs.length === 0

  const add = (uid: string) => {
    if (!session.myReady && !full) onOffer([...session.mine, uid])
  }
  const remove = (uid: string) => {
    if (!session.myReady) onOffer(session.mine.filter((u) => u !== uid))
  }

  return (
    <div className="flex flex-col">
      {/* Unified Studio Header */}
      <div className="border-b border-border/70 bg-gradient-to-r from-primary/[0.08] via-card to-sky-500/[0.06] px-5 py-4 pr-12">
        <div className="flex items-start gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-primary/25 bg-primary/12 text-primary">
            <ArrowLeftRight className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Workshop Exchange
            </div>
            <DialogTitle className="mt-0.5 truncate text-base font-bold tracking-tight text-foreground">
              Trading with {partner}
            </DialogTitle>
            <DialogDescription className="mt-0.5 text-xs text-muted-foreground">
              Offer up to {WORKSHOP_TRADE_MAX_ITEMS} items. Both sides lock in to complete; editing unlocks both trays.
            </DialogDescription>
          </div>
        </div>
      </div>

      {/* Offer Comparison Grid */}
      <div className="grid grid-cols-1 items-stretch gap-3 px-5 pt-4 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <OfferPanel title="You give" count={mineEntries.length} locked={session.myReady}>
          {Array.from({ length: WORKSHOP_TRADE_MAX_ITEMS }, (_, i) => {
            const slot = mineEntries[i]
            return slot ? (
              <ItemSlot
                key={slot.uid}
                item={slot.def}
                size={48}
                title={session.myReady ? slot.def.name : `${slot.def.name} (click to take back)`}
                onClick={session.myReady ? undefined : () => remove(slot.uid)}
              />
            ) : (
              <EmptySlot key={`empty-${i}`} size={48} />
            )
          })}
        </OfferPanel>

        <div className="hidden place-items-center sm:grid">
          <div className="grid h-8 w-8 place-items-center rounded-full border border-border/70 bg-muted/40 text-muted-foreground">
            <ArrowLeftRight className="h-4 w-4" />
          </div>
        </div>

        <OfferPanel title={`${partner} gives`} count={theirs.length} locked={theyLocked}>
          {Array.from({ length: WORKSHOP_TRADE_MAX_ITEMS }, (_, i) => {
            const def = theirs[i]
            return def ? (
              <ItemSlot
                key={`${def.id}-${i}`}
                item={def}
                size={48}
                title={`${def.name} · ${RARITY_INFO[def.rarity].label}`}
              />
            ) : (
              <EmptySlot key={`empty-${i}`} size={48} />
            )
          })}
        </OfferPanel>
      </div>

      {/* Your Bag Picker */}
      <div className="px-5 pb-4 pt-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Your bag ({stacks.reduce((s, st) => s + st.free.length, 0)} available)
          </span>
          <span className="text-[11px] text-muted-foreground">
            {session.myReady
              ? 'Locked in — waiting on partner'
              : full
                ? 'Offer tray is full'
                : 'Click an item to add it to your offer'}
          </span>
        </div>
        <div className="flex max-h-[172px] flex-wrap gap-2 overflow-y-auto rounded-2xl border border-border/70 bg-muted/25 p-3">
          {stacks.length === 0 ? (
            <div className="w-full py-5 text-center text-xs text-muted-foreground">
              Nothing left to offer. You can still accept a gift!
            </div>
          ) : (
            stacks.map((s) => (
              <ItemSlot
                key={s.item.id}
                item={s.item}
                count={s.free.length}
                size={46}
                dim={session.myReady || full}
                onClick={
                  session.myReady || full
                    ? undefined
                    : () => add(s.free[s.free.length - 1]!.uid)
                }
              />
            ))
          )}
        </div>
      </div>

      {/* Footer Actions */}
      <div className="flex items-center justify-between gap-3 border-t border-border/70 bg-muted/25 px-5 py-3.5">
        <PixelButton tone="warn" onClick={onClose}>
          Cancel trade
        </PixelButton>
        <PixelButton
          tone={session.myReady ? 'plain' : 'go'}
          disabled={session.myReady || nothing}
          onClick={onLockIn}
          className="min-w-[160px]"
        >
          {session.myReady ? (
            <>
              <Hourglass className="h-3.5 w-3.5 animate-pulse" />
              Waiting for {partner}…
            </>
          ) : (
            <>
              <Lock className="h-3.5 w-3.5" />
              Lock in offer
            </>
          )}
        </PixelButton>
      </div>
    </div>
  )
}

function OfferPanel({
  title,
  count,
  locked,
  children,
}: {
  title: string
  count: number
  locked: boolean
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        'rounded-2xl border p-3.5 transition-all',
        locked
          ? 'border-emerald-500/50 bg-emerald-500/[0.07] ring-1 ring-emerald-500/15'
          : 'border-border/70 bg-muted/25',
      )}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="truncate text-xs font-semibold text-foreground">
          {title}
          <span className="ml-1.5 font-mono text-[10.5px] font-normal text-muted-foreground">
            ({count}/{WORKSHOP_TRADE_MAX_ITEMS})
          </span>
        </span>
        <span
          className={cn(
            'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
            locked
              ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              : 'border border-border/60 bg-background/70 text-muted-foreground',
          )}
        >
          {locked ? (
            <>
              <Check className="h-2.5 w-2.5" /> Locked
            </>
          ) : (
            'Choosing'
          )}
        </span>
      </div>
      <div className="grid grid-cols-4 justify-items-center gap-1.5">{children}</div>
    </div>
  )
}

function ItemList({ title, items, empty }: { title: string; items: ItemDef[]; empty: string }) {
  return (
    <div className="rounded-2xl border border-border/70 bg-muted/25 p-3.5">
      <div className="mb-2.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        {title}
      </div>
      {items.length === 0 ? (
        <div className="text-xs text-muted-foreground">{empty}</div>
      ) : (
        <ul className="space-y-2">
          {items.map((item, i) => (
            <li key={`${item.id}-${i}`} className="flex items-center gap-2.5">
              <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-border/60 bg-background/90">
                <ItemIcon item={item} size={22} />
              </div>
              <div className="min-w-0 flex-1">
                <span className={cn('block truncate text-xs font-semibold', RARITY_TEXT[item.rarity])}>
                  {item.name}
                </span>
                <RarityTag rarity={item.rarity} className="mt-0.5 text-[9px]" />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
