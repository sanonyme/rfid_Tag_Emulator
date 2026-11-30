import type { AutomationSequence, AutomationStep } from './automation-types'

export interface WorkflowVersion {
  id: string
  at: number
  label?: string
  auto: boolean
  sequences: AutomationSequence[]
}

export interface SequenceStepDiff {
  seqName: string
  addedSteps: string[]
  removedSteps: string[]
  changedSteps: { name: string; changedParams: string[] }[]
  edgeDelta: number
}

export interface WorkflowDiffSummary {
  addedSequences: string[]
  removedSequences: string[]
  modifiedSequences: SequenceStepDiff[]
}

export const VERSIONS_STORAGE_KEY = 'automation-versions'
export const MAX_VERSIONS = 30
export const MAX_VERSIONS_BYTES = 3 * 1024 * 1024

export function pruneVersions(versions: WorkflowVersion[]): WorkflowVersion[] {
  const list = [...versions].sort((a, b) => b.at - a.at)

  // First cap count, dropping oldest auto versions first
  while (list.length > MAX_VERSIONS) {
    let dropIdx = -1
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i]!.auto) {
        dropIdx = i
        break
      }
    }
    if (dropIdx === -1) dropIdx = list.length - 1
    list.splice(dropIdx, 1)
  }

  // Then enforce byte budget (~3 MB serialized)
  while (list.length > 1 && JSON.stringify(list).length > MAX_VERSIONS_BYTES) {
    let dropIdx = -1
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i]!.auto) {
        dropIdx = i
        break
      }
    }
    if (dropIdx === -1) dropIdx = list.length - 1
    list.splice(dropIdx, 1)
  }

  return list
}

export function loadWorkflowVersions(): WorkflowVersion[] {
  try {
    const raw = localStorage.getItem(VERSIONS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (v): v is WorkflowVersion =>
        Boolean(v && typeof v.id === 'string' && typeof v.at === 'number' && Array.isArray(v.sequences)),
    )
  } catch {
    return []
  }
}

export function saveWorkflowVersions(versions: WorkflowVersion[]): WorkflowVersion[] {
  const pruned = pruneVersions(versions)
  try {
    localStorage.setItem(VERSIONS_STORAGE_KEY, JSON.stringify(pruned))
  } catch {
    // Best-effort storage
  }
  return pruned
}

function changedStepParamKeys(a: AutomationStep, b: AutomationStep): string[] {
  const keys = new Set([...Object.keys(a.params), ...Object.keys(b.params)])
  const changed: string[] = []
  if (a.name !== b.name) changed.push('name')
  if (a.type !== b.type) changed.push('type')
  for (const k of keys) {
    const va = (a.params as Record<string, unknown>)[k]
    const vb = (b.params as Record<string, unknown>)[k]
    if (JSON.stringify(va) !== JSON.stringify(vb)) {
      changed.push(k)
    }
  }
  return changed
}

export function diffWorkflows(
  older: AutomationSequence[],
  newer: AutomationSequence[],
): WorkflowDiffSummary {
  const oldById = new Map(older.map((s) => [s.id, s]))
  const newById = new Map(newer.map((s) => [s.id, s]))

  const addedSequences: string[] = []
  const removedSequences: string[] = []
  const modifiedSequences: SequenceStepDiff[] = []

  for (const s of newer) {
    if (!oldById.has(s.id)) addedSequences.push(s.name)
  }
  for (const s of older) {
    if (!newById.has(s.id)) removedSequences.push(s.name)
  }

  for (const newSeq of newer) {
    const oldSeq = oldById.get(newSeq.id)
    if (!oldSeq) continue

    const oldSteps = new Map(oldSeq.steps.map((st) => [st.id, st]))
    const newSteps = new Map(newSeq.steps.map((st) => [st.id, st]))

    const addedSteps: string[] = []
    const removedSteps: string[] = []
    const changedSteps: { name: string; changedParams: string[] }[] = []

    for (const st of newSeq.steps) {
      if (!oldSteps.has(st.id)) addedSteps.push(st.name)
    }
    for (const st of oldSeq.steps) {
      if (!newSteps.has(st.id)) removedSteps.push(st.name)
    }
    for (const st of newSeq.steps) {
      const prev = oldSteps.get(st.id)
      if (!prev) continue
      const changedParams = changedStepParamKeys(prev, st)
      if (changedParams.length > 0) {
        changedSteps.push({ name: st.name, changedParams })
      }
    }

    const edgeDelta = (newSeq.edges?.length ?? 0) - (oldSeq.edges?.length ?? 0)
    if (
      addedSteps.length > 0 ||
      removedSteps.length > 0 ||
      changedSteps.length > 0 ||
      edgeDelta !== 0 ||
      oldSeq.name !== newSeq.name
    ) {
      modifiedSequences.push({
        seqName: newSeq.name,
        addedSteps,
        removedSteps,
        changedSteps,
        edgeDelta,
      })
    }
  }

  return { addedSequences, removedSequences, modifiedSequences }
}
