import { useCallback, useEffect, useRef, useState } from 'react'
import { FolderInput, Plus, X, Monitor, Cloud, Server } from 'lucide-react'
import { cn } from '@/lib/utils'
import { pageShell } from '@/lib/ui-tokens'
import { EmptyState } from './EmptyState'
import { SftpSessionPanel } from './sftp/SftpSessionPanel'
import type { OpenRemoteSessionInfo } from './sftp/SftpPowerDialogs'
import { crossTabBridge } from '@/lib/cross-tab-bridge'

type SftpConnectionTab = {
  id: string
  label: string
  sessionInfo?: OpenRemoteSessionInfo | null
}

interface SftpTabProps {
  host: string
  setHost: (h: string) => void
}

function newTabId(): string {
  return `sftp-tab-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function createTab(defaultHost: string): SftpConnectionTab {
  const hostLabel = defaultHost.trim()
  return {
    id: newTabId(),
    label: hostLabel ? `${hostLabel}:22` : 'New connection',
  }
}

export function SftpTab({ host }: SftpTabProps) {
  const hasSftp = Boolean(window.electronAPI?.sftpConnect)

  const initialTab = createTab(host)
  const [tabs, setTabs] = useState<SftpConnectionTab[]>(() => [initialTab])
  const [activeTabId, setActiveTabId] = useState(() => initialTab.id)
  const [pendingNavigatePath, setPendingNavigatePath] = useState<string | null>(null)
  const disconnectRef = useRef<Map<string, () => Promise<void>>>(new Map())

  useEffect(() => {
    return crossTabBridge.onAction('open-files-path', (action) => {
      if (action.path) {
        setPendingNavigatePath(action.path)
      }
    })
  }, [])

  useEffect(() => {
    return () => {
      void Promise.all([...disconnectRef.current.values()].map((fn) => fn()))
      disconnectRef.current.clear()
    }
  }, [])

  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0]

  const registerDisconnect = useCallback((tabId: string, fn: () => Promise<void>) => {
    disconnectRef.current.set(tabId, fn)
  }, [])

  const unregisterDisconnect = useCallback((tabId: string) => {
    disconnectRef.current.delete(tabId)
  }, [])

  const handleConnectionChange = useCallback(
    (
      tabId: string,
      info: {
        connected: boolean
        host?: string
        port?: number
        label?: string
        protocol?: 'sftp' | 'ftp' | 'ftps' | 's3' | 's3compat'
        sessionId?: string
        currentDir?: string
      },
    ) => {
      setTabs((prev) =>
        prev.map((t) => {
          if (t.id !== tabId) return t
          const label = info.label ?? (info.host ? `${info.host}:${info.port ?? 22}` : 'New connection')
          return {
            ...t,
            label,
            sessionInfo:
              info.connected && info.sessionId && info.protocol
                ? {
                    tabId,
                    label,
                    protocol: info.protocol,
                    sessionId: info.sessionId,
                    currentDir: info.currentDir || '/',
                  }
                : null,
          }
        }),
      )
    },
    [],
  )

  const addTab = useCallback(() => {
    const tab = createTab(host)
    setTabs((prev) => [...prev, tab])
    setActiveTabId(tab.id)
  }, [host])

  const closeTab = useCallback(
    async (tabId: string) => {
      const disconnect = disconnectRef.current.get(tabId)
      if (disconnect) await disconnect()

      setTabs((prev) => {
        if (prev.length <= 1) {
          const fresh = createTab(host)
          setActiveTabId(fresh.id)
          return [fresh]
        }
        const next = prev.filter((t) => t.id !== tabId)
        if (tabId === activeTabId) {
          setActiveTabId(next[next.length - 1]!.id)
        }
        return next
      })
      unregisterDisconnect(tabId)
    },
    [activeTabId, host, unregisterDisconnect],
  )

  if (!hasSftp) {
    return (
      <EmptyState
        data-tour="tour-sftp"
        icon={Monitor}
        title="File explorer"
        description="SFTP, FTP, and object storage are only available in the desktop Electron app. Run the packaged or dev desktop build to connect and browse remote files."
      />
    )
  }

  if (!activeTab) return null

  return (
    <div className={cn(pageShell, 'gap-2')}>
      <div
        className="flex shrink-0 items-center gap-1 overflow-x-auto rounded-lg border border-border/50 bg-muted/20 px-1 py-1"
        role="tablist"
        aria-label="File connections"
      >
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId
          return (
            <div
              key={tab.id}
              className={cn(
                'group flex max-w-[220px] shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-xs transition-colors',
                isActive
                  ? 'border-primary/50 bg-background text-foreground shadow-sm'
                  : 'border-transparent text-muted-foreground hover:bg-background/60 hover:text-foreground',
              )}
            >
              <button
                type="button"
                role="tab"
                aria-selected={isActive}
                className="flex min-w-0 flex-1 items-center gap-1.5 truncate text-left"
                onClick={() => setActiveTabId(tab.id)}
                title={tab.label}
              >
                {tab.label.startsWith('s3://') ? (
                  <Cloud className="h-3.5 w-3.5 shrink-0" />
                ) : tab.label.startsWith('ftp://') ? (
                  <Server className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <FolderInput className="h-3.5 w-3.5 shrink-0" />
                )}
                <span className="truncate font-mono">{tab.label}</span>
              </button>
              <button
                type="button"
                className="rounded p-0.5 opacity-60 hover:bg-destructive/10 hover:text-destructive hover:opacity-100"
                aria-label={`Close ${tab.label}`}
                onClick={(e) => {
                  e.stopPropagation()
                  void closeTab(tab.id)
                }}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )
        })}
        <button
          type="button"
          className="flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-background/60 hover:text-foreground"
          aria-label="New file connection"
          onClick={addTab}
        >
          <Plus className="h-3.5 w-3.5" />
          New
        </button>
      </div>

      <div className="relative min-h-0 flex-1 overflow-hidden">
        {tabs.map((tab) => {
          const otherSessions = tabs
            .filter((t) => t.id !== tab.id && t.sessionInfo)
            .map((t) => t.sessionInfo!)
          return (
            <SftpSessionPanel
              key={tab.id}
              tabId={tab.id}
              isActive={tab.id === activeTabId}
              defaultHost={host}
              otherSessions={otherSessions}
              pendingNavigatePath={tab.id === activeTabId ? pendingNavigatePath : null}
              onClearPendingNavigatePath={() => setPendingNavigatePath(null)}
              onConnectionChange={(info) => handleConnectionChange(tab.id, info)}
              onRegisterDisconnect={(fn) => registerDisconnect(tab.id, fn)}
              onUnregisterDisconnect={() => unregisterDisconnect(tab.id)}
            />
          )
        })}
      </div>
    </div>
  )
}
