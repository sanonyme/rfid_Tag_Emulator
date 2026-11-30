import type { ComponentProps } from 'react'
import type Barcode from 'react-barcode'

export const BATCH_FORMATS = [
  'CODE128',
  'EAN13',
  'EAN8',
  'UPC',
  'CODE39',
  'ITF14',
  'MSI',
  'pharmacode',
  'codabar',
] as const

export type BarcodeFormat = (typeof BATCH_FORMATS)[number]

// Compile-time guard: every BarcodeFormat is accepted by react-barcode
type _AssertSupported = BarcodeFormat extends NonNullable<ComponentProps<typeof Barcode>['format']> ? true : never
const _assertSupported: _AssertSupported = true
void _assertSupported

export interface BarcodeConfig {
  id: string
  text: string
  format: BarcodeFormat
  height: number
}

export const FORMAT_EXAMPLES: Record<BarcodeFormat, string> = {
  CODE128: 'ZEUS-12345',
  EAN13: '5901234123457',
  EAN8: '55123457',
  UPC: '036000291452',
  CODE39: 'ZEUS39',
  ITF14: '10012345000017',
  MSI: '1234567',
  pharmacode: '12345',
  codabar: 'A40156B',
}

export const BARCODE_PRESETS: {
  id: string
  label: string
  items: Array<Omit<BarcodeConfig, 'id'>>
}[] = [
  {
    id: 'single-c128',
    label: 'Single Code128',
    items: [{ text: 'ZEUS-12345', format: 'CODE128', height: 90 }],
  },
  {
    id: 'shipping-pair',
    label: 'Shipping Pair',
    items: [
      { text: 'PO-0869795258', format: 'CODE128', height: 75 },
      { text: '10012345000017', format: 'ITF14', height: 85 },
    ],
  },
  {
    id: 'retail-set',
    label: 'Retail Pack (UPC + EAN)',
    items: [
      { text: '036000291452', format: 'UPC', height: 85 },
      { text: '5901234123457', format: 'EAN13', height: 85 },
    ],
  },
  {
    id: 'warehouse-4',
    label: '4-Bin Sheet',
    items: [
      { text: 'BIN-A01-01', format: 'CODE128', height: 70 },
      { text: 'BIN-A01-02', format: 'CODE128', height: 70 },
      { text: 'BIN-A01-03', format: 'CODE128', height: 70 },
      { text: 'BIN-A01-04', format: 'CODE128', height: 70 },
    ],
  },
]

export function getFormatHelp(format: BarcodeFormat): string {
  switch (format) {
    case 'EAN13':
      return '12 or 13 digits'
    case 'EAN8':
      return '7 or 8 digits'
    case 'UPC':
      return '11 or 12 digits'
    case 'CODE39':
      return 'A–Z, 0–9, spaces, and - . $ / + %'
    case 'ITF14':
      return '13 or 14 digits'
    case 'MSI':
      return 'Digits only'
    case 'pharmacode':
      return 'Number between 3 and 131070'
    case 'codabar':
      return 'Start & end with A–D, digits/-$:/.+ inside'
    case 'CODE128':
    default:
      return 'Any ASCII text or numbers'
  }
}

export function normalizeBarcodeValue(value: string, format: BarcodeFormat): string {
  const trimmed = value.trim()
  switch (format) {
    case 'EAN13':
    case 'EAN8':
    case 'UPC':
    case 'ITF14':
    case 'MSI':
    case 'pharmacode':
      return trimmed.replace(/\D/g, '')
    case 'CODE39':
      return trimmed.toUpperCase().replace(/[^0-9A-Z \-.$/+%]/g, '')
    case 'codabar':
      return trimmed.toUpperCase().replace(/[^0-9A-D\-:$/.+]/g, '')
    case 'CODE128':
    default:
      return trimmed
  }
}

export function isBarcodeValueValid(value: string, format: BarcodeFormat): boolean {
  if (!value) return false
  switch (format) {
    case 'EAN13':
      return /^\d{12,13}$/.test(value)
    case 'EAN8':
      return /^\d{7,8}$/.test(value)
    case 'UPC':
      return /^\d{11,12}$/.test(value)
    case 'CODE39':
      return /^[0-9A-Z \-.$/+%]+$/.test(value)
    case 'ITF14':
      return /^\d{13,14}$/.test(value)
    case 'MSI':
      return /^\d+$/.test(value)
    case 'pharmacode': {
      if (!/^\d+$/.test(value)) return false
      const numericValue = Number(value)
      return numericValue >= 3 && numericValue <= 131070
    }
    case 'codabar':
      return /^[A-D][0-9\-:$/.+]+[A-D]$/.test(value) && value.length >= 3
    case 'CODE128':
    default:
      return value.length > 0
  }
}

export function getBarcodeIssue(value: string, format: BarcodeFormat): string | null {
  const normalizedValue = normalizeBarcodeValue(value, format)
  if (isBarcodeValueValid(normalizedValue, format)) return null
  return `${format} requires ${getFormatHelp(format).toLowerCase()}.`
}

function computeGs1Mod10(digits: string): string {
  let sum = 0
  for (let i = 0; i < digits.length; i++) {
    const d = Number(digits[digits.length - 1 - i])
    sum += i % 2 === 0 ? d * 3 : d
  }
  return String((10 - (sum % 10)) % 10)
}

export function generateRandomValue(format: BarcodeFormat): string {
  const randomDigits = (length: number) =>
    Array.from({ length }, () => Math.floor(Math.random() * 10)).join('')

  switch (format) {
    case 'EAN13': {
      const base = randomDigits(12)
      return base + computeGs1Mod10(base)
    }
    case 'EAN8': {
      const base = randomDigits(7)
      return base + computeGs1Mod10(base)
    }
    case 'UPC': {
      const base = randomDigits(11)
      return base + computeGs1Mod10(base)
    }
    case 'CODE39':
      return Math.random().toString(36).substring(2, 9).toUpperCase().replace(/[^0-9A-Z]/g, '') || 'ZEUS39'
    case 'ITF14': {
      const base = randomDigits(13)
      return base + computeGs1Mod10(base)
    }
    case 'MSI':
      return randomDigits(8)
    case 'pharmacode':
      return String(Math.floor(Math.random() * 50000) + 3)
    case 'codabar':
      return `A${randomDigits(6)}B`
    case 'CODE128':
    default:
      return `ZEUS-${Math.random().toString(36).substring(2, 8).toUpperCase()}`
  }
}

/**
 * Generates sequential values for batch export (e.g. prefix="SKU-", start=1, count=5, pad=4 -> SKU-0001..SKU-0005).
 */
export function generateSequentialRange(opts: {
  prefix: string
  suffix?: string
  start: number
  count: number
  pad: number
}): string[] {
  const safeCount = Math.min(500, Math.max(1, Math.floor(opts.count)))
  const safeStart = Math.max(0, Math.floor(opts.start))
  const safePad = Math.min(16, Math.max(0, Math.floor(opts.pad)))
  const suffix = opts.suffix ?? ''
  const out: string[] = []
  for (let i = 0; i < safeCount; i++) {
    const num = String(safeStart + i).padStart(safePad, '0')
    out.push(`${opts.prefix}${num}${suffix}`)
  }
  return out
}

/**
 * Converts a stack of 1D barcodes into a clean, ready-to-preview ZPL II script.
 */
export function barcodesToZpl(
  items: BarcodeConfig[],
  opts?: { barWidth?: number; displayValue?: boolean },
): string {
  const barW = Math.max(1, Math.min(5, Math.round(opts?.barWidth ?? 2)))
  const showText = opts?.displayValue === false ? 'N' : 'Y'
  const lines: string[] = ['^XA', `^BY${barW},3,80`]
  let y = 40
  for (const item of items) {
    const val = normalizeBarcodeValue(item.text, item.format)
    if (!val) continue
    const h = Math.max(30, Math.min(200, Math.round(item.height)))
    let cmd = `^BCN,${h},${showText},N,N`
    if (item.format === 'EAN13') cmd = `^BEN,${h},${showText},N`
    else if (item.format === 'EAN8') cmd = `^B8N,${h},${showText},N`
    else if (item.format === 'UPC') cmd = `^BUN,${h},${showText},N,Y`
    else if (item.format === 'CODE39') cmd = `^B3N,N,${h},${showText},N`
    else if (item.format === 'ITF14') cmd = `^B2N,${h},${showText},N,N`
    lines.push(`^FO40,${y}${cmd}^FD${val}^FS`)
    y += h + (showText === 'Y' ? 56 : 36)
  }
  lines.push('^XZ')
  return lines.join('\n')
}

export function encodeSvgBase64(svgData: string): string {
  const bytes = new TextEncoder().encode(svgData)
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!)
  return btoa(bin)
}

export function svgToPngBlob(
  svg: SVGSVGElement,
  opts?: { padding?: number; background?: string; scale?: number },
): Promise<Blob> {
  const padding = opts?.padding ?? 16
  const background = opts?.background ?? '#ffffff'
  const scale = opts?.scale ?? 2

  return new Promise((resolve, reject) => {
    const svgData = new XMLSerializer().serializeToString(svg)
    const img = new Image()
    img.onload = () => {
      const w = (img.width || 240) + padding * 2
      const h = (img.height || 100) + padding * 2
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(w * scale)
      canvas.height = Math.round(h * scale)
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        reject(new Error('Canvas context unavailable'))
        return
      }
      ctx.scale(scale, scale)
      ctx.fillStyle = background
      ctx.fillRect(0, 0, w, h)
      ctx.drawImage(img, padding, padding)
      canvas.toBlob((blob) => {
        if (blob) resolve(blob)
        else reject(new Error('Failed to render PNG blob'))
      }, 'image/png')
    }
    img.onerror = reject
    img.src = 'data:image/svg+xml;base64,' + encodeSvgBase64(svgData)
  })
}

export function composeSvgsToStandaloneSvg(
  svgs: SVGSVGElement[],
  opts?: { layout?: 'stack' | 'grid'; background?: string; padding?: number; gap?: number },
): string {
  const layout = opts?.layout ?? 'stack'
  const background = opts?.background ?? '#ffffff'
  const padding = opts?.padding ?? 24
  const gap = opts?.gap ?? 24

  const parsed = svgs.map((svg) => {
    const rect = svg.getBoundingClientRect()
    const w = parseFloat(svg.getAttribute('width') || '') || Math.ceil(rect.width) || 260
    const h = parseFloat(svg.getAttribute('height') || '') || Math.ceil(rect.height) || 120
    const inner = new XMLSerializer().serializeToString(svg)
    return { w, h, inner }
  })

  if (parsed.length === 0) return ''

  const cols = layout === 'grid' && parsed.length > 1 ? 2 : 1
  const colWidths = Array.from({ length: cols }, () => 0)
  const rowHeights: number[] = []

  parsed.forEach((item, idx) => {
    const c = idx % cols
    const r = Math.floor(idx / cols)
    colWidths[c] = Math.max(colWidths[c]!, item.w)
    rowHeights[r] = Math.max(rowHeights[r] ?? 0, item.h)
  })

  const totalW = colWidths.reduce((a, b) => a + b, 0) + gap * (cols - 1) + padding * 2
  const totalH = rowHeights.reduce((a, b) => a + b, 0) + gap * (rowHeights.length - 1) + padding * 2

  const placements: string[] = []
  parsed.forEach((item, idx) => {
    const c = idx % cols
    const r = Math.floor(idx / cols)
    const cellX = padding + colWidths.slice(0, c).reduce((a, b) => a + b, 0) + c * gap
    const cellY = padding + rowHeights.slice(0, r).reduce((a, b) => a + b, 0) + r * gap
    const x = Math.round(cellX + (colWidths[c]! - item.w) / 2)
    const y = Math.round(cellY + (rowHeights[r]! - item.h) / 2)
    placements.push(`<g transform="translate(${x}, ${y})">${item.inner}</g>`)
  })

  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(totalW)}" height="${Math.round(totalH)}" viewBox="0 0 ${Math.round(totalW)} ${Math.round(totalH)}"><rect width="100%" height="100%" fill="${background}"/>${placements.join('')}</svg>`
}

export async function composeSvgsToCanvas(
  svgs: SVGSVGElement[],
  opts?: { layout?: 'stack' | 'grid'; background?: string; padding?: number; gap?: number; scale?: number },
): Promise<HTMLCanvasElement | null> {
  if (svgs.length === 0) return null
  const layout = opts?.layout ?? 'stack'
  const background = opts?.background ?? '#ffffff'
  const padding = opts?.padding ?? 24
  const gap = opts?.gap ?? 28
  const scale = opts?.scale ?? 2

  const loadSvg = (svg: SVGSVGElement): Promise<HTMLImageElement> =>
    new Promise((resolve, reject) => {
      const svgData = new XMLSerializer().serializeToString(svg)
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = reject
      img.src = 'data:image/svg+xml;base64,' + encodeSvgBase64(svgData)
    })

  const images = await Promise.all(svgs.map(loadSvg))
  const cols = layout === 'grid' && images.length > 1 ? 2 : 1
  const colWidths = Array.from({ length: cols }, () => 0)
  const rowHeights: number[] = []

  images.forEach((img, idx) => {
    const c = idx % cols
    const r = Math.floor(idx / cols)
    colWidths[c] = Math.max(colWidths[c]!, img.width)
    rowHeights[r] = Math.max(rowHeights[r] ?? 0, img.height)
  })

  const totalW = colWidths.reduce((a, b) => a + b, 0) + gap * (cols - 1) + padding * 2
  const totalH = rowHeights.reduce((a, b) => a + b, 0) + gap * (rowHeights.length - 1) + padding * 2

  const canvas = document.createElement('canvas')
  canvas.width = Math.round(totalW * scale)
  canvas.height = Math.round(totalH * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  ctx.scale(scale, scale)
  ctx.fillStyle = background
  ctx.fillRect(0, 0, totalW, totalH)

  images.forEach((img, idx) => {
    const c = idx % cols
    const r = Math.floor(idx / cols)
    const cellX = padding + colWidths.slice(0, c).reduce((a, b) => a + b, 0) + c * gap
    const cellY = padding + rowHeights.slice(0, r).reduce((a, b) => a + b, 0) + r * gap
    const x = cellX + (colWidths[c]! - img.width) / 2
    const y = cellY + (rowHeights[r]! - img.height) / 2
    ctx.drawImage(img, x, y)
  })

  return canvas
}

export function printDataUrlImage(dataUrl: string, title: string): boolean {
  const win = window.open('', '_blank', 'width=760,height=820')
  if (!win) return false
  win.document.write(`<!doctype html>
<html>
  <head>
    <title>${title.replace(/</g, '&lt;')}</title>
    <style>
      html, body { margin: 0; padding: 0; background: #fff; display: flex; align-items: center; justify-content: center; min-height: 100vh; }
      img { max-width: 92vw; max-height: 92vh; height: auto; }
      @media print {
        body { min-height: auto; }
        img { max-width: 100%; max-height: 100%; }
      }
    </style>
  </head>
  <body>
    <img src="${dataUrl}" onload="setTimeout(() => { window.print(); }, 120)" />
  </body>
</html>`)
  win.document.close()
  return true
}
