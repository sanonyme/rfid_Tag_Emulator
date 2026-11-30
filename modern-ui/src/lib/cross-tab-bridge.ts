import type { AutomationSequence } from './automation-types'
import type { SavedDbConnection } from './db-saved-connections'
import type { SavedExplorerConnection } from './sftp-saved-connections'

export type CrossTabAction =
  | {
      kind: 'automate-db-query'
      sql: string
      database?: string
      name?: string
      dbConnection?: Partial<SavedDbConnection>
    }
  | {
      kind: 'automate-file-path'
      remotePath: string
      isFolder: boolean
      protocol: 'sftp' | 'ftp' | 'ftps' | 's3' | 's3compat'
      connection?: Partial<SavedExplorerConnection>
      mode: 'transfer' | 'watch'
    }
  | {
      kind: 'insert-automation-workflow'
      sequences: AutomationSequence[]
      switchToParallel?: boolean
    }
  | {
      kind: 'open-terminal-ssh'
      host?: string
      port?: number
      username?: string
      remoteDir?: string
      localDir?: string
    }
  | {
      kind: 'open-log-analyzer'
      fileName: string
      content: string
    }
  | {
      kind: 'open-files-path'
      path: string
    }

type TabTarget = 'automation' | 'terminal' | 'logs' | 'sftp' | 'database'

type NavListener = (tab: TabTarget) => void
type ActionListener<K extends CrossTabAction['kind']> = (
  action: Extract<CrossTabAction, { kind: K }>,
) => void

class CrossTabBridge {
  private navListeners = new Set<NavListener>()
  private actionListeners = new Map<CrossTabAction['kind'], Set<(a: CrossTabAction) => void>>()
  private pendingActions: CrossTabAction[] = []

  onNavigate(fn: NavListener): () => void {
    this.navListeners.add(fn)
    return () => { this.navListeners.delete(fn) }
  }

  onAction<K extends CrossTabAction['kind']>(kind: K, fn: ActionListener<K>): () => void {
    let set = this.actionListeners.get(kind)
    if (!set) {
      set = new Set()
      this.actionListeners.set(kind, set)
    }
    const wrapped = fn as (a: CrossTabAction) => void
    set.add(wrapped)

    // Deliver any queued actions waiting for this tab to mount
    const remaining: CrossTabAction[] = []
    for (const queued of this.pendingActions) {
      if (queued.kind === kind) {
        try { wrapped(queued) } catch { /* ignore subscriber error */ }
      } else {
        remaining.push(queued)
      }
    }
    this.pendingActions = remaining

    return () => {
      set?.delete(wrapped)
    }
  }

  dispatch(action: CrossTabAction): void {
    const targetTab: TabTarget =
      action.kind === 'open-terminal-ssh'
        ? 'terminal'
        : action.kind === 'open-log-analyzer'
          ? 'logs'
          : action.kind === 'open-files-path'
            ? 'sftp'
            : 'automation'

    for (const nav of this.navListeners) {
      try { nav(targetTab) } catch { /* ignore */ }
    }

    const listeners = this.actionListeners.get(action.kind)
    if (listeners && listeners.size > 0) {
      for (const fn of listeners) {
        try { fn(action) } catch { /* ignore */ }
      }
    } else {
      this.pendingActions.push(action)
      if (this.pendingActions.length > 20) this.pendingActions.shift()
    }
  }

  clearPending(): void {
    this.pendingActions = []
  }
}

export const crossTabBridge = new CrossTabBridge()
