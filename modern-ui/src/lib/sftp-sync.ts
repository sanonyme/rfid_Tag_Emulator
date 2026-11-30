export interface SyncFileEntry {
  name: string
  type: 'file' | 'folder'
  size?: number
  /** Unix timestamp in seconds */
  mtime?: number
}

export type SyncDirection = 'upload' | 'download' | 'two-way'

export type SyncActionKind =
  | 'upload-new'
  | 'upload-newer'
  | 'download-new'
  | 'download-newer'
  | 'delete-remote'
  | 'same'

export interface SyncPlanItem {
  id: string
  name: string
  action: SyncActionKind
  localSize?: number
  remoteSize?: number
  localMtime?: number
  remoteMtime?: number
  selected: boolean
}

function globToRegExp(glob: string): RegExp {
  const escaped = glob
    .trim()
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.')
  return new RegExp(`^${escaped}$`, 'i')
}

export function matchesExcludePatterns(name: string, patterns: string[]): boolean {
  for (const p of patterns) {
    const t = p.trim()
    if (!t) continue
    if (globToRegExp(t).test(name)) return true
  }
  return false
}

/**
 * Computes a dry-run directory sync plan between flat local & remote folder listings.
 */
export function buildSyncPlan(
  localEntries: SyncFileEntry[],
  remoteEntries: SyncFileEntry[],
  opts: {
    direction: SyncDirection
    deleteExtraneous?: boolean
    excludes?: string[]
  },
): SyncPlanItem[] {
  const excludes = opts.excludes ?? []
  const localMap = new Map<string, SyncFileEntry>()
  const remoteMap = new Map<string, SyncFileEntry>()

  for (const e of localEntries) {
    if (e.type !== 'file') continue
    if (matchesExcludePatterns(e.name, excludes)) continue
    localMap.set(e.name, e)
  }
  for (const e of remoteEntries) {
    if (e.type !== 'file') continue
    if (matchesExcludePatterns(e.name, excludes)) continue
    remoteMap.set(e.name, e)
  }

  const allNames = [...new Set([...localMap.keys(), ...remoteMap.keys()])].sort()
  const items: SyncPlanItem[] = []

  for (const name of allNames) {
    const loc = localMap.get(name)
    const rem = remoteMap.get(name)
    let action: SyncActionKind = 'same'

    if (loc && !rem) {
      action = opts.direction === 'download' ? 'same' : 'upload-new'
    } else if (!loc && rem) {
      if (opts.direction === 'upload') {
        action = opts.deleteExtraneous ? 'delete-remote' : 'same'
      } else {
        action = 'download-new'
      }
    } else if (loc && rem) {
      const lm = loc.mtime ?? 0
      const rm = rem.mtime ?? 0
      const sizeDiff = (loc.size ?? -1) !== (rem.size ?? -1)
      if (lm > rm + 2 || (sizeDiff && lm >= rm && opts.direction === 'upload')) {
        action = opts.direction === 'download' ? 'same' : 'upload-newer'
      } else if (rm > lm + 2 || (sizeDiff && rm > lm && opts.direction === 'download')) {
        action = opts.direction === 'upload' ? 'same' : 'download-newer'
      } else {
        action = 'same'
      }
    }

    items.push({
      id: `sync:${name}`,
      name,
      action,
      localSize: loc?.size,
      remoteSize: rem?.size,
      localMtime: loc?.mtime,
      remoteMtime: rem?.mtime,
      selected: action !== 'same',
    })
  }

  return items
}

export interface BatchRenameOptions {
  find: string
  replace: string
  useRegex: boolean
  caseSensitive: boolean
  prefix: string
  suffix: string
  startCounter: number
}

export interface BatchRenamePreview {
  original: string
  next: string
  changed: boolean
  conflict: boolean
}

export function previewBatchRename(
  names: string[],
  opts: BatchRenameOptions,
): BatchRenamePreview[] {
  let regex: RegExp | null = null
  if (opts.find) {
    try {
      regex = opts.useRegex
        ? new RegExp(opts.find, opts.caseSensitive ? 'g' : 'gi')
        : new RegExp(opts.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), opts.caseSensitive ? 'g' : 'gi')
    } catch {
      regex = null
    }
  }

  const rawNext = names.map((orig, idx) => {
    const dot = orig.lastIndexOf('.')
    const hasExt = dot > 0
    const stem = hasExt ? orig.slice(0, dot) : orig
    const ext = hasExt ? orig.slice(dot) : ''
    const counter = String(opts.startCounter + idx)
    const counterPad = counter.padStart(3, '0')
    const expand = (s: string) => s.replace(/\{n\}/gi, counter).replace(/\{nnn\}/gi, counterPad)

    let nextStem = regex ? stem.replace(regex, expand(opts.replace)) : stem
    nextStem = `${expand(opts.prefix)}${nextStem}${expand(opts.suffix)}`
    const next = `${nextStem}${ext}`.trim() || orig
    return { original: orig, next }
  })

  const counts = new Map<string, number>()
  for (const r of rawNext) counts.set(r.next, (counts.get(r.next) ?? 0) + 1)

  return rawNext.map((r) => ({
    original: r.original,
    next: r.next,
    changed: r.next !== r.original,
    conflict: (counts.get(r.next) ?? 0) > 1,
  }))
}
