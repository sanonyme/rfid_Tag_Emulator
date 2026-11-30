import { useEffect, useRef, useState, type FocusEvent, type FormEvent, type KeyboardEvent, type PointerEvent } from 'react'
import {
  ArrowLeftRight,
  Backpack,
  Crown,
  Heart,
  Inbox,
  Lock,
  Mail,
  MailOpen,
  MessageCircle,
  Pencil,
  PenLine,
  Pin,
  PinOff,
  Home,
  Smile,
  Snowflake,
  Trash2,
  TreePine,
  Users,
  Volume2,
  VolumeX,
  X,
  Send,
  Radio,
  Shirt,
  Sparkles,
  Zap,
  Compass,
  Flame,
} from 'lucide-react'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { subscribeWorkshopActivity } from '@/lib/workshop-activity'
import { ITEM_BY_ID, RARITY_INFO, rarityAt } from '@/lib/workshop-items'
import { ACHIEVEMENT_BY_ID, WEARABLE_SLOTS, loadProfile, personalWorldRoom, returnEscrow, saveProfile } from '@/lib/workshop-profile'
import { CloudApi, CloudConnection, SessionLostError, cacheAccount, clearLocalSession, isWorkshopStaging, parseSnapshot, restoreGuestSession, storedAccount, workshopEndpoint } from '@/lib/workshop-cloud'
import { CREWS, ROOMS, canModerate, eventActive, mergeBag, type DirectoryPlayer, type Dm, type EventView, type Identity, type RoomId } from '@/lib/workshop-cloud-model'
import type { FriendEntry } from '@/lib/workshop-social'
import type { ElfAppearance } from '@/lib/workshop-appearance'
import { WORKSHOP_LETTER_MAX } from '@/lib/workshop-protocol'
import {
  WORKSHOP_CHAT_MAX,
  WORKSHOP_HAT_COUNT,
  WORKSHOP_NAME_MAX,
  sanitizeWorkshopName,
} from '@/lib/workshop-protocol'
import {
  TREE_MILESTONES,
  loadWorkshopDay,
  nextTreeMilestone,
  pruneWorkshopDays,
  saveWorkshopDay,
  treeStage,
  treeTotal,
  workshopDayKey,
} from '@/lib/workshop-state'
import type { TradeCloseReason } from '@/lib/workshop-trade'
import type { MissionView } from '@/lib/workshop-missions'
import { ELF_OUTFITS, EMOTES } from './workshop-draw'
import {
  JOIN_QUIET_MS,
  MINI_H,
  MINI_W,
  PANEL_H,
  activeBuffFor,
  arrive,
  chooseTitle,
  claimDailyGift,
  clamp,
  createGame,
  customizeElf,
  displayTitleFor,
  dropFromBag,
  elfAt,
  equipFromBag,
  flushProfile,
  handleActivity,
  interactWithProp,
  layoutFor,
  lockedUids,
  nearbyProp,
  netTick,
  placeableAt,
  propAt,
  receive,
  renderMini,
  renderPanel,
  roster,
  sendChat,
  sendEmote,
  step,
  syncSelf,
  throwSnowball,
  takePlaceable,
  useFromBag as consumeFromBag,
  tradeAccept,
  tradeCancel,
  tradeDismiss,
  tradeLockIn,
  tradeOffer,
  tradeRequest,
  ROOM_CAP,
  type GameEvent,
  type Net,
  type RosterEntry,
  type WorldProp,
} from './workshop-engine'
import { worldArtFor } from './workshop-world'
import { RARITY_TEXT } from './workshop-theme'
import { GAME_DIALOG, ItemIcon, PixelArt } from './workshop-ui'
import { ElfPortrait } from './WorkshopCharacter'
import { WorkshopBag } from './WorkshopBag'
import { WorkshopTrade } from './WorkshopTrade'
import { WorkshopAccount } from './WorkshopAccount'
import { WorkshopFriends } from './WorkshopFriends'
import { WorkshopMissions } from './WorkshopMissions'

const NAME_KEY = 'workshop-name'
const HAT_KEY = 'workshop-hat'
const MUTED_KEY = 'workshop-muted'
const HINT_KEY = 'workshop-hint-v2'
const PIN_KEY = 'workshop-pinned'
type World = RoomId | 'home'

const UNLOCK_NAMES: Record<number, string> = {
  [TREE_MILESTONES[0]]: 'the star',
  [TREE_MILESTONES[1]]: 'the lights',
  [TREE_MILESTONES[2]]: 'the train',
}

const CLOSED_TOAST: Partial<Record<TradeCloseReason, (partner: string) => string>> = {
  declined: (p) => `${p} declined your trade.`,
  busy: (p) => `${p} is busy with another trade.`,
  cancelled: (p) => `${p} cancelled the trade.`,
  timeout: (p) => `Your trade with ${p} timed out.`,
  left: (p) => `${p} left the floor, so the trade was cancelled.`,
  invalid: () => 'That trade had an item this version of Zeus does not know.',
}

async function revealFloorDm(message: Dm, endpoint: string, directory: DirectoryPlayer[]): Promise<Dm> {
  const selfId = storedAccount()?.identity.userId
  if (!selfId || !endpoint) return message
  const from = directory.find((p) => p.id === message.from)
  const to = directory.find((p) => p.id === message.to)
  const peerUserId = from?.userId === selfId ? to?.userId : from?.userId
  if (!peerUserId) return message
  try {
    return { ...message, text: await new CloudApi(endpoint).openFloorDm(peerUserId, message.text) }
  } catch {
    return message
  }
}

const CHIP_FRAME =
  'relative flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-border/75 bg-card/95 p-1 pr-2.5 text-card-foreground shadow-sm'
const MINI_SKY = 'bg-gradient-to-b from-sky-200/80 via-sky-100/70 to-white dark:from-[#081627] dark:via-[#0c2038] dark:to-[#13304f]'
const TOOL =
  'inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-border/70 bg-background/90 px-2.5 text-[11px] font-semibold text-foreground shadow-2xs outline-none transition-all hover:border-border hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-primary/40'
const ICON_TOOL =
  'inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border/70 bg-background/90 text-muted-foreground shadow-2xs outline-none transition-all hover:border-border hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary/40'

type Snapshot = { roster: RosterEntry[]; total: number }

function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeStored(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // storage unavailable; the preference just won't stick
  }
}

function fit(canvas: HTMLCanvasElement, width: number, height: number, dpr: number) {
  const bw = Math.round(width * dpr)
  const bh = Math.round(height * dpr)
  if (canvas.width !== bw || canvas.height !== bh) {
    canvas.width = bw
    canvas.height = bh
  }
}

/**
 * Cloud rooms share gameplay independently of readers. Home stays on this device.
 */
export function WorkshopFloor({
  className,
  anchor = 'titlebar',
}: {
  className?: string
  /** Title-bar chips drop a wide panel anchored to the chip; row chips stretch full-width. */
  anchor?: 'titlebar' | 'row'
}) {
  const [world, setWorld] = useState<World>(() => { restoreGuestSession(); return 'anexya-general' })
  const [generation, setGeneration] = useState(0)
  // Lives above Floor so room switches (which remount Floor) do not collapse the panel.
  const [pinned, setPinned] = useState(false)
  const [device] = useState(() => { const profile = loadProfile(); saveProfile(profile); return profile.device })
  const activeRoom = world === 'home' ? personalWorldRoom(device) : world
  const changeWorld = (next: World) => {
    setPinned(true)
    setWorld(next)
  }
  return (
    <Floor
      key={`${activeRoom}:${generation}`}
      room={activeRoom}
      className={className}
      anchor={anchor}
      online={world !== 'home'}
      world={world}
      pinned={pinned}
      onPinnedChange={(next) => {
        setPinned(next)
        writeStored(PIN_KEY, next ? '1' : '0')
      }}
      onWorld={changeWorld}
      onIdentityChange={() => setGeneration(n => n+1)}
    />
  )
}

function Floor({
  room,
  className,
  anchor,
  online,
  world,
  pinned,
  onPinnedChange,
  onWorld,
  onIdentityChange,
}: {
  room: string
  className?: string
  anchor: 'titlebar' | 'row'
  online: boolean
  world: World
  pinned: boolean
  onPinnedChange: (next: boolean) => void
  onWorld: (next: World) => void
  onIdentityChange: () => void
}) {
  const wrapperRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLCanvasElement>(null)
  const miniRef = useRef<HTMLCanvasElement>(null)
  const [name, setName] = useState(() => storedAccount()?.identity.name ?? sanitizeWorkshopName(readStored(NAME_KEY) ?? 'Elf'))
  const [muted, setMuted] = useState(() => readStored(MUTED_KEY) === '1')
  const [link, setLink] = useState<'joining' | 'live' | 'offline' | 'solo'>(online ? 'joining' : 'solo')
  const [hovered, setHovered] = useState(false)
  const [focusWithin, setFocusWithin] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [hintSeen, setHintSeen] = useState(() => readStored(HINT_KEY) === '1')
  const [chatOpen, setChatOpen] = useState(false)
  const [chatDraft, setChatDraft] = useState('')
  const [chatNote, setChatNote] = useState<string | null>(null)
  const [emotesOpen, setEmotesOpen] = useState(false)
  const [card, setCard] = useState<{ id: string; x: number } | null>(null)
  const [letterTo, setLetterTo] = useState<string | null>(null)
  const [letterDraft, setLetterDraft] = useState('')
  const [bagOpen, setBagOpen] = useState(false)
  const [bagTab, setBagTab] = useState<'bag' | 'character'>('bag')
  const [missionOpen,setMissionOpen]=useState(false)
  const [missions,setMissions]=useState<MissionView[]>([])
  const [missionBusy,setMissionBusy]=useState<string|null>(null)
  const [tradeView, setTradeView] = useState(false)
  const [attention, setAttention] = useState(false)
  const [freshLoot, setFreshLoot] = useState(0)
  const [, setVersion] = useState(0)
  const [snapshot, setSnapshot] = useState<Snapshot>({ roster: [], total: 0 })
  const [panelPosition, setPanelPosition] = useState({ left: 12, top: 60 })
  const [accountOpen, setAccountOpen] = useState(false)
  const [friendsOpen,setFriendsOpen]=useState(false)
  const [socialTick,setSocialTick]=useState(0)
  const [socialBadge,setSocialBadge]=useState(0)
  const [activeBuff, setActiveBuff] = useState<{ speed: number; jump: number; remainingSec: number } | null>(null)
  const [stageHover, setStageHover] = useState<'none' | 'elf' | 'decor' | 'prop'>('none')
  const [promptProp, setPromptProp] = useState<{ prop: WorldProp; label: string } | null>(null)
  const [endpoint, setEndpoint] = useState('')
  const [identity, setIdentity] = useState<Identity | null>(() => storedAccount()?.identity ?? null)
  const [admission, setAdmission] = useState<'inside' | 'knock' | 'pending' | 'denied' | 'full'>(online ? 'pending' : 'inside')
  const [reconnecting, setReconnecting] = useState(false)
  const [announce, setAnnounce] = useState('Workshop floor')
  const [mailOpen, setMailOpen] = useState(false)
  const [letters, setLetters] = useState<{ id: string; fromName: string; body: string; at: string; read: boolean }[]>([])
  const [mailError, setMailError] = useState<string | null>(null)
  const [mailClearAsk, setMailClearAsk] = useState(false)
  const [mailBusy, setMailBusy] = useState(false)
  const [mailFocus, setMailFocus] = useState<string | null>(null)
  const [mailComposing, setMailComposing] = useState(false)
  const [mailTo, setMailTo] = useState('')
  const [mailBody, setMailBody] = useState('')
  const [mailFilter, setMailFilter] = useState<'all' | 'unread'>('all')
  const [knocks, setKnocks] = useState<{ subject: string; name: string }[]>([])
  const [players, setPlayers] = useState<DirectoryPlayer[]>([])
  const [friendLinks, setFriendLinks] = useState<FriendEntry[]>([])
  const [counts, setCounts] = useState<Partial<Record<RoomId, number>>>({})
  const [events, setEvents] = useState<EventView[]>([])
  const [eventTime, setEventTime] = useState(Date.now)
  const [dmTo, setDmTo] = useState('')
  const [dms, setDms] = useState<Dm[]>([])
  const cloudRef = useRef<CloudConnection | null>(null)
  const playersRef = useRef(players)
  playersRef.current = players
  const admissionRef = useRef(admission)
  const [game] = useState(() => {
    const profile = loadProfile()
    return createGame(room, name, profile.appearance.outfit, profile)
  })
  const sendRef = useRef<Net['send']>(() => {})
  const mutedRef = useRef(muted)
  const focusedRef = useRef(false)
  const openRef = useRef(false)
  const paintFloorRef = useRef(false)
  const guestEventsRef = useRef(new Map<string, { baseline: number; optedIn: boolean }>())
  const tradeViewRef = useRef(false)
  const selfCancelRef = useRef<string | null>(null)
  const hoverTimer = useRef<number | undefined>(undefined)

  const trade = game.trade
  const missionReady=missions.filter(mission=>mission.ready).length
  const pending = trade?.phase === 'incoming' || trade?.phase === 'outgoing'
  const cardPeer = card ? game.peers.get(card.id) : undefined
  const open =
    pinned || hovered || focusWithin || chatOpen || emotesOpen || cardPeer !== undefined || pending || bagOpen || missionOpen || tradeView || accountOpen || friendsOpen || mailOpen

  const net = (): Net => ({ send: sendRef.current, sound: !mutedRef.current })

  const claimMission=async(id:string)=>{
    if(!identity?.userId||missionBusy)return
    setMissionBusy(id)
    try{
      const result=await new CloudApi(endpoint).claimMission(id)
      const account=storedAccount()
      if(account){account.revision=result.snapshot.revision;account.identity=result.snapshot.identity;cacheAccount(account)}
      const removed=new Set(result.snapshot.removedBagUids)
      const localUids=new Set(game.profile.bag.map(entry=>entry.uid))
      const additions=result.snapshot.profile.bag.filter(entry=>!localUids.has(entry.uid)&&!removed.has(entry.uid))
      game.profile.bag=mergeBag(game.profile.bag.filter(entry=>!removed.has(entry.uid)),additions)
      game.profile.discovered=[...new Set([...game.profile.discovered,...result.snapshot.profile.discovered])]
      setMissions(result.missions);setFreshLoot(n=>n+additions.length);saveProfile(game.profile);syncSelf(game)
      const claimed=result.missions.find(mission=>mission.id===id)
      const reward=claimed&&ITEM_BY_ID.get(claimed.rewardItem)
      toast.success('RFID mission complete',{description:reward?`${reward.name} was added to your bag.`:'Reward added to your bag.'})
    }catch(error){toast.error(error instanceof Error?error.message:'Could not claim mission reward')}
    finally{setMissionBusy(null)}
  }

  useEffect(() => {
    if (anchor !== 'titlebar') return
    const place = () => {
      const bounds = wrapperRef.current?.getBoundingClientRect()
      if (!bounds) return
      const width = Math.min(920, window.innerWidth - 24)
      setPanelPosition({ left: Math.max(12, Math.min(bounds.right - width, window.innerWidth - width - 12)), top: bounds.bottom + 8 })
    }
    place(); window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [anchor, open])

  useEffect(() => {
    mutedRef.current = muted
  }, [muted])

  useEffect(() => {
    focusedRef.current = focusWithin
    openRef.current = open
    paintFloorRef.current = open && !accountOpen && !bagOpen && !missionOpen && !tradeView && !friendsOpen
    tradeViewRef.current = tradeView
  }, [focusWithin, open, tradeView, accountOpen, bagOpen, missionOpen, friendsOpen])

  useEffect(()=>{if(socialBadge>0)setAttention(true)},[socialBadge])

  useEffect(() => {
    if (open) setAttention(false)
  }, [open])

  useEffect(() => { admissionRef.current = admission }, [admission])

  useEffect(() => {
    if (!identity?.userId || !endpoint || !online) { setFriendLinks([]); return }
    let alive = true
    const load = () => {
      void new CloudApi(endpoint).friends().then((next) => { if (alive) setFriendLinks(next) }).catch(() => {})
    }
    load()
    const timer = window.setInterval(load, 15000)
    return () => { alive = false; window.clearInterval(timer) }
  }, [identity?.userId, endpoint, online, socialTick])
  useEffect(() => {
    if (!identity?.userId || !endpoint) { setLetters([]); setMailError(null); return }
    let alive = true
    let unread = 0
    const load = () => {
      void new CloudApi(endpoint).letters().then((next) => {
        if (!alive) return
        setMailError(null)
        const fresh = next.filter((letter) => !letter.read).length
        setLetters(next)
        if (fresh > unread) setAnnounce(`${fresh} unread ${fresh === 1 ? 'letter waits' : 'letters wait'} in your Home mailbox.`)
        unread = fresh
      }).catch((err) => {
        if (!alive) return
        setMailError(err instanceof Error ? err.message : 'Could not open the mailbox')
      })
    }
    load()
    const timer = window.setInterval(load, mailOpen ? 5000 : 15000)
    return () => { alive = false; window.clearInterval(timer) }
  }, [identity?.userId, endpoint, mailOpen])

  useEffect(() => {
    // Home is a local floor, but the mailbox still has to reach the account server.
    let alive = true
    void workshopEndpoint().then(url => { if (alive) setEndpoint(url) }).catch(() => { /* invalid saved endpoint stays offline */ })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    game.self.name = name
    game.lastFull = 0
  }, [game, name])

  useEffect(() => () => window.clearTimeout(hoverTimer.current), [])

  const dropDeadSession = (announce = true) => {
    const dropped = clearLocalSession()
    // Always reload from storage so a stale in-memory account bag cannot seed signup.
    Object.assign(game.profile, loadProfile())
    setIdentity(null)
    if (!dropped) return
    if (announce) toast.info('Signed out — that account is no longer available.')
    onIdentityChange()
  }
  const dropDeadSessionRef = useRef(dropDeadSession)
  dropDeadSessionRef.current = dropDeadSession
  const onWorldRef = useRef(onWorld)
  onWorldRef.current = onWorld
  const onPinnedChangeRef = useRef(onPinnedChange)
  onPinnedChangeRef.current = onPinnedChange

  useEffect(() => {
    if (!online) { setLink('solo'); return }
    if (!endpoint) { setLink('offline'); setAdmission('inside'); return }
    let alive = true
    setAdmission('pending')
    const account = storedAccount()
    const cloud = new CloudConnection(endpoint, {
      op: 'hello', device: game.profile.device, session: game.self.id,
      name: game.self.name, token: account?.token ?? null,
    }, room, notice => {
      if (!alive) return
      if (notice.op === 'packet' && admissionRef.current === 'inside') receive(game, notice.message, net())
      else if (notice.op === 'snapshot' && admissionRef.current === 'inside') {
        const seqs = new Map(game.seqs)
        for (const message of notice.messages) {
          game.seqs.delete(message.id)
          receive(game, message, net())
          seqs.set(message.id, Math.max(seqs.get(message.id) ?? -1, message.seq))
        }
        game.seqs = seqs
      }
      else if (notice.op === 'joined') {
        if (notice.room !== room) { onWorldRef.current(notice.room); return }
        const own = game.tree[game.self.id] ?? 0
        game.tree = { ...notice.tree, [game.self.id]: Math.max(own, notice.tree[game.self.id] ?? 0) }
        game.stage = treeStage(treeTotal(game.tree))
        setIdentity(notice.identity); setAdmission('inside'); admissionRef.current = 'inside'
        game.lastFull = 0; game.quietUntil = performance.now() + JOIN_QUIET_MS
      } else if (notice.op === 'waiting') {
        game.peers.clear(); setAdmission(notice.status); admissionRef.current = notice.status
      } else if (notice.op === 'directory') {
        setPlayers(notice.players); setCounts(notice.counts)
        const me = notice.players.find(p => p.id === game.self.id)
        if (me) setIdentity(me)
      } else if (notice.op === 'knocks') setKnocks(notice.entries)
      else if (notice.op === 'notice') {
        toast.info(notice.text)
        game.chatLog.push({ key: ++game.chatKey, id: 'system', name: 'Workshop', text: notice.text, self: false })
        game.chatLog = game.chatLog.slice(-50)
      }
      else if (notice.op === 'dm') {
        void (async () => {
          const message = await revealFloorDm(notice.message, endpoint, playersRef.current)
          if (!alive) return
          setDms((prev) => [...prev, message].slice(-50))
          if (notice.message.from !== game.self.id) { setDmTo(notice.message.from); setChatOpen(true) }
        })()
      }
      else if (notice.op === 'history') {
        void (async () => {
          const messages = []
          for (const message of notice.messages) messages.push(await revealFloorDm(message, endpoint, playersRef.current))
          if (alive) setDms(messages)
        })()
      }
      else if (notice.op === 'social') setSocialTick(n=>n+1)
    }, live => {
      if (!alive) return
      setLink(live ? 'live' : 'offline')
      if (live) setReconnecting(false)
      if (!live) {
        game.peers.clear(); setPlayers([]); setCounts({}); setKnocks([])
        setReconnecting(true)
        setAnnounce('Disconnected. Reconnecting to the Workshop. This is not solo mode.')
      }
    }, () => { if (alive) dropDeadSessionRef.current(false) })
    cloudRef.current = cloud
    sendRef.current = payload => {
      if (admissionRef.current !== 'inside') return
      cloud.send({ op: 'packet', message: { ...payload, id: game.self.id, seq: ++game.seq } })
    }
    return () => { alive = false; cloud.close(); cloudRef.current = null; sendRef.current = () => {}; game.peers.clear() }
  }, [game, room, online, endpoint])

  useEffect(() => {
    const directory = new Map(players.map(player => [player.id, player]))
    const applyIdentity = () => {
      for (const elf of [game.self, ...game.peers.values()]) {
        const who = directory.get(elf.id) ?? (elf === game.self ? identity : null)
        elf.cloudKing = !!who?.userId && !!who.king
        elf.cloudTitle = [who?.king ? 'King ' + who.king : '', ...(who?.titles ?? [])].filter((part) => part && part !== 'Secret Santa').join(' · ')
        elf.signedIn = !!who?.userId
      }
    }
    applyIdentity()
    const timer = window.setInterval(applyIdentity, 1000)
    return () => window.clearInterval(timer)
  }, [game, players, identity])

  useEffect(() => {
    if (!endpoint || !online) return
    const api = new CloudApi(endpoint)
    let alive = true, busy = false
    const poll = async () => {
      try { const next = await api.events(); if (alive) setEvents(next) } catch { /* cached windows expire locally */ }
      if(storedAccount())try{const next=await api.missions();if(alive)setMissions(next)}catch{/* profile sync can retry */}
      else if(alive)setMissions([])
    }
    const sync = async () => {
      const account = storedAccount()
      if (!account || busy || admissionRef.current !== 'inside') return
      busy = true
      const before = JSON.stringify(game.profile)
      try {
        let raw: unknown, conflict = false
        try { raw = await api.request('/profile', { profile: game.profile, name: game.self.name, revision: account.revision }) }
        catch (error) {
          if (!(error instanceof Error) || !error.message.includes('Profile changed')) throw error
          conflict = true
          raw = await api.request('/profile')
        }
        if (!alive) return
        const next = parseSnapshot(raw)
        account.revision = next.revision; account.identity = next.identity; cacheAccount(account)
        const localAppearance = game.profile.appearance
        const localAppearanceAt = game.profile.appearanceAt
        const removed = new Set(next.removedBagUids)
        if (conflict) {
          // Server bag wins on revision conflict (admin edits / other device). Never re-push
          // locally cached copies of items the server already deleted.
          const device = game.profile.device
          const escrow = game.profile.escrow
          Object.assign(game.profile, next.profile)
          game.profile.device = device
          game.profile.escrow = escrow
          game.profile.bag = game.profile.bag.filter((entry) => !removed.has(entry.uid))
          for (const slot of WEARABLE_SLOTS) {
            if (game.profile.equipped[slot] && !game.profile.bag.some((entry) => entry.item === game.profile.equipped[slot])) {
              game.profile.equipped[slot] = null
            }
          }
        } else if (JSON.stringify(game.profile) === before) {
          next.profile.device = game.profile.device
          next.profile.escrow = game.profile.escrow
          const held = new Set(next.profile.escrow.map(e => e.entry.uid))
          next.profile.bag = next.profile.bag.filter(e => !held.has(e.uid) && !removed.has(e.uid))
          Object.assign(game.profile, next.profile)
        } else {
          const sent = JSON.parse(before) as typeof game.profile
          const serverUids = new Set(next.profile.bag.map((e) => e.uid))
          // Keep in-flight local loot, but drop anything the server explicitly tombstoned
          // or that vanished from the server bag while our revision still matched.
          const keepLocal = game.profile.bag.filter((entry) => !removed.has(entry.uid) && (serverUids.has(entry.uid) || !sent.bag.some((old) => old.uid === entry.uid)))
          const additions = next.profile.bag.filter((e) => !sent.bag.some((old) => old.uid === e.uid))
          game.profile.bag = mergeBag(keepLocal, additions)
          for (const slot of WEARABLE_SLOTS) {
            if (game.profile.equipped[slot] && !game.profile.bag.some((entry) => entry.item === game.profile.equipped[slot])) {
              game.profile.equipped[slot] = null
            }
          }
        }
        // Cosmetics can safely reconcile independently of inventory ownership. A newer
        // local fitting-room edit must survive an admin/other-device bag revision.
        if (localAppearanceAt > next.profile.appearanceAt) {
          game.profile.appearance = { ...localAppearance }
          game.profile.appearanceAt = localAppearanceAt
        } else {
          game.profile.appearance = { ...next.profile.appearance }
          game.profile.appearanceAt = next.profile.appearanceAt
        }
        setIdentity(next.identity); syncSelf(game); saveProfile(game.profile)
        localStorage.setItem(`workshop-account-cache:${next.identity.userId}`,JSON.stringify(game.profile))
        try{const nextMissions=await api.missions();if(alive)setMissions(nextMissions)}catch{/* retry on next sync */}
      } catch (error) {
        if (error instanceof SessionLostError) dropDeadSessionRef.current()
        /* otherwise account cache remains playable offline */
      } finally { busy = false }
    }
    void poll(); void sync()
    const eventsTimer = window.setInterval(() => void poll(), 60000)
    const profileTimer = window.setInterval(() => void sync(), 10000)
    const onOpen = () => void poll()
    window.addEventListener('workshop-open', onOpen)
    return () => { alive = false; window.clearInterval(eventsTimer); window.clearInterval(profileTimer); window.removeEventListener('workshop-open', onOpen) }
  }, [endpoint, online, game])

  useEffect(() => { if (open && online) window.dispatchEvent(new Event('workshop-open')) }, [open, online])

  useEffect(() => {
    if (!events.length) return
    const timer = window.setInterval(() => setEventTime(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [events.length])

  // Floor drops vanish for everyone once we leave, so they come straight back to the bag.
  useEffect(
    () => () => {
      returnEscrow(game.profile)
      saveProfile(game.profile)
    },
    [game],
  )

  useEffect(
    () =>
      subscribeWorkshopActivity((activity) =>
        handleActivity(game, activity, { send: sendRef.current, sound: !mutedRef.current }, performance.now()),
      ),
    [game],
  )

  useEffect(() => {
    const timer = window.setTimeout(
      () => claimDailyGift(game, { send: sendRef.current, sound: !mutedRef.current }, performance.now()),
      1800,
    )
    return () => window.clearTimeout(timer)
  }, [game])

  useEffect(() => {
    pruneWorkshopDays()
    const save = () => {
      if (!game.dirty) return
      saveWorkshopDay(game.dayKey, { tree: game.tree, me: game.self.score })
      game.dirty = false
    }
    const tick = () => {
      const key = workshopDayKey(room)
      if (key !== game.dayKey) {
        save()
        const day = loadWorkshopDay(key)
        game.dayKey = key
        game.tree = day.tree
        game.self.score = day.me
        game.stage = treeStage(treeTotal(day.tree))
        claimDailyGift(game, { send: sendRef.current, sound: !mutedRef.current }, performance.now())
      }
      save()
      flushProfile(game)
      game.leader = null
      const next: Snapshot = { total: treeTotal(game.tree), roster: roster(game) }
      setSnapshot((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next))
    }
    tick()
    const timer = window.setInterval(tick, 1000)
    return () => {
      window.clearInterval(timer)
      save()
      flushProfile(game)
    }
  }, [game, room])

  useEffect(() => {
    const onEvent = (ev: GameEvent) => {
      const visible = openRef.current
      switch (ev.kind) {
        case 'found': {
          if (ev.self) setFreshLoot((n) => n + 1)
          const def = ITEM_BY_ID.get(ev.item)
          if (visible || !def) break
          if (ev.self && ev.rarity >= 3) toast.success(`You found ${def.name}!`, { description: `${RARITY_INFO[def.rarity].label} · it's in your bag.` })
          if (!ev.self && ev.rarity >= 4) toast(`${ev.by} found ${def.name}!`, { description: 'A legendary find on the workshop floor.' })
          if (!ev.self) setAttention(true)
          break
        }
        case 'gift': {
          setFreshLoot((n) => n + 1)
          const def = ITEM_BY_ID.get(ev.item)
          if (def) setAnnounce(ev.note ? `Letter from ${ev.from}. ${ev.note}` : `${ev.from} gave you ${def.name}`)
          if (!visible && def) {
            if (ev.note) toast.success(`Letter from ${ev.from}`, { description: ev.note.slice(0, 120), duration: 8000 })
            else toast.success(`${ev.from} gave you ${def.name}`)
          }
          break
        }
        case 'achievement': {
          const a = ACHIEVEMENT_BY_ID.get(ev.id)
          if (a && !visible) toast.success(`Achievement unlocked: ${a.name}`, { description: `New title available: "${a.title}"` })
          break
        }
        case 'daily':
          if (!visible) {
            setAttention(true)
            toast('A daily gift landed on the workshop floor', {
              description: ev.streak > 1 ? `Day ${ev.streak} of your streak.` : 'Come back tomorrow to start a streak.',
              action: { label: 'Open', onClick: () => onPinnedChangeRef.current(true) },
            })
          }
          break
        case 'chat':
          if (!visible && !ev.self) setAttention(true)
          break
        case 'trade': {
          setAnnounce(ev.reason === 'left' ? `${ev.partnerName} left. Trade paused, then cancelled.` : ev.phase === 'incoming' ? `${ev.partnerName} wants to trade.` : ev.phase === 'done' ? `Trade with ${ev.partnerName} completed.` : `Trade with ${ev.partnerName} is ${ev.phase}.`)
          if (ev.phase === 'incoming') {
            setTradeView(false)
            setAttention(true)
            if (!visible) {
              toast(`${ev.partnerName} wants to trade with you`, {
                description: 'Open the workshop floor to answer.',
                action: { label: 'Open', onClick: () => onPinnedChangeRef.current(true) },
              })
            }
          } else if (ev.phase === 'open') {
            setTradeView(true)
          } else if (ev.phase === 'done' && !tradeViewRef.current) {
            toast.success(`Trade with ${ev.partnerName} complete!`)
            tradeDismiss(game)
          } else if (ev.phase === 'closed') {
            const text = ev.reason ? CLOSED_TOAST[ev.reason] : undefined
            if (selfCancelRef.current !== ev.tid && text && !tradeViewRef.current) toast.info(text(ev.partnerName))
            if (!tradeViewRef.current) tradeDismiss(game)
          }
          break
        }
      }
    }
    let seen = -1
    let lastBuffKey = ''
    let lastPromptKey = ''
    const timer = window.setInterval(() => {
      if (game.version !== seen) {
        seen = game.version
        setVersion(seen)
      }
      const nextBuff = activeBuffFor(game, performance.now())
      const buffKey = nextBuff ? `${nextBuff.speed}:${nextBuff.jump}:${nextBuff.remainingSec}` : ''
      if (buffKey !== lastBuffKey) {
        lastBuffKey = buffKey
        setActiveBuff(nextBuff)
      }
      const near = nearbyProp(game, world === 'home')
      const promptKey = near ? near.prop : ''
      if (promptKey !== lastPromptKey) {
        lastPromptKey = promptKey
        setPromptProp(near)
      }
      game.events.splice(0).forEach(onEvent)
      if (!game.trade && tradeViewRef.current) setTradeView(false)
    }, 150)
    return () => window.clearInterval(timer)
  }, [game, world])

  useEffect(() => {
    const panel = panelRef.current
    const mini = miniRef.current
    const panelCtx = panel?.getContext('2d')
    const miniCtx = mini?.getContext('2d')
    if (!panel || !mini || !panelCtx || !miniCtx) return
    let raf = 0
    let last = performance.now()
    let arrived = false
    let dpr = 1
    const measure = () => {
      const width = panel.clientWidth || game.width
      const height = panel.clientHeight || PANEL_H
      dpr = Math.min(2, window.devicePixelRatio || 1)
      game.width = width
      game.height = height
      game.layout = layoutFor(width, height)
      fit(panel, width, height, dpr)
      fit(mini, MINI_W, MINI_H, 1)
    }
    measure()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    observer?.observe(panel)
    window.addEventListener('resize', measure)
    // Presence is independent of canvas rendering, including minimized windows.
    const presenceTimer = window.setInterval(() => netTick(game, performance.now(), sendRef.current), 60)
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const expanded = paintFloorRef.current && !document.hidden
      // Visible canvases follow the display refresh rate, including the collapsed widget.
      if (document.hidden && now - last < 100) return
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000))
      last = now
      if (!arrived) {
        arrived = true
        arrive(game)
      }
      const net: Net = { send: sendRef.current, sound: !mutedRef.current }
      if (admissionRef.current === 'inside') step(game, dt, now, focusedRef.current, net)
      if (expanded) renderPanel(panelCtx, game, now, dpr)
      if (!document.hidden) renderMini(miniCtx, game, now, 1, MINI_W, MINI_H)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      window.clearInterval(presenceTimer)
      observer?.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [game])

  const dismissHint = () => {
    if (hintSeen) return
    setHintSeen(true)
    writeStored(HINT_KEY, '1')
  }

  const hoverIn = () => {
    window.clearTimeout(hoverTimer.current)
    hoverTimer.current = window.setTimeout(() => setHovered(true), 150)
  }

  const hoverOut = () => {
    window.clearTimeout(hoverTimer.current)
    hoverTimer.current = window.setTimeout(() => setHovered(false), 300)
  }

  const togglePin = () => onPinnedChange(!pinned)

  const onBlur = (e: FocusEvent<HTMLDivElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
    setFocusWithin(false)
    game.keys.left = false
    game.keys.right = false
  }

  const focusFloor = () => panelRef.current?.focus()

  const openChat = () => {
    setChatOpen(true)
    setEmotesOpen(false)
    setCard(null)
    dismissHint()
  }

  const closeChat = (refocus: boolean) => {
    setChatOpen(false)
    setChatDraft('')
    setChatNote(null)
    if (refocus) focusFloor()
  }

  const submitChat = (e: FormEvent) => {
    e.preventDefault()
    if (dmTo) {
      const peer = players.find((p) => p.id === dmTo)
      const draft = chatDraft
      setChatDraft('')
      void (async () => {
        const text = identity?.userId && peer?.userId
          ? await new CloudApi(endpoint).sealFloorDm(peer.userId, draft)
          : draft
        cloudRef.current?.send({ op: 'dm', to: dmTo, text })
      })()
      return
    }
    const result = sendChat(game, chatDraft, net(), performance.now())
    if (result === 'slow') {
      setChatNote('Easy, little elf. Give it a second.')
      return
    }
    closeChat(true)
  }

  const emote = (i: number) => {
    sendEmote(game, i, net(), performance.now())
    setEmotesOpen(false)
    focusFloor()
  }

  const snowball = (towardId?: string) => {
    const target = towardId ? game.peers.get(towardId) : undefined
    if (target && Math.abs(target.x - game.self.x) > 0.001) game.self.dir = target.x > game.self.x ? 1 : -1
    throwSnowball(game, net(), performance.now())
    dismissHint()
  }

  const startTrade = (peerId: string) => {
    setCard(null)
    if (!tradeRequest(game, peerId, net(), performance.now())) toast.info('Finish your current trade first.')
  }

  const answerTrade = (accept: boolean) => {
    if (!game.trade) return
    if (accept) {
      tradeAccept(game, net(), performance.now())
      setTradeView(true)
    } else {
      selfCancelRef.current = game.trade.tid
      tradeCancel(game, net(), performance.now())
      tradeDismiss(game)
    }
  }

  const closeTrade = () => {
    const t = game.trade
    if (t && (t.phase === 'open' || t.phase === 'outgoing')) {
      selfCancelRef.current = t.tid
      tradeCancel(game, net(), performance.now())
    }
    tradeDismiss(game)
    setTradeView(false)
  }

  const triggerProp = (prop: WorldProp) => {
    if (prop === 'mailbox' && world === 'home') {
      setMailOpen(true)
      setMailClearAsk(false)
      setMailFocus(null)
      return
    }
    interactWithProp(game, prop, net(), performance.now())
  }

  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    if (rect.width === 0) return
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    const s = game.self
    const hit = elfAt(game, x, y)
    const decor = placeableAt(game, x, y)
    const ownedDecor = decor !== null && game.floorItems.get(decor)?.owner === s.id
    const prop = propAt(game, x, y, world === 'home')
    setEmotesOpen(false)
    if (hit && hit !== s) {
      setCard((prev) => (prev?.id === hit.id ? null : { id: hit.id, x }))
    } else if (ownedDecor && decor && takePlaceable(game, decor, net(), performance.now())) {
      setCard(null)
    } else if (hit === s) {
      game.jumpQueued = true
      setCard(null)
    } else if (prop) {
      setCard(null)
      triggerProp(prop)
    } else {
      s.walkTo = clamp(x / rect.width, 0.02, 0.98)
      setCard(null)
    }
    s.manual = true
    s.nextWander = performance.now() + 12_000
    e.currentTarget.focus()
    dismissHint()
  }

  const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    if (rect.width === 0) return
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    const hit = elfAt(game, x, y)
    if (hit) {
      game.hoverElfId = hit === game.self ? null : hit.id
      game.hoverProp = null
      if (stageHover !== 'elf') setStageHover('elf')
      return
    }
    game.hoverElfId = null
    const decor = placeableAt(game, x, y)
    if (decor !== null && game.floorItems.get(decor)?.owner === game.self.id) {
      game.hoverProp = null
      if (stageHover !== 'decor') setStageHover('decor')
      return
    }
    const prop = propAt(game, x, y, world === 'home')
    game.hoverProp = prop
    if (prop) {
      if (stageHover !== 'prop') setStageHover('prop')
      return
    }
    if (stageHover !== 'none') setStageHover('none')
  }

  const clearMoveKeys = () => {
    game.keys.left = false
    game.keys.right = false
    game.keys.sprint = false
  }

  const onKeyDown = (e: KeyboardEvent<HTMLCanvasElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (e.key === 'Shift') {
      game.keys.sprint = true
      return
    }
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
    switch (key) {
      case 'ArrowLeft':
      case 'a':
        game.keys.left = true
        break
      case 'ArrowRight':
      case 'd':
        game.keys.right = true
        break
      case ' ':
      case 'ArrowUp':
      case 'w':
        game.jumpQueued = true
        break
      case 'e': {
        const near = nearbyProp(game, world === 'home')
        if (near) triggerProp(near.prop)
        break
      }
      case 'Enter':
      case 't':
        clearMoveKeys()
        openChat()
        break
      case 'f':
        snowball()
        break
      case 'b':
        clearMoveKeys()
        setBagTab('bag')
        setBagOpen(true)
        setFreshLoot(0)
        break
      case '1':
      case '2':
      case '3':
      case '4':
      case '5':
        emote(Number(key) - 1)
        break
      case 'Escape':
        if (card || emotesOpen) {
          setCard(null)
          setEmotesOpen(false)
        } else {
          e.currentTarget.blur()
        }
        break
      default:
        return
    }
    e.preventDefault()
    e.stopPropagation()
    dismissHint()
  }

  const onKeyUp = (e: KeyboardEvent<HTMLCanvasElement>) => {
    if (e.key === 'Shift') {
      game.keys.sprint = false
      return
    }
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
    if (key === 'ArrowLeft' || key === 'a') game.keys.left = false
    else if (key === 'ArrowRight' || key === 'd') game.keys.right = false
  }

  const commitName = () => {
    const next = sanitizeWorkshopName(draft)
    setName(next)
    writeStored(NAME_KEY, next)
    setEditing(false)
  }

  const cycleHat = () => {
    const next = (hat + 1) % WORKSHOP_HAT_COUNT
    customizeElf(game, { ...game.profile.appearance, outfit: next })
    writeStored(HAT_KEY, String(next))
  }

  const updateAppearance = (appearance: ElfAppearance) => {
    if (!customizeElf(game, appearance)) return
    writeStored(HAT_KEY, String(appearance.outfit))
    setVersion(n => n + 1)
    setAnnounce('Your elf appearance has been saved.')
  }

  const toggleMute = () => {
    const next = !muted
    setMuted(next)
    writeStored(MUTED_KEY, next ? '1' : '0')
  }

  const guestEvent = (event: EventView) => {
    const key = `workshop-event:${event.id}:${game.profile.device}`
    let state = guestEventsRef.current.get(key)
    if (!state) {
      try { state = JSON.parse(readStored(key) ?? 'null') ?? { baseline: game.profile.stats[event.metric], optedIn: !event.optIn } }
      catch { state = { baseline: game.profile.stats[event.metric], optedIn: !event.optIn } }
      state ??= { baseline: game.profile.stats[event.metric], optedIn: !event.optIn }
      guestEventsRef.current.set(key, state)
      writeStored(key, JSON.stringify(state))
    }
    return { key, ...state, value: state.optedIn ? Math.max(0,game.profile.stats[event.metric] - state.baseline) : 0 }
  }
  const activeEvents = events.filter(event => eventActive(event, identity?.crew ?? (readStored('workshop-guest-crew') as typeof CREWS[number] | null), eventTime))

  const profile = game.profile
  const hat = profile.appearance.outfit
  const others = Math.max(0, snapshot.roster.length - 1)
  const presence =
    link === 'live' && admission !== 'inside' ? 'Outside room' : link === 'solo'
      ? 'Your world'
      : reconnecting
        ? 'Reconnecting…'
        : link === 'offline'
        ? 'Offline'
        : link === 'joining'
          ? 'Joining…'
          : others === 0
            ? 'Just you'
            : `${others + 1} here`
  const nextUnlock = nextTreeMilestone(snapshot.total)
  const recentChat = game.chatLog.slice(-24)
  const cardInfo = cardPeer ? snapshot.roster.find((r) => r.id === cardPeer.id) : undefined
  const cardTitle = cardPeer ? displayTitleFor(cardPeer) ?? undefined : undefined
  const cardGear = cardPeer
    ? [
        cardPeer.equip.hat,
        cardPeer.equip.shirt,
        cardPeer.equip.wings,
        cardPeer.equip.mount,
        cardPeer.equip.pet,
        cardPeer.equip.trail,
        cardPeer.equip.title,
      ].flatMap((id) => {
        const def = id ? ITEM_BY_ID.get(id) : undefined
        return def ? [def] : []
      })
    : []
  const peerRoster = snapshot.roster.filter((r) => !r.self)
  const worldArt = worldArtFor(room)
  const treeProgressPct =
    nextUnlock === null
      ? 100
      : Math.min(100, Math.round((snapshot.total / Math.max(1, nextUnlock)) * 100))

  return (
    <div ref={wrapperRef} className={cn('relative', className)}>
      <button
        data-workshop-chip
        type="button"
        onClick={togglePin}
        onMouseEnter={hoverIn}
        onMouseLeave={hoverOut}
        aria-expanded={open}
        aria-label={`Workshop floor: ${snapshot.total} ornaments, ${snapshot.roster.length} elves. ${pinned ? 'Unpin' : 'Pin'} the floor open.`}
        className={cn(
          CHIP_FRAME,
          'group cursor-pointer outline-none transition-[box-shadow,transform] duration-200 hover:shadow-md focus-visible:ring-2 focus-visible:ring-primary/40 active:scale-[0.98]',
          open && 'shadow-md ring-1 ring-primary/25',
        )}
      >
        <canvas
          ref={miniRef}
          aria-hidden
          className={cn('rounded-lg', MINI_SKY)}
          style={{ width: MINI_W, height: MINI_H, imageRendering: 'pixelated' }}
        />
        <span className="flex flex-col items-start text-[10px] font-medium leading-tight">
          <span className="flex items-center gap-1 tabular-nums">
            <TreePine className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
            {snapshot.total}
          </span>
          <span className="flex items-center gap-1 tabular-nums text-muted-foreground">
            <Users className="h-3 w-3" />
            {snapshot.roster.length}
          </span>
        </span>
        {pinned && <Pin className="absolute -left-1 -top-1 h-3 w-3 rotate-45 text-primary" />}
        {attention && !open && (
          <span className="absolute -right-1 -top-1 flex h-3 w-3">
            <span className="absolute inset-0 animate-ping rounded-full bg-rose-500/70" />
            <span className="relative h-3 w-3 rounded-full bg-rose-500 ring-2 ring-background" />
          </span>
        )}
      </button>

      <div
        data-workshop-panel
        className={cn(
          'z-40 flex flex-col overflow-y-auto overscroll-contain rounded-2xl border border-border/80 bg-card text-card-foreground shadow-2xl backdrop-blur-md',
          'transition-[opacity,visibility] duration-100',
          anchor === 'titlebar' ? 'fixed w-[min(960px,calc(100vw-1.5rem))]' : 'absolute top-full inset-x-0 mt-2',
          open ? 'visible opacity-100' : 'pointer-events-none invisible opacity-0',
        )}
        style={{ ...(anchor === 'titlebar' ? panelPosition : {}), maxHeight: anchor === 'titlebar' ? 'calc(100dvh - ' + (panelPosition.top + 12) + 'px)' : 'calc(100dvh - 100px)' }}
        onMouseEnter={hoverIn}
        onMouseLeave={hoverOut}
        onFocus={() => setFocusWithin(true)}
        onBlur={onBlur}
      >
        <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">{announce}</div>

        {/* ── Tier 1: Workshop Studio Game Header ── */}
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-gradient-to-r from-primary/[0.06] via-card to-muted/35 px-3 py-2">
          {/* Left: Live Elf Avatar, Identity & Game Menus */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                clearMoveKeys()
                setBagTab('character')
                setBagOpen(true)
              }}
              title="Open My Elf fitting room"
              aria-label="Open elf portrait"
              className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-xl border border-border/80 bg-gradient-to-b from-sky-200/80 via-sky-100/60 to-background shadow-2xs outline-none transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:ring-primary/40 dark:from-slate-800 dark:via-slate-900 dark:to-slate-950"
            >
              <ElfPortrait appearance={profile.appearance} equipped={profile.equipped} size={32} />
            </button>

            {editing ? (
              <input
                autoFocus
                value={draft}
                maxLength={WORKSHOP_NAME_MAX}
                aria-label="Your elf's name"
                onChange={(e) => setDraft(e.target.value)}
                onBlur={commitName}
                onKeyDown={(e) => {
                  e.stopPropagation()
                  if (e.key === 'Enter') commitName()
                  else if (e.key === 'Escape') setEditing(false)
                }}
                className="h-7 w-32 rounded-lg border border-primary/70 bg-background px-2 text-xs font-semibold text-foreground outline-none focus:ring-2 focus:ring-primary/30"
              />
            ) : (
              <button
                type="button"
                className={cn(TOOL, 'font-bold')}
                onClick={() => {
                  setDraft(name)
                  setEditing(true)
                }}
                title="Rename your elf"
              >
                <Pencil className="h-3 w-3 opacity-65" />
                <span className="max-w-[110px] truncate">{name}</span>
              </button>
            )}

            <button
              type="button"
              className={ICON_TOOL}
              onClick={cycleHat}
              title="Cycle starter outfit colour"
              aria-label="Change outfit colour"
            >
              <span
                className="h-3 w-3 rounded-full ring-1 ring-black/20"
                style={{ background: ELF_OUTFITS[hat].hat }}
              />
            </button>

            <span aria-hidden className="mx-0.5 hidden h-4 w-px bg-border/80 sm:inline-block" />

            <button
              type="button"
              className={TOOL}
              onClick={() => {
                clearMoveKeys()
                setBagTab('character')
                setBagOpen(true)
              }}
              title="Customize your elf"
              aria-label="Customize your elf"
            >
              <Shirt className="h-3.5 w-3.5 text-primary" />
              My Elf
            </button>

            <button
              type="button"
              className={cn(
                TOOL,
                freshLoot > 0 && 'border-amber-500/60 bg-amber-500/12 text-amber-800 dark:text-amber-200',
              )}
              onClick={() => {
                clearMoveKeys()
                setBagTab('bag')
                setBagOpen(true)
                setFreshLoot(0)
              }}
              title="Open your bag (B)"
            >
              <Backpack className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              <span className="tabular-nums font-bold">{profile.bag.length}</span>
              {freshLoot > 0 && (
                <span className="rounded-full bg-amber-500 px-1.5 text-[9.5px] font-bold text-amber-950">
                  +{freshLoot}
                </span>
              )}
            </button>

            <button
              type="button"
              className={cn(
                TOOL,
                missionReady > 0 && 'border-emerald-500/50 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
              )}
              onClick={() => setMissionOpen(true)}
              title="RFID missions"
              aria-label="RFID missions"
            >
              <Radio className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              Missions
              {missionReady > 0 && (
                <span className="rounded-full bg-emerald-600 px-1.5 text-[9.5px] font-bold text-white">
                  {missionReady}
                </span>
              )}
            </button>

            <button
              type="button"
              aria-label="Friends & messages"
              className={TOOL}
              onClick={() => setFriendsOpen(true)}
            >
              <Heart className="h-3.5 w-3.5 text-rose-500" />
              Friends
              {socialBadge > 0 && (
                <span className="min-w-4 rounded-full bg-primary px-1.5 text-center text-[9.5px] font-bold leading-4 text-primary-foreground">
                  {socialBadge}
                </span>
              )}
            </button>
          </div>

          {/* Right: Floor actions, Tree & Window controls */}
          <div className="flex items-center gap-1.5">
            <div className="inline-flex items-center gap-0.5 rounded-lg border border-border/70 bg-muted/40 p-0.5">
              <button
                type="button"
                className={cn(
                  'inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground',
                  chatOpen && 'bg-primary text-primary-foreground shadow-2xs hover:bg-primary/90 hover:text-primary-foreground',
                )}
                onClick={() => (chatOpen ? closeChat(true) : openChat())}
                title="Chat (Enter)"
                aria-label="Chat"
              >
                <MessageCircle className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                className={cn(
                  'inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground',
                  emotesOpen && 'bg-primary text-primary-foreground shadow-2xs hover:bg-primary/90 hover:text-primary-foreground',
                )}
                onClick={() => {
                  setEmotesOpen((v) => !v)
                  setCard(null)
                }}
                title="Emotes (1–5)"
                aria-label="Emotes"
                aria-expanded={emotesOpen}
              >
                <Smile className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-sky-600 transition-colors hover:bg-sky-500/15 dark:text-sky-400"
                onClick={() => snowball()}
                title="Throw a snowball (F)"
                aria-label="Throw a snowball"
              >
                <Snowflake className="h-3.5 w-3.5" />
              </button>
            </div>

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  className={TOOL}
                  aria-label={`Workshop tree, ${snapshot.total} ornaments today`}
                >
                  <TreePine className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span className="font-mono font-semibold tabular-nums">{snapshot.total}</span>
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom" align="end" className="w-[300px] px-3 py-2.5">
                <div className="space-y-2 text-xs">
                  <div>
                    <div className="font-medium">
                      Today&apos;s tree: {snapshot.total} ornament{snapshot.total === 1 ? '' : 's'}
                    </div>
                    <div className="text-muted-foreground">
                      {nextUnlock === null
                        ? 'Fully decorated. Merry Christmas!'
                        : `${nextUnlock - snapshot.total} more for ${UNLOCK_NAMES[nextUnlock]} (and a gift for everyone here)`}
                    </div>
                  </div>
                  <div className="space-y-1 border-t border-border/60 pt-2">
                    {snapshot.roster.map((r) => (
                      <div key={r.id} className="flex items-center justify-between gap-3">
                        <span className="flex min-w-0 items-center gap-1 truncate">
                          {r.leader && <Crown className="h-3 w-3 shrink-0 text-amber-500" />}
                          <span
                            className="truncate"
                            style={
                              r.prestige >= 1
                                ? { color: RARITY_INFO[rarityAt(r.prestige)].color }
                                : undefined
                            }
                          >
                            {r.name}
                          </span>
                          {r.self && <span className="text-muted-foreground">(you)</span>}
                          {r.title && (
                            <span className="truncate text-[10px] text-muted-foreground">
                              · {r.title}
                            </span>
                          )}
                        </span>
                        <span className="shrink-0 tabular-nums text-muted-foreground">
                          {r.score[0]} sends · {r.score[2]} gifts
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="border-t border-border/60 pt-2 text-muted-foreground">
                    Sending tags drops a present; bigger sends roll rarer loot. Walk over a present to
                    open it and keep what&apos;s inside. Each present opened hangs an ornament, and
                    Edge process starts ring the bell.
                  </div>
                </div>
              </TooltipContent>
            </Tooltip>

            <button
              type="button"
              className={ICON_TOOL}
              onClick={toggleMute}
              title={muted ? 'Unmute sounds' : 'Mute sounds'}
              aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              className={cn(ICON_TOOL, pinned && 'border-primary/45 bg-primary/10 text-primary')}
              onClick={togglePin}
              aria-label={pinned ? 'Unpin the floor' : 'Pin the floor open'}
              aria-pressed={pinned}
              title={pinned ? 'Unpin the floor' : 'Pin the floor open'}
            >
              {pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              className={cn(ICON_TOOL, 'hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive')}
              aria-label="Close Workshop"
              title="Close Workshop"
              onClick={(e) => {
                window.clearTimeout(hoverTimer.current)
                onPinnedChange(false)
                setHovered(false)
                setFocusWithin(false)
                setChatOpen(false)
                setEmotesOpen(false)
                setCard(null)
                panelRef.current?.blur()
                e.currentTarget.blur()
              }}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </header>

        {/* ── Tier 2: World / Room Switcher, Presence & Account Strip ── */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/25 px-3 py-1.5 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex items-center gap-0.5 rounded-xl border border-border/70 bg-background/80 p-0.5">
              <button
                type="button"
                className={cn(
                  'h-6 cursor-pointer rounded-lg px-2.5 text-[11px] font-semibold transition-all',
                  world === 'anexya-general'
                    ? 'bg-primary text-primary-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
                aria-pressed={world === 'anexya-general'}
                onClick={() => onWorld('anexya-general')}
              >
                General
              </button>
              <select
                aria-label="Workshop room"
                value={world === 'home' ? '' : world}
                onChange={(e) => onWorld(e.target.value as World)}
                className={cn(
                  'h-6 max-w-[144px] cursor-pointer rounded-lg bg-transparent px-1.5 text-[11px] font-semibold outline-none focus-visible:ring-1 focus-visible:ring-primary/50',
                  world !== 'home' && world !== 'anexya-general'
                    ? 'bg-primary/12 text-primary'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {world === 'home' && <option value="">Crew rooms</option>}
                {ROOMS.map((r) => (
                  <option key={r.id} value={r.id} className="bg-popover text-popover-foreground">
                    {r.id === 'anexya-general' ? 'Crew rooms' : r.name + ' · ' + (counts[r.id] ?? 0)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className={cn(
                  'inline-flex h-6 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold transition-all',
                  world === 'home'
                    ? 'bg-primary text-primary-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
                aria-pressed={world === 'home'}
                onClick={() => onWorld('home')}
              >
                <Home className="h-3 w-3" />
                Home
              </button>
            </div>

            <span
              className="inline-flex h-6 items-center gap-1.5 rounded-full border border-border/70 bg-background/80 px-2.5 text-[10.5px] font-semibold text-muted-foreground"
              title={
                link === 'offline'
                  ? 'The Workshop server is unavailable. You can still play locally.'
                  : 'Shared cloud room'
              }
            >
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  link === 'live'
                    ? 'bg-emerald-500'
                    : link === 'solo'
                      ? 'bg-amber-500'
                      : link === 'joining'
                        ? 'bg-amber-400 animate-pulse'
                        : 'bg-muted-foreground/50',
                )}
              />
              <Users className="h-3 w-3 opacity-75" />
              {presence}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {!pending && !hintSeen && (
              <span className="hidden text-[10px] text-muted-foreground xl:inline">
                Click walk · Shift sprint · Space jump · E interact · F snowball
              </span>
            )}
            <button
              type="button"
              className={cn(
                'inline-flex h-6 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-semibold transition-colors',
                identity?.userId
                  ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300'
                  : 'border-border/75 bg-background/90 text-foreground hover:bg-accent',
              )}
              onClick={() => setAccountOpen(true)}
            >
              {identity?.userId
                ? '✓ ' + identity.crew
                : 'Guest · ' + (readStored('workshop-guest-crew') || 'Unaffiliated')}
            </button>
          </div>
        </div>

        {/* ── Living Pixel-Art Village Stage ── */}
        <div data-workshop-stage className="relative shrink-0 overflow-hidden bg-[#122a36]" style={{ height: PANEL_H }}>
        <canvas
          ref={panelRef}
          tabIndex={open ? 0 : -1}
          aria-label={`Workshop floor, ${presence}. Click an elf to trade or send a letter to their Home mailbox. Arrow keys or A and D move, Shift sprints, Space jumps, E interacts with village props, Enter chats, B opens the bag. Home has a mailbox for letters.`}
          className={cn(
            'absolute inset-0 h-full w-full outline-none',
            stageHover !== 'none' ? 'cursor-pointer' : 'cursor-default',
          )}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerLeave={() => {
            game.hoverElfId = null
            game.hoverProp = null
            setStageHover('none')
          }}
          onBlur={clearMoveKeys}
          onKeyDown={onKeyDown}
          onKeyUp={onKeyUp}
        />

        {/* Top-left floating Village Signpost + Active Buff */}
        {admission === 'inside' && (
          <div className="pointer-events-none absolute left-2.5 top-2.5 z-10 flex flex-wrap items-center gap-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-[#152832]/72 px-2.5 py-0.5 text-[10px] font-bold tracking-[0.1em] text-[#f8ecd1] shadow-sm backdrop-blur-xs">
              <Compass className="h-3 w-3 text-amber-300" />
              <span>{worldArt.label}</span>
            </div>
            {activeBuff && (
              <div
                role="status"
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/50 bg-[#2c1f19]/85 px-2.5 py-0.5 text-[10px] font-semibold text-amber-100 shadow-sm backdrop-blur-xs animate-in fade-in-0"
              >
                <Zap className="h-3 w-3 text-amber-300" />
                <span>
                  {[
                    activeBuff.speed > 1 ? `Speed ×${activeBuff.speed.toFixed(1)}` : null,
                    activeBuff.jump > 1 ? `Jump ×${activeBuff.jump.toFixed(2)}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                <span className="font-mono text-[9.5px] text-amber-200/80">{activeBuff.remainingSec}s</span>
              </div>
            )}
          </div>
        )}

        {/* Bottom-center Contextual Interactive World Prompt ([E]) */}
        {admission === 'inside' && promptProp && !mailOpen && !card && (
          <button
            type="button"
            onClick={() => triggerProp(promptProp.prop)}
            className="absolute bottom-2.5 left-1/2 z-20 inline-flex -translate-x-1/2 cursor-pointer items-center gap-1.5 rounded-full border border-amber-300/55 bg-[#291e1a]/88 px-3 py-1 text-[11px] font-semibold text-[#fff3d6] shadow-md backdrop-blur-xs transition-transform hover:scale-105 hover:bg-[#382822] animate-in fade-in-0 slide-in-from-bottom-1"
          >
            <kbd className="rounded bg-amber-300/25 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-amber-200">E</kbd>
            {promptProp.prop === 'campfire' && <Flame className="h-3 w-3 text-orange-400" />}
            {promptProp.prop === 'snowman' && <Snowflake className="h-3 w-3 text-sky-300" />}
            {promptProp.prop === 'tree' && <TreePine className="h-3 w-3 text-emerald-400" />}
            {promptProp.prop === 'mailbox' && <Mail className="h-3 w-3 text-amber-300" />}
            <span>{promptProp.label}</span>
          </button>
        )}

        {world === 'home' && (
          <button
            type="button"
            className="absolute bottom-2.5 left-2.5 z-20 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-amber-500/45 bg-card/95 px-3 text-xs font-semibold text-foreground shadow-lg backdrop-blur-sm transition-all hover:-translate-y-0.5 hover:border-amber-500/70 hover:bg-card focus-visible:ring-2 focus-visible:ring-primary/40"
            aria-label={letters.some((letter) => !letter.read) ? `Home mailbox, ${letters.filter((letter) => !letter.read).length} unread letters` : 'Home mailbox'}
            onClick={() => { setMailOpen(true); setMailClearAsk(false); setMailFocus(null); setMailComposing(false) }}
          >
            <Mail className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
            Mailbox
            {letters.some((letter) => !letter.read) && (
              <span className="rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white">
                {letters.filter((letter) => !letter.read).length}
              </span>
            )}
          </button>
        )}
        {reconnecting && world !== 'home' && (
          <div role="status" className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-2 bg-card/95 p-5 text-center text-sm backdrop-blur-xs">
            <b>Reconnecting to the Workshop…</b>
            <span className="max-w-sm text-xs text-muted-foreground">You are not in solo mode. Other elves come back when the connection does. A short blip also keeps an open trade alive.</span>
          </div>
        )}
        {admission !== 'inside' && link !== 'offline' && !reconnecting && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-card/95 p-5 text-center text-sm text-foreground backdrop-blur-xs">
            <b className="text-base">{ROOMS.find(r => r.id === room)?.name}</b>
            <span className="max-w-md text-xs text-muted-foreground">{admission === 'full' ? `This room is full (${ROOM_CAP} people). Everyone inside can see each other. Wait for someone to leave.` : admission === 'pending' ? 'Waiting outside. This room’s King must allow your knock. If no King is online, the room opens on its own.' : admission === 'denied' ? 'Your knock was denied.' : 'Knock to ask this room’s King for entry.'}</span>
            <div className="flex items-center gap-2">
              {admission !== 'pending' && admission !== 'full' && <button type="button" className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground shadow-sm hover:bg-primary/90" onClick={() => cloudRef.current?.send({ op: 'knock' })}>Knock</button>}
              <button type="button" className={cn(TOOL, 'h-8 px-3')} onClick={() => onWorld('anexya-general')}>Return to General</button>
            </div>
          </div>
        )}
        {emotesOpen && (
          <div className="absolute right-2.5 top-2.5 z-20 flex items-center gap-1 rounded-xl border border-border/70 bg-popover/95 p-1.5 shadow-elev-md backdrop-blur-sm animate-in fade-in-0 zoom-in-95">
            {EMOTES.map((em, i) => (
              <button
                key={em.name}
                type="button"
                onClick={() => emote(i)}
                title={`${em.name} (${i + 1})`}
                className="group relative grid h-9 w-9 cursor-pointer place-items-center rounded-lg outline-none transition-transform hover:scale-110 hover:bg-accent focus-visible:ring-2 focus-visible:ring-primary/50"
              >
                <PixelArt rows={em.rows} palette={em.palette} size={22} />
                <span className="absolute bottom-0.5 right-1 font-mono text-[8px] text-muted-foreground opacity-70">{i + 1}</span>
              </button>
            ))}
          </div>
        )}

        {trade?.phase === 'incoming' && (
          <div className="absolute left-1/2 top-2.5 z-20 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-sky-400/50 bg-popover/95 py-1.5 pl-3 pr-1.5 text-xs shadow-elev-md backdrop-blur-sm animate-in fade-in-0 slide-in-from-top-1">
            <ArrowLeftRight className="h-3.5 w-3.5 text-sky-500" />
            <span>
              <b>{trade.partnerName}</b> wants to trade
            </span>
            <button
              type="button"
              onClick={() => answerTrade(true)}
              className="h-6 cursor-pointer rounded-md bg-emerald-600 px-2.5 font-semibold text-white outline-none hover:bg-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              Accept
            </button>
            <button
              type="button"
              onClick={() => answerTrade(false)}
              className="h-6 cursor-pointer rounded-md px-2 text-muted-foreground outline-none hover:bg-accent focus-visible:ring-1 focus-visible:ring-primary/50"
            >
              Decline
            </button>
          </div>
        )}
        {trade?.phase === 'outgoing' && (
          <div className="absolute left-1/2 top-2.5 z-20 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-border/65 bg-popover/95 py-1.5 pl-3 pr-1.5 text-xs shadow-elev-md backdrop-blur-sm">
            <ArrowLeftRight className="h-3.5 w-3.5 animate-pulse text-sky-500" />
            <span>Asking {trade.partnerName} to trade…</span>
            <button
              type="button"
              onClick={closeTrade}
              className="h-6 cursor-pointer rounded-md px-2 text-muted-foreground outline-none hover:bg-accent focus-visible:ring-1 focus-visible:ring-primary/50"
            >
              Cancel
            </button>
          </div>
        )}
        </div>
        {admission === 'inside' && (
          <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border/65 bg-muted/25 px-3 py-1.5 text-[11px]">
            <div className="flex min-w-0 flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-2">
                <TreePine className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div className="w-24">
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-[width] duration-300"
                      style={{ width: `${treeProgressPct}%` }}
                    />
                  </div>
                </div>
                <span className="font-mono text-[10px] font-semibold text-muted-foreground tabular-nums">
                  {nextUnlock === null
                    ? `${snapshot.total} ★`
                    : `${snapshot.total}/${nextUnlock} → ${UNLOCK_NAMES[nextUnlock]}`}
                </span>
              </div>

              {peerRoster.length > 0 && (
                <div className="flex min-w-0 items-center gap-1 overflow-x-auto border-l border-border/70 pl-2.5">
                  <span className="shrink-0 text-[10px] text-muted-foreground">On floor:</span>
                  {peerRoster.slice(0, 6).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        const peer = game.peers.get(p.id)
                        if (peer) setCard((prev) => (prev?.id === peer.id ? null : { id: peer.id, x: peer.x * game.width }))
                      }}
                      className={cn(
                        'inline-flex h-5 shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2 text-[10px] font-semibold transition-colors',
                        card?.id === p.id
                          ? 'border-primary/60 bg-primary/15 text-primary'
                          : 'border-border/70 bg-background/85 text-foreground hover:bg-accent',
                      )}
                    >
                      {p.leader && <Crown className="h-2.5 w-2.5 text-amber-500" />}
                      <span className="max-w-[84px] truncate">{p.name}</span>
                    </button>
                  ))}
                  {peerRoster.length > 6 && (
                    <span className="text-[10px] text-muted-foreground">+{peerRoster.length - 6}</span>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
              <button
                type="button"
                className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-lg border border-border/70 bg-background/90 px-2 text-[10px] font-semibold text-foreground transition-colors hover:bg-accent"
                onClick={() => {
                  game.jumpQueued = true
                  game.self.manual = true
                  focusFloor()
                }}
                title={profile.equipped.wings ? 'Jump (press again mid-air to double-jump with wings!)' : 'Jump (Space)'}
              >
                <Sparkles className="h-2.5 w-2.5 text-primary" />
                {profile.equipped.wings ? 'Jump / Fly' : 'Jump'}
              </button>
              <span className="hidden items-center gap-1.5 lg:inline-flex">
                <kbd className="rounded border border-border/70 bg-background/90 px-1 py-0.5 font-mono text-[9px] text-foreground">A/D</kbd>
                <span>Walk</span>
                <kbd className="rounded border border-border/70 bg-background/90 px-1 py-0.5 font-mono text-[9px] text-foreground">Shift</kbd>
                <span>Sprint</span>
                <kbd className="rounded border border-border/70 bg-background/90 px-1 py-0.5 font-mono text-[9px] text-foreground">Space</kbd>
                <span>Jump</span>
                <kbd className="rounded border border-border/70 bg-background/90 px-1 py-0.5 font-mono text-[9px] text-foreground">E</kbd>
                <span>Interact</span>
                <kbd className="rounded border border-border/70 bg-background/90 px-1 py-0.5 font-mono text-[9px] text-foreground">F</kbd>
                <span>Snowball</span>
              </span>
            </div>
          </footer>
        )}
        {cardPeer && card && (() => {
          const target = players.find((p) => p.id === cardPeer.id)
          const bond = friendLinks.find((f) => f.userId === target?.userId || (target?.handle && f.handle === target.handle))
          const shownTitle = cardTitle?.split(' · ').filter((part) => part !== 'Secret Santa').join(' · ')
          const action = 'inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-border/70 bg-background px-3 text-xs font-semibold text-foreground outline-none transition-all hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-primary/40'
          return (
          <div
            role="dialog"
            aria-label={`${cardPeer.name}'s card`}
            className="mx-3 my-2.5 shrink-0 space-y-3 rounded-2xl border border-border/75 bg-card p-3.5 text-xs shadow-lg animate-in fade-in-0 zoom-in-95"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl border border-border/75 bg-gradient-to-b from-sky-200/80 via-sky-100/60 to-background shadow-2xs dark:from-slate-800 dark:via-slate-900 dark:to-slate-950">
                  <ElfPortrait appearance={cardPeer.appearance} equipped={cardPeer.equip} size={46} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-sm font-bold text-foreground">
                      {cardPeer.name}{cardPeer.signedIn ? ' ✓' : ''}
                    </span>
                    {cardInfo?.leader && <Crown className="h-3.5 w-3.5 shrink-0 text-amber-500" />}
                    {target?.handle && (
                      <span className="truncate rounded-md border border-border/60 bg-muted/40 px-1.5 py-0.5 font-mono text-[10.5px] text-muted-foreground">
                        @{target.handle}
                      </span>
                    )}
                    {bond?.status === 'friend' && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                        <Heart className="h-2.5 w-2.5 fill-rose-500 text-rose-500" />
                        Friends
                      </span>
                    )}
                  </div>
                  {shownTitle && (
                    <div
                      className={cn(
                        'mt-0.5 truncate text-[11px] font-semibold',
                        RARITY_TEXT[rarityAt(cardPeer.prestige)],
                      )}
                    >
                      {shownTitle}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {cardGear.length > 0 ? (
                  <div className="flex items-center gap-1">
                    {cardGear.map((def) => (
                      <span
                        key={def.id}
                        title={`${def.name} · ${RARITY_INFO[def.rarity].label}`}
                        className="grid h-8 w-8 place-items-center rounded-xl border border-border/65 bg-muted/35"
                      >
                        <ItemIcon item={def} size={22} />
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="rounded-full border border-border/60 bg-muted/30 px-2.5 py-1 text-[10.5px] text-muted-foreground">
                    Starter gear
                  </span>
                )}
                <button
                  type="button"
                  aria-label="Close player card"
                  className={ICON_TOOL}
                  onClick={() => {
                    setCard(null)
                    setLetterTo(null)
                    setLetterDraft('')
                  }}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {letterTo === cardPeer.id ? (
              <div className="space-y-2.5 rounded-xl border border-border/70 bg-muted/25 p-3">
                <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <PenLine className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                    Letter to {cardPeer.name}&apos;s Home mailbox
                  </span>
                  <span className="font-mono text-[10px] tabular-nums">
                    {letterDraft.length}/{WORKSHOP_LETTER_MAX}
                  </span>
                </div>
                <textarea
                  aria-label="Letter to peer"
                  rows={3}
                  maxLength={WORKSHOP_LETTER_MAX}
                  value={letterDraft}
                  onChange={(e) => setLetterDraft(e.target.value)}
                  placeholder={`Write to ${cardPeer.name}…`}
                  className="w-full resize-none rounded-xl border border-border/75 bg-background px-3 py-2 text-xs text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
                <div className="flex items-center justify-end gap-2">
                  <button type="button" className={action} onClick={() => { setLetterTo(null); setLetterDraft('') }}>Cancel</button>
                  <button
                    type="button"
                    className={cn(action, 'border-primary bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground')}
                    disabled={!letterDraft.trim()}
                    onClick={() => {
                      void (async () => {
                        const handle = target?.handle
                        if (!identity?.userId) { toast.info('Sign in so the letter can reach their Home mailbox.'); return }
                        if (!handle) { toast.info('They need an account. Letters are delivered to a Home mailbox.'); return }
                        try {
                          await new CloudApi(endpoint).sendLetter(handle, letterDraft)
                          toast.success(`Letter is in ${cardPeer.name}’s Home mailbox`)
                          setAnnounce(`Letter sent to ${cardPeer.name}. It waits in their Home mailbox.`)
                          setLetterTo(null); setLetterDraft(''); setCard(null)
                        } catch (err) { toast.info(err instanceof Error ? err.message : 'Could not send that letter') }
                      })()
                    }}
                  >
                    <Mail className="h-3.5 w-3.5" />
                    Send letter
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-3">
                <button
                  type="button"
                  onClick={() => startTrade(cardPeer.id)}
                  className="inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-primary px-3.5 text-xs font-semibold text-primary-foreground shadow-2xs outline-none transition-all hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  Trade
                </button>
                <button type="button" onClick={() => { emote(0); setCard(null) }} className={action}>
                  Wave
                </button>
                <button type="button" onClick={() => { snowball(cardPeer.id); setCard(null) }} className={action}>
                  Snowball
                </button>
                {cardPeer.id !== game.self.id && (
                  <>
                    <button type="button" className={action} onClick={() => { setLetterTo(cardPeer.id); setLetterDraft('') }}>
                      <Mail className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                      Write letter
                    </button>
                    <button
                      type="button"
                      className={action}
                      onClick={() => {
                        setDmTo(cardPeer.id)
                        setChatOpen(true)
                        cloudRef.current?.send({ op: 'history', to: cardPeer.id, text: '' })
                        setCard(null)
                      }}
                    >
                      <MessageCircle className="h-3.5 w-3.5 text-primary" />
                      Private message
                    </button>
                    {bond?.status === 'incoming' && (
                      <button type="button" className={action} onClick={() => { setFriendsOpen(true); setCard(null) }}>
                        <Heart className="h-3.5 w-3.5 text-rose-500" />
                        Accept friend
                      </button>
                    )}
                    {!bond && identity?.userId && target?.handle && (
                      <button
                        type="button"
                        className={action}
                        onClick={async () => {
                          const handle = target?.handle
                          if (!handle) return
                          try {
                            await new CloudApi(endpoint).friendAction('request', handle)
                            setSocialTick((n) => n + 1)
                            setFriendsOpen(true)
                            setCard(null)
                          } catch (e) {
                            toast.info(e instanceof Error ? e.message : 'Could not add friend')
                          }
                        }}
                      >
                        <Heart className="h-3.5 w-3.5 text-rose-500" />
                        Add friend
                      </button>
                    )}
                    {bond?.status === 'outgoing' && (
                      <span className="rounded-lg border border-border/60 bg-muted/40 px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                        Request sent
                      </span>
                    )}
                    {bond?.status === 'blocked' && (
                      <span className="rounded-lg border border-border/60 bg-muted/40 px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                        Blocked
                      </span>
                    )}
                  </>
                )}
                {identity && world !== 'home' && canModerate(identity, world) && (
                  <button
                    type="button"
                    className={cn(action, 'ml-auto border-destructive/40 text-destructive hover:bg-destructive/10')}
                    onClick={() => {
                      if (target)
                        cloudRef.current?.send({
                          op: 'moderate',
                          subject: target.userId ? 'user:' + target.userId : target.subject,
                          action: 'kick',
                        })
                      setCard(null)
                    }}
                  >
                    Kick to General
                  </button>
                )}
              </div>
            )}
          </div>
          )
        })()}
        {isWorkshopStaging(endpoint) && (
          <div role="status" className="shrink-0 border-b border-amber-600/50 bg-amber-400 px-3 py-1.5 text-center text-[11px] font-semibold tracking-wide text-amber-950">
            Staging — not production. Accounts, bags, and events here are separate.
          </div>
        )}
        {admission === 'inside' && activeEvents.length > 0 && (
          <div className="flex max-h-36 shrink-0 gap-2.5 overflow-x-auto border-t border-border/50 bg-primary/[0.04] px-3 py-2 text-xs">
            {activeEvents.map((event) => {
              const progress = identity?.userId ? event : { ...event, ...guestEvent(event) }
              const pct =
                event.kind !== 'announcement' && event.target > 0
                  ? Math.min(100, Math.round((progress.value / event.target) * 100))
                  : 0
              return (
                <div
                  key={event.id}
                  className="min-w-[250px] flex-1 space-y-1.5 rounded-xl border border-primary/25 bg-card p-2.5 shadow-2xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <b className="text-xs leading-tight text-foreground">{event.title}</b>
                    {event.optIn && !progress.optedIn && (
                      <button
                        type="button"
                        className="inline-flex h-6 shrink-0 cursor-pointer items-center rounded-md bg-primary px-2 text-[10.5px] font-semibold text-primary-foreground hover:bg-primary/90"
                        onClick={async () => {
                          try {
                            if (identity?.userId) {
                              await new CloudApi(endpoint).request(
                                `/events/${encodeURIComponent(event.id)}/join`,
                                {},
                              )
                              setEvents(await new CloudApi(endpoint).events())
                            } else {
                              const local = guestEvent(event)
                              const next = {
                                baseline: game.profile.stats[event.metric],
                                optedIn: true,
                              }
                              guestEventsRef.current.set(local.key, next)
                              writeStored(local.key, JSON.stringify(next))
                              setVersion((n) => n + 1)
                            }
                          } catch (e) {
                            toast.info(String(e))
                          }
                        }}
                      >
                        Join
                      </button>
                    )}
                  </div>
                  {event.body && (
                    <p className="text-[11px] leading-snug text-muted-foreground">{event.body}</p>
                  )}
                  {event.kind !== 'announcement' && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between font-mono text-[10px] text-muted-foreground">
                        <span>
                          {progress.value}/{event.target} · {event.metric}
                          {!identity?.userId ? ' · local only' : ''}
                        </span>
                        <span>{pct}%</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary transition-[width] duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  )}
                  {event.pairingStatus && (
                    <p className="text-[10.5px] font-medium text-primary">{event.pairingStatus}</p>
                  )}
                </div>
              )
            })}
          </div>
        )}

        {knocks.length > 0 && (
          <div className="flex max-h-28 shrink-0 flex-wrap items-center gap-2 overflow-y-auto border-t border-amber-400/35 bg-amber-500/10 px-3 py-2 text-xs">
            <b className="text-[11px] uppercase tracking-wider text-amber-800 dark:text-amber-200">
              Knocks
            </b>
            {knocks.map((k) => (
              <div
                key={k.subject}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border/60 bg-background/90 px-2 py-1"
              >
                <span className="font-medium">{k.name}</span>
                <button
                  type="button"
                  className="h-5 cursor-pointer rounded bg-emerald-600 px-2 text-[10px] font-semibold text-white hover:bg-emerald-500"
                  onClick={() =>
                    cloudRef.current?.send({ op: 'moderate', subject: k.subject, action: 'allow' })
                  }
                >
                  Allow
                </button>
                <button
                  type="button"
                  className="h-5 cursor-pointer rounded border border-border/60 px-2 text-[10px] text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  onClick={() =>
                    cloudRef.current?.send({ op: 'moderate', subject: k.subject, action: 'deny' })
                  }
                >
                  Deny
                </button>
              </div>
            ))}
          </div>
        )}


        {chatOpen && (() => {
          const dmPeer = dmTo ? players.find((p) => p.id === dmTo) : undefined
          const dmThread = dmTo ? dms.filter((m) => m.from === dmTo || m.to === dmTo).slice(-24) : []
          return (
            <form onSubmit={submitChat} className="shrink-0 border-t border-border/70 bg-muted/20">
              {/* Channel Header */}
              <div className="flex flex-wrap items-center gap-2 border-b border-border/60 bg-card/70 px-3.5 py-2">
                <div className="flex items-center gap-1.5">
                  <div className="grid h-6 w-6 place-items-center rounded-lg border border-primary/25 bg-primary/10 text-primary">
                    {dmTo ? <Lock className="h-3 w-3" /> : <MessageCircle className="h-3 w-3" />}
                  </div>
                  <span className="text-[11px] font-bold text-foreground">
                    {dmTo ? 'Private DM' : 'Room Chat'}
                  </span>
                </div>

                <select
                  aria-label="Chat recipient"
                  value={dmTo}
                  onChange={(e) => {
                    setDmTo(e.target.value)
                    if (e.target.value) cloudRef.current?.send({ op: 'history', to: e.target.value, text: '' })
                  }}
                  className="h-7 min-w-0 flex-1 rounded-lg border border-border/70 bg-background px-2.5 text-xs font-medium text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                >
                  <option value="">Room chat · {worldArt.label}</option>
                  {players
                    .filter((p) => p.id !== game.self.id)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        Private · {p.name} · {p.room}
                      </option>
                    ))}
                </select>

                {dmTo && (
                  <button
                    type="button"
                    className={TOOL}
                    onClick={() => setDmTo('')}
                  >
                    Back to room
                  </button>
                )}

                <button
                  type="button"
                  className={TOOL}
                  onClick={() => setFriendsOpen(true)}
                  title="Open full Friends & Direct Messages"
                >
                  <Heart className="h-3 w-3 text-rose-500" />
                  Inbox
                </button>

                <button
                  type="button"
                  className={ICON_TOOL}
                  aria-label="Close chat"
                  onClick={() => closeChat(true)}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Scrollable Bubble Message Feed */}
              <div className="max-h-44 space-y-2 overflow-y-auto px-3.5 py-2.5">
                {dmTo ? (
                  dmThread.length === 0 ? (
                    <div className="py-4 text-center text-[11.5px] text-muted-foreground">
                      <Lock className="mx-auto mb-1 h-4 w-4 text-emerald-600/70 dark:text-emerald-400/70" />
                      Start an encrypted private chat with{' '}
                      <span className="font-semibold text-foreground">{dmPeer?.name ?? 'this elf'}</span>.
                    </div>
                  ) : (
                    dmThread.map((m, i) => {
                      const mine = m.from === game.self.id
                      return (
                        <div key={i} className={cn('flex flex-col', mine ? 'items-end' : 'items-start')}>
                          <span className="mb-0.5 px-1 text-[10px] font-medium text-muted-foreground">
                            {mine ? 'You' : m.name}
                          </span>
                          <div
                            className={cn(
                              'max-w-[82%] break-words rounded-2xl px-3 py-1.5 text-xs leading-relaxed shadow-2xs',
                              mine
                                ? 'rounded-br-sm bg-primary text-primary-foreground'
                                : 'rounded-bl-sm border border-border/70 bg-card text-foreground',
                            )}
                          >
                            {m.text}
                          </div>
                        </div>
                      )
                    })
                  )
                ) : recentChat.length === 0 ? (
                  <div className="py-4 text-center text-[11.5px] text-muted-foreground">
                    No messages in {worldArt.label} yet — say hello or react with an emote below.
                  </div>
                ) : (
                  recentChat.map((line) => (
                    <div key={line.key} className={cn('flex flex-col', line.self ? 'items-end' : 'items-start')}>
                      <span
                        className={cn(
                          'mb-0.5 px-1 text-[10px] font-semibold',
                          line.self ? 'text-primary' : 'text-muted-foreground',
                        )}
                      >
                        {line.self ? 'You' : line.name}
                      </span>
                      <div
                        className={cn(
                          'max-w-[82%] break-words rounded-2xl px-3 py-1.5 text-xs leading-relaxed shadow-2xs',
                          line.self
                            ? 'rounded-br-sm bg-primary text-primary-foreground'
                            : 'rounded-bl-sm border border-border/70 bg-card text-foreground',
                        )}
                      >
                        {line.text}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Composer + Inline Quick Emotes */}
              <div className="space-y-2 border-t border-border/60 bg-card/80 px-3.5 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <span className="mr-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Quick emotes
                    </span>
                    {EMOTES.map((em, i) => (
                      <button
                        key={em.name}
                        type="button"
                        onClick={() => emote(i)}
                        title={`${em.name} (${i + 1})`}
                        className="grid h-7 w-7 cursor-pointer place-items-center rounded-lg border border-border/60 bg-background transition-all hover:scale-105 hover:border-primary/40 hover:bg-accent"
                      >
                        <PixelArt rows={em.rows} palette={em.palette} size={18} />
                      </button>
                    ))}
                  </div>
                  <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
                    {chatDraft.length}/{WORKSHOP_CHAT_MAX}
                  </span>
                </div>

                <div className="flex gap-2">
                  <input
                    autoFocus
                    value={chatDraft}
                    maxLength={WORKSHOP_CHAT_MAX}
                    aria-label="Chat message"
                    placeholder={
                      dmTo
                        ? `Message ${dmPeer?.name ?? 'elf'} privately…`
                        : `Message ${worldArt.label}… (Enter to send, Esc to close)`
                    }
                    onChange={(e) => {
                      setChatDraft(e.target.value)
                      setChatNote(null)
                    }}
                    onKeyDown={(e) => {
                      e.stopPropagation()
                      if (e.key === 'Escape') closeChat(true)
                    }}
                    className="h-9 min-w-0 flex-1 rounded-xl border border-border/75 bg-background px-3 text-xs text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                  <button
                    type="submit"
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground shadow-2xs transition-all hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-primary/40"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Send
                  </button>
                </div>
                {chatNote && (
                  <div className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                    {chatNote}
                  </div>
                )}
              </div>
            </form>
          )
        })()}


      </div>

      {/* Dedicated Modern 2-Pane Home Mailbox Studio Modal */}
      {(() => {
        const unread = letters.filter((letter) => !letter.read).length
        const shownLetters = mailFilter === 'unread' ? letters.filter((l) => !l.read) : letters
        const activeLetter =
          letters.find((letter) => letter.id === mailFocus) ??
          (!mailComposing && shownLetters.length > 0 ? shownLetters[0] : null)
        const when = (at: string) => {
          const t = Date.parse(at)
          if (!Number.isFinite(t)) return ''
          const ago = Date.now() - t
          if (ago < 60_000) return 'just now'
          if (ago < 3_600_000) return `${Math.max(1, Math.floor(ago / 60_000))}m ago`
          if (ago < 86_400_000) return `${Math.max(1, Math.floor(ago / 3_600_000))}h ago`
          return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
        }
        const fullDate = (at: string) => {
          const t = Date.parse(at)
          if (!Number.isFinite(t)) return ''
          return new Date(t).toLocaleString(undefined, {
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
          })
        }
        const closeMailbox = () => {
          setMailOpen(false)
          setMailClearAsk(false)
          setMailFocus(null)
          setMailComposing(false)
        }
        return (
          <Dialog open={mailOpen && world === 'home'} onOpenChange={(next) => !next && closeMailbox()}>
            <DialogContent
              aria-label="Home mailbox"
              className={cn(GAME_DIALOG, 'flex h-[min(580px,84dvh)] w-[calc(100vw-24px)] max-w-[820px] flex-col')}
            >
              {/* Post Office Header */}
              <div className="shrink-0 border-b border-border/70 bg-gradient-to-r from-amber-500/[0.08] via-card to-primary/[0.06] px-5 py-4 pr-12">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-amber-500/35 bg-amber-500/15 text-amber-600 dark:text-amber-300">
                      <Mail className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                        Home Post Office
                      </div>
                      <DialogTitle className="mt-0.5 flex flex-wrap items-center gap-2 text-base font-bold tracking-tight text-foreground">
                        Home Mailbox
                        {unread > 0 && (
                          <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-amber-800 dark:text-amber-200">
                            {unread} unread
                          </span>
                        )}
                      </DialogTitle>
                      <DialogDescription className="mt-0.5 text-xs text-muted-foreground">
                        {!identity?.userId
                          ? 'Sign in to receive letters from fellow elves and send mail across the workshop.'
                          : letters.length === 0
                            ? 'Your private Home postbox. Letters from friends arrive right here.'
                            : `${letters.length} letter${letters.length === 1 ? '' : 's'} in your Home postbox.`}
                      </DialogDescription>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {identity?.userId && (
                      <button
                        type="button"
                        onClick={() => {
                          setMailComposing((v) => !v)
                          setMailClearAsk(false)
                        }}
                        className={cn(
                          'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-all',
                          mailComposing
                            ? 'border border-border/75 bg-background text-foreground hover:bg-accent'
                            : 'bg-primary text-primary-foreground shadow-2xs hover:bg-primary/90',
                        )}
                      >
                        <PenLine className="h-3.5 w-3.5" />
                        {mailComposing ? 'Back to inbox' : 'Write a letter'}
                      </button>
                    )}
                    {identity?.userId && letters.length > 0 && !mailClearAsk && (
                      <button
                        type="button"
                        disabled={mailBusy}
                        onClick={() => setMailClearAsk(true)}
                        className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-border/75 bg-background px-3 text-xs font-semibold text-muted-foreground transition-colors hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Clear Confirmation Strip */}
              {mailClearAsk && (
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-destructive/30 bg-destructive/10 px-5 py-2.5 text-xs">
                  <span className="font-medium text-destructive">
                    Delete every letter in this mailbox? This cannot be undone.
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={mailBusy}
                      onClick={() => setMailClearAsk(false)}
                      className="inline-flex h-7 cursor-pointer items-center rounded-lg border border-border/70 bg-background px-3 text-xs font-semibold text-foreground hover:bg-accent"
                    >
                      Keep
                    </button>
                    <button
                      type="button"
                      disabled={mailBusy}
                      onClick={() => {
                        setMailBusy(true)
                        void new CloudApi(endpoint)
                          .clearLetters()
                          .then((next) => {
                            setLetters(next)
                            setMailFocus(null)
                            setMailClearAsk(false)
                            setAnnounce('Mailbox cleared.')
                            toast.success('Mailbox cleared')
                          })
                          .catch((err) => {
                            toast.info(err instanceof Error ? err.message : 'Could not clear the mailbox')
                          })
                          .finally(() => setMailBusy(false))
                      }}
                      className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg bg-destructive px-3 text-xs font-semibold text-destructive-foreground hover:bg-destructive/90"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete all
                    </button>
                  </div>
                </div>
              )}

              {/* 2-Pane Post Office Body */}
              {!identity?.userId ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
                  <div className="grid h-14 w-14 place-items-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-300">
                    <Mail className="h-7 w-7" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-foreground">Sign in to use your Home Mailbox</p>
                    <p className="max-w-sm text-xs text-muted-foreground">
                      Create or sign into a Workshop account so friends can deliver personal letters straight to your Home postbox.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      closeMailbox()
                      setAccountOpen(true)
                    }}
                    className="mt-1 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground shadow-sm hover:bg-primary/90"
                  >
                    Sign in to Workshop
                  </button>
                </div>
              ) : (
                <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[270px_minmax(0,1fr)]">
                  {/* Left Inbox List */}
                  <aside className="flex min-h-0 flex-col border-b border-border/65 bg-muted/20 md:border-b-0 md:border-r">
                    <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/60 px-3.5 py-2.5">
                      <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                        <Inbox className="h-3.5 w-3.5" />
                        Inbox
                      </span>
                      <div className="inline-flex rounded-lg border border-border/70 bg-background/80 p-0.5 text-[10.5px] font-semibold">
                        <button
                          type="button"
                          onClick={() => setMailFilter('all')}
                          className={cn(
                            'cursor-pointer rounded-md px-2 py-0.5 transition-colors',
                            mailFilter === 'all'
                              ? 'bg-primary text-primary-foreground'
                              : 'text-muted-foreground hover:text-foreground',
                          )}
                        >
                          All ({letters.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setMailFilter('unread')}
                          className={cn(
                            'cursor-pointer rounded-md px-2 py-0.5 transition-colors',
                            mailFilter === 'unread'
                              ? 'bg-primary text-primary-foreground'
                              : 'text-muted-foreground hover:text-foreground',
                          )}
                        >
                          Unread ({unread})
                        </button>
                      </div>
                    </div>

                    <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
                      {mailError ? (
                        <p className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-center text-xs text-amber-800 dark:text-amber-200">
                          {mailError}
                        </p>
                      ) : shownLetters.length === 0 ? (
                        <div className="py-10 text-center text-xs text-muted-foreground">
                          {mailFilter === 'unread' ? 'All caught up — no unread letters.' : 'No letters yet.'}
                        </div>
                      ) : (
                        <ul className="space-y-1.5">
                          {shownLetters.map((letter) => {
                            const selected = !mailComposing && activeLetter?.id === letter.id
                            const initial = (letter.fromName.trim()[0] ?? '?').toUpperCase()
                            return (
                              <li key={letter.id}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setMailComposing(false)
                                    setMailFocus(letter.id)
                                    setAnnounce(`Letter from ${letter.fromName}. ${letter.body}`)
                                    if (!letter.read) {
                                      void new CloudApi(endpoint).readLetter(letter.id).then(setLetters).catch(() => {})
                                    }
                                  }}
                                  className={cn(
                                    'flex w-full cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-left outline-none transition-all focus-visible:ring-2 focus-visible:ring-primary/40',
                                    selected
                                      ? 'border-primary/50 bg-primary/[0.08] shadow-2xs'
                                      : letter.read
                                        ? 'border-border/55 bg-card/70 hover:bg-accent/60'
                                        : 'border-amber-500/45 bg-amber-500/[0.08] hover:bg-amber-500/[0.12]',
                                  )}
                                >
                                  <div className="relative grid h-8 w-8 shrink-0 place-items-center rounded-full border border-border/70 bg-background text-xs font-bold text-primary">
                                    {initial}
                                    {!letter.read && (
                                      <span
                                        aria-hidden
                                        className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-amber-500 ring-2 ring-card"
                                      />
                                    )}
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-baseline justify-between gap-2">
                                      <span className="truncate text-xs font-bold text-foreground">
                                        {letter.fromName}
                                      </span>
                                      <span className="shrink-0 text-[10px] text-muted-foreground">
                                        {when(letter.at)}
                                      </span>
                                    </div>
                                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-muted-foreground">
                                      {letter.body}
                                    </p>
                                  </div>
                                </button>
                              </li>
                            )
                          })}
                        </ul>
                      )}
                    </div>
                  </aside>

                  {/* Right Letter Reader / Composer Pane */}
                  <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-background/40 p-5">
                    {mailComposing ? (
                      <div className="mx-auto flex w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-border/75 bg-card shadow-sm">
                        <div className="h-1.5 bg-gradient-to-r from-amber-400 via-primary to-amber-400" />
                        <div className="space-y-4 p-5">
                          <div>
                            <h3 className="text-sm font-bold text-foreground">Write a Workshop Letter</h3>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              Delivered straight to the recipient&apos;s Home mailbox, even while they&apos;re offline.
                            </p>
                          </div>

                          <div className="space-y-1.5">
                            <label htmlFor="mailbox-compose-to" className="text-[11px] font-semibold text-foreground">
                              Recipient @handle
                            </label>
                            <input
                              id="mailbox-compose-to"
                              value={mailTo}
                              onChange={(e) => setMailTo(e.target.value)}
                              placeholder="@username"
                              className="h-9 w-full rounded-xl border border-border/75 bg-background px-3 font-mono text-xs text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <label htmlFor="mailbox-compose-body" className="text-[11px] font-semibold text-foreground">
                                Message
                              </label>
                              <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
                                {mailBody.length}/{WORKSHOP_LETTER_MAX}
                              </span>
                            </div>
                            <textarea
                              id="mailbox-compose-body"
                              rows={5}
                              maxLength={WORKSHOP_LETTER_MAX}
                              value={mailBody}
                              onChange={(e) => setMailBody(e.target.value)}
                              placeholder="Write your note…"
                              className="w-full resize-none rounded-xl border border-border/75 bg-background p-3 text-xs leading-relaxed text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                            />
                          </div>

                          <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                              type="button"
                              disabled={mailBusy}
                              onClick={() => setMailComposing(false)}
                              className="inline-flex h-9 cursor-pointer items-center rounded-xl border border-border/75 bg-background px-3.5 text-xs font-semibold text-foreground hover:bg-accent"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={mailBusy || !mailTo.trim() || !mailBody.trim()}
                              onClick={() => {
                                setMailBusy(true)
                                void new CloudApi(endpoint)
                                  .sendLetter(mailTo.trim(), mailBody.trim())
                                  .then(() => {
                                    toast.success(`Letter delivered to @${mailTo.trim().replace(/^@/, '')}'s Home mailbox`)
                                    setAnnounce(`Letter sent to @${mailTo.trim().replace(/^@/, '')}.`)
                                    setMailTo('')
                                    setMailBody('')
                                    setMailComposing(false)
                                  })
                                  .catch((err) => {
                                    toast.info(err instanceof Error ? err.message : 'Could not send that letter')
                                  })
                                  .finally(() => setMailBusy(false))
                              }}
                              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground shadow-sm hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-45"
                            >
                              <Send className="h-3.5 w-3.5" />
                              Send letter
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : activeLetter ? (
                      <div className="flex flex-1 flex-col overflow-hidden rounded-2xl border border-border/75 bg-card shadow-sm">
                        <div className="h-1.5 shrink-0 bg-gradient-to-r from-amber-400 via-primary to-amber-400" />
                        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border/60 px-5 py-4">
                          <div className="flex items-center gap-3">
                            <div className="grid h-10 w-10 place-items-center rounded-full border border-primary/25 bg-primary/12 text-sm font-bold text-primary">
                              {(activeLetter.fromName.trim()[0] ?? '?').toUpperCase()}
                            </div>
                            <div>
                              <h3 className="text-sm font-bold text-foreground">{activeLetter.fromName}</h3>
                              <p className="text-[11px] text-muted-foreground">
                                {fullDate(activeLetter.at)} · {when(activeLetter.at)}
                              </p>
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-200">
                            <MailOpen className="h-3 w-3" />
                            Home delivery
                          </span>
                        </div>
                        <div className="min-h-[160px] flex-1 overflow-y-auto px-5 py-4">
                          <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-foreground">
                            {activeLetter.body}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center justify-between border-t border-border/60 bg-muted/20 px-5 py-3">
                          <span className="text-[11px] text-muted-foreground">
                            Saved in your Home postbox
                          </span>
                          <button
                            type="button"
                            onClick={() => setMailComposing(true)}
                            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-border/75 bg-background px-3 text-xs font-semibold text-foreground hover:bg-accent"
                          >
                            <PenLine className="h-3.5 w-3.5" />
                            Write a letter
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
                        <div className="grid h-14 w-14 place-items-center rounded-2xl border border-border/70 bg-muted/40 text-muted-foreground">
                          <Mail className="h-7 w-7" />
                        </div>
                        <div className="space-y-1">
                          <p className="text-sm font-bold text-foreground">No letters yet</p>
                          <p className="max-w-xs text-xs text-muted-foreground">
                            Friends can send you letters from your elf card or their Bag. Mail arrives right here at Home.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setMailComposing(true)}
                          className="mt-1 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground shadow-sm hover:bg-primary/90"
                        >
                          <PenLine className="h-3.5 w-3.5" />
                          Write a letter
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </DialogContent>
          </Dialog>
        )
      })()}

      <WorkshopAccount open={accountOpen} onOpenChange={setAccountOpen} identity={identity} online={online} endpoint={endpoint} name={name} profile={profile}
        onPrepare={() => flushProfile(game)}
        onAccountChanged={() => { Object.assign(game.profile,loadProfile()); onIdentityChange() }}
        onEndpoint={setEndpoint}
        onGuestCrewChange={() => setVersion(n => n+1)}
      />
      <WorkshopFriends open={friendsOpen} onOpenChange={setFriendsOpen} identity={identity} online={online} endpoint={endpoint} refreshToken={socialTick} onBadge={setSocialBadge} onSignIn={()=>setAccountOpen(true)}/>
      <WorkshopMissions open={missionOpen} onOpenChange={setMissionOpen} missions={missions} signedIn={!!identity?.userId} busy={missionBusy} onClaim={id=>void claimMission(id)}/>

      <WorkshopBag
        open={bagOpen}
        initialTab={bagTab}
        onOpenChange={setBagOpen}
        profile={profile}
        onAppearance={updateAppearance}
        locked={lockedUids(game)}
        onEquip={(slot, id) => equipFromBag(game, slot, id)}
        onTitle={(id) => chooseTitle(game, id)}
        onConsume={(uid) => {
          consumeFromBag(game, uid, net(), performance.now())
        }}
        onDrop={(uid) => {
          if (dropFromBag(game, uid, net(), performance.now())) setBagOpen(false)
        }}
        onWriteLetter={async (handle, text) => {
          if (!identity?.userId) { toast.info('Sign in so letters can reach a Home mailbox.'); return false }
          try {
            await new CloudApi(endpoint).sendLetter(handle, text)
            toast.success(`Letter delivered to @${handle.replace(/^@/, '')}’s Home mailbox`)
            setAnnounce(`Letter sent to @${handle.replace(/^@/, '')}.`)
            return true
          } catch (err) {
            toast.info(err instanceof Error ? err.message : 'Could not send that letter')
            return false
          }
        }}
      />
      <WorkshopTrade
        open={tradeView}
        session={trade}
        profile={profile}
        onOffer={(uids) => tradeOffer(game, uids, net(), performance.now())}
        onLockIn={() => tradeLockIn(game, net(), performance.now())}
        onClose={closeTrade}
      />
    </div>
  )
}
