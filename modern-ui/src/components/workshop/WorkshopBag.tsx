import { useEffect, useId, useState } from 'react'
import {
  Backpack,
  Box,
  Check,
  Coffee,
  Flame,
  Gift,
  Heart,
  Lock,
  Mail,
  Search,
  Shirt,
  Sparkles,
  Tag,
  Trophy,
  User,
  Wind,
  X,
  type LucideIcon,
} from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { type ElfAppearance } from '@/lib/workshop-appearance'
import {
  ITEMS,
  ITEM_BY_ID,
  RARITIES,
  RARITY_INFO,
  isConsumable,
  isWearable,
  rarityIndex,
  type Rarity,
  type WearableKind,
} from '@/lib/workshop-items'
import {
  ACHIEVEMENTS,
  BAG_CAPACITY,
  bagStacks,
  deviceLabel,
  type BagEntry,
  type BagStack,
  type ItemOrigin,
  type WorkshopProfile,
} from '@/lib/workshop-profile'
import { WORKSHOP_LETTER_MAX } from '@/lib/workshop-protocol'
import { ElfPortrait, WorkshopCharacterPanel } from './WorkshopCharacter'
import { RARITY_TEXT } from './workshop-theme'
import { GAME_DIALOG, ItemIcon, ItemSlot, PixelButton, RarityTag } from './workshop-ui'

function stackKey(stack: BagStack): string {
  return stack.entries[0]?.note ? stack.entries[0]!.uid : stack.item.id
}

type Tab = 'bag' | 'character' | 'collection' | 'achievements'
type Category = 'all' | 'clothing' | 'companions' | 'effects' | 'supplies' | 'decor' | 'collectibles' | 'letters'
type Sort = 'recent' | 'rarity' | 'name'

const CATEGORIES: { id: Category; label: string; icon: LucideIcon }[] = [
  { id: 'all', label: 'Everything', icon: Backpack },
  { id: 'clothing', label: 'Clothing', icon: Shirt },
  { id: 'companions', label: 'Companions', icon: Heart },
  { id: 'effects', label: 'Effects & titles', icon: Wind },
  { id: 'supplies', label: 'Supplies', icon: Coffee },
  { id: 'decor', label: 'Decor', icon: Box },
  { id: 'collectibles', label: 'Collectibles', icon: Tag },
  { id: 'letters', label: 'Letters', icon: Mail },
]

const KIND_LABEL = {
  collectible: 'Collectible',
  hat: 'Headwear',
  pet: 'Companion · follows you',
  trail: 'Footstep effect',
  shirt: 'Clothing · top',
  wings: 'Wings · double jump',
  mount: 'Mount · ride',
  title: 'Wearable title',
  consumable: 'Supply · use once',
} as const

function categoryFor(stack: BagStack): Exclude<Category, 'all'> {
  if (stack.entries[0]?.note || stack.item.id === 'handwritten-letter') return 'letters'
  if (stack.item.placeable) return 'decor'
  switch (stack.item.kind) {
    case 'hat':
    case 'shirt':
    case 'wings':
      return 'clothing'
    case 'pet':
    case 'mount':
      return 'companions'
    case 'trail':
    case 'title':
      return 'effects'
    case 'consumable':
      return 'supplies'
    default:
      return 'collectibles'
  }
}

const ORIGIN_TEXT: Record<ItemOrigin, string> = {
  present: 'from a present',
  daily: 'from a daily gift',
  milestone: 'from a tree milestone',
  jingle: 'from a jingle gift',
  trade: 'by trade',
  floor: 'picked up on the floor',
  admin: 'granted by an administrator',
  mission: 'from an RFID mission',
  letter: 'written by you',
}

function originText(entry: BagEntry): string {
  const base = ORIGIN_TEXT[entry.from]
  return entry.by && (entry.from === 'trade' || entry.from === 'floor') ? `${base} with ${entry.by}` : base
}

function formatDate(ms: number): string {
  if (!ms) return 'a while ago'
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

const newestAt = (stack: BagStack) => Math.max(0, ...stack.entries.map((entry) => entry.at))
const isEquipped = (stack: BagStack, profile: WorkshopProfile) =>
  isWearable(stack.item) && profile.equipped[stack.item.kind] === stack.item.id

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Mutable profile owned by the game; the parent re-renders this whenever it changes. */
  profile: WorkshopProfile
  locked: ReadonlySet<string>
  initialTab?: Tab
  onAppearance: (appearance: ElfAppearance) => void
  onEquip: (slot: WearableKind, itemId: string | null) => void
  onConsume: (uid: string) => void
  onDrop: (uid: string) => void
  onTitle: (achievementId: string | null) => void
  onWriteLetter: (handle: string, text: string) => Promise<boolean> | boolean
}

export function WorkshopBag({
  open,
  onOpenChange,
  profile,
  locked,
  initialTab = 'bag',
  onAppearance,
  onEquip,
  onConsume,
  onDrop,
  onTitle,
  onWriteLetter,
}: Props) {
  const [tab, setTab] = useState<Tab>(initialTab)
  const [category, setCategory] = useState<Category>('all')
  const [query, setQuery] = useState('')
  const [rarity, setRarity] = useState<Rarity | 'all'>('all')
  const [sort, setSort] = useState<Sort>('recent')
  const [equippedOnly, setEquippedOnly] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [guideItemId, setGuideItemId] = useState<string | null>(null)
  const [compose, setCompose] = useState(false)
  const [draft, setDraft] = useState('')
  const [mailTo, setMailTo] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const id = useId()

  const stacks = bagStacks(profile)
  const discovered = new Set(profile.discovered)
  const unlocked = new Set(profile.achievements)
  const counts = Object.fromEntries(CATEGORIES.map((c) => [c.id, 0])) as Record<Category, number>
  for (const stack of stacks) {
    counts.all += stack.entries.length
    counts[categoryFor(stack)] += stack.entries.length
  }

  const search = query.trim().toLocaleLowerCase()
  const visible = stacks
    .filter((stack) => {
      const { item, entries } = stack
      return (
        (category === 'all' || categoryFor(stack) === category) &&
        (rarity === 'all' || item.rarity === rarity) &&
        (!equippedOnly || isEquipped(stack, profile)) &&
        (!search ||
          `${item.name} ${item.description} ${KIND_LABEL[item.kind]} ${entries[0]?.note ?? ''}`
            .toLocaleLowerCase()
            .includes(search))
      )
    })
    .sort((a, b) => {
      if (sort === 'recent') return newestAt(b) - newestAt(a) || a.item.name.localeCompare(b.item.name)
      if (sort === 'rarity') return rarityIndex(b.item.rarity) - rarityIndex(a.item.rarity) || a.item.name.localeCompare(b.item.name)
      return a.item.name.localeCompare(b.item.name)
    })

  const current = visible.find((stack) => stackKey(stack) === selected) ?? visible[0] ?? null
  const filtered = !!search || rarity !== 'all' || equippedOnly
  const resetFilters = () => {
    setQuery('')
    setRarity('all')
    setEquippedOnly(false)
    setCategory('all')
  }

  useEffect(() => {
    if (open) setTab(initialTab)
  }, [open, initialTab])

  const tabs: { id: Tab; label: string; icon: LucideIcon; badge?: string }[] = [
    { id: 'bag', label: 'Bag', icon: Backpack, badge: `${profile.bag.length}` },
    { id: 'character', label: 'My elf', icon: User },
    { id: 'collection', label: 'Collection', icon: Sparkles, badge: `${discovered.size}/${ITEMS.length}` },
    { id: 'achievements', label: 'Achievements', icon: Trophy, badge: `${unlocked.size}/${ACHIEVEMENTS.length}` },
  ]

  async function sendLetter() {
    if (sending || !draft.trim() || !mailTo.trim()) return
    setSending(true)
    setSendError('')
    try {
      const ok = await onWriteLetter(mailTo, draft)
      if (ok) {
        setCompose(false)
        setDraft('')
        setMailTo('')
      } else {
        setSendError('Your letter could not be delivered. Check the handle and try again.')
      }
    } catch {
      setSendError('Delivery failed. Your draft is still here; try again when connected.')
    } finally {
      setSending(false)
    }
  }

  const discoveryPct = Math.round((discovered.size / Math.max(1, ITEMS.length)) * 100)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn(GAME_DIALOG, 'flex w-[calc(100vw-24px)] max-w-[1040px] flex-col')}>
        {/* ── Modern Studio Header & Segmented Navigation ── */}
        <header className="shrink-0 border-b border-border/60 bg-gradient-to-r from-primary/[0.07] via-card to-card px-5 pb-3.5 pt-4 pr-12">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/12 text-primary ring-1 ring-primary/20">
                <Backpack className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-base font-bold tracking-tight text-foreground">
                  Workshop Bag &amp; Wardrobe
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Manage your gear, customize your elf, track discoveries, and send letters.
                </DialogDescription>
              </div>
            </div>

            <div className="hidden flex-wrap items-center gap-1.5 sm:flex">
              {profile.daily.streak > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                  <Flame className="h-3.5 w-3.5" />
                  {profile.daily.streak}-day streak
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border/65 bg-muted/40 px-2.5 py-1 font-mono text-[10.5px] font-medium text-muted-foreground">
                <span>ID {deviceLabel(profile)}</span>
                <span className="opacity-40">·</span>
                <span className="text-foreground tabular-nums">
                  {profile.bag.length}/{BAG_CAPACITY}
                </span>
              </span>
            </div>
          </div>

          <div
            className="mt-3.5 inline-flex max-w-full gap-1 overflow-x-auto rounded-xl border border-border/60 bg-muted/45 p-1"
            role="tablist"
            aria-label="Bag and wardrobe sections"
            onKeyDown={(event) => {
              if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return
              event.preventDefault()
              const index = tabs.findIndex((t) => t.id === tab)
              const next =
                event.key === 'Home'
                  ? 0
                  : event.key === 'End'
                    ? tabs.length - 1
                    : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length
              setTab(tabs[next].id)
              event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus()
            }}
          >
            {tabs.map((t) => {
              const active = tab === t.id
              return (
                <button
                  key={t.id}
                  id={`${id}-${t.id}-tab`}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-controls={`${id}-${t.id}-panel`}
                  tabIndex={active ? 0 : -1}
                  onClick={() => setTab(t.id)}
                  className={cn(
                    'inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold outline-none transition-all focus-visible:ring-2 focus-visible:ring-primary/40',
                    active
                      ? 'bg-background text-foreground shadow-sm ring-1 ring-border/60'
                      : 'text-muted-foreground hover:bg-background/50 hover:text-foreground',
                  )}
                >
                  <t.icon className={cn('h-3.5 w-3.5', active && 'text-primary')} />
                  <span>{t.label}</span>
                  {t.badge && (
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-px font-mono text-[10px] font-semibold tabular-nums',
                        active ? 'bg-primary/12 text-primary' : 'bg-background/70 text-muted-foreground',
                      )}
                    >
                      {t.badge}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </header>

        {/* ── TAB 1: INVENTORY / BAG ── */}
        {tab === 'bag' && (
          <div
            id={`${id}-bag-panel`}
            role="tabpanel"
            aria-labelledby={`${id}-bag-tab`}
            className="grid min-h-[480px] md:h-[min(600px,calc(88dvh-152px))] md:min-h-0 md:grid-cols-[196px_minmax(0,1fr)_284px] md:overflow-hidden"
          >
            {/* Left Sidebar: Mini Wardrobe Card + Category Nav */}
            <aside className="flex min-w-0 flex-col border-b border-border/60 bg-muted/20 md:overflow-y-auto md:border-b-0 md:border-r">
              <div className="hidden border-b border-border/60 p-3 md:block">
                <div className="rounded-xl border border-border/60 bg-card p-2.5 shadow-2xs">
                  <div className="relative mb-2 grid place-items-center overflow-hidden rounded-lg bg-gradient-to-b from-sky-100/90 via-sky-50/70 to-slate-100/80 py-1.5 dark:from-[#162936] dark:via-[#1d3442] dark:to-[#13222b]">
                    <ElfPortrait appearance={profile.appearance} equipped={profile.equipped} size={96} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('character')}
                    className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-primary/10 px-2.5 py-1.5 text-[11px] font-semibold text-primary outline-none transition-colors hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-primary/40"
                  >
                    <Shirt className="h-3.5 w-3.5" />
                    Customize your elf
                  </button>
                  <div className="mt-2 space-y-1 border-t border-border/50 pt-2 text-[10px] leading-4 text-muted-foreground">
                    <div className="flex justify-between gap-1.5">
                      <span>Hat</span>
                      <span className="truncate font-medium text-foreground">
                        {ITEM_BY_ID.get(profile.equipped.hat ?? '')?.name ??
                          (profile.appearance.starterHat ? 'Starter cap' : 'None')}
                      </span>
                    </div>
                    <div className="flex justify-between gap-1.5">
                      <span>Top</span>
                      <span className="truncate font-medium text-foreground">
                        {ITEM_BY_ID.get(profile.equipped.shirt ?? '')?.name ?? 'Starter coat'}
                      </span>
                    </div>
                    {profile.equipped.wings && (
                      <div className="flex justify-between gap-1.5">
                        <span>Wings</span>
                        <span className="truncate font-medium text-foreground">
                          {ITEM_BY_ID.get(profile.equipped.wings)?.name}
                        </span>
                      </div>
                    )}
                    {profile.equipped.mount && (
                      <div className="flex justify-between gap-1.5">
                        <span>Mount</span>
                        <span className="truncate font-medium text-foreground">
                          {ITEM_BY_ID.get(profile.equipped.mount)?.name}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div
                className="flex gap-1 overflow-x-auto p-2 md:flex-1 md:flex-col md:overflow-x-visible md:p-2.5"
                aria-label="Inventory categories"
              >
                {CATEGORIES.map((c) => {
                  const active = category === c.id
                  return (
                    <button
                      key={c.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setCategory(c.id)}
                      className={cn(
                        'flex shrink-0 cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary/40',
                        active
                          ? 'bg-primary text-primary-foreground shadow-2xs'
                          : 'text-muted-foreground hover:bg-accent/70 hover:text-foreground',
                      )}
                    >
                      <c.icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="flex-1 truncate">{c.label}</span>
                      <span
                        className={cn(
                          'min-w-5 rounded-full px-1.5 text-center font-mono text-[10px] tabular-nums',
                          active ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-muted text-muted-foreground',
                        )}
                      >
                        {counts[c.id]}
                      </span>
                    </button>
                  )
                })}
              </div>

              <div className="hidden border-t border-border/60 p-3 md:block">
                <div className="mb-1.5 flex justify-between text-[10.5px] font-medium text-muted-foreground">
                  <span>Bag space</span>
                  <span className="font-mono tabular-nums text-foreground">
                    {profile.bag.length}/{BAG_CAPACITY}
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label="Bag capacity"
                  aria-valuenow={profile.bag.length}
                  aria-valuemin={0}
                  aria-valuemax={BAG_CAPACITY}
                  className="h-1.5 overflow-hidden rounded-full bg-muted"
                >
                  <div
                    className={cn(
                      'h-full rounded-full transition-[width] duration-300',
                      profile.bag.length >= BAG_CAPACITY ? 'bg-amber-500' : 'bg-primary',
                    )}
                    style={{ width: `${Math.min(100, (profile.bag.length / BAG_CAPACITY) * 100)}%` }}
                  />
                </div>
              </div>
            </aside>

            {/* Center: Search, Filters & Spacious Rarity-Accented Item Grid */}
            <div className="flex min-w-0 flex-col bg-background/40 p-4 md:min-h-0">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-foreground">
                    {CATEGORIES.find((c) => c.id === category)!.label}
                  </h2>
                  <p aria-live="polite" className="text-[11px] text-muted-foreground">
                    {visible.length} {visible.length === 1 ? 'find' : 'finds'} ·{' '}
                    {visible.reduce((sum, s) => sum + s.entries.length, 0)} items
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCompose((value) => !value)
                    setSendError('')
                  }}
                  className={cn(
                    'inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary/40',
                    compose
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-primary/30 bg-primary/10 text-primary hover:bg-primary/15',
                  )}
                >
                  <Mail className="h-3.5 w-3.5" />
                  Write a letter
                </button>
              </div>

              {/* Search + Filter Strip */}
              <div className="mb-3 space-y-2">
                <div className="relative">
                  <Search
                    aria-hidden
                    className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                  />
                  <input
                    aria-label="Search bag"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search clothing, companions, tags, letters…"
                    className="h-9 w-full rounded-xl border border-border/75 bg-background pl-9 pr-8 text-xs text-foreground outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/15"
                  />
                  {query && (
                    <button
                      type="button"
                      aria-label="Clear bag search"
                      onClick={() => setQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    aria-label="Filter by rarity"
                    value={rarity}
                    onChange={(event) => setRarity(event.target.value as Rarity | 'all')}
                    className="h-7 rounded-lg border border-border/70 bg-background px-2 text-[11px] font-medium text-foreground outline-none focus:border-primary"
                  >
                    <option value="all">All rarities</option>
                    {RARITIES.map((r) => (
                      <option key={r} value={r}>
                        {RARITY_INFO[r].label}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Sort bag"
                    value={sort}
                    onChange={(event) => setSort(event.target.value as Sort)}
                    className="h-7 rounded-lg border border-border/70 bg-background px-2 text-[11px] font-medium text-foreground outline-none focus:border-primary"
                  >
                    <option value="recent">Recent first</option>
                    <option value="rarity">Rarity first</option>
                    <option value="name">Name A–Z</option>
                  </select>
                  <button
                    type="button"
                    aria-pressed={equippedOnly}
                    onClick={() => setEquippedOnly((value) => !value)}
                    className={cn(
                      'inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary/40',
                      equippedOnly
                        ? 'border-primary bg-primary/12 text-primary'
                        : 'border-border/70 bg-background text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <Check className="h-3 w-3" />
                    Equipped
                  </button>
                  {(filtered || category !== 'all') && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="ml-auto cursor-pointer text-[11px] font-medium text-primary hover:underline"
                    >
                      Clear filters
                    </button>
                  )}
                </div>
              </div>

              {/* Inline Letter Composer */}
              {compose && (
                <div className="mb-3 space-y-2.5 rounded-xl border border-primary/25 bg-card p-3.5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                      <Mail className="h-3.5 w-3.5 text-primary" />
                      Write a Workshop letter
                    </h3>
                    <button
                      type="button"
                      aria-label="Close letter composer"
                      onClick={() => {
                        setCompose(false)
                        setSendError('')
                      }}
                      className="cursor-pointer rounded p-0.5 text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-medium text-muted-foreground" htmlFor={`${id}-letter-to`}>
                      Deliver to
                    </label>
                    <input
                      id={`${id}-letter-to`}
                      aria-label="Recipient handle"
                      value={mailTo}
                      maxLength={41}
                      disabled={sending}
                      placeholder="@their_handle"
                      onChange={(event) => setMailTo(event.target.value)}
                      className="h-8 w-full rounded-lg border border-border bg-background px-2.5 font-mono text-xs text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:opacity-60"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      className="block text-[11px] font-medium text-muted-foreground"
                      htmlFor={`${id}-letter-compose`}
                    >
                      Your letter
                    </label>
                    <textarea
                      id={`${id}-letter-compose`}
                      aria-label="Letter text"
                      rows={3}
                      maxLength={WORKSHOP_LETTER_MAX}
                      value={draft}
                      disabled={sending}
                      onChange={(event) => setDraft(event.target.value)}
                      placeholder="Delivered directly to their Home mailbox…"
                      className="w-full resize-y rounded-lg border border-border bg-background px-2.5 py-2 text-xs text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:opacity-60"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
                      {draft.length}/{WORKSHOP_LETTER_MAX}
                    </span>
                    <div className="flex gap-2">
                      <PixelButton
                        disabled={sending}
                        onClick={() => {
                          setCompose(false)
                          setDraft('')
                          setMailTo('')
                          setSendError('')
                        }}
                      >
                        Cancel
                      </PixelButton>
                      <PixelButton
                        tone="go"
                        disabled={sending || !draft.trim() || !mailTo.trim()}
                        onClick={() => {
                          void sendLetter()
                        }}
                      >
                        {sending ? 'Sending…' : 'Send to mailbox'}
                      </PixelButton>
                    </div>
                  </div>
                  {sendError && (
                    <p
                      role="alert"
                      className="rounded-lg border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 text-[11px] font-medium text-destructive"
                    >
                      {sendError}
                    </p>
                  )}
                </div>
              )}

              {/* Scrollable Grid */}
              <div className="max-h-[380px] overflow-y-auto pb-1 pr-1 md:min-h-0 md:max-h-none md:flex-1">
                {visible.length > 0 ? (
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(108px,1fr))] gap-2.5" aria-label="Bag items">
                    {visible.map((stack) => {
                      const { item, entries } = stack
                      const key = stackKey(stack)
                      const color = RARITY_INFO[item.rarity].color
                      const wearing = isEquipped(stack, profile)
                      const reserved = entries.every((entry) => locked.has(entry.uid))
                      const note = entries[0]?.note
                      const active = current !== null && stackKey(current) === key
                      return (
                        <button
                          key={key}
                          type="button"
                          aria-label={`${note ? `Letter: ${note.slice(0, 60)}` : item.name}, ${RARITY_INFO[item.rarity].label}, ${entries.length} owned${wearing ? ', equipped' : ''}${reserved ? ', reserved in trade' : ''}`}
                          aria-pressed={active}
                          onClick={() => setSelected(key)}
                          title={note ?? item.description}
                          className={cn(
                            'group relative flex min-w-0 cursor-pointer flex-col items-center overflow-hidden rounded-xl border bg-card p-2.5 text-left outline-none transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-2 focus-visible:ring-primary/50',
                            active
                              ? 'border-primary bg-primary/[0.04] ring-2 ring-primary/25 shadow-sm'
                              : 'border-border/65 hover:border-border',
                          )}
                        >
                          <span
                            aria-hidden
                            className="absolute inset-x-0 top-0 h-0.5"
                            style={{ background: color }}
                          />
                          <div
                            className="mb-2 grid h-14 w-full place-items-center rounded-lg"
                            style={{ background: `radial-gradient(ellipse at 50% 45%, ${color}24, transparent 74%)` }}
                          >
                            <ItemIcon
                              item={item}
                              size={46}
                              className="drop-shadow-[0_3px_0_rgba(0,0,0,0.16)] transition-transform duration-150 group-hover:-translate-y-0.5"
                            />
                          </div>
                          {wearing && (
                            <span
                              aria-hidden
                              className="absolute left-2 top-2 grid h-4 w-4 place-items-center rounded-full bg-primary text-primary-foreground shadow-2xs"
                            >
                              <Check className="h-2.5 w-2.5" />
                            </span>
                          )}
                          {reserved && (
                            <span
                              aria-hidden
                              className="absolute right-2 top-2 rounded-full bg-sky-500/15 p-0.5 text-sky-600 dark:text-sky-300"
                            >
                              <Lock className="h-2.5 w-2.5" />
                            </span>
                          )}
                          <span className="line-clamp-2 min-h-8 w-full text-[11px] font-semibold leading-4 text-foreground">
                            {note ? 'Handwritten letter' : item.name}
                          </span>
                          <span className="mt-1 flex w-full items-center justify-between gap-1 text-[10px]">
                            <span className={cn('truncate font-semibold', RARITY_TEXT[item.rarity])}>
                              {RARITY_INFO[item.rarity].label}
                            </span>
                            <span className="rounded bg-muted px-1 font-mono text-[9.5px] font-semibold tabular-nums text-muted-foreground">
                              ×{entries.length}
                            </span>
                          </span>
                        </button>
                      )
                    })}
                  </div>
                ) : (
                  <div className="grid min-h-56 place-items-center rounded-2xl border border-dashed border-border/70 bg-card/50 px-6 py-10 text-center">
                    <div className="max-w-xs space-y-2">
                      <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-muted/60 text-muted-foreground">
                        <Backpack className="h-6 w-6" />
                      </div>
                      <h3 className="text-sm font-bold text-foreground">
                        {stacks.length === 0 ? 'Your next find is out there' : 'No finds in this pocket'}
                      </h3>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {stacks.length === 0
                          ? 'Send RFID tags to drop presents, then walk over them to collect clothes, companions, and treasures.'
                          : 'Try another category, rarity, or search term to find what you own.'}
                      </p>
                      <div className="pt-2">
                        {stacks.length === 0 ? (
                          <PixelButton tone="go" onClick={() => setTab('character')}>
                            Customize your elf
                          </PixelButton>
                        ) : (
                          <PixelButton onClick={resetFilters}>Show everything</PixelButton>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right Inspector Drawer */}
            <aside
              aria-label="Selected item"
              className="min-w-0 border-t border-border/60 bg-card p-4 md:overflow-y-auto md:border-l md:border-t-0"
            >
              {current ? (
                <ItemDetails
                  key={stackKey(current)}
                  stack={current}
                  profile={profile}
                  locked={locked}
                  onEquip={onEquip}
                  onConsume={onConsume}
                  onDrop={onDrop}
                />
              ) : (
                <div className="grid h-full min-h-40 place-items-center text-center">
                  <div className="space-y-1.5">
                    <Sparkles className="mx-auto h-6 w-6 text-muted-foreground/50" />
                    <p className="text-xs font-medium text-foreground">Select a find to inspect</p>
                    <p className="text-[11px] text-muted-foreground">
                      Preview wearables on your elf, read letters, or share items.
                    </p>
                  </div>
                </div>
              )}
            </aside>
          </div>
        )}

        {/* ── TAB 2: MY ELF CUSTOMIZATION STUDIO ── */}
        {tab === 'character' && (
          <div
            id={`${id}-character-panel`}
            role="tabpanel"
            aria-labelledby={`${id}-character-tab`}
            className="min-h-0 flex-1 overflow-y-auto md:h-[min(600px,calc(88dvh-152px))]"
          >
            <WorkshopCharacterPanel
              profile={profile}
              onAppearance={onAppearance}
              onEquip={onEquip}
              locked={locked}
            />
          </div>
        )}

        {/* ── TAB 3: COLLECTION FIELD GUIDE ── */}
        {tab === 'collection' &&
          (() => {
            const inspected =
              guideItemId && discovered.has(guideItemId) ? ITEM_BY_ID.get(guideItemId) ?? null : null
            return (
              <div
                id={`${id}-collection-panel`}
                role="tabpanel"
                aria-labelledby={`${id}-collection-tab`}
                className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-background/40 p-5 md:h-[min(600px,calc(88dvh-152px))]"
              >
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border/65 bg-card p-4 shadow-2xs">
                  <div>
                    <h2 className="text-sm font-bold text-foreground">Workshop Field Guide</h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Every discovery is permanently recorded here. Click any discovered item to inspect it.
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-32 space-y-1">
                      <div className="flex justify-between font-mono text-[10.5px] font-semibold">
                        <span className="text-muted-foreground">Discovered</span>
                        <span className="text-foreground">
                          {discovered.size}/{ITEMS.length}
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary transition-[width] duration-500"
                          style={{ width: `${discoveryPct}%` }}
                        />
                      </div>
                    </div>
                    <span className="rounded-xl border border-primary/25 bg-primary/10 px-2.5 py-1 font-mono text-xs font-bold text-primary">
                      {discoveryPct}%
                    </span>
                  </div>
                </div>

                {inspected && (
                  <div className="flex items-center gap-4 rounded-2xl border border-primary/35 bg-card p-3.5 shadow-sm">
                    <div
                      className="grid h-16 w-16 shrink-0 place-items-center rounded-xl border border-border/60 bg-background"
                      style={{
                        background: `radial-gradient(circle at 50% 40%, ${RARITY_INFO[inspected.rarity].color}26, transparent 74%)`,
                      }}
                    >
                      <ItemIcon item={inspected} size={46} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-foreground">{inspected.name}</span>
                        <RarityTag rarity={inspected.rarity} />
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                          {KIND_LABEL[inspected.kind]}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{inspected.description}</p>
                    </div>
                    <button
                      type="button"
                      aria-label="Close field guide inspection"
                      onClick={() => setGuideItemId(null)}
                      className="cursor-pointer rounded-lg p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}

                {[...RARITIES].reverse().map((tier) => {
                  const items = ITEMS.filter((item) => item.rarity === tier)
                  const found = items.filter((item) => discovered.has(item.id)).length
                  const { color, label } = RARITY_INFO[tier]
                  return (
                    <section key={tier} className="rounded-2xl border border-border/65 bg-card p-4 shadow-2xs">
                      <div className="mb-3 flex items-center gap-3">
                        <span className={cn('w-20 text-xs font-bold uppercase tracking-wider', RARITY_TEXT[tier])}>
                          {label}
                        </span>
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full transition-[width] duration-500"
                            style={{ width: `${items.length ? (found / items.length) * 100 : 0}%`, background: color }}
                          />
                        </div>
                        <span className="w-12 text-right font-mono text-xs font-semibold tabular-nums text-muted-foreground">
                          {found}/{items.length}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {items.map((item) => {
                          const known = discovered.has(item.id)
                          return (
                            <ItemSlot
                              key={item.id}
                              item={item}
                              size={50}
                              silhouette={!known}
                              selected={guideItemId === item.id}
                              onClick={
                                known ? () => setGuideItemId((cur) => (cur === item.id ? null : item.id)) : undefined
                              }
                              title={known ? `${item.name}: ${item.description}` : 'Not discovered yet'}
                            />
                          )
                        })}
                      </div>
                    </section>
                  )
                })}
              </div>
            )
          })()}

        {/* ── TAB 4: ACHIEVEMENTS & TITLES ── */}
        {tab === 'achievements' && (
          <div
            id={`${id}-achievements-panel`}
            role="tabpanel"
            aria-labelledby={`${id}-achievements-tab`}
            className="min-h-0 flex-1 space-y-5 overflow-y-auto bg-background/40 p-5 md:h-[min(600px,calc(88dvh-152px))]"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/65 bg-card p-4 shadow-2xs">
              <div>
                <h2 className="text-sm font-bold text-foreground">Achievements &amp; Titles</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Earn titles through RFID work and Workshop life. Your active title appears on your floor nameplate.
                </p>
              </div>
              <PixelButton onClick={() => onTitle(null)} disabled={profile.title === null}>
                No title
              </PixelButton>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {ACHIEVEMENTS.map((achievement) => {
                const done = unlocked.has(achievement.id)
                const [have, need] = achievement.progress(profile)
                const isTitle = profile.title === achievement.id
                return (
                  <div
                    key={achievement.id}
                    className={cn(
                      'flex gap-3 rounded-2xl border p-4 transition-all',
                      isTitle
                        ? 'border-primary/60 bg-primary/[0.06] ring-1 ring-primary/20 shadow-sm'
                        : done
                          ? 'border-border/75 bg-card shadow-2xs'
                          : 'border-border/55 bg-card/65',
                    )}
                  >
                    <div
                      className={cn(
                        'grid h-10 w-10 shrink-0 place-items-center rounded-xl',
                        isTitle
                          ? 'bg-primary text-primary-foreground'
                          : done
                            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                            : 'bg-muted text-muted-foreground',
                      )}
                    >
                      <Trophy className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className={cn('text-xs font-bold', done ? 'text-foreground' : 'text-muted-foreground')}>
                          {achievement.name}
                        </span>
                        {done && (
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                            Unlocked
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                        {achievement.description}
                      </p>
                      {done ? (
                        <button
                          type="button"
                          onClick={() => onTitle(isTitle ? null : achievement.id)}
                          className={cn(
                            'mt-2.5 inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary/40',
                            isTitle
                              ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                              : 'bg-primary/10 text-primary hover:bg-primary/15',
                          )}
                        >
                          {isTitle && <Check className="h-3 w-3" />}
                          {isTitle ? `Wearing title "${achievement.title}"` : `Use title "${achievement.title}"`}
                        </button>
                      ) : (
                        <div className="mt-2.5 flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full rounded-full bg-primary/70 transition-[width] duration-300"
                              style={{ width: `${Math.min(100, (have / need) * 100)}%` }}
                            />
                          </div>
                          <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
                            {Math.min(have, need)}/{need}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-border/65 bg-card p-4 sm:grid-cols-4">
              {[
                ['Presents opened', profile.stats.opened],
                ['Tag sends', profile.stats.sends],
                ['RFID tags sent', profile.stats.tags],
                ['Fixed runs', profile.stats.fixed],
                ['Handheld runs', profile.stats.handheld],
                ['Trades completed', profile.stats.trades],
                ['Gifts shared', profile.stats.given],
                ['Snowball hits', profile.stats.hits],
              ].map(([label, val]) => (
                <div key={String(label)} className="rounded-xl bg-muted/35 px-3 py-2">
                  <div className="text-[10px] font-medium text-muted-foreground">{label}</div>
                  <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-foreground">
                    {Number(val).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

function ItemDetails({
  stack,
  profile,
  locked,
  onEquip,
  onConsume,
  onDrop,
}: {
  stack: BagStack
  profile: WorkshopProfile
  locked: ReadonlySet<string>
  onEquip: Props['onEquip']
  onConsume: Props['onConsume']
  onDrop: Props['onDrop']
}) {
  const { item, entries } = stack
  const color = RARITY_INFO[item.rarity].color
  const free = entries.filter((entry) => !locked.has(entry.uid))
  const newest = [...entries].sort((a, b) => b.at - a.at)[0]
  const oldest = [...entries].sort((a, b) => a.at - b.at)[0]
  const wearing = isWearable(item) && profile.equipped[item.kind] === item.id
  const note = newest?.note
  const reserved = entries.length - free.length
  const tryOn =
    item.kind === 'hat' ||
    item.kind === 'shirt' ||
    item.kind === 'wings' ||
    item.kind === 'mount' ||
    item.kind === 'pet'

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
            Inspector
          </span>
          {wearing && (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/12 px-2 py-0.5 text-[10px] font-semibold text-primary">
              <Check className="h-3 w-3" />
              Equipped
            </span>
          )}
        </div>

        {/* Showcase Pedestal */}
        <div
          className="relative mx-auto grid h-36 w-full place-items-center overflow-hidden rounded-2xl border border-border/65 bg-muted/25"
          style={{
            background: `radial-gradient(ellipse at 50% 35%, ${color}24, transparent 74%)`,
            borderColor: `${color}44`,
          }}
        >
          {tryOn ? (
            <ElfPortrait
              appearance={profile.appearance}
              equipped={{ ...profile.equipped, [item.kind]: item.id }}
              size={132}
            />
          ) : (
            <ItemIcon item={item} size={86} className="drop-shadow-[0_4px_0_rgba(0,0,0,0.18)]" />
          )}
        </div>

        {tryOn && (
          <p className="mt-1.5 text-center text-[10px] font-medium text-muted-foreground">
            Try-on preview · {wearing ? 'currently wearing' : 'not equipped yet'}
          </p>
        )}

        <div className="mt-3 text-center">
          <h3 className="text-base font-bold leading-snug text-foreground">
            {note ? 'Handwritten letter' : item.name}
          </h3>
          <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5">
            <RarityTag rarity={item.rarity} />
            <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
              {note ? 'Written note' : item.placeable ? 'Placeable decor' : KIND_LABEL[item.kind]}
            </span>
          </div>
        </div>

        {note ? (
          <p className="mt-3 max-h-36 overflow-y-auto whitespace-pre-wrap rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-3 py-2.5 text-left text-xs leading-relaxed text-foreground">
            {note}
          </p>
        ) : (
          <p className="mt-3 text-center text-xs leading-relaxed text-muted-foreground">{item.description}</p>
        )}

        <div className="mt-4 space-y-1.5 rounded-xl border border-border/55 bg-muted/25 p-3 text-[11px] text-muted-foreground">
          <div className="flex justify-between gap-2">
            <span>Owned</span>
            <span className="font-mono font-semibold text-foreground">×{entries.length}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>First found</span>
            <span className="font-medium text-foreground">{formatDate(oldest?.at ?? 0)}</span>
          </div>
          {newest && (
            <div className="border-t border-border/50 pt-1.5 text-[10.5px]">
              Latest {originText(newest)}
            </div>
          )}
          {reserved > 0 && (
            <div className="flex items-center gap-1.5 pt-1 text-sky-600 dark:text-sky-300">
              <Lock className="h-3 w-3" />
              {reserved} {reserved === 1 ? 'copy' : 'copies'} reserved in trade
            </div>
          )}
        </div>
      </div>

      <div className="mt-3 shrink-0 space-y-2 border-t border-border/60 pt-3">
        {isWearable(item) && (
          <PixelButton
            tone={wearing ? 'plain' : 'go'}
            className="w-full"
            disabled={!wearing && free.length === 0}
            title={!wearing && free.length === 0 ? 'All copies are offered in a trade' : undefined}
            onClick={() => onEquip(item.kind, wearing ? null : item.id)}
          >
            <Shirt className="h-3.5 w-3.5" />
            {wearing
              ? 'Take off'
              : item.kind === 'pet'
                ? 'Bring along'
                : item.kind === 'mount'
                  ? 'Ride'
                  : item.kind === 'title'
                    ? 'Use title'
                    : 'Wear'}
          </PixelButton>
        )}
        {isConsumable(item) && (
          <PixelButton
            tone="go"
            className="w-full"
            disabled={free.length === 0}
            title={free.length === 0 ? 'All copies are offered in a trade' : `${item.consume.verb} one copy.`}
            onClick={() => {
              const entry = free[free.length - 1]
              if (entry) onConsume(entry.uid)
            }}
          >
            <Coffee className="h-3.5 w-3.5" />
            {item.consume.verb} one
          </PixelButton>
        )}
        <PixelButton
          className="w-full"
          disabled={free.length === 0}
          title={
            free.length === 0
              ? 'All copies are offered in a trade'
              : note
                ? 'Drop the letter so someone can pick it up'
                : item.placeable
                  ? 'Plant it on the floor. Click to take it back.'
                  : 'Anyone on the floor can pick it up; walk back over it to reclaim'
          }
          onClick={() => {
            const entry = free[free.length - 1]
            if (entry) onDrop(entry.uid)
          }}
        >
          <Gift className="h-3.5 w-3.5" />
          {note ? 'Gift on the floor' : item.placeable ? 'Place in the world' : 'Drop one on the floor'}
        </PixelButton>
      </div>
    </div>
  )
}
