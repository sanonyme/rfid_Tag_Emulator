import { useMemo, useState } from 'react'
import { BarChart3, TrendingUp, PieChart } from 'lucide-react'
import { cn } from '@/lib/utils'

type ChartKind = 'bar' | 'line' | 'pie'

const PALETTE = [
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#f43f5e',
  '#8b5cf6',
  '#06b6d4',
  '#ec4899',
  '#84cc16',
]

export function DbResultChart({
  columns,
  rows,
}: {
  columns: string[]
  rows: Record<string, unknown>[]
}) {
  const numericCols = useMemo(
    () =>
      columns.filter((c) => {
        let count = 0
        for (const r of rows.slice(0, 50)) {
          const v = r[c]
          if (v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v))) count++
        }
        return count > 0
      }),
    [columns, rows],
  )

  const [kind, setKind] = useState<ChartKind>('bar')
  const [labelCol, setLabelCol] = useState(columns[0] ?? '')
  const [valueCol, setValueCol] = useState(numericCols[0] ?? columns[1] ?? columns[0] ?? '')
  const [hovered, setHovered] = useState<number | null>(null)

  const activeLabelCol = columns.includes(labelCol) ? labelCol : columns[0] ?? ''
  const activeValueCol =
    columns.includes(valueCol) ? valueCol : numericCols[0] ?? columns[1] ?? columns[0] ?? ''

  const points = useMemo(() => {
    return rows.slice(0, 40).map((r, i) => ({
      label: String(r[activeLabelCol] ?? `#${i + 1}`).slice(0, 22),
      value: Number(r[activeValueCol]) || 0,
    }))
  }, [rows, activeLabelCol, activeValueCol])

  if (columns.length === 0 || rows.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-xs text-muted-foreground">
        Run a query with rows to chart results.
      </div>
    )
  }

  const maxVal = Math.max(1, ...points.map((p) => Math.abs(p.value)))
  const totalPos = points.reduce((s, p) => s + Math.max(0, p.value), 0) || 1
  const W = 680
  const H = 220
  const padL = 48
  const padR = 16
  const padT = 16
  const padB = 34
  const plotW = W - padL - padR
  const plotH = H - padT - padB

  return (
    <div className="flex h-full min-h-0 flex-col p-2.5 gap-2">
      <div className="flex flex-wrap items-center gap-2 text-xs shrink-0">
        <div className="inline-flex rounded-lg border border-border/60 bg-muted/30 p-0.5">
          {([
            ['bar', BarChart3, 'Bar'],
            ['line', TrendingUp, 'Line'],
            ['pie', PieChart, 'Pie'],
          ] as const).map(([k, Icon, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              className={cn(
                'flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors',
                kind === k ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Icon className="h-3 w-3" />
              {label}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-1 text-[11px] text-muted-foreground">
          X:
          <select
            value={activeLabelCol}
            onChange={(e) => setLabelCol(e.target.value)}
            className="h-6 rounded border border-border/60 bg-background px-1.5 font-mono text-[11px] text-foreground"
          >
            {columns.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </label>

        <label className="flex items-center gap-1 text-[11px] text-muted-foreground">
          Y:
          <select
            value={activeValueCol}
            onChange={(e) => setValueCol(e.target.value)}
            className="h-6 rounded border border-border/60 bg-background px-1.5 font-mono text-[11px] text-foreground"
          >
            {columns.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </label>

        {hovered !== null && points[hovered] && (
          <span className="ml-auto rounded-md bg-primary/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-primary">
            {points[hovered]!.label}: {points[hovered]!.value.toLocaleString()}
          </span>
        )}
      </div>

      <div className="flex-1 min-h-0 flex items-center justify-center overflow-hidden rounded-xl border border-border/40 bg-background/50 p-2">
        {kind === 'pie' ? (
          <div className="flex items-center gap-6 h-full max-w-full overflow-auto px-3">
            <svg viewBox="0 0 200 200" className="h-44 w-44 shrink-0">
              {(() => {
                let acc = 0
                return points.slice(0, 12).map((p, idx) => {
                  const val = Math.max(0, p.value)
                  const frac = val / totalPos
                  const startAngle = acc * Math.PI * 2 - Math.PI / 2
                  acc += frac
                  const endAngle = acc * Math.PI * 2 - Math.PI / 2
                  const large = frac > 0.5 ? 1 : 0
                  const r = 82
                  const ir = 42
                  const x1 = 100 + r * Math.cos(startAngle)
                  const y1 = 100 + r * Math.sin(startAngle)
                  const x2 = 100 + r * Math.cos(endAngle)
                  const y2 = 100 + r * Math.sin(endAngle)
                  const ix1 = 100 + ir * Math.cos(endAngle)
                  const iy1 = 100 + ir * Math.sin(endAngle)
                  const ix2 = 100 + ir * Math.cos(startAngle)
                  const iy2 = 100 + ir * Math.sin(startAngle)
                  const d =
                    frac >= 0.999
                      ? `M 100 ${100 - r} A ${r} ${r} 0 1 1 99.9 ${100 - r} Z`
                      : `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} L ${ix1} ${iy1} A ${ir} ${ir} 0 ${large} 0 ${ix2} ${iy2} Z`
                  return (
                    <path
                      key={idx}
                      d={d}
                      fill={PALETTE[idx % PALETTE.length]}
                      opacity={hovered === null || hovered === idx ? 0.92 : 0.4}
                      className="cursor-pointer transition-opacity"
                      onMouseEnter={() => setHovered(idx)}
                      onMouseLeave={() => setHovered(null)}
                    />
                  )
                })
              })()}
            </svg>
            <div className="space-y-1 text-[11px] max-h-44 overflow-y-auto pr-2">
              {points.slice(0, 12).map((p, idx) => (
                <div
                  key={idx}
                  onMouseEnter={() => setHovered(idx)}
                  onMouseLeave={() => setHovered(null)}
                  className="flex items-center gap-2 cursor-default"
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-sm"
                    style={{ backgroundColor: PALETTE[idx % PALETTE.length] }}
                  />
                  <span className="max-w-[140px] truncate text-foreground">{p.label}</span>
                  <span className="ml-auto font-mono text-muted-foreground tabular-nums">
                    {p.value.toLocaleString()} ({Math.round((Math.max(0, p.value) / totalPos) * 100)}%)
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full max-h-[240px]">
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const y = padT + plotH * (1 - t)
              return (
                <g key={t}>
                  <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="currentColor" strokeOpacity={0.1} />
                  <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="9" fill="currentColor" opacity={0.55}>
                    {Math.round(maxVal * t).toLocaleString()}
                  </text>
                </g>
              )
            })}

            {kind === 'bar' ? (
              points.map((p, idx) => {
                const slotW = plotW / Math.max(1, points.length)
                const bw = Math.max(4, Math.min(36, slotW * 0.68))
                const bh = Math.max(1, (Math.max(0, p.value) / maxVal) * plotH)
                const x = padL + idx * slotW + (slotW - bw) / 2
                const y = padT + plotH - bh
                return (
                  <g
                    key={idx}
                    onMouseEnter={() => setHovered(idx)}
                    onMouseLeave={() => setHovered(null)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={x}
                      y={y}
                      width={bw}
                      height={bh}
                      rx={3}
                      fill={PALETTE[idx % PALETTE.length]}
                      opacity={hovered === null || hovered === idx ? 0.9 : 0.45}
                    />
                    {points.length <= 14 && (
                      <text
                        x={x + bw / 2}
                        y={H - 12}
                        textAnchor="middle"
                        fontSize="9"
                        fill="currentColor"
                        opacity={0.65}
                      >
                        {p.label.slice(0, 10)}
                      </text>
                    )}
                  </g>
                )
              })
            ) : (
              <>
                <polyline
                  fill="none"
                  stroke="#3b82f6"
                  strokeWidth={2.2}
                  strokeLinejoin="round"
                  points={points
                    .map((p, idx) => {
                      const x = padL + (idx / Math.max(1, points.length - 1)) * plotW
                      const y = padT + plotH - (Math.max(0, p.value) / maxVal) * plotH
                      return `${x},${y}`
                    })
                    .join(' ')}
                />
                {points.map((p, idx) => {
                  const x = padL + (idx / Math.max(1, points.length - 1)) * plotW
                  const y = padT + plotH - (Math.max(0, p.value) / maxVal) * plotH
                  return (
                    <circle
                      key={idx}
                      cx={x}
                      cy={y}
                      r={hovered === idx ? 5 : 3.2}
                      fill="#3b82f6"
                      className="cursor-pointer"
                      onMouseEnter={() => setHovered(idx)}
                      onMouseLeave={() => setHovered(null)}
                    />
                  )
                })}
              </>
            )}
          </svg>
        )}
      </div>
    </div>
  )
}
