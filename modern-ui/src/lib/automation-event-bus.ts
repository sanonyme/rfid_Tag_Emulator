export interface WebhookBusEvent {
  method: string
  path: string
  rawBody: string
  body?: Record<string, unknown>
}

export interface FileBusEvent {
  watchId: string
  eventType: string
  filename: string
  dirPath: string
  fullPath: string
  size: number
}

type WebhookListener = (ev: WebhookBusEvent) => void
type FileListener = (ev: FileBusEvent) => void

class AutomationEventBus {
  private webhookListeners = new Set<WebhookListener>()
  private fileListeners = new Set<FileListener>()

  emitWebhook(ev: WebhookBusEvent): void {
    for (const fn of this.webhookListeners) fn(ev)
  }

  onWebhook(fn: WebhookListener): () => void {
    this.webhookListeners.add(fn)
    return () => { this.webhookListeners.delete(fn) }
  }

  emitFile(ev: FileBusEvent): void {
    for (const fn of this.fileListeners) fn(ev)
  }

  onFile(fn: FileListener): () => void {
    this.fileListeners.add(fn)
    return () => { this.fileListeners.delete(fn) }
  }
}

export const automationEventBus = new AutomationEventBus()

