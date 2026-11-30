/**
 * Guest progress and the active account's offline cache use the same validated profile
 * format. The cloud identity service keeps guest and account caches separate.
 */
import {
  ITEM_BY_ID,
  ITEMS,
  RARITIES,
  rarityIndex,
  wearableOrNull,
  type ItemDef,
  type Rarity,
  type WearableKind,
} from './workshop-items'
import { localDate, randomWorkshopToken } from './workshop-state'
import { sanitizeWorkshopLetter } from './workshop-protocol'
import { BASE_OUTFITS, DEFAULT_APPEARANCE, parseElfAppearance, type ElfAppearance } from './workshop-appearance'

export const PROFILE_KEY = 'workshop-profile-v1'
export const BAG_CAPACITY = 240
export const WEARABLE_SLOTS: readonly WearableKind[] = ['hat', 'pet', 'trail', 'shirt', 'wings', 'mount', 'title']

const UID_RE = /^[a-z0-9]{6,20}$/
const DEVICE_RE = /^[A-Z0-9]{8}$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const ORIGINS = ['present', 'daily', 'milestone', 'jingle', 'trade', 'floor', 'admin', 'mission', 'letter'] as const
const LOOT_ORIGINS: ReadonlySet<ItemOrigin> = new Set(['present', 'daily', 'milestone', 'jingle'])

export type ItemOrigin = (typeof ORIGINS)[number]
export type BagEntry = { uid: string; item: string; at: number; from: ItemOrigin; by?: string; note?: string }
/** An item lying on the floor: out of the bag, but still ours until someone is granted it. */
export type EscrowEntry = { did: string; entry: BagEntry; at: number }

export type WorkshopStats = {
  /** Individual RFID tags successfully transmitted across all emulators. */
  tags: number
  /** Successful send batches from the Fixed reader emulator. */
  fixed: number
  opened: number
  sends: number
  bells: number
  given: number
  received: number
  trades: number
  chats: number
  hits: number
  /** Tag-send batches that came from the Handheld tab. */
  handheld: number
  found: Record<Rarity, number>
}

export type WorkshopProfile = {
  device: string
  bag: BagEntry[]
  discovered: string[]
  equipped: Record<WearableKind, string | null>
  appearance: ElfAppearance
  /** Last intentional cosmetic edit, used when reconciling this account's offline cache. */
  appearanceAt: number
  title: string | null
  achievements: string[]
  stats: WorkshopStats
  daily: { last: string | null; streak: number }
  escrow: EscrowEntry[]
}

export type Achievement = {
  id: string
  name: string
  description: string
  title: string
  progress: (p: WorkshopProfile) => [have: number, need: number]
}

const foundAtLeast = (p: WorkshopProfile, min: Rarity) =>
  RARITIES.slice(rarityIndex(min)).reduce((sum, r) => sum + p.stats.found[r], 0)

export const ACHIEVEMENTS: readonly Achievement[] = [
  { id: 'first-find', name: 'First Find', description: 'Open your first present.', title: 'Apprentice Elf', progress: (p) => [p.stats.opened, 1] },
  { id: 'tag-collector', name: 'Tag Collector', description: 'Discover 10 different items.', title: 'Tag Collector', progress: (p) => [p.discovered.length, 10] },
  { id: 'rare-hunter', name: 'Rare Hunter', description: 'Find a rare item or better in a present.', title: 'Rare Hunter', progress: (p) => [foundAtLeast(p, 'rare'), 1] },
  { id: 'epic-elf', name: 'Epic Elf', description: 'Find an epic item or better in a present.', title: 'Epic Elf', progress: (p) => [foundAtLeast(p, 'epic'), 1] },
  { id: 'legend', name: 'Legend of the North', description: 'Find a legendary item in a present.', title: 'Legend of the North', progress: (p) => [p.stats.found.legendary, 1] },
  { id: 'keeper', name: 'Keeper of Tags', description: 'Discover every item in the collection.', title: 'Keeper of Tags', progress: (p) => [p.discovered.length, ITEMS.length] },
  { id: 'tag-trader', name: 'Tag Trader', description: 'Complete 3 trades.', title: 'Tag Trader', progress: (p) => [p.stats.trades, 3] },
  { id: 'emulation-elf', name: 'Emulation Elf', description: 'Complete 100 tag sends.', title: 'Emulation Elf', progress: (p) => [p.stats.sends, 100] },
  { id: 'qa-engineer', name: 'QA Engineer', description: 'Complete 250 tag sends. The suite never really ends.', title: 'QA Engineer', progress: (p) => [p.stats.sends, 250] },
  { id: 'mobile-engineer', name: 'Mobile Engineer', description: 'Complete 40 sends from the Handheld tab.', title: 'Mobile Engineer', progress: (p) => [p.stats.handheld, 40] },
  { id: 'java-engineer', name: 'Java Engineer', description: 'Find a Java King coffee.', title: 'Java Engineer', progress: (p) => [p.discovered.includes('java-king-coffee') ? 1 : 0, 1] },
  { id: 'support', name: 'Support', description: 'Start or stop Edge processes 25 times.', title: 'Support', progress: (p) => [p.stats.bells, 25] },
  { id: 'bell-ringer', name: 'Bell Ringer', description: 'Start or stop Edge processes 10 times.', title: 'Bell Ringer', progress: (p) => [p.stats.bells, 10] },
  { id: 'regular', name: 'Workshop Regular', description: 'Claim the daily gift 3 days in a row.', title: 'Workshop Regular', progress: (p) => [p.daily.streak, 3] },
  { id: 'chatterbox', name: 'Chatterbox', description: 'Send 25 chat messages.', title: 'Chatterbox', progress: (p) => [p.stats.chats, 25] },
  { id: 'snowball-ace', name: 'Snowball Ace', description: 'Hit other elves with 10 snowballs.', title: 'Snowball Ace', progress: (p) => [p.stats.hits, 10] },
]

export const ACHIEVEMENT_BY_ID: ReadonlyMap<string, Achievement> = new Map(ACHIEVEMENTS.map((a) => [a.id, a]))

function emptyFound(): Record<Rarity, number> {
  return { common: 0, uncommon: 0, rare: 0, epic: 0, legendary: 0 }
}

export function newProfile(): WorkshopProfile {
  return {
    device: randomWorkshopToken(8).toUpperCase(),
    bag: [],
    discovered: [],
    equipped: { hat: null, pet: null, trail: null, shirt: null, wings: null, mount: null, title: null },
    appearance: { ...DEFAULT_APPEARANCE },
    appearanceAt: 0,
    title: null,
    achievements: [],
    stats: { tags: 0, fixed: 0, opened: 0, sends: 0, bells: 0, given: 0, received: 0, trades: 0, chats: 0, hits: 0, handheld: 0, found: emptyFound() },
    daily: { last: null, streak: 0 },
    escrow: [],
  }
}

/**
 * After first-login imports guest bag UIDs into an account, drop those UIDs from the
 * guest snapshot so logging out (or creating another account) cannot re-gift them.
 * Pass `sent` (the bag offered on first login) so signup still clears the guest even
 * when the account response omits those UIDs.
 */
export function guestAfterAccountImport(guest: WorkshopProfile, account: WorkshopProfile, sent?: WorkshopProfile): WorkshopProfile {
  const taken = new Set([
    ...account.bag.map((e) => e.uid),
    ...(sent?.bag.map((e) => e.uid) ?? []),
  ])
  if (taken.size === 0) return guest
  const next: WorkshopProfile = {
    ...guest,
    bag: guest.bag.filter((e) => !taken.has(e.uid)),
    escrow: guest.escrow.filter((e) => !taken.has(e.entry.uid)),
    equipped: { ...guest.equipped },
    appearance: { ...guest.appearance },
  }
  for (const slot of WEARABLE_SLOTS) {
    const id = next.equipped[slot]
    if (id && !next.bag.some((e) => e.item === id)) next.equipped[slot] = null
  }
  return next
}

export function deviceLabel(p: WorkshopProfile): string {
  return `${p.device.slice(0, 4)}-${p.device.slice(4)}`
}

/** Local world for this install; it never opens a network connection. */
export function personalWorldRoom(device: string): string {
  return `home.${device.toLowerCase()}`
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function count(v: unknown): number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0
}

function parseEntry(v: unknown): BagEntry | null {
  if (!isRecord(v)) return null
  const { uid, item, at, from, by } = v
  if (typeof uid !== 'string' || !UID_RE.test(uid)) return null
  if (typeof item !== 'string' || !ITEM_BY_ID.has(item)) return null
  const entry: BagEntry = {
    uid,
    item,
    at: typeof at === 'number' && Number.isFinite(at) ? at : 0,
    from: ORIGINS.includes(from as ItemOrigin) ? (from as ItemOrigin) : 'present',
  }
  if (typeof by === 'string' && by) entry.by = by.slice(0, 32)
  const note = sanitizeWorkshopLetter(v.note)
  if (note) entry.note = note
  return entry
}

export function loadProfile(storage: Pick<Storage, 'getItem'> = localStorage): WorkshopProfile {
  const p = newProfile()
  // Retain the old quick-colour preference when upgrading a local guest save.
  try {
    const saved = storage.getItem('workshop-hat')
    const outfit = saved === null ? NaN : Number(saved)
    if (Number.isInteger(outfit) && outfit >= 0 && outfit < BASE_OUTFITS.length) p.appearance.outfit = outfit
  } catch { /* storage may be unavailable */ }
  let raw: unknown = null
  try {
    raw = JSON.parse(storage.getItem(PROFILE_KEY) ?? 'null')
  } catch {
    raw = null
  }
  if (!isRecord(raw)) return p

  if (isRecord(raw.appearance)) p.appearance = parseElfAppearance(raw.appearance)
  p.appearanceAt = typeof raw.appearanceAt === 'number' && Number.isSafeInteger(raw.appearanceAt) && raw.appearanceAt >= 0 ? raw.appearanceAt : 0

  if (typeof raw.device === 'string' && DEVICE_RE.test(raw.device)) p.device = raw.device
  const uids = new Set<string>()
  const keep = (entry: BagEntry | null) => {
    if (!entry || uids.has(entry.uid)) return
    uids.add(entry.uid)
    p.bag.push(entry)
  }
  if (Array.isArray(raw.bag)) raw.bag.forEach((v) => keep(parseEntry(v)))
  // Anything still on the floor when the app closed was never granted to anyone.
  if (Array.isArray(raw.escrow)) raw.escrow.forEach((v) => keep(isRecord(v) ? parseEntry(v.entry) : null))

  const discovered = new Set<string>()
  if (Array.isArray(raw.discovered)) {
    for (const id of raw.discovered) if (typeof id === 'string' && ITEM_BY_ID.has(id)) discovered.add(id)
  }
  p.bag.forEach((e) => discovered.add(e.item))
  p.discovered = [...discovered]

  if (Array.isArray(raw.achievements)) {
    p.achievements = [...new Set(raw.achievements.filter((id): id is string => typeof id === 'string' && ACHIEVEMENT_BY_ID.has(id)))]
  }
  if (typeof raw.title === 'string' && p.achievements.includes(raw.title)) p.title = raw.title

  const stats = isRecord(raw.stats) ? raw.stats : {}
  const found = isRecord(stats.found) ? stats.found : {}
  p.stats = {
    tags: count(stats.tags),
    fixed: count(stats.fixed),
    opened: count(stats.opened),
    sends: count(stats.sends),
    bells: count(stats.bells),
    given: count(stats.given),
    received: count(stats.received),
    trades: count(stats.trades),
    chats: count(stats.chats),
    hits: count(stats.hits),
    handheld: count(stats.handheld),
    found: { common: count(found.common), uncommon: count(found.uncommon), rare: count(found.rare), epic: count(found.epic), legendary: count(found.legendary) },
  }

  const daily = isRecord(raw.daily) ? raw.daily : {}
  p.daily = {
    last: typeof daily.last === 'string' && DATE_RE.test(daily.last) ? daily.last : null,
    streak: count(daily.streak),
  }

  const equipped = isRecord(raw.equipped) ? raw.equipped : {}
  for (const slot of WEARABLE_SLOTS) {
    const id = wearableOrNull(typeof equipped[slot] === 'string' ? (equipped[slot] as string) : null, slot)
    p.equipped[slot] = id && p.bag.some((e) => e.item === id) ? id : null
  }
  return p
}

const GUEST_PROFILE_KEY = 'workshop-guest-profile-v1'

export function saveProfile(p: WorkshopProfile, storage: Storage = localStorage): void {
  try {
    storage.setItem(PROFILE_KEY, JSON.stringify(p))
    // Keep the guest snapshot current while not signed in, so first-login import
    // cannot accidentally use a leftover account bag from PROFILE_KEY.
    if (!storage.getItem('workshop-active-account')) {
      storage.setItem(GUEST_PROFILE_KEY, JSON.stringify(p))
    }
  } catch {
    // storage full or unavailable; progress lasts for this session
  }
}

/** Adds a new copy of an item. Returns null for unknown items or a full bag (unless forced). */
export function addToBag(
  p: WorkshopProfile,
  itemId: string,
  from: ItemOrigin,
  options: { by?: string; now?: number; force?: boolean; note?: string } = {},
): BagEntry | null {
  const def = ITEM_BY_ID.get(itemId)
  if (!def) return null
  if (!options.force && p.bag.length >= BAG_CAPACITY) return null
  const entry: BagEntry = { uid: randomWorkshopToken(10), item: itemId, at: options.now ?? Date.now(), from }
  if (options.by) entry.by = options.by.slice(0, 32)
  const note = sanitizeWorkshopLetter(options.note)
  if (note) entry.note = note
  p.bag.push(entry)
  if (!p.discovered.includes(itemId)) p.discovered.push(itemId)
  if (LOOT_ORIGINS.has(from)) p.stats.found[def.rarity] += 1
  return entry
}

/** Puts a previously removed entry back (floor reclaims, escrow returns). Ignores capacity: it was ours. */
export function returnToBag(p: WorkshopProfile, entry: BagEntry): void {
  if (!p.bag.some((e) => e.uid === entry.uid)) p.bag.push(entry)
}

export function takeFromBag(p: WorkshopProfile, uid: string): BagEntry | null {
  const index = p.bag.findIndex((e) => e.uid === uid)
  if (index < 0) return null
  const [entry] = p.bag.splice(index, 1)
  for (const slot of WEARABLE_SLOTS) {
    if (p.equipped[slot] === entry.item && !p.bag.some((e) => e.item === entry.item)) p.equipped[slot] = null
  }
  return entry
}

/** Removes one copy of a consumable. Puts anything else back and returns null. */
export function consumeFromBag(p: WorkshopProfile, uid: string): BagEntry | null {
  const entry = takeFromBag(p, uid)
  if (!entry) return null
  const def = ITEM_BY_ID.get(entry.item)
  if (def?.kind !== 'consumable' || !def.consume) {
    returnToBag(p, entry)
    return null
  }
  return entry
}

/** Moves every floor item back into the bag, e.g. when leaving the floor. */
export function returnEscrow(p: WorkshopProfile): number {
  const n = p.escrow.length
  p.escrow.forEach((e) => returnToBag(p, e.entry))
  p.escrow = []
  return n
}

export type BagStack = { item: ItemDef; entries: BagEntry[] }

/** One stack per item, rarest first. */
export function bagStacks(p: WorkshopProfile): BagStack[] {
  const groups = new Map<string, BagEntry[]>()
  for (const entry of p.bag) {
    // Written letters stay unstacked so each note stays readable on its own.
    const key = entry.note ? `${entry.item}:${entry.uid}` : entry.item
    const list = groups.get(key)
    if (list) list.push(entry)
    else groups.set(key, [entry])
  }
  const stacks: BagStack[] = []
  for (const entries of groups.values()) {
    const item = ITEM_BY_ID.get(entries[0]!.item)
    if (item) stacks.push({ item, entries })
  }
  return stacks.sort(
    (a, b) => rarityIndex(b.item.rarity) - rarityIndex(a.item.rarity) || a.item.name.localeCompare(b.item.name),
  )
}

export function equipItem(p: WorkshopProfile, slot: WearableKind, itemId: string | null): boolean {
  if (itemId === null) {
    p.equipped[slot] = null
    return true
  }
  if (wearableOrNull(itemId, slot) === null || !p.bag.some((e) => e.item === itemId)) return false
  p.equipped[slot] = itemId
  return true
}

export function setTitle(p: WorkshopProfile, achievementId: string | null): boolean {
  if (achievementId !== null && !p.achievements.includes(achievementId)) return false
  p.title = achievementId
  return true
}

/** Highest rarity ever discovered, 0 (common) to 4 (legendary); shown as a nameplate trim. */
export function prestige(p: WorkshopProfile): number {
  let best = 0
  for (const id of p.discovered) {
    const def = ITEM_BY_ID.get(id)
    if (def) best = Math.max(best, rarityIndex(def.rarity))
  }
  return best
}

/** Claims today's gift once per day. Consecutive days build a streak. */
export function claimDaily(p: WorkshopProfile, now = new Date()): { granted: boolean; streak: number } {
  const today = localDate(now)
  if (p.daily.last === today) return { granted: false, streak: p.daily.streak }
  const yesterday = new Date(now)
  yesterday.setDate(yesterday.getDate() - 1)
  p.daily.streak = p.daily.last === localDate(yesterday) ? p.daily.streak + 1 : 1
  p.daily.last = today
  return { granted: true, streak: p.daily.streak }
}

export function dailyMinRarity(streak: number): Rarity {
  if (streak >= 7) return 'epic'
  if (streak >= 3) return 'rare'
  return 'uncommon'
}

/** Records newly met achievements and returns their ids. */
export function unlockAchievements(p: WorkshopProfile): string[] {
  const fresh: string[] = []
  for (const a of ACHIEVEMENTS) {
    if (p.achievements.includes(a.id)) continue
    const [have, need] = a.progress(p)
    if (have >= need) {
      p.achievements.push(a.id)
      fresh.push(a.id)
    }
  }
  return fresh
}
