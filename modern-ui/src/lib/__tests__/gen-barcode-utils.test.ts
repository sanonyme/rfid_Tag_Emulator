import { describe, it, expect } from 'vitest'
import {
  BATCH_FORMATS,
  BARCODE_PRESETS,
  FORMAT_EXAMPLES,
  barcodesToZpl,
  encodeSvgBase64,
  generateRandomValue,
  generateSequentialRange,
  getBarcodeIssue,
  getFormatHelp,
  isBarcodeValueValid,
  normalizeBarcodeValue,
} from '../gen-barcode-utils'

function verifyMod10(digits: string): boolean {
  const payload = digits.slice(0, -1)
  const check = Number(digits[digits.length - 1])
  let sum = 0
  for (let i = 0; i < payload.length; i++) {
    const d = Number(payload[payload.length - 1 - i])
    sum += i % 2 === 0 ? d * 3 : d
  }
  return (10 - (sum % 10)) % 10 === check
}

describe('gen-barcode-utils', () => {
  it('validates all built-in FORMAT_EXAMPLES and BARCODE_PRESETS', () => {
    for (const fmt of BATCH_FORMATS) {
      expect(getBarcodeIssue(FORMAT_EXAMPLES[fmt], fmt)).toBeNull()
      expect(getFormatHelp(fmt).length).toBeGreaterThan(0)
    }

    for (const preset of BARCODE_PRESETS) {
      expect(preset.items.length).toBeGreaterThan(0)
      for (const item of preset.items) {
        expect(getBarcodeIssue(item.text, item.format)).toBeNull()
      }
    }
  })

  it('normalizes and validates each symbology accurately', () => {
    expect(normalizeBarcodeValue('  590-1234-123457  ', 'EAN13')).toBe('5901234123457')
    expect(isBarcodeValueValid('5901234123457', 'EAN13')).toBe(true)
    expect(isBarcodeValueValid('12345', 'EAN13')).toBe(false)

    expect(isBarcodeValueValid('55123457', 'EAN8')).toBe(true)
    expect(isBarcodeValueValid('551234', 'EAN8')).toBe(false)

    expect(isBarcodeValueValid('036000291452', 'UPC')).toBe(true)
    expect(isBarcodeValueValid('1234567890', 'UPC')).toBe(false)

    expect(normalizeBarcodeValue('zeus-39!', 'CODE39')).toBe('ZEUS-39')
    expect(isBarcodeValueValid('ZEUS-39', 'CODE39')).toBe(true)

    expect(isBarcodeValueValid('10012345000017', 'ITF14')).toBe(true)
    expect(isBarcodeValueValid('123456789012', 'ITF14')).toBe(false)

    expect(isBarcodeValueValid('12345678', 'MSI')).toBe(true)
    expect(isBarcodeValueValid('', 'MSI')).toBe(false)

    expect(isBarcodeValueValid('3', 'pharmacode')).toBe(true)
    expect(isBarcodeValueValid('131070', 'pharmacode')).toBe(true)
    expect(isBarcodeValueValid('2', 'pharmacode')).toBe(false)
    expect(isBarcodeValueValid('131071', 'pharmacode')).toBe(false)

    expect(normalizeBarcodeValue('a40156b', 'codabar')).toBe('A40156B')
    expect(isBarcodeValueValid('A40156B', 'codabar')).toBe(true)
    expect(isBarcodeValueValid('40156', 'codabar')).toBe(false)

    expect(getBarcodeIssue('123', 'EAN13')).toMatch(/EAN13 requires/i)
  })

  it('generates valid random values (including valid Mod-10 check digits) for every format', () => {
    for (const fmt of BATCH_FORMATS) {
      for (let i = 0; i < 10; i++) {
        const val = generateRandomValue(fmt)
        expect(isBarcodeValueValid(val, fmt)).toBe(true)
        if (fmt === 'EAN13' || fmt === 'EAN8' || fmt === 'UPC' || fmt === 'ITF14') {
          expect(verifyMod10(val)).toBe(true)
        }
      }
    }
  })

  it('generates sequential ranges with padding, suffix, and safe bounds', () => {
    expect(
      generateSequentialRange({ prefix: 'SKU-', start: 1, count: 4, pad: 4 }),
    ).toEqual(['SKU-0001', 'SKU-0002', 'SKU-0003', 'SKU-0004'])

    expect(
      generateSequentialRange({ prefix: 'A', suffix: 'B', start: 98, count: 3, pad: 3 }),
    ).toEqual(['A098B', 'A099B', 'A100B'])

    expect(generateSequentialRange({ prefix: 'X', start: -5, count: 0, pad: 2 })).toEqual(['X00'])
    expect(generateSequentialRange({ prefix: 'N', start: 1, count: 9999, pad: 1 })).toHaveLength(500)
  })

  it('converts 1D barcode layers to valid ZPL II scripts', () => {
    const zpl = barcodesToZpl(
      [
        { id: '1', text: 'ZEUS-123', format: 'CODE128', height: 90 },
        { id: '2', text: '5901234123457', format: 'EAN13', height: 80 },
        { id: '3', text: '10012345000017', format: 'ITF14', height: 85 },
        { id: '4', text: '036000291452', format: 'UPC', height: 75 },
        { id: '5', text: 'ZEUS39', format: 'CODE39', height: 70 },
      ],
      { barWidth: 3, displayValue: false },
    )

    expect(zpl.startsWith('^XA')).toBe(true)
    expect(zpl.trimEnd().endsWith('^XZ')).toBe(true)
    expect(zpl).toContain('^BY3,3,80')
    expect(zpl).toContain('^BCN,90,N,N,N^FDZEUS-123^FS')
    expect(zpl).toContain('^BEN,80,N,N^FD5901234123457^FS')
    expect(zpl).toContain('^B2N,85,N,N,N^FD10012345000017^FS')
    expect(zpl).toContain('^BUN,75,N,N,Y^FD036000291452^FS')
    expect(zpl).toContain('^B3N,N,70,N,N^FDZEUS39^FS')
  })

  it('encodes UTF-8 SVG payloads safely to base64', () => {
    const svg = '<svg><text>Café — €100 ✓</text></svg>'
    const b64 = encodeSvgBase64(svg)
    const decoded = new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)))
    expect(decoded).toBe(svg)
  })
})
