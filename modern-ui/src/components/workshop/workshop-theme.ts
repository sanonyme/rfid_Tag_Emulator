import type { Rarity } from '@/lib/workshop-items'

/** Theme-legible rarity badge palette (high contrast in both Light and Dark mode). */
export const RARITY_PILL: Record<Rarity, string> = {
  common:
    'border-slate-400/40 bg-slate-500/10 text-slate-700 dark:border-slate-400/35 dark:bg-slate-400/15 dark:text-slate-200',
  uncommon:
    'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/35 dark:bg-emerald-400/15 dark:text-emerald-300',
  rare: 'border-blue-500/40 bg-blue-500/10 text-blue-700 dark:border-blue-400/35 dark:bg-blue-400/15 dark:text-blue-300',
  epic: 'border-purple-500/40 bg-purple-500/10 text-purple-700 dark:border-purple-400/35 dark:bg-purple-400/15 dark:text-purple-300',
  legendary:
    'border-amber-500/50 bg-amber-500/15 text-amber-800 dark:border-amber-400/45 dark:bg-amber-400/15 dark:text-amber-300',
}

/** Theme-legible rarity text accents (high contrast in both Light and Dark mode). */
export const RARITY_TEXT: Record<Rarity, string> = {
  common: 'text-slate-600 dark:text-slate-300',
  uncommon: 'text-emerald-700 dark:text-emerald-400',
  rare: 'text-blue-700 dark:text-blue-400',
  epic: 'text-purple-700 dark:text-purple-400',
  legendary: 'text-amber-700 dark:text-amber-300',
}
