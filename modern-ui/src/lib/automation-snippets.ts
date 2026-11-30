import type { AutomationEdge, AutomationStep } from './automation-types'

export interface AutomationSnippet {
  id: string
  name: string
  createdAt: number
  steps: AutomationStep[]
  edges: AutomationEdge[]
}

export const SNIPPETS_STORAGE_KEY = 'automation-snippets'
export const MAX_SNIPPETS = 50

export function loadSnippets(): AutomationSnippet[] {
  try {
    const raw = localStorage.getItem(SNIPPETS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (s): s is AutomationSnippet =>
        Boolean(s && typeof s.id === 'string' && typeof s.name === 'string' && Array.isArray(s.steps)),
    )
  } catch {
    return []
  }
}

export function saveSnippets(snippets: AutomationSnippet[]): void {
  try {
    localStorage.setItem(SNIPPETS_STORAGE_KEY, JSON.stringify(snippets.slice(0, MAX_SNIPPETS)))
  } catch {
    // Best-effort storage
  }
}

export function createSnippetFromSelection(
  name: string,
  steps: AutomationStep[],
  edges: AutomationEdge[],
): AutomationSnippet {
  const idSet = new Set(steps.map((s) => s.id))
  return {
    id: crypto.randomUUID(),
    name: name.trim() || `Snippet (${steps.length} nodes)`,
    createdAt: Date.now(),
    steps: JSON.parse(JSON.stringify(steps)) as AutomationStep[],
    edges: edges.filter((e) => idSet.has(e.from) && idSet.has(e.to)).map((e) => ({ ...e })),
  }
}

