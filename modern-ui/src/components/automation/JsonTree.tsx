import { useState } from 'react'
import { Check, ChevronDown, ChevronRight, Copy } from 'lucide-react'
import { cn } from '@/lib/utils'

function tryParseJsonString(val: string): unknown | undefined {
  const trimmed = val.trim()
  if (
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']'))
  ) {
    try {
      return JSON.parse(trimmed)
    } catch {
      return undefined
    }
  }
  return undefined
}

interface JsonNodeProps {
  name?: string
  value: unknown
  depth?: number
  defaultExpanded?: boolean
}

function JsonNode({ name, value, depth = 0, defaultExpanded = true }: JsonNodeProps) {
  const [expanded, setExpanded] = useState(depth < 2 && defaultExpanded)
  const [jsonExpanded, setJsonExpanded] = useState(false)

  if (typeof value === 'string') {
    const parsedJson = tryParseJsonString(value)
    return (
      <div className="flex flex-col gap-0.5 py-0.5 font-mono text-[11px] leading-relaxed">
        <div className="flex items-start gap-1.5 min-w-0">
          {name !== undefined && (
            <span className="shrink-0 text-primary/90 font-medium">{name}:</span>
          )}
          <span className="min-w-0 flex-1 break-all text-emerald-600 dark:text-emerald-400">
            {JSON.stringify(value)}
          </span>
          {parsedJson !== undefined && (
            <button
              type="button"
              onClick={() => setJsonExpanded((v) => !v)}
              className="shrink-0 rounded border border-border/60 bg-muted/60 px-1 py-px text-[9.5px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              {jsonExpanded ? 'Raw' : 'JSON'}
            </button>
          )}
        </div>
        {parsedJson !== undefined && jsonExpanded && (
          <div className="ml-3 border-l border-border/60 pl-2">
            <JsonNode value={parsedJson} depth={depth + 1} defaultExpanded />
          </div>
        )}
      </div>
    )
  }

  if (value === null || typeof value !== 'object') {
    const colorClass =
      value === null
        ? 'text-muted-foreground italic'
        : typeof value === 'number'
          ? 'text-amber-600 dark:text-amber-400'
          : typeof value === 'boolean'
            ? 'text-sky-600 dark:text-sky-400'
            : 'text-foreground'
    return (
      <div className="flex items-start gap-1.5 py-0.5 font-mono text-[11px] leading-relaxed">
        {name !== undefined && (
          <span className="shrink-0 text-primary/90 font-medium">{name}:</span>
        )}
        <span className={cn('break-all', colorClass)}>{String(value)}</span>
      </div>
    )
  }

  const isArray = Array.isArray(value)
  const entries = isArray
    ? value.map((v, i) => [String(i), v] as const)
    : Object.entries(value as Record<string, unknown>)

  if (entries.length === 0) {
    return (
      <div className="flex items-start gap-1.5 py-0.5 font-mono text-[11px]">
        {name !== undefined && (
          <span className="shrink-0 text-primary/90 font-medium">{name}:</span>
        )}
        <span className="text-muted-foreground">{isArray ? '[]' : '{}'}</span>
      </div>
    )
  }

  return (
    <div className="py-0.5 font-mono text-[11px]">
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        className="flex items-center gap-1 rounded px-0.5 text-left hover:bg-accent/40"
      >
        {expanded ? (
          <ChevronDown className="h-3 w-3 shrink-0 text-muted-foreground" />
        ) : (
          <ChevronRight className="h-3 w-3 shrink-0 text-muted-foreground" />
        )}
        {name !== undefined && (
          <span className="text-primary/90 font-medium">{name}:</span>
        )}
        <span className="text-muted-foreground">
          {isArray ? `Array(${entries.length})` : `{${entries.length}}`}
        </span>
      </button>
      {expanded && (
        <div className="ml-3 border-l border-border/50 pl-2">
          {entries.map(([k, v]) => (
            <JsonNode
              key={k}
              name={k}
              value={v}
              depth={depth + 1}
              defaultExpanded={depth < 1}
            />
          ))}
        </div>
      )}
    </div>
  )
}

export function JsonTree({
  data,
  emptyLabel = 'Empty',
  className,
}: {
  data: Record<string, unknown> | unknown[]
  emptyLabel?: string
  className?: string
}) {
  const [copied, setCopied] = useState(false)
  const isEmpty = Array.isArray(data)
    ? data.length === 0
    : Object.keys(data).length === 0

  if (isEmpty) {
    return (
      <div className={cn('py-2 text-center text-[11px] text-muted-foreground', className)}>
        {emptyLabel}
      </div>
    )
  }

  const handleCopy = () => {
    void navigator.clipboard?.writeText(JSON.stringify(data, null, 2))
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className={cn('relative group rounded-lg border border-border/40 bg-background/60 p-2', className)}>
      <button
        type="button"
        onClick={handleCopy}
        title="Copy JSON"
        className="absolute right-1.5 top-1.5 rounded border border-border/50 bg-popover/90 p-1 text-muted-foreground opacity-70 hover:bg-accent hover:text-foreground group-hover:opacity-100"
      >
        {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
      </button>
      <div className="pr-6 overflow-x-auto">
        {Array.isArray(data) ? (
          <JsonNode value={data} depth={0} defaultExpanded />
        ) : (
          Object.entries(data).map(([k, v]) => (
            <JsonNode key={k} name={k} value={v} depth={0} defaultExpanded />
          ))
        )}
      </div>
    </div>
  )
}
