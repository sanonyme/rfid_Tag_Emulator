import type { ReactNode } from 'react'
import { ZoomIn, ZoomOut, Maximize2, Palette } from 'lucide-react'
import { Button } from '../ui/button'
import { cn } from '@/lib/utils'

export const CODE_COLOR_THEMES = [
  { id: 'classic', label: 'Classic', fg: '#000000', bg: '#ffffff' },
  { id: 'slate', label: 'Slate', fg: '#0f172a', bg: '#f8fafc' },
  { id: 'navy', label: 'Navy', fg: '#1e3a8a', bg: '#ffffff' },
  { id: 'forest', label: 'Forest', fg: '#14532d', bg: '#ffffff' },
  { id: 'inverted', label: 'Inverted', fg: '#ffffff', bg: '#09090b' },
] as const

/**
 * Unified 2-Pane Pro Studio container shared across all 5 Generator tabs:
 * Left Configuration Rail + Right Live Dot-Grid Canvas Stage.
 */
export function GenStudioShell({
  leftHeader,
  leftBody,
  leftFooter,
  previewToolbarLeft,
  previewToolbarRight,
  previewCanvas,
  previewFooter,
  configTourId,
  previewTourId,
}: {
  leftHeader: ReactNode
  leftBody: ReactNode
  leftFooter?: ReactNode
  previewToolbarLeft: ReactNode
  previewToolbarRight?: ReactNode
  previewCanvas: ReactNode
  previewFooter?: ReactNode
  configTourId?: string
  previewTourId?: string
}) {
  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-border/60 bg-card/50 shadow-sm lg:flex-row">
      {/* Left Configuration Rail */}
      <aside
        data-tour={configTourId}
        className="flex w-full shrink-0 flex-col border-b border-border/60 bg-card/85 lg:w-[410px] xl:w-[445px] lg:border-b-0 lg:border-r min-h-0 max-h-[52vh] lg:max-h-none"
      >
        <div className="shrink-0 border-b border-border/50 px-4 py-3">
          {leftHeader}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3.5 space-y-4">
          {leftBody}
        </div>
        {leftFooter && (
          <div className="shrink-0 border-t border-border/50 bg-muted/15 px-4 py-2.5">
            {leftFooter}
          </div>
        )}
      </aside>

      {/* Right Live Canvas Stage */}
      <section
        data-tour={previewTourId}
        className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background/50"
      >
        {/* Top Studio Toolbar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/50 bg-card/70 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {previewToolbarLeft}
          </div>
          {previewToolbarRight && (
            <div className="flex flex-wrap items-center gap-1.5">
              {previewToolbarRight}
            </div>
          )}
        </div>

        {/* Precision Dot-Grid Canvas */}
        <div
          className="relative flex min-h-[260px] flex-1 overflow-auto"
          style={{
            backgroundImage:
              'radial-gradient(circle, hsl(var(--foreground) / 0.11) 1px, transparent 1px)',
            backgroundSize: '18px 18px',
          }}
        >
          {previewCanvas}
        </div>

        {previewFooter && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border/50 bg-card/75 px-4 py-2 text-[11px] text-muted-foreground">
            {previewFooter}
          </div>
        )}
      </section>
    </div>
  )
}

export function GenSectionLabel({
  title,
  action,
}: {
  title: string
  action?: ReactNode
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </span>
      {action}
    </div>
  )
}

export function GenZoomControls({
  zoom,
  onChangeZoom,
  onFit,
  min = 0.25,
  max = 2.5,
  step = 0.15,
}: {
  zoom: number
  onChangeZoom: (next: number) => void
  onFit?: () => void
  min?: number
  max?: number
  step?: number
}) {
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n * 100) / 100))
  return (
    <div className="inline-flex items-center rounded-lg border border-border/60 bg-background/80 p-0.5">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-6 w-6 rounded-md"
        onClick={() => onChangeZoom(clamp(zoom - step))}
        disabled={zoom <= min}
        title="Zoom out"
      >
        <ZoomOut className="h-3.5 w-3.5" />
      </Button>
      <button
        type="button"
        onClick={() => onChangeZoom(1)}
        className="min-w-[42px] px-1 text-center font-mono text-[10.5px] font-medium text-muted-foreground hover:text-foreground tabular-nums"
        title="Reset to 100%"
      >
        {Math.round(zoom * 100)}%
      </button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-6 w-6 rounded-md"
        onClick={() => onChangeZoom(clamp(zoom + step))}
        disabled={zoom >= max}
        title="Zoom in"
      >
        <ZoomIn className="h-3.5 w-3.5" />
      </Button>
      {onFit && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-6 w-6 rounded-md"
          onClick={onFit}
          title="Fit to viewport"
        >
          <Maximize2 className="h-3 w-3" />
        </Button>
      )}
    </div>
  )
}

export function GenColorControls({
  fg,
  bg,
  onChange,
}: {
  fg: string
  bg: string
  onChange: (next: { fg: string; bg: string }) => void
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
          <Palette className="h-3.5 w-3.5" />
          Colors
        </span>
        <div className="flex items-center gap-1.5">
          <label className="flex items-center gap-1 rounded-md border border-border/60 bg-background px-1.5 py-0.5 text-[10px] font-mono cursor-pointer" title="Foreground color">
            <input
              type="color"
              value={fg}
              onChange={(e) => onChange({ fg: e.target.value, bg })}
              className="h-3.5 w-3.5 cursor-pointer border-0 bg-transparent p-0"
            />
            <span>FG</span>
          </label>
          <label className="flex items-center gap-1 rounded-md border border-border/60 bg-background px-1.5 py-0.5 text-[10px] font-mono cursor-pointer" title="Background color">
            <input
              type="color"
              value={bg}
              onChange={(e) => onChange({ fg, bg: e.target.value })}
              className="h-3.5 w-3.5 cursor-pointer border-0 bg-transparent p-0"
            />
            <span>BG</span>
          </label>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {CODE_COLOR_THEMES.map((theme) => {
          const active = fg.toLowerCase() === theme.fg && bg.toLowerCase() === theme.bg
          return (
            <button
              key={theme.id}
              type="button"
              onClick={() => onChange({ fg: theme.fg, bg: theme.bg })}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] font-medium transition-colors',
                active
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-border/50 bg-background/70 text-muted-foreground hover:text-foreground',
              )}
            >
              <span
                className="h-2.5 w-2.5 rounded-full border border-border/60"
                style={{
                  background: `linear-gradient(135deg, ${theme.fg} 50%, ${theme.bg} 50%)`,
                }}
              />
              {theme.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
