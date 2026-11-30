import type { AutomationStep } from './automation-types'

export type DebugMode = 'run' | 'step'

export interface DebugPausedState {
  stepId: string
  stepName: string
}

export class DebugController {
  private _mode: DebugMode = 'run'
  private _paused: DebugPausedState | null = null
  private _waiter: { resolve: () => void; reject: (err: Error) => void } | null = null
  private _listeners = new Set<() => void>()

  get mode(): DebugMode {
    return this._mode
  }

  get paused(): DebugPausedState | null {
    return this._paused
  }

  reset(initialMode: DebugMode = 'run'): void {
    if (this._waiter) {
      this._waiter.reject(new Error('Aborted'))
      this._waiter = null
    }
    this._mode = initialMode
    this._paused = null
    this.notify()
  }

  shouldPause(step: AutomationStep): boolean {
    return this._mode === 'step' || step.params.breakpoint === true
  }

  async gate(
    step: AutomationStep,
    signal: AbortSignal,
    onBeforePause?: (step: AutomationStep) => void,
  ): Promise<void> {
    if (signal.aborted) throw new Error('Aborted')
    if (!this.shouldPause(step)) return

    onBeforePause?.(step)
    this._paused = { stepId: step.id, stepName: step.name }
    this.notify()

    await new Promise<void>((resolve, reject) => {
      const onAbort = () => {
        if (this._waiter) {
          this._waiter = null
        }
        this._paused = null
        this.notify()
        reject(new Error('Aborted'))
      }

      if (signal.aborted) {
        onAbort()
        return
      }

      signal.addEventListener('abort', onAbort, { once: true })
      this._waiter = {
        resolve: () => {
          signal.removeEventListener('abort', onAbort)
          this._waiter = null
          this._paused = null
          this.notify()
          resolve()
        },
        reject: (err: Error) => {
          signal.removeEventListener('abort', onAbort)
          this._waiter = null
          this._paused = null
          this.notify()
          reject(err)
        },
      }
    })
  }

  continueRun(): void {
    this._mode = 'run'
    if (this._waiter) {
      this._waiter.resolve()
    } else {
      this.notify()
    }
  }

  stepOnce(): void {
    this._mode = 'step'
    if (this._waiter) {
      this._waiter.resolve()
    } else {
      this.notify()
    }
  }

  subscribe(listener: () => void): () => void {
    this._listeners.add(listener)
    return () => {
      this._listeners.delete(listener)
    }
  }

  private notify(): void {
    for (const listener of this._listeners) {
      listener()
    }
  }
}
