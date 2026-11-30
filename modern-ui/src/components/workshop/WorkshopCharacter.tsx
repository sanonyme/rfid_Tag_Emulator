import { useEffect, useId, useRef, useState } from 'react'
import {
  Check,
  Eye,
  EyeOff,
  FlipHorizontal2,
  Footprints,
  Palette,
  RotateCcw,
  Scissors,
  Shirt,
  Shuffle,
  Sparkles,
  User,
  Wind,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  BASE_OUTFITS,
  HAIR_COLORS,
  HAIR_STYLES,
  SKIN_TONES,
  parseElfAppearance,
  type ElfAppearance,
  type HairStyle,
} from '@/lib/workshop-appearance'
import { ITEM_BY_ID, RARITY_INFO, type WearableKind } from '@/lib/workshop-items'
import type { WorkshopProfile } from '@/lib/workshop-profile'
import { drawElf, drawItem, itemHeight } from './workshop-draw'
import { ItemIcon, PixelButton } from './workshop-ui'

const HAIR_NAMES: Record<HairStyle, string> = {
  short: 'Short crop',
  swept: 'Side sweep',
  curly: 'Curly',
  bob: 'Bob',
  long: 'Long hair',
  braids: 'Braids',
  bald: 'No hair',
}

type PreviewMotion = 'idle' | 'walk' | 'fly'

type PortraitProps = {
  appearance: ElfAppearance
  equipped?: Partial<Record<WearableKind, string | null>>
  size?: number
  dir?: 1 | -1
  motion?: PreviewMotion
  className?: string
}

const HOVER_PETS = new Set(['mini-drone', 'satellite'])

/** Renders the workshop elf (with all visual wearables) on a crisp pixel canvas. */
export function ElfPortrait({
  appearance,
  equipped,
  size = 160,
  dir = 1,
  motion = 'idle',
  className,
}: PortraitProps) {
  const ref = useRef<HTMLCanvasElement>(null)
  const hatId = equipped?.hat ?? null
  const shirtId = equipped?.shirt ?? null
  const wingsId = equipped?.wings ?? null
  const mountId = equipped?.mount ?? null
  const petId = equipped?.pet ?? null

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!ctx || !canvas) return
    const side = Math.max(32, Math.round(size))
    canvas.width = side
    canvas.height = side

    const hatItem = hatId ? ITEM_BY_ID.get(hatId) ?? null : null
    const shirtItem = shirtId ? ITEM_BY_ID.get(shirtId) ?? null : null
    const wingsItem = wingsId ? ITEM_BY_ID.get(wingsId) ?? null : null
    const mountItem = mountId ? ITEM_BY_ID.get(mountId) ?? null : null
    const petItem = petId ? ITEM_BY_ID.get(petId) ?? null : null

    const paintFrame = (t: number) => {
      ctx.clearRect(0, 0, side, side)
      ctx.imageSmoothingEnabled = false
      const px = Math.max(1, Math.floor(side / (mountItem ? 27 : 24)))
      const groundY = Math.round(side * 0.85)
      const cx = Math.round(side / 2)

      // Snow floor pad
      ctx.fillStyle = '#9db9c2'
      ctx.fillRect(Math.round(side * 0.14), groundY + 1, Math.round(side * 0.72), 3)
      ctx.fillStyle = '#f0f7f5'
      ctx.fillRect(Math.round(side * 0.19), groundY - 1, Math.round(side * 0.62), 2)

      const flying = motion === 'fly'
      const walking = motion === 'walk'
      const lift = flying ? Math.round(px * (2.6 + Math.sin(t * 5.2) * 1.1)) : 0
      const ride = mountItem && mountItem.kind === 'mount' ? Math.round(itemHeight(mountItem, px) * 0.44) : 0

      if (petItem && !petItem.mount) {
        const petX = cx - dir * Math.round(px * 8.2)
        const petHover = HOVER_PETS.has(petItem.id)
          ? Math.round(px * 3.5 + Math.sin(t * 4.2) * px)
          : walking
            ? Math.round(Math.abs(Math.sin(t * 9)) * px)
            : 0
        drawItem(ctx, petItem, petX, groundY - petHover, Math.max(1, Math.floor(px * 0.85)), dir === -1, t)
      }

      if (mountItem && mountItem.kind === 'mount') {
        const rumble = walking && lift === 0 ? Math.round(Math.sin(t * 22) * 0.6) : 0
        const mountFlip = mountItem.id === 'john-deer-tractor' ? dir === 1 : dir === -1
        drawItem(ctx, mountItem, cx, groundY - lift + rumble, px, mountFlip, t)
      }

      drawElf(
        ctx,
        {
          px,
          x: cx,
          groundY,
          lift,
          dir,
          outfit: appearance.outfit,
          appearance,
          pose: walking ? 'stepA' : 'idle',
          walkPhase: walking ? (t * 1.35) % 1 : 0,
          bigHat: false,
          hatItem,
          shirtItem,
          wingsItem,
          ride,
          label: null,
          trim: null,
          self: true,
          bell: 0,
        },
        t,
        true,
      )
    }

    paintFrame(2.4)
    if (motion === 'idle' || typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
      return
    }
    let raf = 0
    const start = performance.now()
    const loop = (now: number) => {
      paintFrame((now - start) / 1000)
      raf = window.requestAnimationFrame(loop)
    }
    raf = window.requestAnimationFrame(loop)
    return () => window.cancelAnimationFrame(raf)
  }, [appearance, hatId, shirtId, wingsId, mountId, petId, size, dir, motion])

  const hair = HAIR_COLORS[appearance.hairColor] ?? HAIR_COLORS[0]
  return (
    <canvas
      ref={ref}
      width={size}
      height={size}
      role="img"
      aria-label={`${appearance.gender === 'female' ? 'Female' : 'Male'} workshop elf, ${HAIR_NAMES[appearance.hairStyle].toLowerCase()}, ${hair.name.toLowerCase()} hair`}
      className={cn('block shrink-0 [image-rendering:pixelated]', className)}
      style={{ width: size, height: size }}
    />
  )
}

type CharacterProps = {
  profile: WorkshopProfile
  onAppearance: (appearance: ElfAppearance) => void
  onEquip: (slot: WearableKind, itemId: string | null) => void
  /** Bag entry UIDs reserved by an open trade. */
  locked: ReadonlySet<string>
}

const sectionCard = 'rounded-2xl border border-border/65 bg-card p-4 shadow-2xs'
const choice = 'cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold outline-none transition-all focus-visible:ring-2 focus-visible:ring-primary/40'
const chosen = 'border-primary bg-primary/10 text-primary ring-1 ring-primary/20 shadow-2xs'
const unchosen = 'border-border/70 bg-background/70 text-foreground/85 hover:border-border hover:bg-accent/60'
const legend = 'mb-2.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground'

export function WorkshopCharacterPanel({ profile, onAppearance, onEquip, locked }: CharacterProps) {
  const [draft, setDraft] = useState(() => parseElfAppearance(profile.appearance))
  const [savedMessage, setSavedMessage] = useState('')
  const [previewDir, setPreviewDir] = useState<1 | -1>(1)
  const [previewMotion, setPreviewMotion] = useState<PreviewMotion>('idle')
  const [hideGearPreview, setHideGearPreview] = useState(false)
  const capId = useId()

  useEffect(() => {
    setDraft(parseElfAppearance(profile.appearance))
  }, [profile.appearance])

  const saved = parseElfAppearance(profile.appearance)
  const changed = JSON.stringify(draft) !== JSON.stringify(saved)
  const edit = <K extends keyof ElfAppearance>(key: K, value: ElfAppearance[K]) => {
    setDraft((current) => ({ ...current, [key]: value }))
    setSavedMessage('')
  }

  const randomize = () => {
    const pick = <T,>(arr: readonly T[]) => arr[Math.floor(Math.random() * arr.length)]
    setDraft({
      gender: Math.random() < 0.5 ? 'male' : 'female',
      skin: Math.floor(Math.random() * SKIN_TONES.length),
      hairStyle: pick(HAIR_STYLES),
      hairColor: Math.floor(Math.random() * HAIR_COLORS.length),
      outfit: Math.floor(Math.random() * BASE_OUTFITS.length),
      starterHat: Math.random() < 0.35,
    })
    setSavedMessage('')
  }

  const hat = profile.equipped.hat ? ITEM_BY_ID.get(profile.equipped.hat) : undefined
  const shirt = profile.equipped.shirt ? ITEM_BY_ID.get(profile.equipped.shirt) : undefined
  const wings = profile.equipped.wings ? ITEM_BY_ID.get(profile.equipped.wings) : undefined
  const pet = profile.equipped.pet ? ITEM_BY_ID.get(profile.equipped.pet) : undefined
  const mount = profile.equipped.mount ? ITEM_BY_ID.get(profile.equipped.mount) : undefined
  const trail = profile.equipped.trail ? ITEM_BY_ID.get(profile.equipped.trail) : undefined
  const titleItem = profile.equipped.title ? ITEM_BY_ID.get(profile.equipped.title) : undefined
  const hasVisualGear = !!(hat || shirt || wings || pet || mount)

  const isReserved = (itemId: string) => {
    const entries = profile.bag.filter((entry) => entry.item === itemId)
    return entries.length > 0 && entries.every((entry) => locked.has(entry.uid))
  }

  const wornSlots: Array<{ slot: WearableKind; label: string; item: typeof hat; fallback: string }> = [
    { slot: 'hat', label: 'Head', item: hat, fallback: draft.starterHat ? 'Starter cap' : 'Hair showing' },
    { slot: 'shirt', label: 'Top', item: shirt, fallback: `${BASE_OUTFITS[draft.outfit].name} workwear` },
    { slot: 'wings', label: 'Wings', item: wings, fallback: 'No wings' },
    ...(mount ? [{ slot: 'mount' as const, label: 'Mount', item: mount, fallback: '' }] : []),
    ...(pet ? [{ slot: 'pet' as const, label: 'Pet', item: pet, fallback: '' }] : []),
    ...(trail ? [{ slot: 'trail' as const, label: 'Trail', item: trail, fallback: '' }] : []),
    ...(titleItem ? [{ slot: 'title' as const, label: 'Title', item: titleItem, fallback: '' }] : []),
  ]

  return (
    <div className="grid gap-5 bg-background/40 p-5 sm:grid-cols-[276px_minmax(0,1fr)]">
      {/* ── Left Sticky Interactive Stage Rail ── */}
      <aside className="flex flex-col gap-3.5 self-start rounded-2xl border border-border/70 bg-card p-4 shadow-sm sm:sticky sm:top-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
            <Scissors className="h-3.5 w-3.5 text-primary" aria-hidden />
            <span>Avatar Studio</span>
          </div>
          <button
            type="button"
            onClick={randomize}
            title="Shuffle a random look (preview only)"
            className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-border/70 bg-background px-2 text-[11px] font-semibold text-foreground outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <Shuffle className="h-3 w-3 text-primary" aria-hidden />
            Shuffle
          </button>
        </div>

        {/* Theme-Adaptive Living Preview Stage */}
        <div className="relative flex flex-col items-center overflow-hidden rounded-2xl border border-border/65 bg-gradient-to-b from-sky-100 via-sky-50/80 to-slate-100/90 px-2.5 pb-2.5 pt-3 dark:from-[#162936] dark:via-[#1e3746] dark:to-[#13222b]">
          {changed && (
            <span className="absolute left-2.5 top-2.5 rounded-full bg-amber-500/20 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-amber-800 ring-1 ring-amber-500/40 dark:text-amber-200">
              Unsaved
            </span>
          )}
          <button
            type="button"
            onClick={() => setPreviewDir((d) => (d === 1 ? -1 : 1))}
            title="Flip elf direction"
            aria-label="Flip elf direction"
            className="absolute right-2.5 top-2.5 grid h-7 w-7 cursor-pointer place-items-center rounded-lg border border-border/60 bg-background/80 text-foreground shadow-2xs backdrop-blur-xs outline-none transition-colors hover:bg-background focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <FlipHorizontal2 className="h-3.5 w-3.5" aria-hidden />
          </button>

          <ElfPortrait
            appearance={draft}
            equipped={hideGearPreview ? {} : profile.equipped}
            dir={previewDir}
            motion={previewMotion}
            size={172}
            className="-mb-1"
          />

          <div className="mt-2 flex w-full items-center gap-1 rounded-xl border border-border/55 bg-background/85 p-1 shadow-2xs backdrop-blur-xs">
            {([
              ['idle', 'Idle', null],
              ['walk', 'Walk', Footprints],
              ['fly', 'Jump / Fly', Wind],
            ] as const).map(([mode, label, Icon]) => (
              <button
                key={mode}
                type="button"
                aria-pressed={previewMotion === mode}
                onClick={() => setPreviewMotion(mode)}
                className={cn(
                  'inline-flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg px-1.5 py-1 text-[10.5px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary/40',
                  previewMotion === mode
                    ? 'bg-primary text-primary-foreground shadow-2xs'
                    : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                )}
              >
                {Icon && <Icon className="h-3 w-3" aria-hidden />}
                {label}
              </button>
            ))}
          </div>
        </div>

        {hasVisualGear && (
          <button
            type="button"
            aria-pressed={hideGearPreview}
            onClick={() => setHideGearPreview((v) => !v)}
            className={cn(
              'flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary/40',
              hideGearPreview
                ? 'border-primary/50 bg-primary/10 text-primary'
                : 'border-border/65 bg-background text-muted-foreground hover:bg-accent hover:text-foreground',
            )}
          >
            {hideGearPreview ? <Eye className="h-3.5 w-3.5" aria-hidden /> : <EyeOff className="h-3.5 w-3.5" aria-hidden />}
            {hideGearPreview ? 'Show equipped gear' : 'Preview base look only'}
          </button>
        )}

        {/* Active Gear Loadout */}
        <div className="border-t border-border/60 pt-3">
          <div className="mb-2 flex items-center justify-between text-[11px] font-bold text-foreground">
            <span className="flex items-center gap-1.5">
              <Shirt className="h-3.5 w-3.5 text-primary" aria-hidden />
              Wearing now
            </span>
            <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[10px] font-medium text-muted-foreground">
              {wornSlots.filter((s) => s.item).length} active
            </span>
          </div>
          <div className="space-y-1.5">
            {wornSlots.map(({ slot, label, item, fallback }) => (
              <div
                key={slot}
                className={cn(
                  'flex min-h-10 items-center gap-2.5 rounded-xl border px-2.5 py-1.5',
                  item ? 'border-border/70 bg-background' : 'border-border/45 bg-muted/25',
                )}
              >
                {item ? (
                  <ItemIcon item={item} size={26} />
                ) : (
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-muted text-[10px] text-muted-foreground">
                    —
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-wider text-muted-foreground">
                    <span>{label}</span>
                    {item && (
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ background: RARITY_INFO[item.rarity].color }}
                        aria-hidden
                      />
                    )}
                  </div>
                  <div className="truncate text-[11px] font-semibold leading-4 text-foreground">
                    {item?.name ?? fallback}
                  </div>
                </div>
                {item && (
                  <button
                    type="button"
                    disabled={isReserved(item.id)}
                    onClick={() => onEquip(slot, null)}
                    aria-label={`Take off ${item.name}`}
                    className="cursor-pointer rounded-lg border border-border/70 bg-muted/50 px-2 py-0.5 text-[10px] font-semibold text-foreground outline-none transition-colors hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Off
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </aside>

      {/* ── Right Customization Studio Cards ── */}
      <div className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold tracking-tight text-foreground">
              <Sparkles className="h-4 w-4 text-primary" aria-hidden />
              Customize your elf
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Every haircut, tone, and fitted garment adapts cleanly to both silhouettes.
            </p>
          </div>
          <span className="rounded-full border border-border/65 bg-card px-3 py-1 text-[11px] font-semibold text-foreground shadow-2xs">
            {HAIR_NAMES[draft.hairStyle]} · {HAIR_COLORS[draft.hairColor].name}
          </span>
        </div>

        {/* Card 1: Body & Skin */}
        <div className={cn(sectionCard, 'space-y-4')}>
          <fieldset>
            <legend className={legend}>
              <span className="inline-flex items-center gap-1.5">
                <User className="h-3.5 w-3.5 text-primary" aria-hidden />
                Elf silhouette
              </span>
              <span className="font-normal normal-case tracking-normal text-foreground">
                {draft.gender === 'female' ? 'Female' : 'Male'}
              </span>
            </legend>
            <div className="grid grid-cols-2 gap-2.5">
              {(['male', 'female'] as const).map((gender) => (
                <button
                  key={gender}
                  type="button"
                  aria-pressed={draft.gender === gender}
                  onClick={() => edit('gender', gender)}
                  className={cn(
                    choice,
                    'flex items-center justify-center gap-2 py-2.5',
                    draft.gender === gender ? chosen : unchosen,
                  )}
                >
                  {draft.gender === gender && <Check className="h-3.5 w-3.5" aria-hidden />}
                  {gender === 'male' ? 'Male' : 'Female'}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className={legend}>
              <span>Skin tone</span>
              <span className="rounded-full bg-muted px-2 py-0.5 font-semibold normal-case tracking-normal text-foreground">
                {SKIN_TONES[draft.skin].name}
              </span>
            </legend>
            <div className="flex flex-wrap gap-2.5">
              {SKIN_TONES.map((skin, i) => (
                <button
                  key={skin.name}
                  type="button"
                  title={skin.name}
                  aria-label={`Skin: ${skin.name}`}
                  aria-pressed={draft.skin === i}
                  onClick={() => edit('skin', i)}
                  className={cn(
                    'grid h-9 w-9 cursor-pointer place-items-center rounded-xl border-2 outline-none transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-card',
                    draft.skin === i ? 'border-primary ring-2 ring-primary/25' : 'border-black/15 dark:border-white/15',
                  )}
                  style={{ background: skin.base, boxShadow: `inset 0 -8px 0 ${skin.shadow}` }}
                >
                  {draft.skin === i && (
                    <Check className="h-4 w-4 text-white [filter:drop-shadow(0_1px_2px_rgba(0,0,0,0.5))]" aria-hidden />
                  )}
                </button>
              ))}
            </div>
          </fieldset>
        </div>

        {/* Card 2: Hair Studio (all 7 cuts including Curly!) */}
        <div className={cn(sectionCard, 'space-y-4')}>
          <fieldset>
            <legend className={legend}>
              <span className="inline-flex items-center gap-1.5">
                <Scissors className="h-3.5 w-3.5 text-primary" aria-hidden />
                Haircut
              </span>
              <span className="rounded-full bg-muted px-2 py-0.5 font-semibold normal-case tracking-normal text-foreground">
                {HAIR_NAMES[draft.hairStyle]}
              </span>
            </legend>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {HAIR_STYLES.map((style) => {
                const active = draft.hairStyle === style
                return (
                  <button
                    key={style}
                    type="button"
                    aria-label={`Haircut: ${HAIR_NAMES[style]}`}
                    aria-pressed={active}
                    onClick={() => edit('hairStyle', style)}
                    className={cn(
                      choice,
                      'relative flex flex-col items-center gap-1 px-2 py-2',
                      active ? chosen : unchosen,
                    )}
                  >
                    {active && (
                      <span
                        aria-hidden
                        className="absolute right-1.5 top-1.5 grid h-4 w-4 place-items-center rounded-full bg-primary text-primary-foreground"
                      >
                        <Check className="h-2.5 w-2.5" />
                      </span>
                    )}
                    <ElfPortrait appearance={{ ...draft, starterHat: false, hairStyle: style }} size={54} />
                    <span className="text-[11px] font-semibold leading-4">{HAIR_NAMES[style]}</span>
                  </button>
                )
              })}
            </div>
          </fieldset>

          <fieldset>
            <legend className={legend}>
              <span className="inline-flex items-center gap-1.5">
                <Palette className="h-3.5 w-3.5 text-primary" aria-hidden />
                Hair color
              </span>
              <span className="rounded-full bg-muted px-2 py-0.5 font-semibold normal-case tracking-normal text-foreground">
                {HAIR_COLORS[draft.hairColor].name}
              </span>
            </legend>
            <div className="flex flex-wrap gap-2.5">
              {HAIR_COLORS.map((hair, i) => (
                <button
                  key={hair.name}
                  type="button"
                  title={hair.name}
                  aria-label={`Hair color: ${hair.name}`}
                  aria-pressed={draft.hairColor === i}
                  onClick={() => edit('hairColor', i)}
                  className={cn(
                    'grid h-9 w-9 cursor-pointer place-items-center rounded-xl border-2 outline-none transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-card',
                    draft.hairColor === i ? 'border-primary ring-2 ring-primary/25' : 'border-black/15 dark:border-white/15',
                  )}
                  style={{
                    background: hair.color,
                    boxShadow: `inset 0 -8px 0 ${hair.shadow}, inset 0 3px 0 ${hair.highlight}`,
                  }}
                >
                  {draft.hairColor === i && (
                    <Check className="h-4 w-4 text-white [filter:drop-shadow(0_1px_2px_rgba(0,0,0,0.5))]" aria-hidden />
                  )}
                </button>
              ))}
            </div>
          </fieldset>
        </div>

        {/* Card 3: Starter Uniform & Cap */}
        <div className={cn(sectionCard, 'space-y-3.5')}>
          <fieldset>
            <legend className={legend}>
              <span className="inline-flex items-center gap-1.5">
                <Shirt className="h-3.5 w-3.5 text-primary" aria-hidden />
                Starter workwear
              </span>
              <span className="rounded-full bg-muted px-2 py-0.5 font-semibold normal-case tracking-normal text-foreground">
                {BASE_OUTFITS[draft.outfit].name}
              </span>
            </legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {BASE_OUTFITS.map((outfit, i) => (
                <button
                  key={outfit.name}
                  type="button"
                  aria-pressed={draft.outfit === i}
                  onClick={() => edit('outfit', i)}
                  className={cn(choice, 'flex items-center gap-2.5 text-left', draft.outfit === i ? chosen : unchosen)}
                >
                  <span
                    aria-hidden
                    className="block h-6 w-5 shrink-0 rounded-md border border-black/20 border-t-[7px] shadow-2xs"
                    style={{ background: outfit.coat, borderTopColor: outfit.hat }}
                  />
                  <span className="truncate text-xs">{outfit.name}</span>
                </button>
              ))}
            </div>
            {shirt && (
              <p className="mt-2 text-[11px] text-muted-foreground">
                Wearing <strong className="text-foreground">{shirt.name}</strong> — take it off or toggle base look preview to see your starter coat.
              </p>
            )}
          </fieldset>

          <div className="rounded-xl border border-border/65 bg-muted/30 px-3.5 py-3">
            <label htmlFor={capId} className="flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-foreground">
              <input
                id={capId}
                type="checkbox"
                checked={draft.starterHat}
                onChange={(event) => edit('starterHat', event.target.checked)}
                className="h-4 w-4 rounded accent-primary"
              />
              Wear a starter cap
            </label>
            <p className="mt-1 pl-6 text-[11px] leading-relaxed text-muted-foreground">
              {hat
                ? `Your equipped ${hat.name} takes priority. Take it off to show your hair or starter cap.`
                : 'Turn off to show your full hairstyle on the workshop floor.'}
            </p>
          </div>
        </div>

        {/* Sticky Save Footer */}
        <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-2.5 rounded-2xl border border-border/75 bg-card/95 px-4 py-3 shadow-md backdrop-blur-md">
          <PixelButton
            tone="go"
            disabled={!changed}
            onClick={() => {
              onAppearance({ ...draft })
              setSavedMessage('Look saved. See you on the floor!')
            }}
          >
            <Check className="h-3.5 w-3.5" aria-hidden />
            Save look
          </PixelButton>
          <PixelButton
            disabled={!changed}
            onClick={() => {
              setDraft(saved)
              setSavedMessage('')
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden />
            Reset changes
          </PixelButton>
          <span role="status" aria-live="polite" className="ml-auto text-xs font-medium text-muted-foreground">
            {savedMessage || (changed ? 'Preview · unsaved changes' : 'Your current look')}
          </span>
        </div>
      </div>
    </div>
  )
}
