import { memo, type ReactNode } from 'react'
import { Check, Lock } from 'lucide-react'
import { cn } from '@/lib/utils'
import { RARITY_INFO, type ItemDef, type Rarity } from '@/lib/workshop-items'
import { RARITY_PILL } from './workshop-theme'

/** Subtle chamfer kept exported for backward compatibility with existing consumers. */
export const PIXEL_CLIP = 'none'

/** Unified modern theme-native Workshop modal shell (adapts to Light, Dark & custom themes). */
export const GAME_DIALOG =
  'max-h-[88dvh] gap-0 overflow-hidden rounded-2xl border border-border/75 bg-card p-0 text-card-foreground shadow-2xl [&>button:last-child]:right-3.5 [&>button:last-child]:top-3.5 [&>button:last-child]:rounded-lg [&>button:last-child]:p-1.5 [&>button:last-child]:text-muted-foreground [&>button:last-child:hover]:bg-accent [&>button:last-child:hover]:text-foreground'

type PixelArtProps = {
  rows: readonly string[]
  palette: Readonly<Record<string, string>>
  size: number
  silhouette?: boolean
  className?: string
}

/** Pixel sprite as crisp SVG, centred in a square box. Runs of one colour merge into a single rect. */
export const PixelArt = memo(function PixelArt({ rows, palette, size, silhouette = false, className }: PixelArtProps) {
  const w = rows[0]?.length ?? 1
  const h = rows.length
  const side = Math.max(w, h)
  const rects: ReactNode[] = []
  rows.forEach((row, y) => {
    let x = 0
    while (x < row.length) {
      const ch = row[x]
      let end = x + 1
      while (end < row.length && row[end] === ch) end++
      const color = palette[ch]
      if (color) {
        rects.push(
          <rect
            key={`${x}-${y}`}
            x={x}
            y={y}
            width={end - x}
            height={1}
            fill={silhouette ? 'currentColor' : color}
            opacity={silhouette ? 0.22 : 1}
          />,
        )
      }
      x = end
    }
  })
  return (
    <svg
      viewBox={`${(w - side) / 2} ${(h - side) / 2} ${side} ${side}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      aria-hidden
      className={cn('shrink-0', className)}
    >
      {rects}
    </svg>
  )
})

export function ItemIcon({ item, size, silhouette, className }: { item: ItemDef; size: number; silhouette?: boolean; className?: string }) {
  return <PixelArt rows={item.sprite} palette={item.palette} size={size} silhouette={silhouette} className={className} />
}

export function RarityTag({ rarity, className }: { rarity: Rarity; className?: string }) {
  const { label } = RARITY_INFO[rarity]
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.07em]',
        RARITY_PILL[rarity],
        className,
      )}
    >
      {label}
    </span>
  )
}

type SlotProps = {
  item: ItemDef
  count?: number
  size?: number
  selected?: boolean
  equipped?: boolean
  locked?: boolean
  silhouette?: boolean
  dim?: boolean
  title?: string
  onClick?: () => void
}

export function ItemSlot({ item, count = 1, size = 54, selected, equipped, locked, silhouette, dim, title, onClick }: SlotProps) {
  const color = RARITY_INFO[item.rarity].color
  const style = {
    width: size,
    height: size,
    background: silhouette ? undefined : `radial-gradient(circle at 50% 35%, ${color}24, transparent 74%)`,
    borderColor: selected ? undefined : silhouette ? undefined : `${color}66`,
  }
  const baseClass = cn(
    'relative grid shrink-0 place-items-center rounded-xl border bg-background/85 text-muted-foreground shadow-2xs transition-all duration-150',
    silhouette && 'border-dashed border-border/60 bg-muted/40',
    selected && 'border-primary ring-2 ring-primary/30 bg-primary/5',
    dim && 'opacity-40',
  )
  const body = (
    <>
      <ItemIcon item={item} size={Math.round(size * 0.66)} silhouette={silhouette} className="drop-shadow-[0_2px_0_rgba(0,0,0,0.16)]" />
      {silhouette && (
        <span aria-hidden className="absolute inset-0 grid place-items-center text-xs font-bold text-muted-foreground/70">
          ?
        </span>
      )}
      {count > 1 && (
        <span
          aria-hidden
          className="absolute bottom-1 right-1 rounded-md bg-foreground/85 px-1 text-[9.5px] font-bold leading-4 tabular-nums text-background shadow-2xs"
        >
          ×{count}
        </span>
      )}
      {equipped && (
        <span
          aria-hidden
          className="absolute left-1 top-1 grid h-4 w-4 place-items-center rounded-full bg-primary text-primary-foreground shadow-2xs"
        >
          <Check className="h-2.5 w-2.5" />
        </span>
      )}
      {locked && (
        <span aria-hidden className="absolute right-1 top-1 rounded-full bg-sky-500/20 p-0.5 text-sky-600 dark:text-sky-300">
          <Lock className="h-2.5 w-2.5" />
        </span>
      )}
    </>
  )
  if (!onClick) {
    return (
      <div title={title ?? item.name} className={baseClass} style={style}>
        {body}
      </div>
    )
  }
  return (
    <button
      type="button"
      title={title ?? item.name}
      aria-label={title ?? item.name}
      onClick={onClick}
      className={cn(
        baseClass,
        'cursor-pointer outline-none hover:-translate-y-0.5 hover:shadow-md focus-visible:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-primary/50 active:translate-y-0',
      )}
      style={style}
    >
      {body}
    </button>
  )
}

export function EmptySlot({ size = 54, label }: { size?: number; label?: string }) {
  return (
    <div
      className="grid shrink-0 place-items-center rounded-xl border border-dashed border-border/70 bg-muted/30 text-[10px] font-medium text-muted-foreground"
      style={{ width: size, height: size }}
    >
      {label}
    </div>
  )
}

export function PixelButton({
  children,
  onClick,
  disabled,
  tone = 'plain',
  className,
  title,
}: {
  children: ReactNode
  onClick?: () => void
  disabled?: boolean
  tone?: 'plain' | 'go' | 'warn' | 'gold'
  className?: string
  title?: string
}) {
  const tones = {
    plain:
      'border border-border/75 bg-background text-foreground hover:bg-accent hover:text-accent-foreground shadow-2xs',
    go:
      'border border-primary bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm',
    warn:
      'border border-destructive/35 bg-destructive/10 text-destructive hover:bg-destructive/15',
    gold:
      'border border-amber-500/60 bg-amber-500 text-amber-950 hover:bg-amber-400 shadow-sm',
  }
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold outline-none transition-all focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-45',
        tones[tone],
        className,
      )}
    >
      {children}
    </button>
  )
}
