import { useEffect, useRef } from 'react'
import { prefersReducedMotion } from '@/lib/automation-effects'

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  color: string
  rot: number
  vRot: number
}

const COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4']

export function ConfettiBurst({
  triggerKey,
  onDone,
}: {
  triggerKey: number
  onDone?: () => void
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (!triggerKey || prefersReducedMotion()) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    canvas.width = window.innerWidth
    canvas.height = window.innerHeight

    const cx = canvas.width * 0.5
    const cy = canvas.height * 0.35
    const particles: Particle[] = Array.from({ length: 80 }, () => {
      const angle = Math.random() * Math.PI * 2
      const speed = 3 + Math.random() * 8
      return {
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 3,
        size: 5 + Math.random() * 5,
        color: COLORS[Math.floor(Math.random() * COLORS.length)]!,
        rot: Math.random() * Math.PI,
        vRot: (Math.random() - 0.5) * 0.25,
      }
    })

    const durationMs = 1200
    const start = performance.now()
    let raf = 0

    const frame = (now: number) => {
      const elapsed = now - start
      const t = Math.min(1, elapsed / durationMs)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.globalAlpha = 1 - Math.pow(t, 2)

      for (const p of particles) {
        p.x += p.vx
        p.y += p.vy
        p.vy += 0.22
        p.vx *= 0.99
        p.rot += p.vRot
        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(p.rot)
        ctx.fillStyle = p.color
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2)
        ctx.restore()
      }

      if (t < 1) {
        raf = requestAnimationFrame(frame)
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        onDone?.()
      }
    }

    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [triggerKey, onDone])

  if (!triggerKey || prefersReducedMotion()) return null

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-50"
      aria-hidden="true"
    />
  )
}

