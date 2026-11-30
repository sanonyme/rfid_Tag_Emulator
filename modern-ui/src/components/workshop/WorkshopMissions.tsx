import { CheckCircle2, Clock, Gift, Loader2, Lock, Radio, Server, Smartphone } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { ITEM_BY_ID } from '@/lib/workshop-items'
import {
  RFID_MISSIONS,
  missionPeriod,
  missionRewardName,
  type MissionMetric,
  type MissionView,
} from '@/lib/workshop-missions'
import { cn } from '@/lib/utils'
import { RARITY_TEXT } from './workshop-theme'
import { GAME_DIALOG, ItemIcon, PixelButton, RarityTag } from './workshop-ui'

const metricIcon: Record<MissionMetric, typeof Radio> = {
  tags: Radio,
  fixed: Server,
  handheld: Smartphone,
}
const metricLabel: Record<MissionMetric, string> = {
  tags: 'RFID tags',
  fixed: 'Fixed runs',
  handheld: 'Handheld runs',
}

function resetLabel(iso: string) {
  const ms = Date.parse(iso) - Date.now()
  if (ms <= 0) return 'Refreshing…'
  const hours = Math.ceil(ms / 3600000)
  return hours < 24 ? `Resets in ${hours}h` : `Resets in ${Math.ceil(hours / 24)}d`
}

export function WorkshopMissions({
  open,
  onOpenChange,
  missions,
  signedIn,
  busy,
  onClaim,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  missions: MissionView[]
  signedIn: boolean
  busy: string | null
  onClaim: (id: string) => void
}) {
  const fallback = RFID_MISSIONS.map((mission) => {
    const period = missionPeriod(mission.cadence)
    return {
      ...mission,
      periodKey: period.key,
      value: 0,
      claimed: false,
      ready: false,
      resetAt: period.resetAt,
    }
  })
  const rows = missions.length ? missions : fallback
  const ready = rows.filter((mission) => mission.ready).length
  const claimedCount = rows.filter((mission) => mission.claimed).length

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn(GAME_DIALOG, 'flex w-[calc(100vw-24px)] max-w-[880px] flex-col')}>
        {/* Unified Studio Header */}
        <div className="shrink-0 border-b border-border/70 bg-gradient-to-r from-primary/[0.08] via-card to-emerald-500/[0.07] px-5 py-4 pr-12">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-primary/25 bg-primary/12 text-primary">
                <Radio className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Zeus Workshop · Field Objectives
                </div>
                <DialogTitle className="mt-0.5 flex flex-wrap items-center gap-2 text-base font-bold tracking-tight text-foreground">
                  RFID Mission Board
                  {ready > 0 && (
                    <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                      {ready} ready to claim
                    </span>
                  )}
                </DialogTitle>
                <DialogDescription className="mt-0.5 text-xs text-muted-foreground">
                  Complete real Fixed and Handheld emulator work. Progress tracks successful send runs and RFID tags transmitted.
                </DialogDescription>
              </div>
            </div>
            <span className="inline-flex h-7 items-center rounded-full border border-border/70 bg-background/80 px-3 font-mono text-[11px] font-semibold text-foreground tabular-nums">
              {claimedCount}/{rows.length} claimed
            </span>
          </div>
        </div>

        {/* Scrollable Mission Content */}
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-5">
          {!signedIn && (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-900 dark:text-amber-200">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
              <span className="leading-relaxed">
                Sign in to start mission baselines, sync progress between devices, and claim rewards. Guest RFID activity still drops presents on the floor normally.
              </span>
            </div>
          )}

          {(['daily', 'weekly'] as const).map((cadence) => {
            const list = rows.filter((mission) => mission.cadence === cadence)
            return (
              <section key={cadence} className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-foreground">
                    {cadence} missions
                  </h3>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-muted/40 px-2.5 py-0.5 text-[10.5px] font-medium text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    {resetLabel(list[0]?.resetAt ?? new Date().toISOString())}
                  </span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                  {list.map((mission) => (
                    <MissionCard
                      key={mission.id}
                      mission={mission}
                      signedIn={signedIn}
                      busy={busy === mission.id}
                      claimLocked={busy !== null}
                      onClaim={onClaim}
                    />
                  ))}
                </div>
              </section>
            )
          })}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function MissionCard({
  mission,
  signedIn,
  busy,
  claimLocked,
  onClaim,
}: {
  mission: MissionView
  signedIn: boolean
  busy: boolean
  claimLocked: boolean
  onClaim: (id: string) => void
}) {
  const Icon = metricIcon[mission.metric]
  const item = ITEM_BY_ID.get(mission.rewardItem)
  const percent = Math.min(100, Math.round((mission.value / mission.target) * 100))

  return (
    <article
      className={cn(
        'flex flex-col rounded-2xl border p-4 transition-all',
        mission.ready
          ? 'border-emerald-500/50 bg-emerald-500/[0.06] shadow-sm ring-1 ring-emerald-500/15'
          : mission.claimed
            ? 'border-border/60 bg-muted/20 opacity-80'
            : 'border-border/70 bg-background/85 hover:border-border',
      )}
    >
      <div className="flex items-start gap-2.5">
        <div
          className={cn(
            'grid h-9 w-9 shrink-0 place-items-center rounded-xl border',
            mission.ready || mission.claimed
              ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
              : 'border-primary/20 bg-primary/10 text-primary',
          )}
        >
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <h4 className="text-xs font-bold leading-4 text-foreground">{mission.title}</h4>
          <span className="text-[10.5px] font-medium text-muted-foreground">
            {metricLabel[mission.metric]}
          </span>
        </div>
      </div>

      <p className="mt-2.5 text-[11.5px] leading-relaxed text-muted-foreground">
        {mission.description}
      </p>

      {/* Progress bar */}
      <div className="mt-3.5 space-y-1.5">
        <div className="flex justify-between font-mono text-[10.5px] font-semibold tabular-nums text-foreground">
          <span>
            {mission.value.toLocaleString()}/{mission.target.toLocaleString()}
          </span>
          <span className="text-muted-foreground">{percent}%</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-muted">
          <div
            className={cn(
              'h-full rounded-full transition-[width] duration-300',
              mission.ready || mission.claimed
                ? 'bg-emerald-500'
                : 'bg-primary',
            )}
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>

      {/* Reward Preview */}
      <div className="mt-3.5 flex items-center gap-2.5 rounded-xl border border-border/60 bg-muted/25 p-2.5">
        {item && (
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border/60 bg-background/90">
            <ItemIcon item={item} size={28} />
          </div>
        )}
        <div className="min-w-0 space-y-0.5">
          <p className="truncate text-[9.5px] font-semibold uppercase tracking-wider text-muted-foreground">
            Reward
          </p>
          <p className={cn('truncate text-xs font-semibold', item ? RARITY_TEXT[item.rarity] : 'text-foreground')}>
            {missionRewardName(mission)}
          </p>
          {item && <RarityTag rarity={item.rarity} className="text-[9px]" />}
        </div>
      </div>

      {/* Claim Action */}
      <div className="mt-auto pt-3.5">
        {mission.claimed ? (
          <div className="flex h-9 items-center justify-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/12 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Claimed
          </div>
        ) : (
          <PixelButton
            tone={mission.ready ? 'go' : 'plain'}
            className="w-full"
            disabled={!signedIn || !mission.ready || claimLocked}
            onClick={() => onClaim(mission.id)}
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Gift className="h-3.5 w-3.5" />}
            {mission.ready ? 'Claim reward' : 'In progress'}
          </PixelButton>
        )}
      </div>
    </article>
  )
}
