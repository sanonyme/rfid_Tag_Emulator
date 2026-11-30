import { KeyRound, Fingerprint, Link2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Skeleton } from '../ui/skeleton'
import type { ColumnInfo } from './db-tab-shared'

function KeyBadge({ keyType }: { keyType: string }) {
  if (keyType === 'PRI') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/12 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
        <KeyRound className="h-2.5 w-2.5" /> PRI
      </span>
    )
  }
  if (keyType === 'UNI') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-purple-500/35 bg-purple-500/12 px-2 py-0.5 text-[10px] font-semibold text-purple-700 dark:text-purple-300">
        <Fingerprint className="h-2.5 w-2.5" /> UNI
      </span>
    )
  }
  if (keyType === 'MUL') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
        <Link2 className="h-2.5 w-2.5" /> MUL
      </span>
    )
  }
  return <span className="text-muted-foreground/45">–</span>
}

function StructureSkeleton() {
  return (
    <div className="flex-1 space-y-2 overflow-hidden px-4 py-3" aria-busy>
      <div className="flex gap-2 pb-1.5">
        {Array.from({ length: 7 }).map((_, i) => (
          <Skeleton key={i} className="h-6 flex-1 rounded-lg opacity-80" />
        ))}
      </div>
      {Array.from({ length: 8 }).map((_, r) => (
        <div key={r} className="flex gap-2" style={{ opacity: Math.max(0.25, 1 - r * 0.08) }}>
          {Array.from({ length: 7 }).map((_, c) => (
            <Skeleton key={c} className="h-7 flex-1 rounded-lg" />
          ))}
        </div>
      ))}
    </div>
  )
}

export function DbStructureTable({
  structure,
  loading,
}: {
  structure: ColumnInfo[]
  loading: boolean
}) {
  if (loading) return <StructureSkeleton />

  return (
    <div className="flex-1 overflow-auto bg-background/40">
      <table className="w-full border-collapse text-sm">
        <thead className="sticky top-0 z-10">
          <tr className="bg-muted/95 shadow-[0_1px_0_hsl(var(--border))] backdrop-blur-md">
            {['Column', 'Type', 'Null', 'Key', 'Default', 'Extra', 'Comment'].map((h) => (
              <th key={h} className="px-3.5 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {structure.map((col) => (
            <tr key={col.name} className="border-b border-border/40 transition-colors even:bg-muted/[0.16] hover:bg-accent/45">
              <td className="px-3.5 py-2 font-mono text-xs font-semibold text-foreground">
                <span className="flex items-center gap-1.5">
                  {col.key === 'PRI' && <KeyRound className="h-3 w-3 shrink-0 text-amber-500" />}
                  {col.name}
                </span>
              </td>
              <td className="px-3.5 py-2 font-mono text-xs font-medium text-sky-700 dark:text-sky-400">
                {col.type}
              </td>
              <td className="px-3.5 py-2 text-xs">
                <span
                  className={cn(
                    'inline-flex rounded-md border px-1.5 py-px font-mono text-[10px] font-semibold',
                    col.nullable
                      ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                      : 'border-border/60 bg-muted/40 text-muted-foreground',
                  )}
                >
                  {col.nullable ? 'YES' : 'NO'}
                </span>
              </td>
              <td className="px-3.5 py-2 text-xs">
                <KeyBadge keyType={col.key} />
              </td>
              <td className="px-3.5 py-2 font-mono text-xs">
                {col.defaultValue === null || col.defaultValue === undefined ? (
                  <span className="inline-flex items-center rounded-md border border-border/60 bg-muted/60 px-1.5 py-px text-[10px] font-medium italic tracking-wide text-muted-foreground">
                    NULL
                  </span>
                ) : (
                  col.defaultValue
                )}
              </td>
              <td className="px-3.5 py-2 font-mono text-xs text-muted-foreground">{col.extra || '–'}</td>
              <td className="px-3.5 py-2 text-xs text-muted-foreground">{col.comment || '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
