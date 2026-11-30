import { useMemo, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Clock } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog'
import { Button } from '../ui/button'
import { buildScheduleCalendarWeek, startOfWeekMonday } from '@/lib/automation-schedule-calendar'
import type { AutomationTrigger } from '@/lib/automation-types'

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export function ScheduleCalendarDialog({
  open,
  onOpenChange,
  triggers,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  triggers: AutomationTrigger[]
}) {
  const [weekOffset, setWeekOffset] = useState(0)

  const weekStart = useMemo(() => {
    const base = startOfWeekMonday(new Date())
    base.setDate(base.getDate() + weekOffset * 7)
    return base
  }, [weekOffset])

  const cal = useMemo(
    () => buildScheduleCalendarWeek(triggers, weekStart),
    [triggers, weekStart],
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[85vh] flex flex-col p-0 gap-0 overflow-hidden">
        <DialogHeader className="p-4 pr-14 border-b border-border/50 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <DialogTitle className="flex items-center gap-2 text-base">
                <CalendarDays className="h-4 w-4 text-primary" />
                Schedule Calendar
              </DialogTitle>
              <DialogDescription className="text-xs">
                Enabled cron triggers and intervals (≥15m shown per occurrence; frequent intervals summarized).
              </DialogDescription>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button type="button" size="icon" variant="outline" className="h-7 w-7" onClick={() => setWeekOffset((w) => w - 1)}>
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => setWeekOffset(0)}>
                This week
              </Button>
              <Button type="button" size="icon" variant="outline" className="h-7 w-7" onClick={() => setWeekOffset((w) => w + 1)}>
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {cal.frequentIntervals.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs">
              <Clock className="h-3.5 w-3.5 text-amber-500 shrink-0" />
              <span className="font-medium">Frequent intervals (&lt;15m):</span>
              {cal.frequentIntervals.map((t) => (
                <span key={t.id} className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[11px]">
                  {t.name} (every {t.intervalSeconds || 60}s)
                </span>
              ))}
            </div>
          )}

          <div className="grid grid-cols-7 gap-2">
            {DAY_NAMES.map((dayName, dayIdx) => {
              const dayDate = new Date(cal.weekStartMs + dayIdx * 86_400_000)
              const dayItems = cal.occurrences.filter((o) => o.dayIndex === dayIdx)
              return (
                <div key={dayName} className="flex flex-col rounded-lg border border-border/50 bg-muted/10 min-h-[180px] overflow-hidden">
                  <div className="border-b border-border/40 bg-muted/25 px-2 py-1.5 text-center">
                    <div className="text-[11px] font-semibold">{dayName}</div>
                    <div className="text-[10px] text-muted-foreground">
                      {dayDate.toLocaleDateString([], { month: 'short', day: 'numeric' })}
                    </div>
                  </div>
                  <div className="flex-1 space-y-1 p-1.5 overflow-y-auto max-h-56">
                    {dayItems.length === 0 ? (
                      <div className="py-4 text-center text-[10px] text-muted-foreground">—</div>
                    ) : (
                      dayItems.slice(0, 40).map((item, idx) => (
                        <div
                          key={`${item.triggerId}-${idx}`}
                          className="rounded border border-primary/25 bg-primary/10 px-1.5 py-1 text-[10px]"
                          title={`${item.triggerName} at ${new Date(item.at).toLocaleString()}`}
                        >
                          <div className="font-mono font-semibold text-primary">
                            {new Date(item.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </div>
                          <div className="truncate text-foreground/90">{item.triggerName}</div>
                        </div>
                      ))
                    )}
                    {dayItems.length > 40 && (
                      <div className="text-center text-[10px] text-muted-foreground">+{dayItems.length - 40} more</div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          <div className="rounded-lg border border-border/50 bg-muted/10 p-3 space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Next 10 Fire Times
            </div>
            {cal.nextTenRuns.length === 0 ? (
              <div className="text-xs text-muted-foreground">No active scheduled triggers</div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                {cal.nextTenRuns.map((r, i) => (
                  <div key={i} className="flex items-center justify-between gap-2 rounded bg-background/60 px-2.5 py-1 border border-border/40">
                    <span className="truncate font-medium">{r.triggerName}</span>
                    <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                      {new Date(r.at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="p-3 border-t border-border/50 bg-muted/10 shrink-0">
          <Button type="button" size="sm" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

