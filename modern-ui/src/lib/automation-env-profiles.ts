import { buildVaultRunVars, normalizeVaultEntries, type VaultEntry } from './automation-vault'

export type EnvProfileColor = 'slate' | 'emerald' | 'blue' | 'amber' | 'rose' | 'purple'

export interface EnvProfile {
  id: string
  name: string
  color: EnvProfileColor
  vars: VaultEntry[]
}

export const ENV_PROFILES_STORAGE_KEY = 'zeus-automation-env-profiles'
export const ACTIVE_PROFILE_STORAGE_KEY = 'zeus-automation-active-profile'

export const ENV_PROFILE_COLORS: { value: EnvProfileColor; label: string; dotClass: string }[] = [
  { value: 'slate', label: 'Slate', dotClass: 'bg-slate-400' },
  { value: 'emerald', label: 'Emerald', dotClass: 'bg-emerald-500' },
  { value: 'blue', label: 'Blue', dotClass: 'bg-blue-500' },
  { value: 'amber', label: 'Amber', dotClass: 'bg-amber-500' },
  { value: 'rose', label: 'Rose', dotClass: 'bg-rose-500' },
  { value: 'purple', label: 'Purple', dotClass: 'bg-purple-500' },
]

export function loadEnvProfiles(): EnvProfile[] {
  try {
    const raw = localStorage.getItem(ENV_PROFILES_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((p): p is EnvProfile => Boolean(p && typeof p.id === 'string' && typeof p.name === 'string'))
      .map((p) => ({
        id: p.id,
        name: p.name.trim() || 'Profile',
        color: ENV_PROFILE_COLORS.some((c) => c.value === p.color) ? p.color : 'blue',
        vars: normalizeVaultEntries(p.vars),
      }))
  } catch {
    return []
  }
}

export function saveEnvProfiles(profiles: EnvProfile[]): void {
  try {
    localStorage.setItem(ENV_PROFILES_STORAGE_KEY, JSON.stringify(profiles))
  } catch {
    // Best-effort storage
  }
}

export function loadActiveProfileId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_PROFILE_STORAGE_KEY) || null
  } catch {
    return null
  }
}

export function saveActiveProfileId(id: string | null): void {
  try {
    if (id) localStorage.setItem(ACTIVE_PROFILE_STORAGE_KEY, id)
    else localStorage.removeItem(ACTIVE_PROFILE_STORAGE_KEY)
  } catch {
    // Best-effort storage
  }
}

export function mergeEnvProfileVars(
  baseEnv: VaultEntry[],
  activeProfile: EnvProfile | null | undefined,
  secrets: VaultEntry[],
): Record<string, string> {
  const mergedMap = new Map<string, string>()
  for (const entry of baseEnv) {
    const k = entry.key.trim()
    if (k) mergedMap.set(k, entry.value)
  }
  if (activeProfile) {
    for (const entry of activeProfile.vars) {
      const k = entry.key.trim()
      if (k) mergedMap.set(k, entry.value)
    }
  }
  const mergedEntries: VaultEntry[] = Array.from(mergedMap, ([key, value]) => ({ key, value }))
  const vars = buildVaultRunVars(mergedEntries, secrets)
  vars.env_profile = activeProfile?.name || 'Default'
  return vars
}

export function isProdProfileName(name?: string | null): boolean {
  return Boolean(name && /prod/i.test(name))
}

