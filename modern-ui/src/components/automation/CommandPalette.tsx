import { useEffect, useMemo, useState } from 'react'
import { CornerDownLeft, Search } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '../ui/dialog'
import { Input } from '../ui/input'
import { searchCatalog } from '@/lib/automation-node-catalog'
import type { ActionType, AutomationSequence, AutomationStep } from '@/lib/automation-types'
import { cn } from '@/lib/utils'

export interface CommandPaletteAction {
  id: string
  label: string
  hint?: string
  shortcut?: string
  disabled?: boolean
  run: () => void
}

interface FlatItem {
  key: string
  group: 'Actions' | 'Go to node' | 'Switch sequence' | 'Add node'
  label: string
  hint?: string
  shortcut?: string
  disabled?: boolean
  onSelect: () => void
}

export function CommandPalette({
  open,
  onOpenChange,
  steps,
  sequences,
  actions,
  onAddNode,
  onGoToNode,
  onSwitchSequence,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  steps: AutomationStep[]
  sequences: AutomationSequence[]
  actions: CommandPaletteAction[]
  onAddNode: (type: ActionType) => void
  onGoToNode: (stepId: string) => void
  onSwitchSequence: (seqId: string) => void
}) {
  const [query, setQuery] = useState('')
  const [activeIdx, setActiveIdx] = useState(0)

  useEffect(() => {
    if (open) {
      setQuery('')
      setActiveIdx(0)
    }
  }, [open])

  const items = useMemo<FlatItem[]>(() => {
    const q = query.trim().toLowerCase()
    const result: FlatItem[] = []

    for (const act of actions) {
      if (act.disabled) continue
      if (
        !q ||
        act.label.toLowerCase().includes(q) ||
        (act.hint && act.hint.toLowerCase().includes(q))
      ) {
        result.push({
          key: `act:${act.id}`,
          group: 'Actions',
          label: act.label,
          hint: act.hint,
          shortcut: act.shortcut,
          onSelect: act.run,
        })
      }
    }

    for (const st of steps) {
      if (!q || st.name.toLowerCase().includes(q) || st.type.toLowerCase().includes(q)) {
        result.push({
          key: `node:${st.id}`,
          group: 'Go to node',
          label: st.name,
          hint: st.type,
          onSelect: () => onGoToNode(st.id),
        })
      }
    }

    for (const seq of sequences) {
      if (!q || seq.name.toLowerCase().includes(q)) {
        result.push({
          key: `seq:${seq.id}`,
          group: 'Switch sequence',
          label: seq.name,
          hint: `${seq.steps.length} node${seq.steps.length === 1 ? '' : 's'}`,
          onSelect: () => onSwitchSequence(seq.id),
        })
      }
    }

    const catalogMatches = searchCatalog(query).slice(0, q ? 12 : 8)
    for (const entry of catalogMatches) {
      result.push({
        key: `add:${entry.type}`,
        group: 'Add node',
        label: `Add ${entry.label}`,
        hint: entry.description,
        onSelect: () => onAddNode(entry.type),
      })
    }

    return result
  }, [query, actions, steps, sequences, onGoToNode, onSwitchSequence, onAddNode])

  useEffect(() => {
    setActiveIdx(0)
  }, [query])

  const clampedIdx = Math.min(activeIdx, Math.max(0, items.length - 1))

  const execute = (item: FlatItem | undefined) => {
    if (!item || item.disabled) return
    onOpenChange(false)
    item.onSelect()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl p-0 gap-0 overflow-hidden bg-popover">
        <DialogTitle className="sr-only">Command Palette</DialogTitle>
        <div className="flex items-center gap-2 border-b border-border/60 pl-3.5 pr-12 py-2.5">
          <Search className="h-4 w-4 text-muted-foreground shrink-0" />
          <Input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setActiveIdx((i) => (items.length ? (i + 1) % items.length : 0))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setActiveIdx((i) => (items.length ? (i - 1 + items.length) % items.length : 0))
              } else if (e.key === 'Enter') {
                e.preventDefault()
                execute(items[clampedIdx])
              }
            }}
            placeholder="Type a command, node name, sequence, or node type…"
            className="h-8 border-0 bg-transparent px-0 text-sm shadow-none focus-visible:ring-0"
          />
          <kbd className="hidden sm:inline-flex shrink-0 items-center rounded border border-border/60 bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            Ctrl+Shift+P
          </kbd>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-1.5">
          {items.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">No matching commands</div>
          ) : (
            items.map((item, idx) => {
              const prevGroup = idx > 0 ? items[idx - 1]!.group : null
              const showHeader = item.group !== prevGroup
              const active = idx === clampedIdx
              return (
                <div key={item.key}>
                  {showHeader && (
                    <div className="px-2.5 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {item.group}
                    </div>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => execute(item)}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors',
                      active ? 'bg-primary/15 text-foreground' : 'text-foreground/90 hover:bg-accent/60',
                    )}
                  >
                    <span className="font-medium shrink-0">{item.label}</span>
                    {item.hint && (
                      <span className="min-w-0 flex-1 truncate text-[11px] text-muted-foreground">
                        {item.hint}
                      </span>
                    )}
                    {item.shortcut ? (
                      <kbd className="ml-auto shrink-0 rounded border border-border/60 bg-muted px-1.5 py-px font-mono text-[10px] text-muted-foreground">
                        {item.shortcut}
                      </kbd>
                    ) : active ? (
                      <CornerDownLeft className="ml-auto h-3 w-3 shrink-0 text-primary" />
                    ) : null}
                  </button>
                </div>
              )
            })
          )}
        </div>
        <div className="flex items-center justify-between border-t border-border/50 bg-muted/20 px-3.5 py-1.5 text-[10px] text-muted-foreground">
          <span>Automation Studio Palette</span>
          <span>↑↓ navigate · Enter run · Esc close</span>
        </div>
      </DialogContent>
    </Dialog>
  )
}

