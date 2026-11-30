import { useMemo, useState, type CSSProperties } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Radio, Radar, ShieldCheck, Activity, Zap } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ipToRadarCoord } from '@/lib/netscan-utils'
import { prefersReducedMotion } from '@/lib/motion'

export interface RadarBlip {
  id: string
  label: string
  sublabel?: string
  color: string
  isCurrentHost?: boolean
  recent?: boolean
}

interface ScanRadarStageProps {
  variant: 'radar' | 'sonar'
  /** Semantic theme accent variable: primary (RFID), success (Ping), or info (UDP). */
  accent: 'primary' | 'success' | 'info'
  active: boolean
  foundCount: number
  foundLabel: string
  /** Progress bar 0–100; pass null when no progress bar is needed. */
  percent: number | null
  progressLeftLabel?: string
  progressRightLabel?: string
  /** Current IP being probed or active listener port summary. */
  liveTargetText?: string
  /** Secondary live stat (e.g. "38.4 h/s · ETA ~4s" or "12 packets"). */
  telemetrySubtext?: string
  blips: RadarBlip[]
  selectedBlipId?: string | null
  onSelectBlip?: (id: string) => void
  /** Increment to trigger an animated outgoing probe shockwave ring (UDP sonar). */
  probePulseKey?: number
  /** Optional countdown ring ratio [0..1] for UDP listening mode. */
  countdownRatio?: number | null
}

const ACCENT_VAR: Record<ScanRadarStageProps['accent'], string> = {
  primary: 'var(--primary)',
  success: 'var(--success)',
  info: 'var(--info)',
}

export function ScanRadarStage({
  variant,
  accent,
  active,
  foundCount,
  foundLabel,
  percent,
  progressLeftLabel,
  progressRightLabel,
  liveTargetText,
  telemetrySubtext,
  blips,
  selectedBlipId,
  onSelectBlip,
  probePulseKey = 0,
  countdownRatio = null,
}: ScanRadarStageProps) {
  const accentVar = ACCENT_VAR[accent]
  const reduced = prefersReducedMotion()
  const [hoveredBlip, setHoveredBlip] = useState<RadarBlip | null>(null)

  const plottedBlips = useMemo(
    () =>
      blips.slice(0, 48).map((blip, idx) => ({
        blip,
        coord: ipToRadarCoord(blip.id, idx),
      })),
    [blips],
  )

  const showProgressBar = percent !== null || active
  const clampedPercent = percent == null ? 0 : Math.min(100, Math.max(0, percent))
  const countdownCircumference = 2 * Math.PI * 66

  const sweepActive = `conic-gradient(from 0deg, transparent 0deg, transparent 265deg, hsl(${accentVar} / 0.06) 295deg, hsl(${accentVar} / 0.30) 354deg, hsl(${accentVar} / 0.92) 360deg)`
  const sweepIdle = `conic-gradient(from 0deg, transparent 0deg, transparent 295deg, hsl(${accentVar} / 0.10) 356deg, hsl(${accentVar} / 0.32) 360deg)`

  const accentColor = `hsl(${accentVar})`
  const accentSoftBg = `hsl(${accentVar} / 0.12)`
  const accentSoftBorder = `hsl(${accentVar} / 0.38)`
  const accentGlow = `hsl(${accentVar} / 0.16)`

  return (
    <div
      className="relative overflow-hidden rounded-2xl border border-border/60 bg-gradient-to-br from-card via-card to-muted/45 p-3.5 text-foreground shadow-sm"
      style={{ '--radar-accent': accentColor } as CSSProperties}
    >
      {/* Subtle theme-aware dot-grid backdrop */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: 'radial-gradient(circle, hsl(var(--foreground) / 0.10) 1px, transparent 1px)',
          backgroundSize: '14px 14px',
        }}
      />
      {/* Ambient theme glow that intensifies while scanning */}
      <div
        aria-hidden
        className="pointer-events-none absolute -left-10 -top-10 h-44 w-44 rounded-full blur-3xl transition-opacity duration-500"
        style={{
          background: accentGlow,
          opacity: active ? 1 : 0.45,
        }}
      />

      <div className="relative z-10 flex items-center gap-3.5">
        {/* ── Circular Radar / Sonar Scope ── */}
        <div
          className="relative h-[138px] w-[138px] shrink-0 select-none"
          onMouseLeave={() => setHoveredBlip(null)}
        >
          {/* Outer scope rim (adapts to light, dark, and custom themes) */}
          <div className="absolute inset-0 overflow-hidden rounded-full border border-border/80 bg-background/90 shadow-inner">
            {/* Concentric range rings & crosshairs (SVG) */}
            <svg
              viewBox="0 0 140 140"
              className="absolute inset-0 h-full w-full"
              aria-hidden
            >
              <circle cx="70" cy="70" r="66" fill="none" stroke="hsl(var(--foreground) / 0.14)" strokeWidth="1" />
              <circle cx="70" cy="70" r="48" fill="none" stroke="hsl(var(--foreground) / 0.13)" strokeWidth="1" strokeDasharray="3 3" />
              <circle cx="70" cy="70" r="30" fill="none" stroke="hsl(var(--foreground) / 0.12)" strokeWidth="1" />
              <circle cx="70" cy="70" r="14" fill="none" stroke="hsl(var(--foreground) / 0.14)" strokeWidth="1" />
              <line x1="70" y1="4" x2="70" y2="136" stroke="hsl(var(--foreground) / 0.10)" strokeWidth="1" />
              <line x1="4" y1="70" x2="136" y2="70" stroke="hsl(var(--foreground) / 0.10)" strokeWidth="1" />
              {/* Countdown arc for UDP Sonar */}
              {variant === 'sonar' && countdownRatio !== null && (
                <circle
                  cx="70"
                  cy="70"
                  r="66"
                  fill="none"
                  stroke={accentColor}
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeDasharray={countdownCircumference}
                  strokeDashoffset={countdownCircumference * (1 - Math.max(0, Math.min(1, countdownRatio)))}
                  transform="rotate(-90 70 70)"
                  style={{ transition: 'stroke-dashoffset 0.35s linear' }}
                />
              )}
            </svg>

            {/* Rotating conical sweep beam (Radar variant) */}
            {variant === 'radar' && (
              <div
                aria-hidden
                className={cn(
                  'pointer-events-none absolute inset-0 rounded-full transition-opacity duration-300',
                  active ? 'lan-radar-sweep opacity-100' : 'lan-radar-sweep-idle opacity-50',
                )}
                style={{
                  background: active ? sweepActive : sweepIdle,
                }}
              />
            )}

            {/* Expanding concentric sonar rings when active */}
            {active && (
              <>
                <span
                  aria-hidden
                  className="lan-sonar-ring pointer-events-none absolute inset-0 rounded-full border-2"
                  style={{ borderColor: `hsl(${accentVar} / 0.45)` }}
                />
                <span
                  aria-hidden
                  className="lan-sonar-ring pointer-events-none absolute inset-0 rounded-full border"
                  style={{ borderColor: `hsl(${accentVar} / 0.40)`, animationDelay: '1.3s' }}
                />
                {variant === 'sonar' && (
                  <span
                    aria-hidden
                    className="lan-sonar-ring pointer-events-none absolute inset-0 rounded-full border"
                    style={{ borderColor: `hsl(${accentVar} / 0.38)`, animationDelay: '0.65s' }}
                  />
                )}
              </>
            )}

            {/* Outgoing UDP probe shockwave burst */}
            {probePulseKey > 0 && (
              <span
                key={`probe-${probePulseKey}`}
                aria-hidden
                className="lan-probe-burst pointer-events-none absolute inset-0 rounded-full border-2"
                style={{
                  borderColor: accentColor,
                  boxShadow: `0 0 16px hsl(${accentVar} / 0.7)`,
                }}
              />
            )}

            {/* Center transceiver hub */}
            <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
              {active && (
                <span
                  className="lan-blip-ping absolute -inset-1.5 rounded-full"
                  style={{ backgroundColor: accentColor }}
                />
              )}
              <div
                className="relative flex h-5 w-5 items-center justify-center rounded-full border border-border/80 bg-card shadow-xs"
                style={active ? { borderColor: accentSoftBorder } : undefined}
              >
                {variant === 'sonar' ? (
                  <Radio
                    className="h-3 w-3"
                    style={{ color: active ? accentColor : 'hsl(var(--muted-foreground))' }}
                  />
                ) : accent === 'primary' ? (
                  <ShieldCheck
                    className="h-3 w-3"
                    style={{ color: active ? accentColor : 'hsl(var(--muted-foreground))' }}
                  />
                ) : (
                  <Radar
                    className="h-3 w-3"
                    style={{ color: active ? accentColor : 'hsl(var(--muted-foreground))' }}
                  />
                )}
              </div>
            </div>

            {/* Live Discovered Device Blips */}
            {plottedBlips.map(({ blip, coord }) => {
              const leftPct = 50 + coord.x * 46
              const topPct = 50 + coord.y * 46
              const selected = selectedBlipId === blip.id
              return (
                <button
                  key={blip.id}
                  type="button"
                  onClick={() => onSelectBlip?.(blip.id)}
                  onMouseEnter={() => setHoveredBlip(blip)}
                  onFocus={() => setHoveredBlip(blip)}
                  title={`${blip.label}${blip.sublabel ? ` — ${blip.sublabel}` : ''}`}
                  style={{
                    left: `${leftPct}%`,
                    top: `${topPct}%`,
                  }}
                  className="group absolute -translate-x-1/2 -translate-y-1/2 p-1.5 focus:outline-none"
                >
                  {(blip.recent || selected || blip.isCurrentHost) && (
                    <span
                      className="lan-blip-ping pointer-events-none absolute inset-0.5 rounded-full"
                      style={{ backgroundColor: blip.color }}
                    />
                  )}
                  <span
                    className={cn(
                      'relative block rounded-full transition-transform duration-150 group-hover:scale-150',
                      selected || blip.isCurrentHost
                        ? 'h-2.5 w-2.5 ring-2 ring-foreground'
                        : 'h-2 w-2 ring-1 ring-background/80',
                    )}
                    style={{
                      backgroundColor: blip.color,
                      boxShadow: `0 0 7px ${blip.color}`,
                    }}
                  />
                </button>
              )
            })}
          </div>

          {/* Floating hovered blip readout pill */}
          <AnimatePresence>
            {hoveredBlip && (
              <motion.div
                key={hoveredBlip.id}
                initial={reduced ? false : { opacity: 0, y: 4, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 2 }}
                transition={{ duration: 0.14 }}
                className="pointer-events-none absolute -bottom-2 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-md border border-border/80 bg-popover px-2 py-0.5 text-[10px] text-popover-foreground shadow-md"
              >
                <span className="font-mono font-semibold">{hoveredBlip.label}</span>
                {hoveredBlip.sublabel && (
                  <span className="ml-1.5 text-muted-foreground">{hoveredBlip.sublabel}</span>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* ── Live Telemetry Readout ── */}
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
                !active && foundCount === 0 && 'border-border/70 bg-muted/60 text-muted-foreground',
              )}
              style={
                active
                  ? {
                      borderColor: accentSoftBorder,
                      backgroundColor: accentSoftBg,
                      color: accentColor,
                    }
                  : foundCount > 0
                    ? {
                        borderColor: 'hsl(var(--success) / 0.38)',
                        backgroundColor: 'hsl(var(--success) / 0.12)',
                        color: 'hsl(var(--success))',
                      }
                    : undefined
              }
            >
              <span
                className={cn('h-1.5 w-1.5 rounded-full', active && 'animate-pulse')}
                style={{
                  backgroundColor: active
                    ? accentColor
                    : foundCount > 0
                      ? 'hsl(var(--success))'
                      : 'hsl(var(--muted-foreground))',
                }}
              />
              {active ? (variant === 'sonar' ? 'Listening' : 'Sweeping') : foundCount > 0 ? 'Ready' : 'Standby'}
            </span>
            {blips.length > 48 && (
              <span className="font-mono text-[9.5px] text-muted-foreground">48/{blips.length} plotted</span>
            )}
          </div>

          {/* Animated found counter */}
          <div className="flex items-baseline gap-2">
            <motion.span
              key={foundCount}
              initial={reduced ? false : { scale: 1.18, opacity: 0.7 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="font-mono text-2xl font-bold leading-none tracking-tight text-foreground tabular-nums"
            >
              {foundCount}
            </motion.span>
            <span className="truncate text-xs text-muted-foreground">{foundLabel}</span>
          </div>

          {/* Live sweeping IP / active listener ticker */}
          <div className="flex items-center gap-1.5 rounded-lg border border-border/60 bg-background/80 px-2 py-1 text-[11px] font-mono">
            {active ? (
              <Activity className="h-3 w-3 shrink-0 animate-pulse" style={{ color: accentColor }} />
            ) : (
              <Zap className="h-3 w-3 shrink-0 text-muted-foreground" />
            )}
            <span className="truncate text-foreground">
              {liveTargetText || (active ? 'Scanning network…' : 'Idle — configure & start')}
            </span>
          </div>

          {telemetrySubtext && (
            <p className="truncate font-mono text-[10.5px] text-muted-foreground tabular-nums">
              {telemetrySubtext}
            </p>
          )}
        </div>
      </div>

      {/* ── Bottom Shimmering Progress Strip ── */}
      {showProgressBar && (
        <div className="relative z-10 mt-3 space-y-1">
          <div className="flex items-center justify-between text-[10.5px] font-mono text-muted-foreground tabular-nums">
            <span className="truncate">{progressLeftLabel ?? (active ? 'Active sweep' : 'Completed')}</span>
            <span className="shrink-0 font-medium text-foreground">
              {progressRightLabel ?? (percent !== null ? `${clampedPercent}%` : '')}
            </span>
          </div>
          <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-muted/90">
            <div
              className="relative h-full rounded-full transition-all duration-200"
              style={{
                width: `${percent !== null ? clampedPercent : active ? 100 : 0}%`,
                background: `linear-gradient(90deg, hsl(${accentVar} / 0.8), ${accentColor})`,
              }}
            >
              {active && (
                <div
                  aria-hidden
                  className="lan-progress-shimmer absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/55 to-transparent"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
