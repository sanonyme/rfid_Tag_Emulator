import { useState, useRef, useMemo, type ReactNode } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Input } from './ui/input'
import { Label } from './ui/label'
import { Button } from './ui/button'
import { Textarea } from './ui/textarea'
import { Badge } from './ui/badge'
import { Slider } from './ui/slider'
import { Switch } from './ui/switch'
import {
  Download,
  Copy,
  Check,
  RotateCcw,
  Eraser,
  Boxes,
  QrCode,
  Search,
  Printer,
  FileCode2,
  CheckCircle2,
  AlertCircle,
  Braces,
} from 'lucide-react'
import { toast } from 'sonner'
import { SimpleQrCodeGenerator } from './SimpleQrCodeGenerator'
import { cn } from '@/lib/utils'
import {
  composeSvgsToCanvas,
  composeSvgsToStandaloneSvg,
  printDataUrlImage,
  svgToPngBlob,
} from '@/lib/gen-barcode-utils'
import {
  GenColorControls,
  GenSectionLabel,
  GenStudioShell,
  GenZoomControls,
} from './gen/GenStudioPrimitives'

type ErrorLevel = 'L' | 'M' | 'Q' | 'H'

const ERROR_LEVELS: { value: ErrorLevel; label: string; hint: string }[] = [
  { value: 'L', label: 'L', hint: '7%' },
  { value: 'M', label: 'M', hint: '15%' },
  { value: 'Q', label: 'Q', hint: '25%' },
  { value: 'H', label: 'H', hint: '30%' },
]

const FIELD_MAPPINGS: Record<string, string> = {
  '00': 'Version',
  '01': 'Type',
  '02': 'Section_Type',
  '03': 'Product_Type',
  '04': 'Model',
  '05': 'Quality / Grade',
  '06': 'Color',
  '07': 'Size',
  '08': 'Season',
  '09': 'Units',
  '10': 'UnitsQ / Quantity',
  '11': 'UXL',
  '12': 'Provider_ID',
  '13': 'Order_PO',
  '14': 'Destination',
  '15': 'Bulk',
  '16': 'Batch',
  '17': 'Total_Lumps',
  '18': 'Bulk_ID',
  '19': 'Packing_ID',
  '20': 'Size_ID',
}

const SORTED_FIELDS = Object.entries(FIELD_MAPPINGS).sort((a, b) => a[0].localeCompare(b[0]))

const DEFAULT_VALUES: Record<string, string> = {
  '10': '6',
  '11': '1',
  '12': '872818',
  '13': '94828-P/2',
  '14': '10079',
  '15': '216',
  '16': '0',
  '17': '416',
  '18': '389734475',
  '19': '0',
  '20': '38',
  '00': '1',
  '01': '1',
  '02': '2/1',
  '03': '1',
  '04': '1253',
  '05': '640',
  '06': '100',
  '07': '38',
  '08': 'W2025',
  '09': '6',
}

export function QrCodeGenerator() {
  const [generatorMode, setGeneratorMode] = useState<'box' | 'simple'>('box')

  const headerSwitcher = (
    <div className="inline-flex shrink-0 items-center rounded-lg border border-border/60 bg-background/80 p-0.5 text-[11px]">
      <button
        type="button"
        onClick={() => setGeneratorMode('box')}
        className={cn(
          'inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium transition-colors',
          generatorMode === 'box'
            ? 'bg-primary text-primary-foreground shadow-xs'
            : 'text-muted-foreground hover:text-foreground',
        )}
      >
        <Boxes className="h-3 w-3" />
        Box
      </button>
      <button
        type="button"
        onClick={() => setGeneratorMode('simple')}
        className={cn(
          'inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium transition-colors',
          generatorMode === 'simple'
            ? 'bg-primary text-primary-foreground shadow-xs'
            : 'text-muted-foreground hover:text-foreground',
        )}
      >
        <QrCode className="h-3 w-3" />
        Text / URL
      </button>
    </div>
  )

  return generatorMode === 'box' ? (
    <BoxQrCodeGenerator headerSwitcher={headerSwitcher} />
  ) : (
    <SimpleQrCodeGenerator headerSwitcher={headerSwitcher} />
  )
}

function BoxQrCodeGenerator({ headerSwitcher }: { headerSwitcher: ReactNode }) {
  const [formData, setFormData] = useState<Record<string, string>>(DEFAULT_VALUES)
  const [jsonInput, setJsonInput] = useState(JSON.stringify(DEFAULT_VALUES, null, 2))
  const [jsonError, setJsonError] = useState<string | null>(null)
  const [editorTab, setEditorTab] = useState<'fields' | 'json'>('fields')
  const [fieldQuery, setFieldQuery] = useState('')
  const [qrSize, setQrSize] = useState(264)
  const [level, setLevel] = useState<ErrorLevel>('M')
  const [includeMargin, setIncludeMargin] = useState(true)
  const [fgColor, setFgColor] = useState('#000000')
  const [bgColor, setBgColor] = useState('#ffffff')
  const [zoom, setZoom] = useState(1)
  const [copiedImg, setCopiedImg] = useState(false)
  const qrRef = useRef<HTMLDivElement>(null)

  const encodedJson = useMemo(() => JSON.stringify(formData), [formData])
  const byteLength = useMemo(() => new TextEncoder().encode(encodedJson).length, [encodedJson])
  const populatedCount = useMemo(
    () => Object.values(formData).filter((v) => String(v ?? '').trim().length > 0).length,
    [formData],
  )

  const filteredFields = useMemo(() => {
    const q = fieldQuery.trim().toLowerCase()
    if (!q) return SORTED_FIELDS
    return SORTED_FIELDS.filter(
      ([key, label]) =>
        key.includes(q) ||
        label.toLowerCase().includes(q) ||
        String(formData[key] ?? '').toLowerCase().includes(q),
    )
  }, [fieldQuery, formData])

  const updateFormData = (key: string, value: string) => {
    const next = { ...formData, [key]: value }
    setFormData(next)
    setJsonInput(JSON.stringify(next, null, 2))
    setJsonError(null)
  }

  const handleJsonChange = (value: string) => {
    setJsonInput(value)
    try {
      const parsed: unknown = JSON.parse(value)
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        setJsonError('Payload must be a JSON object (e.g. {"00": "1", ...}).')
        return
      }
      const next: Record<string, string> = {}
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        next[k] = v == null ? '' : String(v)
      }
      setFormData(next)
      setJsonError(null)
    } catch (err) {
      setJsonError(err instanceof Error ? err.message : 'Invalid JSON syntax')
    }
  }

  const formatJson = () => {
    if (jsonError) return
    setJsonInput(JSON.stringify(formData, null, 2))
    toast.success('JSON formatted')
  }

  const resetToDefault = () => {
    setFormData(DEFAULT_VALUES)
    setJsonInput(JSON.stringify(DEFAULT_VALUES, null, 2))
    setJsonError(null)
  }

  const clearAll = () => {
    const empty: Record<string, string> = {}
    Object.keys(FIELD_MAPPINGS).forEach((key) => {
      empty[key] = ''
    })
    setFormData(empty)
    setJsonInput(JSON.stringify(empty, null, 2))
    setJsonError(null)
  }

  const copyJson = async () => {
    try {
      await navigator.clipboard.writeText(encodedJson)
      toast.success('Compact JSON payload copied')
    } catch {
      toast.error('Could not copy JSON')
    }
  }

  const getSvg = () => qrRef.current?.querySelector('svg') ?? null
  const displaySize = Math.min(qrSize, 360)
  const exportScale = Math.max(2, (qrSize / displaySize) * 2)

  const downloadPng = async () => {
    const svg = getSvg()
    if (!svg) return
    try {
      const blob = await svgToPngBlob(svg, {
        padding: 20,
        background: bgColor,
        scale: exportScale,
      })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.download = `box-qrcode-${Date.now()}.png`
      link.href = url
      link.click()
      URL.revokeObjectURL(url)
      toast.success('Box QR PNG downloaded')
    } catch {
      toast.error('Failed to export PNG')
    }
  }

  const downloadSvg = () => {
    const svg = getSvg()
    if (!svg) return
    const standalone = composeSvgsToStandaloneSvg([svg], {
      background: bgColor,
      padding: 20,
    })
    if (!standalone) return
    const blob = new Blob([standalone], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.download = `box-qrcode-${Date.now()}.svg`
    link.href = url
    link.click()
    URL.revokeObjectURL(url)
    toast.success('Box QR SVG downloaded')
  }

  const copyToClipboard = async () => {
    const svg = getSvg()
    if (!svg) return
    try {
      const blob = await svgToPngBlob(svg, {
        padding: 20,
        background: bgColor,
        scale: exportScale,
      })
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      setCopiedImg(true)
      window.setTimeout(() => setCopiedImg(false), 1600)
      toast.success('Box QR copied to clipboard')
    } catch {
      toast.error('Could not copy image')
    }
  }

  const handlePrint = async () => {
    const svg = getSvg()
    if (!svg) return
    try {
      const canvas = await composeSvgsToCanvas([svg], {
        background: bgColor,
        padding: 20,
        scale: exportScale,
      })
      if (!canvas) return
      const ok = printDataUrlImage(canvas.toDataURL('image/png'), 'Box QR Label')
      if (!ok) toast.error('Pop-up blocked — allow pop-ups or download PNG to print')
    } catch {
      toast.error('Failed to open print preview')
    }
  }

  return (
    <GenStudioShell
      leftHeader={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
              <Boxes className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold leading-tight">QR Studio</h2>
              <p className="text-[11px] text-muted-foreground">Structured box logistics payload</p>
            </div>
          </div>
          {headerSwitcher}
        </div>
      }
      leftBody={
        <>
          {/* Mode bar: Fields vs Raw JSON + Sample / Clear */}
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center rounded-lg border border-border/60 bg-background/80 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setEditorTab('fields')}
                className={cn(
                  'rounded-md px-2.5 py-1 font-medium transition-colors',
                  editorTab === 'fields'
                    ? 'bg-primary/15 text-primary'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Fields ({SORTED_FIELDS.length})
              </button>
              <button
                type="button"
                onClick={() => setEditorTab('json')}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors',
                  editorTab === 'json'
                    ? 'bg-primary/15 text-primary'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Braces className="h-3 w-3" />
                Raw JSON
              </button>
            </div>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 gap-1 px-2 text-xs"
                onClick={resetToDefault}
                title="Load sample box payload"
              >
                <RotateCcw className="h-3 w-3" />
                Sample
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-destructive"
                onClick={clearAll}
                title="Clear all box fields"
              >
                <Eraser className="h-3 w-3" />
                Clear
              </Button>
            </div>
          </div>

          {editorTab === 'fields' ? (
            <div className="space-y-2.5">
              {/* Instant field filter */}
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={fieldQuery}
                  onChange={(e) => setFieldQuery(e.target.value)}
                  placeholder="Filter by key (e.g. 13), name (PO), or value…"
                  className="h-8 pl-8 pr-14 text-xs bg-background"
                />
                {fieldQuery && (
                  <button
                    type="button"
                    onClick={() => setFieldQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                {filteredFields.map(([key, label]) => (
                  <div
                    key={key}
                    className="space-y-1 rounded-lg border border-border/50 bg-background/75 p-2 transition-colors focus-within:border-primary/50"
                  >
                    <Label
                      htmlFor={`field-${key}`}
                      className="flex items-center gap-1.5 text-[11px] leading-tight"
                    >
                      <span className="rounded bg-muted px-1 py-0.5 font-mono text-[10px] text-muted-foreground">
                        {key}
                      </span>
                      <span className="truncate font-medium text-foreground/90">{label}</span>
                    </Label>
                    <Input
                      id={`field-${key}`}
                      value={formData[key] ?? ''}
                      onChange={(e) => updateFormData(key, e.target.value)}
                      className="h-7 rounded-md border-border/50 bg-background font-mono text-xs"
                    />
                  </div>
                ))}
              </div>
              {filteredFields.length === 0 && (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  No box fields match &ldquo;{fieldQuery}&rdquo;.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-2 rounded-xl border border-border/50 bg-muted/15 p-3">
              <GenSectionLabel
                title="JSON Payload"
                action={
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-[11px]"
                      onClick={formatJson}
                      disabled={Boolean(jsonError)}
                    >
                      Format
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 gap-1 px-2 text-[11px]"
                      onClick={() => void copyJson()}
                    >
                      <Copy className="h-3 w-3" />
                      Copy
                    </Button>
                  </div>
                }
              />
              <Textarea
                value={jsonInput}
                onChange={(e) => handleJsonChange(e.target.value)}
                className={cn(
                  'min-h-[260px] rounded-lg bg-background font-mono text-xs leading-relaxed',
                  jsonError ? 'border-destructive/60 focus-visible:ring-destructive' : 'border-border/60',
                )}
                spellCheck={false}
              />
              {jsonError ? (
                <p className="flex items-start gap-1.5 text-[11px] text-destructive">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{jsonError}</span>
                </p>
              ) : (
                <p className="flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-3 w-3" />
                  Valid JSON — synced live with Fields and QR matrix.
                </p>
              )}
            </div>
          )}

          {/* Output & Style */}
          <div className="space-y-3 rounded-xl border border-border/50 bg-muted/15 p-3">
            <GenSectionLabel
              title="Output & Style"
              action={
                <span className="font-mono text-[10.5px] text-muted-foreground">{qrSize}×{qrSize}px</span>
              }
            />

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <Label className="text-xs font-medium">Render Size</Label>
                <span className="font-mono text-[11px] text-primary tabular-nums">{qrSize}px</span>
              </div>
              <Slider
                value={[qrSize]}
                onValueChange={([v]: number[]) => setQrSize(v)}
                min={180}
                max={400}
                step={8}
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Error Correction</Label>
              <div className="grid grid-cols-4 gap-1 rounded-lg border border-border/50 bg-background/80 p-1">
                {ERROR_LEVELS.map((opt) => {
                  const active = level === opt.value
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setLevel(opt.value)}
                      className={cn(
                        'rounded-md py-1 text-center transition-colors',
                        active
                          ? 'bg-primary text-primary-foreground shadow-xs'
                          : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                      )}
                    >
                      <span className="block text-[11px] font-semibold leading-tight">{opt.label}</span>
                      <span className={cn('block text-[9px] leading-tight', active ? 'text-primary-foreground/80' : 'text-muted-foreground')}>
                        {opt.hint}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            <label className="flex items-center justify-between gap-2 rounded-lg border border-border/40 bg-background/80 px-2.5 py-1.5 text-xs cursor-pointer">
              <span className="font-medium">Quiet Zone</span>
              <Switch
                checked={includeMargin}
                onCheckedChange={setIncludeMargin}
                aria-label="Toggle quiet zone"
              />
            </label>

            <GenColorControls
              fg={fgColor}
              bg={bgColor}
              onChange={({ fg, bg }) => {
                setFgColor(fg)
                setBgColor(bg)
              }}
            />
          </div>
        </>
      }
      previewToolbarLeft={
        <>
          {jsonError ? (
            <Badge
              variant="outline"
              className="gap-1 rounded-full border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[11px]"
            >
              <AlertCircle className="h-3 w-3" />
              JSON draft invalid (showing last valid)
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className="gap-1 rounded-full border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px]"
            >
              <CheckCircle2 className="h-3 w-3" />
              {populatedCount}/{SORTED_FIELDS.length} fields
            </Badge>
          )}
          <Badge variant="secondary" className="rounded-full font-mono text-[10.5px]">
            ECC {level}
          </Badge>
          <GenZoomControls zoom={zoom} onChangeZoom={setZoom} />
        </>
      }
      previewToolbarRight={
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1.5 px-2.5 text-xs"
            onClick={() => void copyToClipboard()}
          >
            {copiedImg ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedImg ? 'Copied' : 'Copy'}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1.5 px-2.5 text-xs"
            onClick={() => void handlePrint()}
          >
            <Printer className="h-3.5 w-3.5" />
            Print
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1.5 px-2.5 text-xs"
            onClick={downloadSvg}
          >
            <FileCode2 className="h-3.5 w-3.5" />
            SVG
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-7 gap-1.5 px-2.5 text-xs"
            onClick={() => void downloadPng()}
          >
            <Download className="h-3.5 w-3.5" />
            PNG
          </Button>
        </>
      }
      previewCanvas={
        <div className="m-auto flex items-center justify-center p-8">
          <div
            style={{
              transform: `scale(${zoom})`,
              transformOrigin: 'center center',
              backgroundColor: bgColor,
            }}
            className="rounded-2xl border border-black/10 p-6 shadow-xl transition-transform duration-150"
          >
            <div ref={qrRef}>
              <QRCodeSVG
                value={encodedJson}
                size={displaySize}
                level={level}
                includeMargin={includeMargin}
                fgColor={fgColor}
                bgColor={bgColor}
              />
            </div>
          </div>
        </div>
      }
      previewFooter={
        <>
          <span className="font-mono">{byteLength} bytes JSON · ECC {level}</span>
          <button
            type="button"
            onClick={() => void copyJson()}
            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
          >
            <Copy className="h-3 w-3" />
            Copy compact JSON
          </button>
        </>
      }
    />
  )
}
