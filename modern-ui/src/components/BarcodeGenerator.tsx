import { useState, useRef, useCallback, useMemo, useEffect } from 'react'
import Barcode from 'react-barcode'
import { QRCodeSVG } from 'qrcode.react'
import { Input } from './ui/input'
import { Label } from './ui/label'
import { Button } from './ui/button'
import { Badge } from './ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select'
import { Slider } from './ui/slider'
import { Switch } from './ui/switch'
import {
  Download,
  Copy,
  Check,
  RefreshCw,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Upload,
  FileText,
  Loader2,
  Package,
  ScanLine,
  Printer,
  LayoutGrid,
  Rows,
  CopyPlus,
  CheckCircle2,
  AlertCircle,
  FileCode2,
  Hash,
  Eraser,
  ArrowRight,
  QrCode,
} from 'lucide-react'
import { toast } from 'sonner'
import { Tabs, TabsContent } from './ui/tabs'
import { QrCodeGenerator } from './QrCodeGenerator'
import { ZplViewerTab } from './ZplViewerTab'
import { WalmartLabelGenerator } from './WalmartLabelGenerator'
import JSZip from 'jszip'
import { GEN_MODE_OPTIONS, type GenMode } from '@/lib/gen-modes'
import {
  BATCH_FORMATS,
  BARCODE_PRESETS,
  FORMAT_EXAMPLES,
  barcodesToZpl,
  composeSvgsToCanvas,
  composeSvgsToStandaloneSvg,
  generateRandomValue,
  generateSequentialRange,
  getBarcodeIssue,
  getFormatHelp,
  isBarcodeValueValid,
  normalizeBarcodeValue,
  printDataUrlImage,
  svgToPngBlob,
  type BarcodeConfig,
  type BarcodeFormat,
} from '@/lib/gen-barcode-utils'
import {
  GenColorControls,
  GenSectionLabel,
  GenStudioShell,
  GenZoomControls,
} from './gen/GenStudioPrimitives'
import { cn } from '@/lib/utils'

function newId(): string {
  return Math.random().toString(36).substring(2, 9)
}

export function BarcodeGenerator({
  mode = 'barcode',
  onModeChange,
}: {
  mode?: GenMode
  onModeChange?: (mode: GenMode) => void
} = {}) {
  const [internalMode, setInternalMode] = useState<GenMode>('barcode')
  const genMode = onModeChange ? mode : internalMode
  const setGenMode = onModeChange ?? setInternalMode

  // Cross-tab handoffs inside Generator Studio
  const [incomingZpl, setIncomingZpl] = useState<{ code: string; nonce: number } | null>(null)
  const [incomingBatch, setIncomingBatch] = useState<{
    lines: string
    format: BarcodeFormat
    nonce: number
  } | null>(null)

  // 1D Barcodes state
  const [barcodes, setBarcodes] = useState<BarcodeConfig[]>([
    { id: '1', text: 'ZEUS-12345', format: 'CODE128', height: 90 },
  ])
  const [width, setWidth] = useState(2)
  const [displayValue, setDisplayValue] = useState(true)
  const [quietZone, setQuietZone] = useState(true)
  const [layout, setLayout] = useState<'stack' | 'grid'>('stack')
  const [fgColor, setFgColor] = useState('#000000')
  const [bgColor, setBgColor] = useState('#ffffff')
  const [zoom, setZoom] = useState(1)
  const [copiedImg, setCopiedImg] = useState(false)
  const barcodeRef = useRef<HTMLDivElement>(null)

  const invalidCount = useMemo(
    () => barcodes.filter((b) => getBarcodeIssue(b.text, b.format) !== null).length,
    [barcodes],
  )
  const hasInvalidBarcodes = invalidCount > 0

  const updateBarcode = (id: string, updates: Partial<BarcodeConfig>) => {
    setBarcodes((prev) => prev.map((b) => (b.id === id ? { ...b, ...updates } : b)))
  }

  const addBarcode = () => {
    const lastFormat = barcodes[barcodes.length - 1]?.format ?? 'CODE128'
    setBarcodes((prev) => [
      ...prev,
      {
        id: newId(),
        text: generateRandomValue(lastFormat),
        format: lastFormat,
        height: 90,
      },
    ])
  }

  const duplicateBarcode = (index: number) => {
    const src = barcodes[index]
    if (!src) return
    const next = [...barcodes]
    next.splice(index + 1, 0, { ...src, id: newId() })
    setBarcodes(next)
  }

  const removeBarcode = (id: string) => {
    if (barcodes.length <= 1) {
      toast.error('At least one barcode is required')
      return
    }
    setBarcodes((prev) => prev.filter((b) => b.id !== id))
  }

  const moveBarcode = (index: number, direction: 'up' | 'down') => {
    if (
      (direction === 'up' && index === 0) ||
      (direction === 'down' && index === barcodes.length - 1)
    ) {
      return
    }
    const next = [...barcodes]
    const targetIndex = direction === 'up' ? index - 1 : index + 1
    const [moved] = next.splice(index, 1)
    next.splice(targetIndex, 0, moved!)
    setBarcodes(next)
  }

  const handleFormatChange = (id: string, format: BarcodeFormat) => {
    const barcode = barcodes.find((item) => item.id === id)
    if (!barcode) return
    const normalized = normalizeBarcodeValue(barcode.text, format)
    const nextText = isBarcodeValueValid(normalized, format) ? normalized : FORMAT_EXAMPLES[format]
    updateBarcode(id, { format, text: nextText })
    if (nextText !== barcode.text) {
      toast.info(`Adjusted value for ${format} (${getFormatHelp(format)})`)
    }
  }

  const randomizeAll = () => {
    setBarcodes((prev) => prev.map((b) => ({ ...b, text: generateRandomValue(b.format) })))
  }

  const applyPreset = (presetId: string) => {
    const preset = BARCODE_PRESETS.find((p) => p.id === presetId)
    if (!preset) return
    setBarcodes(preset.items.map((item) => ({ ...item, id: newId() })))
    if (preset.items.length >= 4) setLayout('grid')
    toast.success(`Loaded "${preset.label}" preset`)
  }

  const getSvgs = (): SVGSVGElement[] =>
    barcodeRef.current ? Array.from(barcodeRef.current.querySelectorAll('svg')) : []

  const downloadPng = async () => {
    if (hasInvalidBarcodes) {
      toast.error('Fix invalid barcode values before exporting')
      return
    }
    const canvas = await composeSvgsToCanvas(getSvgs(), {
      layout,
      background: bgColor,
      padding: quietZone ? 24 : 8,
    })
    if (!canvas) {
      toast.error('Failed to render PNG')
      return
    }
    const a = document.createElement('a')
    a.download = `barcodes-${barcodes.length}.png`
    a.href = canvas.toDataURL('image/png')
    a.click()
    toast.success('PNG downloaded')
  }

  const downloadSvg = () => {
    if (hasInvalidBarcodes) {
      toast.error('Fix invalid barcode values before exporting')
      return
    }
    const svgText = composeSvgsToStandaloneSvg(getSvgs(), {
      layout,
      background: bgColor,
      padding: quietZone ? 24 : 8,
    })
    if (!svgText) {
      toast.error('Failed to render SVG')
      return
    }
    const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.download = `barcodes-${barcodes.length}.svg`
    a.href = url
    a.click()
    URL.revokeObjectURL(url)
    toast.success('SVG downloaded')
  }

  const copyImage = async () => {
    if (hasInvalidBarcodes) {
      toast.error('Fix invalid barcode values before copying')
      return
    }
    const canvas = await composeSvgsToCanvas(getSvgs(), {
      layout,
      background: bgColor,
      padding: quietZone ? 24 : 8,
    })
    if (!canvas) {
      toast.error('Failed to generate image')
      return
    }
    canvas.toBlob(async (blob) => {
      if (!blob) return
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
        setCopiedImg(true)
        window.setTimeout(() => setCopiedImg(false), 1600)
        toast.success('Barcode image copied to clipboard')
      } catch {
        toast.error('Could not copy image to clipboard')
      }
    })
  }

  const handlePrint = async () => {
    if (hasInvalidBarcodes) {
      toast.error('Fix invalid barcode values before printing')
      return
    }
    const canvas = await composeSvgsToCanvas(getSvgs(), {
      layout,
      background: bgColor,
      padding: quietZone ? 24 : 8,
    })
    if (!canvas) return
    const opened = printDataUrlImage(canvas.toDataURL('image/png'), `Barcodes (${barcodes.length})`)
    if (!opened) toast.error('Pop-up blocked — allow pop-ups or download PNG to print')
  }

  const handleOpenAsZpl = () => {
    const zpl = barcodesToZpl(barcodes, { barWidth: width, displayValue })
    setIncomingZpl({ code: zpl, nonce: Date.now() })
    setGenMode('zpl')
    toast.success('Generated ZPL script from current 1D barcodes')
  }

  const handleSendToBatch = () => {
    const lines = barcodes.map((b) => b.text.trim()).filter(Boolean).join('\n')
    setIncomingBatch({ lines, format: barcodes[0]?.format ?? 'CODE128', nonce: Date.now() })
    setGenMode('batch')
    toast.success(`Loaded ${barcodes.length} item(s) into Batch Export`)
  }

  return (
    <div className="stagger-children flex h-full min-h-0 flex-col gap-3">
      {/* Unified Generator Studio Top Mode Switcher */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 bg-card/75 px-2.5 py-1.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Generator studio modes">
          {GEN_MODE_OPTIONS.map((opt) => {
            const Icon = opt.icon
            const active = genMode === opt.value
            return (
              <button
                key={opt.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setGenMode(opt.value)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all',
                  active
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{opt.label}</span>
              </button>
            )
          })}
        </div>
        <span className="hidden xl:inline text-[11px] text-muted-foreground pr-1">
          {GEN_MODE_OPTIONS.find((o) => o.value === genMode)?.description}
        </span>
      </div>

      <Tabs
        value={genMode}
        onValueChange={(v) => setGenMode(v as GenMode)}
        className="flex min-h-0 flex-1 flex-col"
      >
        {/* 1. 1D BARCODES TAB */}
        <TabsContent value="barcode" className="mt-0 min-h-0 flex-1">
          <GenStudioShell
            configTourId="tour-gen-config"
            previewTourId="tour-gen-preview"
            leftHeader={
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
                    <ScanLine className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-semibold leading-tight">1D Barcodes</h2>
                    <p className="text-[11px] text-muted-foreground">Multi-symbology sheet designer</p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7"
                    onClick={randomizeAll}
                    title="Randomize all barcodes"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </Button>
                  <Button type="button" size="sm" className="h-7 gap-1 px-2.5 text-xs" onClick={addBarcode}>
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </Button>
                </div>
              </div>
            }
            leftBody={
              <>
                {/* Quick Presets */}
                <div className="space-y-1.5">
                  <GenSectionLabel title="Quick Presets" />
                  <div className="flex flex-wrap gap-1.5">
                    {BARCODE_PRESETS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => applyPreset(p.id)}
                        className="rounded-lg border border-border/60 bg-background/70 px-2 py-1 text-[11px] font-medium text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Global Sheet & Style */}
                <div className="space-y-3 rounded-xl border border-border/50 bg-muted/15 p-3">
                  <GenSectionLabel
                    title="Sheet & Style"
                    action={
                      <div className="inline-flex items-center rounded-md border border-border/60 bg-background p-0.5 text-[10.5px]">
                        <button
                          type="button"
                          onClick={() => setLayout('stack')}
                          className={cn(
                            'inline-flex items-center gap-1 rounded px-2 py-0.5 font-medium transition-colors',
                            layout === 'stack'
                              ? 'bg-primary/15 text-primary'
                              : 'text-muted-foreground hover:text-foreground',
                          )}
                          title="Vertical stack layout"
                        >
                          <Rows className="h-3 w-3" />
                          Stack
                        </button>
                        <button
                          type="button"
                          onClick={() => setLayout('grid')}
                          className={cn(
                            'inline-flex items-center gap-1 rounded px-2 py-0.5 font-medium transition-colors',
                            layout === 'grid'
                              ? 'bg-primary/15 text-primary'
                              : 'text-muted-foreground hover:text-foreground',
                          )}
                          title="2-column grid layout"
                        >
                          <LayoutGrid className="h-3 w-3" />
                          Grid
                        </button>
                      </div>
                    }
                  />

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <Label className="text-xs font-medium">Bar Width</Label>
                      <span className="font-mono text-[11px] text-primary tabular-nums">{width}px</span>
                    </div>
                    <Slider
                      value={[width]}
                      min={1}
                      max={3.5}
                      step={0.5}
                      onValueChange={([v]: number[]) => setWidth(v)}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex items-center justify-between gap-2 rounded-lg border border-border/40 bg-background/80 px-2.5 py-1.5 text-xs cursor-pointer">
                      <span className="font-medium">Show Text</span>
                      <Switch
                        checked={displayValue}
                        onCheckedChange={setDisplayValue}
                        aria-label="Toggle barcode text"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 rounded-lg border border-border/40 bg-background/80 px-2.5 py-1.5 text-xs cursor-pointer">
                      <span className="font-medium">Quiet Zone</span>
                      <Switch
                        checked={quietZone}
                        onCheckedChange={setQuietZone}
                        aria-label="Toggle quiet zone"
                      />
                    </label>
                  </div>

                  <GenColorControls
                    fg={fgColor}
                    bg={bgColor}
                    onChange={({ fg, bg }) => {
                      setFgColor(fg)
                      setBgColor(bg)
                    }}
                  />
                </div>

                {/* Barcode Layers */}
                <div className="space-y-2.5">
                  <GenSectionLabel
                    title={`Barcode Layers (${barcodes.length})`}
                    action={
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {barcodes.reduce((s, b) => s + b.text.length, 0)} chars
                      </span>
                    }
                  />

                  <div className="space-y-2.5">
                    {barcodes.map((barcode, index) => {
                      const issue = getBarcodeIssue(barcode.text, barcode.format)
                      return (
                        <div
                          key={barcode.id}
                          className={cn(
                            'space-y-2.5 rounded-xl border p-3 transition-colors bg-background/75',
                            issue
                              ? 'border-destructive/50 bg-destructive/5'
                              : 'border-border/50 hover:border-primary/35',
                          )}
                        >
                          {/* Compact Row Header */}
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground">
                                #{String(index + 1).padStart(2, '0')}
                              </span>
                              <Select
                                value={barcode.format}
                                onValueChange={(v) => handleFormatChange(barcode.id, v as BarcodeFormat)}
                              >
                                <SelectTrigger className="h-7 w-[124px] rounded-md border-border/60 bg-background text-xs font-mono">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {BATCH_FORMATS.map((fmt) => (
                                    <SelectItem key={fmt} value={fmt} className="font-mono text-xs">
                                      {fmt}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              {issue ? (
                                <AlertCircle className="h-3.5 w-3.5 shrink-0 text-destructive" />
                              ) : (
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                              )}
                            </div>

                            <div className="flex items-center gap-0.5 shrink-0">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6"
                                onClick={() => updateBarcode(barcode.id, { text: generateRandomValue(barcode.format) })}
                                title="Random value"
                              >
                                <RefreshCw className="h-3 w-3" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6"
                                onClick={() => duplicateBarcode(index)}
                                title="Duplicate row"
                              >
                                <CopyPlus className="h-3 w-3" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6"
                                disabled={index === 0}
                                onClick={() => moveBarcode(index, 'up')}
                                title="Move up"
                              >
                                <ArrowUp className="h-3 w-3" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6"
                                disabled={index === barcodes.length - 1}
                                onClick={() => moveBarcode(index, 'down')}
                                title="Move down"
                              >
                                <ArrowDown className="h-3 w-3" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6 text-muted-foreground hover:text-destructive"
                                aria-label={`Remove barcode ${index + 1}`}
                                onClick={() => removeBarcode(barcode.id)}
                                title="Remove"
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </div>
                          </div>

                          {/* Content Input */}
                          <Input
                            value={barcode.text}
                            onChange={(e) => updateBarcode(barcode.id, { text: e.target.value })}
                            placeholder={`e.g. ${FORMAT_EXAMPLES[barcode.format]}`}
                            className="h-8 font-mono text-xs bg-background"
                          />

                          {/* Compact Height Slider */}
                          <div className="flex items-center gap-2.5">
                            <span className="text-[10.5px] text-muted-foreground shrink-0">Height</span>
                            <Slider
                              value={[barcode.height]}
                              min={30}
                              max={200}
                              step={5}
                              onValueChange={([v]: number[]) => updateBarcode(barcode.id, { height: v })}
                              className="flex-1"
                            />
                            <span className="w-10 text-right font-mono text-[10.5px] text-muted-foreground tabular-nums">
                              {barcode.height}px
                            </span>
                          </div>

                          {issue && (
                            <p className="text-[11px] text-destructive leading-snug">
                              {issue} Example: <code className="font-mono">{FORMAT_EXAMPLES[barcode.format]}</code>
                            </p>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              </>
            }
            previewToolbarLeft={
              <>
                <Badge
                  variant={hasInvalidBarcodes ? 'destructive' : 'secondary'}
                  className={cn(
                    'rounded-full px-2.5 py-0.5 text-[11px] font-medium gap-1',
                    !hasInvalidBarcodes && 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
                  )}
                >
                  {hasInvalidBarcodes ? (
                    <>
                      <AlertCircle className="h-3 w-3" />
                      {invalidCount} invalid
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3 w-3" />
                      Ready · {barcodes.length} {barcodes.length === 1 ? 'barcode' : 'barcodes'}
                    </>
                  )}
                </Badge>
                <GenZoomControls zoom={zoom} onChangeZoom={setZoom} />
              </>
            }
            previewToolbarRight={
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 gap-1.5 px-2.5 text-xs"
                  onClick={() => void copyImage()}
                  disabled={hasInvalidBarcodes}
                >
                  {copiedImg ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedImg ? 'Copied' : 'Copy'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 gap-1.5 px-2.5 text-xs"
                  onClick={() => void handlePrint()}
                  disabled={hasInvalidBarcodes}
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 gap-1.5 px-2.5 text-xs"
                  onClick={downloadSvg}
                  disabled={hasInvalidBarcodes}
                >
                  <FileCode2 className="h-3.5 w-3.5" />
                  SVG
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="h-7 gap-1.5 px-3 text-xs"
                  onClick={() => void downloadPng()}
                  disabled={hasInvalidBarcodes}
                >
                  <Download className="h-3.5 w-3.5" />
                  PNG
                </Button>
              </>
            }
            previewCanvas={
              <div className="m-auto p-8">
                <div
                  style={{
                    transform: `scale(${zoom})`,
                    transformOrigin: 'center center',
                    backgroundColor: bgColor,
                  }}
                  ref={barcodeRef}
                  className={cn(
                    'rounded-2xl border border-border/50 shadow-2xl transition-all duration-150',
                    quietZone ? 'p-8' : 'p-3',
                    layout === 'grid' && barcodes.length > 1
                      ? 'grid grid-cols-2 gap-6 items-center justify-items-center'
                      : 'flex flex-col items-center gap-6',
                  )}
                >
                  {barcodes.map((barcode) => {
                    const issue = getBarcodeIssue(barcode.text, barcode.format)
                    return (
                      <div key={barcode.id} className="flex flex-col items-center">
                        {issue ? (
                          <div className="flex min-h-[110px] w-[240px] flex-col items-center justify-center rounded-xl border border-dashed border-destructive/50 bg-destructive/10 px-4 py-3 text-center">
                            <p className="text-xs font-semibold text-destructive">{barcode.format} invalid</p>
                            <p className="mt-1 text-[11px] text-muted-foreground">{getFormatHelp(barcode.format)}</p>
                          </div>
                        ) : (
                          <Barcode
                            value={normalizeBarcodeValue(barcode.text, barcode.format)}
                            format={barcode.format}
                            width={width}
                            height={barcode.height}
                            displayValue={displayValue}
                            background={bgColor}
                            lineColor={fgColor}
                            margin={quietZone ? 8 : 2}
                            textMargin={6}
                          />
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            }
            previewFooter={
              <>
                <span className="font-mono">
                  {layout === 'grid' ? '2-col Grid' : 'Vertical Stack'} · Scale {width}px · {displayValue ? 'Text on' : 'Text off'}
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-6 gap-1 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                    onClick={handleSendToBatch}
                  >
                    <Package className="h-3 w-3" />
                    Send to Batch
                    <ArrowRight className="h-3 w-3" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-6 gap-1 px-2 text-[11px] text-primary hover:bg-primary/10"
                    onClick={handleOpenAsZpl}
                    disabled={hasInvalidBarcodes}
                  >
                    <FileText className="h-3 w-3" />
                    Open as ZPL
                    <ArrowRight className="h-3 w-3" />
                  </Button>
                </div>
              </>
            }
          />
        </TabsContent>

        {/* 2. QR CODES TAB */}
        <TabsContent value="qrcode" className="mt-0 min-h-0 flex-1">
          <QrCodeGenerator />
        </TabsContent>

        {/* 3. ZPL STUDIO TAB */}
        <TabsContent value="zpl" className="mt-0 min-h-0 flex-1">
          <ZplViewerTab incomingZpl={incomingZpl} />
        </TabsContent>

        {/* 4. WALMART LABEL TAB */}
        <TabsContent value="walmart" className="mt-0 min-h-0 flex-1">
          <WalmartLabelGenerator />
        </TabsContent>

        {/* 5. BATCH EXPORT TAB */}
        <TabsContent value="batch" className="mt-0 min-h-0 flex-1">
          <BatchExport incoming={incomingBatch} />
        </TabsContent>
      </Tabs>
    </div>
  )
}

function BatchExport({
  incoming,
}: {
  incoming: { lines: string; format: BarcodeFormat; nonce: number } | null
}) {
  const [csvText, setCsvText] = useState('ZEUS-0001\nZEUS-0002\nZEUS-0003')
  const [batchType, setBatchType] = useState<'barcode' | 'qr'>('barcode')
  const [batchFileExt, setBatchFileExt] = useState<'png' | 'svg'>('png')
  const [batchFormat, setBatchFormat] = useState<BarcodeFormat>('CODE128')
  const [batchHeight, setBatchHeight] = useState(80)
  const [batchWidth, setBatchWidth] = useState(2)
  const [rangePrefix, setRangePrefix] = useState('ZEUS-')
  const [rangeStart, setRangeStart] = useState(1)
  const [rangeCount, setRangeCount] = useState(10)
  const [rangePad, setRangePad] = useState(4)
  const [generating, setGenerating] = useState(false)
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    if (!incoming) return
    setCsvText(incoming.lines)
    setBatchType('barcode')
    setBatchFormat(incoming.format)
  }, [incoming])

  const values = useMemo(
    () => csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean),
    [csvText],
  )

  const validation = useMemo(() => {
    if (batchType === 'qr') {
      return { valid: values, invalid: [] as Array<{ line: number; value: string }> }
    }
    const valid: string[] = []
    const invalid: Array<{ line: number; value: string }> = []
    values.forEach((raw, idx) => {
      const norm = normalizeBarcodeValue(raw, batchFormat)
      if (isBarcodeValueValid(norm, batchFormat)) valid.push(norm)
      else invalid.push({ line: idx + 1, value: raw })
    })
    return { valid, invalid }
  }, [values, batchType, batchFormat])

  const handleAppendRange = () => {
    const generated = generateSequentialRange({
      prefix: rangePrefix,
      start: rangeStart,
      count: rangeCount,
      pad: rangePad,
    })
    setCsvText((prev) => (prev.trim() ? `${prev.trim()}\n${generated.join('\n')}` : generated.join('\n')))
    toast.success(`Appended ${generated.length} sequential values`)
  }

  const handleDeduplicate = () => {
    const unique = Array.from(new Set(values))
    const removed = values.length - unique.length
    setCsvText(unique.join('\n'))
    toast.success(removed > 0 ? `Removed ${removed} duplicate line(s)` : 'All lines are already unique')
  }

  const handleFileDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    const file = e.dataTransfer.files[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => setCsvText((ev.target?.result as string) || '')
    reader.readAsText(file)
  }, [])

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => setCsvText((ev.target?.result as string) || '')
    reader.readAsText(file)
  }, [])

  const generateZip = useCallback(async () => {
    if (values.length === 0) return
    if (validation.invalid.length > 0) {
      toast.error(`${validation.invalid.length} value(s) do not match ${batchFormat} (${getFormatHelp(batchFormat)})`)
      return
    }

    setGenerating(true)
    setProgress(0)
    const zip = new JSZip()

    try {
      const { createRoot } = await import('react-dom/client')
      const list = validation.valid

      for (let i = 0; i < list.length; i++) {
        const val = list[i]!
        const container = document.createElement('div')
        container.style.position = 'absolute'
        container.style.left = '-9999px'
        container.style.top = '-9999px'
        document.body.appendChild(container)

        const root = createRoot(container)
        if (batchType === 'qr') {
          root.render(<QRCodeSVG value={val} size={Math.max(128, batchHeight)} level="M" includeMargin />)
        } else {
          root.render(
            <Barcode
              value={val}
              format={batchFormat}
              width={batchWidth}
              height={batchHeight}
              displayValue
              background="#ffffff"
              lineColor="#000000"
              margin={8}
              textMargin={6}
              renderer="svg"
            />,
          )
        }
        await new Promise((r) => setTimeout(r, 35))
        const svg = container.querySelector('svg') as SVGSVGElement | null
        if (svg) {
          const safeName = `${String(i + 1).padStart(3, '0')}_${val.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40)}`
          if (batchFileExt === 'svg') {
            const svgText = composeSvgsToStandaloneSvg([svg], { background: '#ffffff', padding: 12 })
            zip.file(`${safeName}.svg`, svgText)
          } else {
            const blob = await svgToPngBlob(svg, { padding: 12, background: '#ffffff', scale: 2 })
            zip.file(`${safeName}.png`, blob)
          }
        }
        root.unmount()
        document.body.removeChild(container)
        setProgress(Math.round(((i + 1) / list.length) * 100))
      }

      const blob = await zip.generateAsync({ type: 'blob' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${batchType}-batch-${list.length}-${batchFileExt}.zip`
      a.click()
      URL.revokeObjectURL(url)
      toast.success(`Exported ${list.length} ${batchFileExt.toUpperCase()} files in ZIP`)
    } catch (err: unknown) {
      toast.error(`Generation failed: ${(err as Error)?.message || 'Unknown error'}`)
    } finally {
      setGenerating(false)
      setProgress(0)
    }
  }, [values.length, validation, batchType, batchFormat, batchWidth, batchHeight, batchFileExt])

  return (
    <GenStudioShell
      leftHeader={
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
              <Package className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold leading-tight">Batch Export</h2>
              <p className="text-[11px] text-muted-foreground">Bulk generate PNG or SVG ZIP archives</p>
            </div>
          </div>
          <Badge variant="outline" className="font-mono text-[10px] shrink-0">
            {values.length} lines
          </Badge>
        </div>
      }
      leftBody={
        <>
          {/* Output Settings */}
          <div className="space-y-3 rounded-xl border border-border/50 bg-muted/15 p-3">
            <GenSectionLabel title="Output Format" />

            <div className="grid grid-cols-2 gap-2">
              <div className="inline-flex rounded-lg border border-border/60 bg-background p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setBatchType('barcode')}
                  className={cn(
                    'flex-1 inline-flex items-center justify-center gap-1 rounded-md py-1 font-medium transition-colors',
                    batchType === 'barcode'
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <ScanLine className="h-3 w-3" />
                  1D
                </button>
                <button
                  type="button"
                  onClick={() => setBatchType('qr')}
                  className={cn(
                    'flex-1 inline-flex items-center justify-center gap-1 rounded-md py-1 font-medium transition-colors',
                    batchType === 'qr'
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <QrCode className="h-3 w-3" />
                  QR
                </button>
              </div>

              <div className="inline-flex rounded-lg border border-border/60 bg-background p-0.5 text-xs font-mono">
                <button
                  type="button"
                  onClick={() => setBatchFileExt('png')}
                  className={cn(
                    'flex-1 rounded-md py-1 font-semibold transition-colors',
                    batchFileExt === 'png'
                      ? 'bg-primary/15 text-primary'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  PNG
                </button>
                <button
                  type="button"
                  onClick={() => setBatchFileExt('svg')}
                  className={cn(
                    'flex-1 rounded-md py-1 font-semibold transition-colors',
                    batchFileExt === 'svg'
                      ? 'bg-primary/15 text-primary'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  SVG
                </button>
              </div>
            </div>

            {batchType === 'barcode' && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <Label className="text-xs">Symbology</Label>
                  <span className="text-[10.5px] text-muted-foreground">{getFormatHelp(batchFormat)}</span>
                </div>
                <Select value={batchFormat} onValueChange={(v) => setBatchFormat(v as BarcodeFormat)}>
                  <SelectTrigger className="h-8 font-mono text-xs bg-background">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BATCH_FORMATS.map((f) => (
                      <SelectItem key={f} value={f} className="font-mono text-xs">
                        {f}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className={cn('grid gap-3', batchType === 'barcode' ? 'grid-cols-2' : 'grid-cols-1')}>
              {batchType === 'barcode' && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-muted-foreground">Width</span>
                    <span className="font-mono text-primary">{batchWidth}px</span>
                  </div>
                  <Slider value={[batchWidth]} min={1} max={3} step={0.5} onValueChange={([v]: number[]) => setBatchWidth(v)} />
                </div>
              )}
              <div className="space-y-1.5">
                <div className="flex justify-between text-[11px]">
                  <span className="text-muted-foreground">{batchType === 'qr' ? 'QR Size' : 'Height'}</span>
                  <span className="font-mono text-primary">{batchHeight}px</span>
                </div>
                <Slider value={[batchHeight]} min={40} max={256} step={8} onValueChange={([v]: number[]) => setBatchHeight(v)} />
              </div>
            </div>
          </div>

          {/* Sequential Range Generator */}
          <div className="space-y-2.5 rounded-xl border border-border/50 bg-muted/15 p-3">
            <GenSectionLabel
              title="Sequential Range"
              action={
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="h-6 gap-1 px-2 text-[10.5px]"
                  onClick={handleAppendRange}
                >
                  <Hash className="h-3 w-3" />
                  Append {rangeCount}
                </Button>
              }
            />
            <div className="grid grid-cols-4 gap-1.5 text-xs">
              <div className="col-span-2 space-y-1">
                <Label className="text-[10.5px] text-muted-foreground">Prefix</Label>
                <Input
                  value={rangePrefix}
                  onChange={(e) => setRangePrefix(e.target.value)}
                  className="h-7 font-mono text-xs bg-background"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10.5px] text-muted-foreground">Start</Label>
                <Input
                  type="number"
                  min={0}
                  value={rangeStart}
                  onChange={(e) => setRangeStart(parseInt(e.target.value, 10) || 0)}
                  className="h-7 font-mono text-xs bg-background"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10.5px] text-muted-foreground">Count</Label>
                <Input
                  type="number"
                  min={1}
                  max={500}
                  value={rangeCount}
                  onChange={(e) => setRangeCount(Math.min(500, Math.max(1, parseInt(e.target.value, 10) || 1)))}
                  className="h-7 font-mono text-xs bg-background"
                />
              </div>
            </div>
            <div className="flex items-center justify-between text-[10.5px] text-muted-foreground">
              <span>
                Preview: <code className="font-mono text-foreground">{rangePrefix}{String(rangeStart).padStart(rangePad, '0')}</code>
              </span>
              <label className="flex items-center gap-1.5">
                Pad digits:
                <input
                  type="number"
                  min={0}
                  max={12}
                  value={rangePad}
                  onChange={(e) => setRangePad(Math.max(0, Math.min(12, parseInt(e.target.value, 10) || 0)))}
                  className="h-6 w-12 rounded border border-border/60 bg-background px-1.5 text-center font-mono text-[11px]"
                />
              </label>
            </div>
          </div>

          {/* Values Textarea */}
          <div className="space-y-2">
            <GenSectionLabel
              title="Values (one per line)"
              action={
                <div className="flex items-center gap-1">
                  <Button type="button" size="sm" variant="ghost" className="h-6 px-2 text-[10.5px]" onClick={handleDeduplicate} disabled={values.length < 2}>
                    Dedupe
                  </Button>
                  <Button type="button" size="sm" variant="ghost" className="h-6 px-2 text-[10.5px] text-muted-foreground hover:text-destructive" onClick={() => setCsvText('')} disabled={values.length === 0}>
                    <Eraser className="h-3 w-3 mr-1" />
                    Clear
                  </Button>
                </div>
              }
            />
            <div onDragOver={(e) => e.preventDefault()} onDrop={handleFileDrop} className="relative">
              <textarea
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder={'ZEUS-0001\nZEUS-0002\n...\n\nOr drag & drop a .csv / .txt file'}
                rows={8}
                className="w-full rounded-xl border border-border/60 bg-background px-3 py-2 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-primary/35 resize-none"
              />
              <label className="absolute bottom-2 right-2 inline-flex cursor-pointer items-center gap-1 rounded-md border border-border/60 bg-card/90 px-2 py-1 text-[10.5px] font-medium text-muted-foreground hover:text-foreground">
                <Upload className="h-3 w-3" />
                Load File
                <input type="file" accept=".csv,.txt,.tsv" className="hidden" onChange={handleFileSelect} />
              </label>
            </div>
          </div>
        </>
      }
      previewToolbarLeft={
        <>
          <Badge
            variant={validation.invalid.length > 0 ? 'destructive' : 'secondary'}
            className={cn(
              'rounded-full px-2.5 py-0.5 text-[11px] font-medium gap-1',
              validation.invalid.length === 0 && values.length > 0 && 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
            )}
          >
            {validation.invalid.length > 0 ? (
              <>
                <AlertCircle className="h-3 w-3" />
                {validation.invalid.length} invalid
              </>
            ) : (
              <>
                <CheckCircle2 className="h-3 w-3" />
                {validation.valid.length} ready
              </>
            )}
          </Badge>
          <Badge variant="outline" className="rounded-full font-mono text-[10.5px]">
            ZIP · {batchFileExt.toUpperCase()}
          </Badge>
        </>
      }
      previewToolbarRight={
        <Button
          type="button"
          size="sm"
          className="h-7 gap-1.5 px-3 text-xs"
          onClick={() => void generateZip()}
          disabled={generating || values.length === 0 || validation.invalid.length > 0}
        >
          {generating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
          {generating ? `Exporting ${progress}%` : `Generate ZIP (${validation.valid.length})`}
        </Button>
      }
      previewCanvas={
        <div className="flex flex-1 flex-col gap-4 p-6">
          {generating && (
            <div className="mx-auto w-full max-w-md space-y-1.5 rounded-xl border border-border/60 bg-card/95 p-3 shadow-md">
              <div className="flex justify-between text-xs">
                <span className="font-medium">Rendering archive…</span>
                <span className="font-mono text-primary">{progress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary transition-all duration-150" style={{ width: `${progress}%` }} />
              </div>
            </div>
          )}

          {validation.invalid.length > 0 && (
            <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive space-y-1">
              <div className="font-semibold">
                {validation.invalid.length} line(s) do not match {batchFormat} ({getFormatHelp(batchFormat)}):
              </div>
              <div className="max-h-24 overflow-y-auto font-mono text-[11px] space-y-0.5">
                {validation.invalid.slice(0, 10).map((inv) => (
                  <div key={inv.line}>
                    Line {inv.line}: {inv.value}
                  </div>
                ))}
                {validation.invalid.length > 10 && <div>…and {validation.invalid.length - 10} more</div>}
              </div>
            </div>
          )}

          {values.length === 0 ? (
            <div className="m-auto text-center text-muted-foreground space-y-2">
              <FileText className="mx-auto h-10 w-10 opacity-30" />
              <p className="text-sm font-medium">Paste values, upload a CSV, or append a sequential range</p>
              <p className="text-xs">Sample previews appear live right here before you export.</p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  Live Sample Preview (showing {Math.min(6, validation.valid.length)} of {validation.valid.length})
                </span>
                <span className="font-mono">{batchType === 'qr' ? 'QR Code' : batchFormat}</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {validation.valid.slice(0, 6).map((val, idx) => (
                  <div
                    key={`${idx}-${val}`}
                    className="flex flex-col items-center justify-center gap-2 rounded-xl border border-border/50 bg-white p-4 shadow-md"
                  >
                    {batchType === 'qr' ? (
                      <>
                        <QRCodeSVG value={val} size={Math.min(132, Math.max(88, batchHeight))} level="M" includeMargin={false} />
                        <span className="max-w-full truncate font-mono text-[10.5px] text-zinc-700">{val}</span>
                      </>
                    ) : (
                      <div className="max-w-full overflow-hidden">
                        <Barcode
                          value={val}
                          format={batchFormat}
                          width={Math.min(1.6, batchWidth)}
                          height={Math.min(72, batchHeight)}
                          displayValue
                          background="#ffffff"
                          lineColor="#000000"
                          margin={4}
                          fontSize={12}
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
              {validation.valid.length > 6 && (
                <p className="text-center font-mono text-[11px] text-muted-foreground">
                  + {validation.valid.length - 6} additional item(s) ready for ZIP export
                </p>
              )}
            </div>
          )}
        </div>
      }
      previewFooter={
        <>
          <span className="font-mono">
            Output: {batchType}-batch-{validation.valid.length}-{batchFileExt}.zip
          </span>
          <span>Drag &amp; drop any .csv or .txt file into the left editor</span>
        </>
      }
    />
  )
}
