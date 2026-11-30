import { getNextCronDate, validateCronExpression } from './automation-cron'
import type { AutomationTrigger } from './automation-types'

export interface CalendarOccurrence {
  triggerId: string
  triggerName: string
  triggerType: 'cron' | 'interval'
  at: number
  dayIndex: number // 0 (Mon) .. 6 (Sun)
}

export interface ScheduleCalendarWeek {
  weekStartMs: number
  weekEndMs: number
  occurrences: CalendarOccurrence[]
  frequentIntervals: AutomationTrigger[]
  nextTenRuns: { triggerName: string; at: number }[]
}

export function startOfWeekMonday(refDate: Date): Date {
  const d = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate(), 0, 0, 0, 0)
  const day = d.getDay() // 0 Sun .. 6 Sat
  const diff = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + diff)
  return d
}

export function buildScheduleCalendarWeek(
  triggers: AutomationTrigger[],
  weekStart: Date,
  now: Date = new Date(),
): ScheduleCalendarWeek {
  const weekStartMs = weekStart.getTime()
  const weekEndMs = weekStartMs + 7 * 86_400_000
  const occurrences: CalendarOccurrence[] = []
  const frequentIntervals: AutomationTrigger[] = []
  const nextTenRuns: { triggerName: string; at: number }[] = []

  for (const t of triggers) {
    if (!t.enabled) continue

    if (t.type === 'cron' && t.cronExpression?.trim()) {
      const check = validateCronExpression(t.cronExpression)
      if (!check.valid) continue

      let cursor = new Date(weekStartMs - 60_000)
      let count = 0
      while (count < 500) {
        const next = getNextCronDate(t.cronExpression, cursor)
        if (!next || next.getTime() >= weekEndMs) break
        const ts = next.getTime()
        if (ts >= weekStartMs) {
          occurrences.push({
            triggerId: t.id,
            triggerName: t.name,
            triggerType: 'cron',
            at: ts,
            dayIndex: Math.min(6, Math.max(0, Math.floor((ts - weekStartMs) / 86_400_000))),
          })
          count++
        }
        cursor = next
      }

      // Upcoming runs from `now`
      let upCursor = new Date(now.getTime())
      for (let i = 0; i < 10; i++) {
        const next = getNextCronDate(t.cronExpression, upCursor)
        if (!next) break
        nextTenRuns.push({ triggerName: t.name, at: next.getTime() })
        upCursor = next
      }
    } else if (t.type === 'interval') {
      const sec = Math.max(5, t.intervalSeconds || 60)
      if (sec < 900) {
        frequentIntervals.push(t)
      } else {
        const stepMs = sec * 1000
        let ts = weekStartMs
        let count = 0
        while (ts < weekEndMs && count < 500) {
          occurrences.push({
            triggerId: t.id,
            triggerName: t.name,
            triggerType: 'interval',
            at: ts,
            dayIndex: Math.min(6, Math.max(0, Math.floor((ts - weekStartMs) / 86_400_000))),
          })
          ts += stepMs
          count++
        }
      }
      nextTenRuns.push({ triggerName: t.name, at: now.getTime() + sec * 1000 })
    }
  }

  occurrences.sort((a, b) => a.at - b.at)
  nextTenRuns.sort((a, b) => a.at - b.at)

  return {
    weekStartMs,
    weekEndMs,
    occurrences,
    frequentIntervals,
    nextTenRuns: nextTenRuns.slice(0, 10),
  }
}

