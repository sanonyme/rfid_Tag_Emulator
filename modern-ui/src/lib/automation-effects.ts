export interface AutomationEffectsSettings {
  sounds: boolean
  celebrate: boolean
  animatedFlow: boolean
}

export const EFFECTS_STORAGE_KEY = 'automation-effects'

export const DEFAULT_EFFECTS_SETTINGS: AutomationEffectsSettings = {
  sounds: false,
  celebrate: true,
  animatedFlow: true,
}

export function loadEffectsSettings(): AutomationEffectsSettings {
  try {
    const raw = localStorage.getItem(EFFECTS_STORAGE_KEY)
    if (!raw) return DEFAULT_EFFECTS_SETTINGS
    const parsed = JSON.parse(raw)
    return {
      sounds: parsed?.sounds === true,
      celebrate: parsed?.celebrate !== false,
      animatedFlow: parsed?.animatedFlow !== false,
    }
  } catch {
    return DEFAULT_EFFECTS_SETTINGS
  }
}

export function saveEffectsSettings(settings: AutomationEffectsSettings): void {
  try {
    localStorage.setItem(EFFECTS_STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // Best-effort storage
  }
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

function getAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  try {
    return new Ctor()
  } catch {
    return null
  }
}

export function playSuccessChime(): void {
  const ctx = getAudioCtx()
  if (!ctx) return
  try {
    const now = ctx.currentTime
    const notes = [523.25, 659.25] // C5 -> E5
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, now + i * 0.11)
      gain.gain.setValueAtTime(0.001, now + i * 0.11)
      gain.gain.exponentialRampToValueAtTime(0.08, now + i * 0.11 + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.22)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + i * 0.11)
      osc.stop(now + i * 0.11 + 0.24)
    })
    window.setTimeout(() => { void ctx.close() }, 600)
  } catch {
    // ignore audio errors
  }
}

export function playErrorBuzz(): void {
  const ctx = getAudioCtx()
  if (!ctx) return
  try {
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(160, now)
    osc.frequency.linearRampToValueAtTime(120, now + 0.22)
    gain.gain.setValueAtTime(0.06, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.25)
    window.setTimeout(() => { void ctx.close() }, 500)
  } catch {
    // ignore audio errors
  }
}

