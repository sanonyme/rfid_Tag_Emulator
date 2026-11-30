export function Sparkline({
  samples,
  width = 48,
  height = 14,
}: {
  samples: number[]
  width?: number
  height?: number
}) {
  if (samples.length < 2) return null

  const min = Math.min(...samples)
  const max = Math.max(...samples)
  const span = max - min
  const padX = 2
  const padY = 2
  const innerW = Math.max(1, width - padX * 2)
  const innerH = Math.max(1, height - padY * 2)

  const coords = samples.map((val, i) => {
    const x = padX + (i / (samples.length - 1)) * innerW
    const norm = span > 0 ? (val - min) / span : 0.5
    const y = padY + (1 - norm) * innerH
    return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 }
  })

  const points = coords.map((c) => `${c.x},${c.y}`).join(' ')
  const last = coords[coords.length - 1]!
  const avg = samples.reduce((a, b) => a + b, 0) / samples.length

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="shrink-0 text-primary/80"
      aria-label={`Duration sparkline (${samples.length} runs, avg ${Math.round(avg)}ms)`}
    >
      <title>{`Last ${samples.length} runs · avg ${Math.round(avg)}ms · min ${Math.round(min)}ms · max ${Math.round(max)}ms`}</title>
      <polyline
        fill="none"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
      <circle cx={last.x} cy={last.y} r="1.6" fill="currentColor" />
    </svg>
  )
}
