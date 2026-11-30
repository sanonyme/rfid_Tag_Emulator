export type CanvasThemeId =
  | 'default'
  | 'blueprint'
  | 'dots'
  | 'terminal'
  | 'synthwave'
  | 'minimal'

export interface CanvasThemeDef {
  id: CanvasThemeId
  label: string
  wrapperClass: string
  bgVariant: 'dots' | 'lines' | 'none'
  gap: number
  dotSize: number
}

export const CANVAS_THEMES: CanvasThemeDef[] = [
  {
    id: 'default',
    label: 'Default',
    wrapperClass: '',
    bgVariant: 'dots',
    gap: 20,
    dotSize: 1.15,
  },
  {
    id: 'blueprint',
    label: 'Blueprint',
    wrapperClass: 'zeus-canvas-theme-blueprint',
    bgVariant: 'lines',
    gap: 24,
    dotSize: 1,
  },
  {
    id: 'dots',
    label: 'Dot Matrix',
    wrapperClass: 'zeus-canvas-theme-dots',
    bgVariant: 'dots',
    gap: 16,
    dotSize: 1.5,
  },
  {
    id: 'terminal',
    label: 'Terminal',
    wrapperClass: 'zeus-canvas-theme-terminal',
    bgVariant: 'lines',
    gap: 20,
    dotSize: 1,
  },
  {
    id: 'synthwave',
    label: 'Synthwave',
    wrapperClass: 'zeus-canvas-theme-synthwave',
    bgVariant: 'lines',
    gap: 28,
    dotSize: 1,
  },
  {
    id: 'minimal',
    label: 'Minimal',
    wrapperClass: 'zeus-canvas-theme-minimal',
    bgVariant: 'none',
    gap: 20,
    dotSize: 1,
  },
]

export const CANVAS_THEME_STORAGE_KEY = 'automation-canvas-theme'

export function getCanvasTheme(id: CanvasThemeId): CanvasThemeDef {
  return CANVAS_THEMES.find((t) => t.id === id) ?? CANVAS_THEMES[0]!
}

export function loadCanvasTheme(): CanvasThemeId {
  try {
    const raw = localStorage.getItem(CANVAS_THEME_STORAGE_KEY)
    if (CANVAS_THEMES.some((t) => t.id === raw)) return raw as CanvasThemeId
  } catch {
    // ignore
  }
  return 'default'
}

export function saveCanvasTheme(id: CanvasThemeId): void {
  try {
    localStorage.setItem(CANVAS_THEME_STORAGE_KEY, id)
  } catch {
    // ignore
  }
}

