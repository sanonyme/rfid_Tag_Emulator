import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toBlob, toPng } from 'html-to-image'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Label } from './ui/label'
import { Textarea } from './ui/textarea'
import { Badge } from './ui/badge'
import { Switch } from './ui/switch'
import { EPCDecoder, uidToEpcSerial } from '../lib/decoder'
import {
  buildTdtAiJson,
  buildTdtBareIdentifier,
  prewarmTdt,
  tdtAutodetect,
  tdtDecode,
  tdtEncode,
  tdtGetSchemeInputs,
  tdtListSchemes,
  type TdtDecodeResult,
  type TdtDetectedScheme,
  type TdtOutputLevel,
  type TdtSchemeInputs,
} from '../lib/tdt'
import {
  ArrowDown,
  ArrowUp,
  ArrowLeft,
  ArrowRight,
  Copy,
  Check,
  Loader2,
  Sparkles,
  Download,
  Eraser,
  ClipboardPaste,
  Binary,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from './ui/select'

const PARTITION_TABLE = [
  { companyBits: 40, itemBits: 4 },
  { companyBits: 37, itemBits: 7 },
  { companyBits: 34, itemBits: 10 },
  { companyBits: 30, itemBits: 14 },
  { companyBits: 27, itemBits: 17 },
  { companyBits: 24, itemBits: 20 },
  { companyBits: 20, itemBits: 24 },
]

/** Options for exporting only the SGTIN-96 bit-layout div (not surrounding UI). */
const BIT_LAYOUT_IMAGE_OPTS = {
  pixelRatio: 2,
  backgroundColor: '#fafafa',
  cacheBust: true,
} as const

const BIT_SEGMENTS = [
  { label: 'Header', bits: 8, color: 'bg-blue-500/90 dark:bg-blue-600/90', text: 'text-white' },
  { label: 'Filter', bits: 3, color: 'bg-emerald-500/90 dark:bg-emerald-600/90', text: 'text-white' },
  { label: 'Partition', bits: 3, color: 'bg-amber-500/90 dark:bg-amber-600/90', text: 'text-white' },
  { label: 'Company', bits: 0, color: 'bg-violet-500/90 dark:bg-violet-600/90', text: 'text-white' },
  { label: 'Item Ref', bits: 0, color: 'bg-rose-500/90 dark:bg-rose-600/90', text: 'text-white' },
  { label: 'Serial', bits: 38, color: 'bg-cyan-500/90 dark:bg-cyan-600/90', text: 'text-white' },
]

const OUTPUT_LABELS: Record<TdtOutputLevel, string> = {
  BINARY: 'Binary encoded TDS data',
  HEX: 'Hex encoded TDS data',
  PURE_IDENTITY: 'EPC Pure URI',
  TAG_ENCODING: 'EPC Tag URI',
  LEGACY: 'Legacy',
  GS1_DIGITAL_LINK: 'GS1 Digital Link URI',
  GS1_AI_JSON: 'GS1 AI String (JSON)',
  BARE_IDENTIFIER: 'Bare Identifier',
  TEI: 'Text Element Identifier',
}

const OUTPUT_ORDER: TdtOutputLevel[] = [
  'PURE_IDENTITY',
  'TAG_ENCODING',
  'GS1_DIGITAL_LINK',
  'GS1_AI_JSON',
  'BARE_IDENTIFIER',
  'TEI',
  'HEX',
  'BINARY',
  'LEGACY',
]

const EXAMPLE_EPCS: Array<{ label: string; value: string }> = [
  { label: 'SGTIN-96', value: '3034257BF400B40000000123' },
  { label: 'TDS 2.x Hex', value: 'F73095212341234538566CB0AFC4' },
  { label: 'AI JSON', value: '{"01":"09521234123453","21":"32a/b"}' },
  { label: 'Digital Link', value: 'https://id.gs1.org/01/09521234123453/21/32a%2Fb' },
  { label: 'Tag URI', value: 'urn:epc:tag:sgtin-198:0.9521234.012345.32a%2F' },
  { label: 'Pure URI', value: 'urn:epc:id:sgtin:9521234.012345.32a%2Fb' },
  { label: 'Bare ID', value: 'gtin=09521234123453;serial=32a/b' },
]

const EXAMPLE_ENCODE: Array<{ label: string; value: string }> = [
  { label: 'AI JSON', value: '{"01":"09521234123453","21":"32a/b"}' },
  { label: 'Digital Link', value: 'https://id.gs1.org/01/09521234123453/21/32a%2Fb' },
  { label: 'Pure URI', value: 'urn:epc:id:sgtin:9521234.012345.32a%2Fb' },
  { label: 'Tag URI', value: 'urn:epc:tag:sgtin-198:0.9521234.012345.32a%2F' },
  { label: 'Bare ID', value: 'gtin=09521234123453;serial=32a/b' },
]

function buildSgtinAiJson(
  gtin: string,
  serial: string,
  serialIsUid: boolean,
): { input?: string; error?: string } {
  let serialVal = serial.trim()
  if (serialIsUid) {
    const parsed = uidToEpcSerial(serialVal)
    if (parsed.error) return { error: parsed.error }
    serialVal = parsed.serial
  }
  const digits = gtin.replace(/\D/g, '')
  let gtin14: string
  if (digits.length === 13) {
    gtin14 = digits + EPCDecoder.calculateCheckDigit(digits)
  } else if (digits.length === 14) {
    gtin14 = digits
  } else {
    return { error: 'GTIN must be 13 or 14 digits' }
  }
  return { input: JSON.stringify({ '01': gtin14, '21': serialVal }) }
}

function schemeFamily(scheme: string): string {
  const trimmed = scheme.trim()
  if (!trimmed) return ''
  return trimmed.replace(/[-+].*$/, '').toUpperCase()
}

function selfCheckDigits(
  raw: string,
  bodyLen: number,
  label: string,
  fixedPrefix = '',
): { value?: string; error?: string } {
  const digits = raw.replace(/\D/g, '')
  if (digits.length === bodyLen) {
    return { value: digits + EPCDecoder.calculateCheckDigit(fixedPrefix + digits) }
  }
  if (digits.length === bodyLen + 1) {
    const body = digits.slice(0, bodyLen)
    const provided = digits.slice(-1)
    const calc = EPCDecoder.calculateCheckDigit(fixedPrefix + body)
    if (provided !== calc) {
      return { error: `${label} check digit mismatch (expected ${calc})` }
    }
    return { value: digits }
  }
  return { error: `${label} must be ${bodyLen} or ${bodyLen + 1} digits` }
}

interface QuickField {
  key: string
  label: string
  placeholder: string
  checkDigit?: { bodyLen: number; fixedPrefix?: string }
  optional?: boolean
}

interface QuickSchemeConfig {
  title: string
  fields: QuickField[]
  usesCompanyPrefixLength: boolean
  usesFilter: boolean
  usesUidToggle?: boolean
  build: (values: Record<string, string>, ctx: { serialIsUid: boolean }) => { input?: string; error?: string }
}

const QUICK_SCHEME_CONFIGS: Record<string, QuickSchemeConfig> = {
  SGTIN: {
    title: 'Quick SGTIN',
    usesCompanyPrefixLength: true,
    usesFilter: true,
    usesUidToggle: true,
    fields: [
      { key: 'gtin', label: 'GTIN / UPC', placeholder: 'e.g. 1234567890123', checkDigit: { bodyLen: 13 } },
      { key: 'serial', label: 'Serial number', placeholder: 'e.g. 12345' },
    ],
    build: (v, ctx) => buildSgtinAiJson(v.gtin || '', v.serial || '', ctx.serialIsUid),
  },
  SSCC: {
    title: 'Quick SSCC',
    usesCompanyPrefixLength: true,
    usesFilter: true,
    fields: [
      { key: 'sscc', label: 'SSCC', placeholder: 'e.g. 106141412345678908', checkDigit: { bodyLen: 17 } },
    ],
    build: (v) => {
      const r = selfCheckDigits(v.sscc || '', 17, 'SSCC')
      if (r.error) return { error: r.error }
      return { input: JSON.stringify({ '00': r.value }) }
    },
  },
  SGLN: {
    title: 'Quick SGLN',
    usesCompanyPrefixLength: true,
    usesFilter: true,
    fields: [
      { key: 'gln', label: 'GLN', placeholder: 'e.g. 0614141000005', checkDigit: { bodyLen: 12 } },
      { key: 'serial', label: 'Extension / serial (optional)', placeholder: 'e.g. 32a/b', optional: true },
    ],
    build: (v) => {
      const r = selfCheckDigits(v.gln || '', 12, 'GLN')
      if (r.error) return { error: r.error }
      const serial = (v.serial || '').trim()
      const obj: Record<string, string> = { '414': r.value! }
      if (serial) obj['254'] = serial
      return { input: JSON.stringify(obj) }
    },
  },
  GRAI: {
    title: 'Quick GRAI',
    usesCompanyPrefixLength: true,
    usesFilter: true,
    fields: [
      { key: 'grai', label: 'Company prefix + asset type', placeholder: '12 digits, e.g. 061414100000', checkDigit: { bodyLen: 12, fixedPrefix: '0' } },
      { key: 'serial', label: 'Serial', placeholder: 'e.g. 12345' },
    ],
    build: (v) => {
      const r = selfCheckDigits(v.grai || '', 12, 'GRAI', '0')
      if (r.error) return { error: r.error }
      const serial = (v.serial || '').trim()
      if (!serial) return { error: 'Serial is required for GRAI' }
      return { input: JSON.stringify({ '8003': '0' + r.value + serial }) }
    },
  },
  GDTI: {
    title: 'Quick GDTI',
    usesCompanyPrefixLength: true,
    usesFilter: true,
    fields: [
      { key: 'gdti', label: 'Company prefix + document type', placeholder: '12 digits, e.g. 061414100000', checkDigit: { bodyLen: 12 } },
      { key: 'serial', label: 'Serial', placeholder: 'e.g. 12345' },
    ],
    build: (v) => {
      const r = selfCheckDigits(v.gdti || '', 12, 'GDTI')
      if (r.error) return { error: r.error }
      const serial = (v.serial || '').trim()
      if (!serial) return { error: 'Serial is required for GDTI' }
      return { input: JSON.stringify({ '253': r.value + serial }) }
    },
  },
  GSRN: {
    title: 'Quick GSRN',
    usesCompanyPrefixLength: true,
    usesFilter: true,
    fields: [
      { key: 'gsrn', label: 'GSRN', placeholder: '17 or 18 digits', checkDigit: { bodyLen: 17 } },
    ],
    build: (v) => {
      const r = selfCheckDigits(v.gsrn || '', 17, 'GSRN')
      if (r.error) return { error: r.error }
      return { input: JSON.stringify({ '8018': r.value }) }
    },
  },
  GSRNP: {
    title: 'Quick GSRN — Provider',
    usesCompanyPrefixLength: true,
    usesFilter: true,
    fields: [
      { key: 'gsrnp', label: 'GSRN — Provider', placeholder: '17 or 18 digits', checkDigit: { bodyLen: 17 } },
    ],
    build: (v) => {
      const r = selfCheckDigits(v.gsrnp || '', 17, 'GSRN')
      if (r.error) return { error: r.error }
      return { input: JSON.stringify({ '8017': r.value }) }
    },
  },
  GIAI: {
    title: 'Quick GIAI',
    usesCompanyPrefixLength: true,
    usesFilter: true,
    fields: [
      { key: 'giai', label: 'GIAI', placeholder: 'company prefix + asset ref, e.g. 06141410012345' },
    ],
    build: (v) => {
      const digits = (v.giai || '').replace(/\D/g, '')
      if (digits.length < 13) return { error: 'GIAI (company prefix + asset reference) must be at least 13 digits' }
      return { input: JSON.stringify({ '8004': digits }) }
    },
  },
  GID: {
    title: 'Quick GID',
    usesCompanyPrefixLength: false,
    usesFilter: false,
    fields: [
      { key: 'generalManager', label: 'General manager number', placeholder: 'e.g. 95100000' },
      { key: 'objectClass', label: 'Object class', placeholder: 'e.g. 12345' },
      { key: 'serial', label: 'Serial', placeholder: 'e.g. 400' },
    ],
    build: (v) => {
      const gm = (v.generalManager || '').replace(/\D/g, '')
      const oc = (v.objectClass || '').replace(/\D/g, '')
      const serial = (v.serial || '').replace(/\D/g, '')
      if (!gm || !oc || !serial) return { error: 'General manager, object class, and serial are all required' }
      return { input: `generalmanager=${gm};objectclass=${oc};serial=${serial}` }
    },
  },
  USDOD: {
    title: 'Quick USDOD',
    usesCompanyPrefixLength: false,
    usesFilter: true,
    fields: [
      { key: 'cage', label: 'CAGE / DoDAAC', placeholder: 'e.g. ABC12' },
      { key: 'serial', label: 'Serial', placeholder: 'e.g. 12345' },
    ],
    build: (v) => {
      const cage = (v.cage || '').trim().toUpperCase()
      const serial = (v.serial || '').replace(/\D/g, '')
      if (!/^[0-9A-HJ-NP-Z]{5,6}$/.test(cage)) return { error: 'CAGE/DoDAAC must be 5-6 chars, no I or O' }
      if (!serial) return { error: 'Serial is required' }
      return { input: `cageordodaac=${cage};serial=${serial}` }
    },
  },
}

const TDT_CHECK_DIGIT: Record<string, { bodyLen: number; fixedPrefix?: string }> = {
  gtin: { bodyLen: 13 },
  sscc: { bodyLen: 17 },
  gln: { bodyLen: 12 },
  gsrn: { bodyLen: 17 },
  gsrnp: { bodyLen: 17 },
}

function quickConfigFromTdt(meta: TdtSchemeInputs): QuickSchemeConfig {
  const fieldNames = new Set(meta.fields.map((f) => f.name))
  return {
    title: `Quick ${meta.scheme}`,
    usesCompanyPrefixLength: meta.requiresGcpLength,
    usesFilter: meta.hasFilter,
    usesUidToggle: fieldNames.has('serial') && fieldNames.has('gtin'),
    fields: meta.fields.map((f) => ({
      key: f.name,
      label: f.label,
      placeholder: f.placeholder,
      checkDigit: TDT_CHECK_DIGIT[f.name],
    })),
    build: (values, ctx) => {
      const vals: Record<string, string> = {}
      for (const f of meta.fields) {
        let v = (values[f.name] ?? '').trim()
        if (!v) continue
        if (f.name === 'gtin') {
          const digits = v.replace(/\D/g, '')
          if (digits.length === 13) v = digits + EPCDecoder.calculateCheckDigit(digits)
          else if (digits.length === 14) v = digits
          else return { error: 'GTIN must be 13 or 14 digits' }
        }
        if (f.name === 'serial' && ctx.serialIsUid) {
          const parsed = uidToEpcSerial(v)
          if (parsed.error) return { error: parsed.error }
          v = parsed.serial
        }
        vals[f.name] = v
      }
      if (!Object.keys(vals).length) {
        return { error: 'Fill the quick fields below or paste an identifier above' }
      }
      const preferBare = /\+{1,2}$/.test(meta.scheme) || fieldNames.has('hostname')
      if (!preferBare) {
        const ai = buildTdtAiJson(meta.aiSequence, meta.fields, vals)
        if (ai) return { input: ai }
      }
      const bare = buildTdtBareIdentifier(vals)
      if (!bare) return { error: 'Fill the quick fields below or paste an identifier above' }
      return { input: bare }
    },
  }
}

const SCHEME_AUTO = '__auto__'

function TdtSchemeSelect({
  value,
  onValueChange,
  detected,
  allSchemes,
  id,
}: {
  value: string
  onValueChange: (scheme: string) => void
  detected: TdtDetectedScheme[]
  allSchemes: string[]
  id?: string
}) {
  const detectedNames = new Set(detected.map((d) => d.scheme))
  const rest = allSchemes.filter((s) => !detectedNames.has(s)).sort((a, b) => a.localeCompare(b))
  const autoHint = detected[0]?.scheme

  return (
    <Select
      value={value || SCHEME_AUTO}
      onValueChange={(v) => onValueChange(v === SCHEME_AUTO ? '' : v)}
    >
      <SelectTrigger id={id} className="h-8 rounded-lg border-border/60 bg-background text-xs shadow-none">
        <SelectValue placeholder="Scheme" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={SCHEME_AUTO}>
          Auto-detect{autoHint ? ` · ${autoHint}` : ''}
        </SelectItem>
        {detected.length > 0 && (
          <SelectGroup>
            <SelectLabel>Detected</SelectLabel>
            {detected.map((d) => (
              <SelectItem key={`d-${d.scheme}-${d.level}`} value={d.scheme}>
                {d.scheme}
                <span className="ml-2 text-xs text-muted-foreground">{d.level}</span>
                {typeof d.detectedGCPLength === 'number' && d.detectedGCPLength > 0 && (
                  <span className="ml-2 text-[10px] text-muted-foreground">
                    GCP {d.detectedGCPLength}
                  </span>
                )}
              </SelectItem>
            ))}
          </SelectGroup>
        )}
        {rest.length > 0 && (
          <SelectGroup>
            <SelectLabel>All schemes</SelectLabel>
            {rest.map((s) => (
              <SelectItem key={`a-${s}`} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectGroup>
        )}
      </SelectContent>
    </Select>
  )
}

function CopyButton({ text, compact = false }: { text?: string; compact?: boolean }) {
  const [copied, setCopied] = useState(false)
  const onClick = () => {
    if (!text) return
    void navigator.clipboard.writeText(text)
    setCopied(true)
    toast.success('Copied to clipboard')
    window.setTimeout(() => setCopied(false), 1400)
  }
  return (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      className={cn('shrink-0 rounded-md', compact ? 'h-6 w-6' : 'h-7 w-7')}
      onClick={onClick}
      disabled={!text}
      title="Copy"
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 text-[hsl(var(--success))]" />
      ) : (
        <Copy className="h-3.5 w-3.5 text-muted-foreground" />
      )}
    </Button>
  )
}

function EpcBitVisualizer({
  decoded,
  epcHex,
}: {
  decoded: {
    filter?: number
    partition?: number
    companyPrefix?: string
    itemReference?: string
    serial?: string
  }
  epcHex?: string
}) {
  const layoutCaptureRef = useRef<HTMLDivElement>(null)
  const [savingImage, setSavingImage] = useState(false)
  const [copyingImage, setCopyingImage] = useState(false)

  const partition = decoded.partition ?? 0
  const rule = PARTITION_TABLE[partition] || PARTITION_TABLE[0]!

  const segments = BIT_SEGMENTS.map((seg, i) => {
    let bits = seg.bits
    let value = ''
    if (i === 3) {
      bits = rule.companyBits
      value = decoded.companyPrefix || ''
    } else if (i === 4) {
      bits = rule.itemBits
      value = decoded.itemReference || ''
    } else if (i === 0) value = '0x30'
    else if (i === 1) value = String(decoded.filter ?? '')
    else if (i === 2) value = String(decoded.partition ?? '')
    else if (i === 5) value = decoded.serial || ''
    return { ...seg, bits, value }
  })

  const totalBits = 96

  const getLayoutPngBlob = useCallback(async (): Promise<Blob> => {
    const node = layoutCaptureRef.current
    if (!node) throw new Error('Missing layout node')
    const blob = await toBlob(node, { ...BIT_LAYOUT_IMAGE_OPTS })
    if (!blob) throw new Error('Empty image')
    return blob
  }, [])

  const copyLayoutImage = useCallback(async () => {
    const node = layoutCaptureRef.current
    if (!node) return
    setCopyingImage(true)
    try {
      const blob = await getLayoutPngBlob()
      if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
        toast.error('Copying images is not supported in this environment')
        return
      }
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      toast.success('Bit layout image copied')
    } catch {
      toast.error('Could not copy image')
    } finally {
      setCopyingImage(false)
    }
  }, [getLayoutPngBlob])

  const saveDeconstructionImage = useCallback(async () => {
    const node = layoutCaptureRef.current
    if (!node) return
    setSavingImage(true)
    try {
      const dataUrl = await toPng(node, {
        ...BIT_LAYOUT_IMAGE_OPTS,
        style: { transform: 'scale(1)' },
      })
      const slug = (epcHex || '')
        .replace(/[^0-9A-Fa-f]/g, '')
        .slice(0, 24)
        .toLowerCase()
      const name = slug
        ? `sgtin96-deconstruction-${slug}.png`
        : `sgtin96-deconstruction-${Date.now()}.png`
      const a = document.createElement('a')
      a.href = dataUrl
      a.download = name
      a.click()
      toast.success('Saved bit layout as PNG')
    } catch {
      toast.error('Could not save image')
    } finally {
      setSavingImage(false)
    }
  }, [epcHex])

  const exportBusy = savingImage || copyingImage

  return (
    <div className="space-y-2">
      <div
        ref={layoutCaptureRef}
        className="space-y-2.5 rounded-xl border border-border/50 bg-background/80 p-3.5"
        data-export="sgtin96-bit-layout"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
            SGTIN-96 Bit Layout
          </span>
          <Badge variant="outline" className="h-5 rounded-full font-mono text-[10px] tabular-nums">
            96 bits
          </Badge>
        </div>
        <div className="flex h-9 overflow-hidden rounded-lg ring-1 ring-border/40">
          {segments.map((seg, i) => (
            <div
              key={i}
              className={cn(
                'relative flex items-center justify-center overflow-hidden transition-colors',
                seg.color,
                seg.bits < 8 && 'min-w-[2px]',
              )}
              style={{ width: `${(seg.bits / totalBits) * 100}%` }}
              title={`${seg.label}: ${seg.bits} bits — ${seg.value}`}
            >
              {seg.bits >= 8 && (
                <span className={cn('truncate px-1 text-[10px] font-semibold drop-shadow-xs', seg.text)}>
                  {seg.label}
                </span>
              )}
            </div>
          ))}
        </div>
        <div className="flex h-7 overflow-hidden rounded-lg border border-border/50 bg-muted/20">
          {segments.map((seg, i) => (
            <div
              key={i}
              className="flex items-center justify-center overflow-hidden border-r border-border/35 last:border-0"
              style={{ width: `${(seg.bits / totalBits) * 100}%` }}
            >
              <span className="truncate px-1 font-mono text-[10px] tabular-nums text-foreground/85">
                {seg.value}
              </span>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-x-3.5 gap-y-1.5 pt-0.5">
          {segments.map((seg, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <div className={cn('h-2 w-2 shrink-0 rounded-xs', seg.color)} />
              <span className="text-[10.5px] tabular-nums text-muted-foreground">
                {seg.label} ({seg.bits}b)
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap justify-end gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 gap-1.5 rounded-lg px-2.5 text-[11px]"
          onClick={() => void copyLayoutImage()}
          disabled={exportBusy}
        >
          {copyingImage ? <Loader2 className="h-3 w-3 animate-spin" /> : <Copy className="h-3 w-3" />}
          Copy Image
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 gap-1.5 rounded-lg px-2.5 text-[11px]"
          onClick={() => void saveDeconstructionImage()}
          disabled={exportBusy}
        >
          {savingImage ? <Loader2 className="h-3 w-3 animate-spin" /> : <Download className="h-3 w-3" />}
          Save PNG
        </Button>
      </div>
    </div>
  )
}

function CheckDigitHint({
  raw,
  bodyLen,
  fixedPrefix = '',
}: {
  raw: string
  bodyLen: number
  fixedPrefix?: string
}) {
  const digits = raw.replace(/\D/g, '')
  if (digits.length === bodyLen) {
    const check = EPCDecoder.calculateCheckDigit(fixedPrefix + digits)
    return (
      <p className="text-[11px] text-muted-foreground">
        Check digit:{' '}
        <span className="rounded bg-primary/12 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-primary">
          {check}
        </span>
      </p>
    )
  }
  if (digits.length === bodyLen + 1) {
    const body = digits.slice(0, bodyLen)
    const providedCheck = digits.slice(-1)
    const calcCheck = EPCDecoder.calculateCheckDigit(fixedPrefix + body)
    const isValid = providedCheck === calcCheck
    return (
      <div
        className="flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px]"
        style={
          isValid
            ? {
                borderColor: 'hsl(var(--success) / 0.35)',
                backgroundColor: 'hsl(var(--success) / 0.1)',
                color: 'hsl(var(--success))',
              }
            : {
                borderColor: 'hsl(var(--destructive) / 0.4)',
                backgroundColor: 'hsl(var(--destructive) / 0.08)',
                color: 'hsl(var(--destructive))',
              }
        }
      >
        {isValid ? (
          <CheckCircle2 className="h-3 w-3 shrink-0" />
        ) : (
          <AlertCircle className="h-3 w-3 shrink-0" />
        )}
        <span>{isValid ? 'Valid GS1 check digit' : `Check digit mismatch (expected ${calcCheck})`}</span>
      </div>
    )
  }
  return null
}

function OutputRow({
  label,
  value,
  onSendToEncoder,
}: {
  label: string
  value?: string
  onSendToEncoder?: (v: string) => void
}) {
  if (!value) return null
  return (
    <div className="rounded-lg border border-border/45 bg-background/80 p-2.5 space-y-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          {label}
        </span>
        <div className="flex items-center gap-0.5">
          {onSendToEncoder && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 gap-1 px-1.5 text-[10px] text-muted-foreground hover:text-primary"
              onClick={() => onSendToEncoder(value)}
              title="Load into Encoder"
            >
              Encode
              <ArrowRight className="h-2.5 w-2.5" />
            </Button>
          )}
          <CopyButton text={value} compact />
        </div>
      </div>
      <code className="block max-h-24 overflow-auto break-all font-mono text-[11px] leading-relaxed text-foreground">
        {value}
      </code>
    </div>
  )
}

type DecoderStudioView = 'split' | 'decode' | 'encode'

export function DecoderTab() {
  const [viewMode, setViewMode] = useState<DecoderStudioView>('split')

  // -------- Decode state --------
  const [epcInput, setEpcInput] = useState('')
  const [forcedScheme, setForcedScheme] = useState<string>('')
  const [tdtResult, setTdtResult] = useState<TdtDecodeResult | null>(null)
  const [sgtinResult, setSgtinResult] = useState<{
    gtin?: string
    serial?: string
    error?: string
    companyPrefix?: string
    itemReference?: string
    filter?: number
    partition?: number
  } | null>(null)
  const [decodeError, setDecodeError] = useState<string | null>(null)
  const [decoding, setDecoding] = useState(false)
  const [decodeDetected, setDecodeDetected] = useState<TdtDetectedScheme[]>([])
  const [allTdtSchemes, setAllTdtSchemes] = useState<string[]>([])

  // -------- Encode (TDT → HEX) --------
  const [encodeInput, setEncodeInput] = useState('')
  const [encodeScheme, setEncodeScheme] = useState('')
  const [encodeDetected, setEncodeDetected] = useState<TdtDetectedScheme[]>([])
  const [tdtSchemeInputs, setTdtSchemeInputs] = useState<TdtSchemeInputs | null>(null)
  const [tdtFieldsLoading, setTdtFieldsLoading] = useState(false)
  const [quickValues, setQuickValues] = useState<Record<string, string>>({})
  const [companyPrefixLen, setCompanyPrefixLen] = useState('6')
  const [filterValue, setFilterValue] = useState('0')
  const [encodedResult, setEncodedResult] = useState<{
    value?: string
    scheme?: string
    error?: string
  } | null>(null)
  const [serialIsUid, setSerialIsUid] = useState(false)
  const [encoding, setEncoding] = useState(false)

  const activeFamily = schemeFamily(encodeScheme) || 'SGTIN'
  const quickConfig = useMemo(() => {
    if (tdtSchemeInputs?.scheme && /\+{1,2}$/.test(tdtSchemeInputs.scheme)) {
      return quickConfigFromTdt(tdtSchemeInputs)
    }
    const family = QUICK_SCHEME_CONFIGS[activeFamily]
    if (family) return family
    if (tdtSchemeInputs) return quickConfigFromTdt(tdtSchemeInputs)
    return null
  }, [activeFamily, tdtSchemeInputs])

  const setQuickValue = (key: string, value: string) => {
    setQuickValues((prev) => ({ ...prev, [key]: value }))
  }

  useEffect(() => {
    prewarmTdt()
    void tdtListSchemes().then(setAllTdtSchemes).catch(() => {})
  }, [])

  useEffect(() => {
    const scheme = encodeScheme || 'SGTIN-96'
    let cancelled = false
    setTdtFieldsLoading(true)
    void tdtGetSchemeInputs(scheme)
      .then((meta) => {
        if (cancelled) return
        setTdtSchemeInputs(meta)
        setQuickValues((prev) => {
          const next: Record<string, string> = {}
          const keys = /\+{1,2}$/.test(scheme)
            ? (meta?.fields.map((f) => f.name) ?? [])
            : QUICK_SCHEME_CONFIGS[schemeFamily(scheme)]?.fields.map((f) => f.key) ??
              meta?.fields.map((f) => f.name) ??
              []
          for (const key of keys) next[key] = prev[key] ?? ''
          return next
        })
      })
      .catch(() => {
        if (!cancelled) setTdtSchemeInputs(null)
      })
      .finally(() => {
        if (!cancelled) setTdtFieldsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [encodeScheme])

  useEffect(() => {
    const raw = epcInput.trim()
    if (!raw) {
      setDecodeDetected([])
      return
    }
    void tdtAutodetect(raw).then(setDecodeDetected)
  }, [epcInput])

  useEffect(() => {
    const raw = encodeInput.trim()
    if (!raw) {
      setEncodeDetected([])
      return
    }
    void tdtAutodetect(raw).then(setEncodeDetected)
  }, [encodeInput])

  const handleDecode = useCallback(
    async (overrides?: { raw?: string; scheme?: string; silent?: boolean }) => {
      const raw = (overrides?.raw ?? epcInput).trim()
      if (!raw) {
        setTdtResult(null)
        setSgtinResult(null)
        setDecodeError(null)
        return
      }

      setDecoding(true)
      setDecodeError(null)
      try {
        const cleanHex = raw.replace(/[^0-9A-Fa-f]/g, '')
        const sgtin =
          cleanHex.length === 24 ? EPCDecoder.decodeSgtin96(cleanHex) : { error: 'Not 24 hex chars' }
        setSgtinResult(sgtin.error ? null : sgtin)

        const schemeToUse =
          overrides && 'scheme' in overrides
            ? overrides.scheme || undefined
            : forcedScheme || undefined
        const r = await tdtDecode(raw, { scheme: schemeToUse })
        if (!r.ok) {
          setTdtResult(null)
          setDecodeError(r.error)
          if (!overrides?.silent) toast.error(r.error)
          return
        }
        setTdtResult(r.result)
        if (!overrides?.silent) toast.success(`Decoded as ${r.result.scheme}`)
      } catch (e) {
        const msg = (e as Error).message || 'Decoding failed'
        setDecodeError(msg)
        if (!overrides?.silent) toast.error(msg)
      } finally {
        setDecoding(false)
      }
    },
    [epcInput, forcedScheme],
  )

  useEffect(() => {
    const onClipboard = (ev: Event) => {
      const detail = (ev as CustomEvent<{ text?: string }>).detail
      const text = (detail?.text || '').trim()
      if (!text) {
        toast.error('Clipboard is empty')
        return
      }
      setEpcInput(text)
      void handleDecode({ raw: text })
    }
    window.addEventListener('zeus:decode-clipboard', onClipboard)
    return () => window.removeEventListener('zeus:decode-clipboard', onClipboard)
  }, [handleDecode])

  const handlePasteDecode = async () => {
    try {
      const text = (await navigator.clipboard.readText()).trim()
      if (!text) {
        toast.error('Clipboard is empty')
        return
      }
      setEpcInput(text)
      if (viewMode === 'encode') setViewMode('split')
      await handleDecode({ raw: text })
    } catch {
      toast.error('Could not read clipboard')
    }
  }

  const handleSchemeChange = (scheme: string) => {
    setForcedScheme(scheme)
    if (epcInput.trim()) {
      void handleDecode({ scheme })
    }
  }

  const handleEncode = async () => {
    let raw = encodeInput.trim()
    let fromQuickPanel = false
    if (!raw) {
      if (!quickConfig) {
        const msg = `Loading TDT fields for ${encodeScheme || activeFamily}… try again in a moment, or paste an identifier above`
        setEncodedResult({ error: msg })
        return
      }
      const built = quickConfig.build(quickValues, { serialIsUid })
      if (built.error) {
        setEncodedResult({ error: built.error })
        toast.error(built.error)
        return
      }
      raw = built.input!
      fromQuickPanel = true
    }

    setEncoding(true)
    setEncodedResult(null)
    try {
      const r = await tdtEncode(raw, 'HEX', {
        scheme: encodeScheme || undefined,
        filter: parseInt(filterValue, 10) || 0,
        ...(fromQuickPanel && quickConfig!.usesCompanyPrefixLength
          ? { gcpLength: parseInt(companyPrefixLen, 10) || 6 }
          : {}),
      })
      if (!r.ok) {
        setEncodedResult({ error: r.error })
        toast.error(r.error)
        return
      }
      setEncodedResult({ value: r.value, scheme: r.scheme })
      toast.success(`Encoded as ${r.scheme}`)
    } catch {
      setEncodedResult({ error: 'Encoding failed' })
      toast.error('Encoding failed')
    } finally {
      setEncoding(false)
    }
  }

  const clearDecoder = () => {
    setEpcInput('')
    setForcedScheme('')
    setTdtResult(null)
    setSgtinResult(null)
    setDecodeError(null)
    setDecodeDetected([])
  }

  const clearEncoder = () => {
    setEncodeInput('')
    setEncodeScheme('')
    setEncodeDetected([])
    setQuickValues({})
    setCompanyPrefixLen('6')
    setFilterValue('0')
    setEncodedResult(null)
    setSerialIsUid(false)
  }

  const handleClearAll = () => {
    clearDecoder()
    clearEncoder()
  }

  const showSgtinViz = !!sgtinResult && tdtResult?.scheme === 'SGTIN-96'

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 overflow-hidden">
      {/* ── Unified Studio Header Bar ── */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 bg-card/80 px-3 py-1.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
            <Binary className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-sm font-semibold leading-tight">GS1 TDT Studio</h2>
              <Badge variant="secondary" className="h-5 rounded-full font-mono text-[10px]">
                {allTdtSchemes.length > 0 ? `${allTdtSchemes.length} schemes` : 'TDS 1.x / 2.x'}
              </Badge>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-border/60 bg-background/80 p-0.5 text-[11px]">
            {(
              [
                { id: 'split', label: 'Split' },
                { id: 'decode', label: 'Decode' },
                { id: 'encode', label: 'Encode' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setViewMode(opt.id)}
                className={cn(
                  'rounded-md px-2.5 py-1 font-medium transition-colors',
                  viewMode === opt.id
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1.5 rounded-lg px-2.5 text-xs"
            onClick={() => void handlePasteDecode()}
            disabled={decoding}
            title="Paste from clipboard and decode immediately"
          >
            <ClipboardPaste className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Paste &amp; Decode</span>
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-destructive"
            onClick={handleClearAll}
            disabled={decoding || encoding}
          >
            <Eraser className="h-3.5 w-3.5" />
            Clear
          </Button>
        </div>
      </div>

      {/* ── Main 2-Pane Studio Container ── */}
      <div
        className={cn(
          'grid min-h-0 flex-1 overflow-hidden rounded-2xl border border-border/60 bg-card/50 shadow-sm divide-y lg:divide-y-0 divide-border/60',
          viewMode === 'split'
            ? 'grid-cols-1 lg:grid-cols-2 lg:divide-x'
            : 'grid-cols-1',
        )}
      >
        {/* ══════════════════════════════════════════════════════════════════
            DECODER PANE
           ══════════════════════════════════════════════════════════════════ */}
        {viewMode !== 'encode' && (
          <section
            data-tour="tour-decoder-decode"
            className="flex min-h-0 flex-col overflow-hidden bg-card/75"
          >
            {/* Pane Header */}
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/50 px-4 py-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                  style={{
                    backgroundColor: 'hsl(var(--info) / 0.14)',
                    color: 'hsl(var(--info))',
                  }}
                >
                  <ArrowDown className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="truncate text-sm font-semibold leading-tight">EPC Decoder</h3>
                    {tdtResult?.scheme && (
                      <Badge variant="outline" className="h-5 rounded-full font-mono text-[10px]">
                        {tdtResult.scheme}
                      </Badge>
                    )}
                  </div>
                  <p className="truncate text-[11px] text-muted-foreground">
                    Hex / binary / URN / Digital Link → all TDT representations
                  </p>
                </div>
              </div>
              {epcInput && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-muted-foreground hover:text-destructive"
                  onClick={clearDecoder}
                  title="Clear decoder"
                >
                  <Eraser className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>

            {/* Scrollable Body */}
            <div className="min-h-0 flex-1 overflow-y-auto p-4 space-y-4">
              {/* Input Card */}
              <div className="space-y-2.5 rounded-xl border border-border/50 bg-muted/15 p-3">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="decoder-epc" className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                    EPC / Identifier Input
                  </Label>
                  {decodeDetected[0]?.scheme && (
                    <span className="font-mono text-[10px] text-primary">
                      Detected: {decodeDetected[0].scheme}
                    </span>
                  )}
                </div>

                <Textarea
                  id="decoder-epc"
                  placeholder="3034257BF400B40000000123  or  urn:epc:tag:sgtin-96:...  or  https://id.gs1.org/01/..."
                  value={epcInput}
                  onChange={(e) => setEpcInput(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                      e.preventDefault()
                      void handleDecode()
                    }
                  }}
                  className="min-h-[78px] resize-y rounded-lg border-border/60 bg-background font-mono text-xs leading-relaxed"
                  rows={3}
                  spellCheck={false}
                />

                {/* Click-to-decode quick examples */}
                <div className="flex flex-wrap items-center gap-1">
                  <span className="mr-0.5 inline-flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                    <Sparkles className="h-3 w-3" />
                  </span>
                  {EXAMPLE_EPCS.map((ex) => (
                    <button
                      key={ex.value}
                      type="button"
                      onClick={() => {
                        setEpcInput(ex.value)
                        void handleDecode({ raw: ex.value, scheme: '' })
                        setForcedScheme('')
                      }}
                      className="rounded-md border border-border/55 bg-background/80 px-2 py-0.5 font-mono text-[10px] text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors"
                    >
                      {ex.label}
                    </button>
                  ))}
                </div>

                {/* Scheme + Decode Action Row */}
                <div className="flex items-center gap-2 pt-0.5">
                  <div className="min-w-0 flex-1">
                    <TdtSchemeSelect
                      id="decode-scheme"
                      value={forcedScheme}
                      onValueChange={handleSchemeChange}
                      detected={decodeDetected}
                      allSchemes={allTdtSchemes}
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => void handleDecode()}
                    className="h-8 shrink-0 gap-1.5 rounded-lg px-4 text-xs font-semibold"
                    disabled={decoding || !epcInput.trim()}
                  >
                    {decoding ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Decoding…
                      </>
                    ) : (
                      'Decode'
                    )}
                  </Button>
                </div>
              </div>

              {/* Error Banner */}
              {decodeError && !tdtResult && (
                <div className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/[0.07] p-3 text-xs text-destructive">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <p className="leading-relaxed font-medium">{decodeError}</p>
                </div>
              )}

              {/* Empty Prompt */}
              {!tdtResult && !decodeError && (
                <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border/60 bg-background/40 px-4 py-10 text-center">
                  <Binary className="h-7 w-7 text-muted-foreground/45" />
                  <p className="text-xs font-medium text-foreground">
                    Paste any EPC hex, binary, URN, or GS1 Digital Link
                  </p>
                  <p className="max-w-xs text-[11px] text-muted-foreground">
                    Or tap one of the example chips above to inspect its full TDT breakdown and bit layout.
                  </p>
                </div>
              )}

              {/* Decoded Results */}
              {tdtResult && (
                <div className="space-y-3.5">
                  {/* Status Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge
                        variant="outline"
                        className="h-5 gap-1 rounded-full px-2 text-[10.5px]"
                        style={{
                          borderColor: 'hsl(var(--success) / 0.4)',
                          backgroundColor: 'hsl(var(--success) / 0.1)',
                          color: 'hsl(var(--success))',
                        }}
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        {tdtResult.scheme}
                      </Badge>
                      {typeof tdtResult.detectedGCPLength === 'number' &&
                        tdtResult.detectedGCPLength > 0 && (
                          <span className="font-mono text-[11px] text-muted-foreground">
                            GCP {tdtResult.detectedGCPLength}
                          </span>
                        )}
                    </div>
                  </div>

                  {/* SGTIN-96 Bit Visualizer + Compact KPI Grid */}
                  {showSgtinViz && sgtinResult && (
                    <div className="space-y-3 rounded-xl border border-border/50 bg-muted/15 p-3">
                      <EpcBitVisualizer
                        decoded={sgtinResult}
                        epcHex={epcInput.replace(/[^0-9A-Fa-f]/g, '')}
                      />

                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        <div className="col-span-2 rounded-lg border border-border/45 bg-background/80 px-2.5 py-2 sm:col-span-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                              GTIN-14 (Check {sgtinResult.gtin?.slice(-1)})
                            </span>
                            <CopyButton text={sgtinResult.gtin} compact />
                          </div>
                          <p className="font-mono text-xs font-semibold tabular-nums text-foreground">
                            {sgtinResult.gtin}
                          </p>
                        </div>

                        <div className="rounded-lg border border-border/45 bg-background/80 px-2.5 py-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                              Serial
                            </span>
                            <CopyButton text={sgtinResult.serial} compact />
                          </div>
                          <p className="truncate font-mono text-xs font-semibold text-primary">
                            {sgtinResult.serial}
                          </p>
                        </div>

                        <div className="rounded-lg border border-border/45 bg-background/80 px-2.5 py-1.5">
                          <span className="block text-[9.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Company Prefix
                          </span>
                          <span className="font-mono text-xs text-foreground">
                            {sgtinResult.companyPrefix}
                          </span>
                        </div>

                        <div className="rounded-lg border border-border/45 bg-background/80 px-2.5 py-1.5">
                          <span className="block text-[9.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Item Ref
                          </span>
                          <span className="font-mono text-xs text-foreground">
                            {sgtinResult.itemReference}
                          </span>
                        </div>

                        <div className="rounded-lg border border-border/45 bg-background/80 px-2.5 py-1.5">
                          <span className="block text-[9.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Filter / Part
                          </span>
                          <span className="font-mono text-xs text-foreground">
                            F{sgtinResult.filter} · P{sgtinResult.partition}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* GS1 Application Identifiers */}
                  {tdtResult.ais.length > 0 && (
                    <div className="space-y-2 rounded-xl border border-border/50 bg-muted/15 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                          GS1 Application Identifiers
                        </span>
                        <Badge variant="outline" className="h-5 rounded-full font-mono text-[10px]">
                          {tdtResult.ais.length} AIs
                        </Badge>
                      </div>
                      <div className="space-y-1.5">
                        {tdtResult.ais.map((ai) => (
                          <div
                            key={ai.ai}
                            className="flex items-center justify-between gap-2 rounded-lg border border-border/45 bg-background/80 px-2.5 py-1.5"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="shrink-0 rounded bg-primary/12 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-primary">
                                ({ai.ai})
                              </span>
                              <span className="hidden sm:inline shrink-0 text-[10.5px] text-muted-foreground">
                                {ai.label}
                              </span>
                              <span className="truncate font-mono text-xs font-medium text-foreground">
                                {ai.value}
                              </span>
                            </div>
                            <CopyButton text={ai.value} compact />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* All TDT Output Levels */}
                  <div className="space-y-2 rounded-xl border border-border/50 bg-muted/15 p-3">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                      All Representations
                    </span>
                    <div className="grid grid-cols-1 gap-2">
                      {OUTPUT_ORDER.map((level) => {
                        const isIdentifierLevel =
                          level === 'PURE_IDENTITY' ||
                          level === 'TAG_ENCODING' ||
                          level === 'GS1_DIGITAL_LINK' ||
                          level === 'GS1_AI_JSON' ||
                          level === 'BARE_IDENTIFIER'
                        return (
                          <OutputRow
                            key={level}
                            label={OUTPUT_LABELS[level]}
                            value={tdtResult.outputs[level]}
                            onSendToEncoder={
                              isIdentifierLevel
                                ? (val) => {
                                    setEncodeInput(val)
                                    if (viewMode === 'decode') setViewMode('split')
                                    toast.success('Loaded into Encoder')
                                  }
                                : undefined
                            }
                          />
                        )
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            ENCODER PANE
           ══════════════════════════════════════════════════════════════════ */}
        {viewMode !== 'decode' && (
          <section
            data-tour="tour-decoder-encode"
            className="flex min-h-0 flex-col overflow-hidden bg-background/50"
          >
            {/* Pane Header */}
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/50 bg-card/65 px-4 py-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
                  <ArrowUp className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="truncate text-sm font-semibold leading-tight">EPC Encoder</h3>
                    <Badge variant="outline" className="h-5 rounded-full font-mono text-[10px]">
                      TDT → HEX
                    </Badge>
                  </div>
                  <p className="truncate text-[11px] text-muted-foreground">
                    Identifier or quick fields → hex EPC across all GS1 schemes
                  </p>
                </div>
              </div>
              {(encodeInput || encodedResult || Object.values(quickValues).some(Boolean)) && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-muted-foreground hover:text-destructive"
                  onClick={clearEncoder}
                  title="Clear encoder"
                >
                  <Eraser className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>

            {/* Scrollable Body */}
            <div className="min-h-0 flex-1 overflow-y-auto p-4 space-y-4">
              {/* Generated HEX Result Card (prominent at top when ready) */}
              {encodedResult && (
                <div
                  className={cn(
                    'rounded-xl border p-3.5 space-y-2',
                    encodedResult.error
                      ? 'border-destructive/40 bg-destructive/[0.07]'
                      : 'border-primary/35 bg-primary/[0.06]',
                  )}
                >
                  {encodedResult.error ? (
                    <div className="flex items-start gap-2 text-xs text-destructive">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <p className="font-medium leading-relaxed">{encodedResult.error}</p>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-[10.5px] font-semibold uppercase tracking-wider text-primary">
                            Generated EPC (HEX)
                          </span>
                          {encodedResult.scheme && (
                            <Badge variant="outline" className="h-5 rounded-full font-mono text-[10px]">
                              {encodedResult.scheme}
                            </Badge>
                          )}
                          {encodedResult.value && (
                            <span className="font-mono text-[10px] text-muted-foreground">
                              {encodedResult.value.length * 4}-bit · {encodedResult.value.length} hex
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <CopyButton text={encodedResult.value} compact />
                          {encodedResult.value && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-6 gap-1 rounded-md px-2 text-[10.5px]"
                              onClick={() => {
                                const hex = encodedResult.value!
                                setEpcInput(hex)
                                setForcedScheme('')
                                if (viewMode === 'encode') setViewMode('split')
                                void handleDecode({ raw: hex, scheme: '' })
                              }}
                            >
                              <ArrowLeft className="h-3 w-3" />
                              Decode
                            </Button>
                          )}
                        </div>
                      </div>
                      <code className="block break-all rounded-lg border border-border/50 bg-background/90 px-3 py-2 font-mono text-xs font-semibold tracking-wide text-foreground sm:text-sm">
                        {encodedResult.value}
                      </code>
                    </>
                  )}
                </div>
              )}

              {/* Direct Identifier Input */}
              <div className="space-y-2.5 rounded-xl border border-border/50 bg-muted/15 p-3">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="encoder-input" className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Identifier Input
                  </Label>
                  {encodeDetected[0]?.scheme && (
                    <span className="font-mono text-[10px] text-primary">
                      Detected: {encodeDetected[0].scheme}
                    </span>
                  )}
                </div>

                <Textarea
                  id="encoder-input"
                  placeholder='{"01":"09521234123453","21":"123"}  or  Digital Link / EPC URI / Bare ID'
                  value={encodeInput}
                  onChange={(e) => setEncodeInput(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                      e.preventDefault()
                      void handleEncode()
                    }
                  }}
                  className="min-h-[68px] resize-y rounded-lg border-border/60 bg-background font-mono text-xs leading-relaxed"
                  rows={2}
                  spellCheck={false}
                />

                <div className="flex flex-wrap items-center gap-1">
                  <span className="mr-0.5 inline-flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                    <Sparkles className="h-3 w-3" />
                  </span>
                  {(tdtSchemeInputs?.examples?.length ? tdtSchemeInputs.examples : EXAMPLE_ENCODE).map((ex) => (
                    <button
                      key={`${ex.label}-${ex.value}`}
                      type="button"
                      onClick={() => setEncodeInput(ex.value)}
                      className="rounded-md border border-border/55 bg-background/80 px-2 py-0.5 font-mono text-[10px] text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors"
                    >
                      {ex.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-1">
                  <Label htmlFor="encode-scheme" className="text-[11px] font-medium text-muted-foreground">
                    Target Scheme
                  </Label>
                  <TdtSchemeSelect
                    id="encode-scheme"
                    value={encodeScheme}
                    onValueChange={setEncodeScheme}
                    detected={encodeDetected}
                    allSchemes={allTdtSchemes}
                  />
                </div>
              </div>

              {/* Quick Scheme Builder */}
              <div className="space-y-3 rounded-xl border border-border/50 bg-muted/15 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {quickConfig ? `Or ${quickConfig.title}` : 'Quick Fields'}
                  </span>
                  <Badge variant="outline" className="h-5 rounded-full font-mono text-[10px]">
                    {tdtSchemeInputs?.scheme || encodeScheme || activeFamily}
                  </Badge>
                </div>

                {quickConfig ? (
                  <div className="space-y-3">
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {quickConfig.fields.map((field) => (
                        <div
                          key={field.key}
                          className={cn(
                            'space-y-1.5',
                            quickConfig.fields.length === 1 && 'sm:col-span-2',
                          )}
                        >
                          <Label htmlFor={`quick-${field.key}`} className="text-xs font-medium">
                            {field.label}
                          </Label>
                          <Input
                            id={`quick-${field.key}`}
                            placeholder={
                              field.key === 'serial' && quickConfig.usesUidToggle && serialIsUid
                                ? 'e.g. E0167801034E89FC'
                                : field.placeholder
                            }
                            value={quickValues[field.key] || ''}
                            onChange={(e) => setQuickValue(field.key, e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault()
                                void handleEncode()
                              }
                            }}
                            className="h-8 rounded-lg border-border/60 bg-background font-mono text-xs"
                          />
                          {field.checkDigit && (
                            <CheckDigitHint
                              raw={quickValues[field.key] || ''}
                              bodyLen={field.checkDigit.bodyLen}
                              fixedPrefix={field.checkDigit.fixedPrefix}
                            />
                          )}
                        </div>
                      ))}
                    </div>

                    {quickConfig.usesUidToggle && (
                      <label className="flex items-center justify-between gap-2 rounded-lg border border-border/45 bg-background/80 px-2.5 py-2 cursor-pointer">
                        <div className="min-w-0">
                          <span className="text-xs font-medium">UID serial input</span>
                          <p className="text-[10.5px] text-muted-foreground">
                            Convert E016 + 12 hex UID into numeric EPC serial
                          </p>
                        </div>
                        <Switch
                          id="serial-is-uid"
                          checked={serialIsUid}
                          onCheckedChange={setSerialIsUid}
                          aria-label="UID serial input"
                        />
                      </label>
                    )}

                    {(quickConfig.usesCompanyPrefixLength || quickConfig.usesFilter) && (
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {quickConfig.usesCompanyPrefixLength && (
                          <div className="space-y-1">
                            <Label className="text-xs font-medium text-muted-foreground">
                              Company prefix length
                            </Label>
                            <Select value={companyPrefixLen} onValueChange={setCompanyPrefixLen}>
                              <SelectTrigger className="h-8 rounded-lg border-border/60 bg-background text-xs">
                                <SelectValue placeholder="Length" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="6">6 digits</SelectItem>
                                <SelectItem value="7">7 digits</SelectItem>
                                <SelectItem value="8">8 digits</SelectItem>
                                <SelectItem value="9">9 digits</SelectItem>
                                <SelectItem value="10">10 digits</SelectItem>
                                <SelectItem value="11">11 digits</SelectItem>
                                <SelectItem value="12">12 digits</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        )}

                        {quickConfig.usesFilter && (
                          <div className="space-y-1">
                            <Label className="text-xs font-medium text-muted-foreground">
                              Filter value
                            </Label>
                            <Select value={filterValue} onValueChange={setFilterValue}>
                              <SelectTrigger className="h-8 rounded-lg border-border/60 bg-background text-xs">
                                <SelectValue placeholder="Filter" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="0">0 — All others (retail)</SelectItem>
                                <SelectItem value="1">1 — POS trade item</SelectItem>
                                <SelectItem value="2">2 — Full case transport</SelectItem>
                                <SelectItem value="3">3 — Reserved</SelectItem>
                                <SelectItem value="4">4 — Inner pack</SelectItem>
                                <SelectItem value="5">5 — Reserved</SelectItem>
                                <SelectItem value="6">6 — Unit load</SelectItem>
                                <SelectItem value="7">7 — Component</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : tdtFieldsLoading ? (
                  <p className="text-[11px] text-muted-foreground">
                    Loading TDT field definitions for{' '}
                    <span className="font-mono text-foreground">{encodeScheme || 'SGTIN-96'}</span>…
                  </p>
                ) : (
                  <p className="text-[11px] text-muted-foreground">
                    No quick fields for{' '}
                    <span className="font-mono text-foreground">{encodeScheme || 'this scheme'}</span>.
                    Paste an AI JSON, Digital Link, or bare identifier above.
                  </p>
                )}
              </div>
            </div>

            {/* Sticky Encoder Footer Action */}
            <div className="shrink-0 border-t border-border/50 bg-card/80 px-4 py-3">
              <Button
                type="button"
                onClick={() => void handleEncode()}
                disabled={encoding}
                className="h-9 w-full gap-2 rounded-lg text-xs font-semibold shadow-sm"
              >
                {encoding ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Encoding…
                  </>
                ) : (
                  <>
                    <ArrowUp className="h-3.5 w-3.5" />
                    Encode to HEX
                  </>
                )}
              </Button>
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
