import { useState, useRef, useEffect, useCallback } from 'react'
import { Label } from './ui/label'
import { Button } from './ui/button'
import { Textarea } from './ui/textarea'
import { Input } from './ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select'
import { Badge } from './ui/badge'
import { toast } from 'sonner'
import { renderZplToBlob, type LabelaryDpmm } from '@/lib/labelary'
import { printDataUrlImage } from '@/lib/gen-barcode-utils'
import {
  Copy,
  Check,
  Download,
  Loader2,
  RefreshCw,
  FileCode2,
  Printer,
  RotateCcw,
  Eraser,
  CheckCircle2,
  AlertCircle,
  Plus,
} from 'lucide-react'
import {
  GenSectionLabel,
  GenStudioShell,
  GenZoomControls,
} from './gen/GenStudioPrimitives'
import { cn } from '@/lib/utils'

const DEFAULT_ZPL = `^XA
^FO40,40^A0N,40,40^FDZPL preview^FS
^FO40,100^BY3
^BCN,120,Y,N,N
^FD1234567890^FS
^XZ`

const LABEL_PRESETS: { w: number; h: number; label: string }[] = [
  { w: 4, h: 6, label: '4×6' },
  { w: 4, h: 3, label: '4×3' },
  { w: 3, h: 2, label: '3×2' },
  { w: 2, h: 1, label: '2×1' },
  { w: 1, h: 1, label: '1×1' },
]

const ZPL_SNIPPETS: { id: string; label: string; snippet: string }[] = [
  { id: 'text', label: 'Text', snippet: '^FO40,260^A0N,36,36^FDZEUS LABEL^FS' },
  { id: 'c128', label: 'Code128', snippet: '^FO40,320^BY2^BCN,90,Y,N,N^FDZEUS-9999^FS' },
  { id: 'qr', label: 'QR', snippet: '^FO40,450^BQN,2,6^FDQA,https://example.com^FS' },
  { id: 'box', label: 'Border', snippet: '^FO20,20^GB760,1160,4^FS' },
  { id: 'rfid', label: 'RFID EPC', snippet: '^RFW,H^FD3034257BF7194E4000001A85^FS' },
]

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n))
}

function insertZplSnippet(current: string, snippet: string): string {
  const trimmed = current.trim()
  if (!trimmed) {
    return `^XA\n${snippet}\n^XZ`
  }
  const xzIndex = current.lastIndexOf('^XZ')
  if (xzIndex !== -1) {
    const before = current.slice(0, xzIndex).replace(/\s*$/, '')
    const after = current.slice(xzIndex)
    return `${before}\n${snippet}\n${after}`
  }
  return `${current.replace(/\s*$/, '')}\n${snippet}`
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new Error('Failed to encode image'))
    }
    reader.onerror = () => reject(new Error('Failed to read image'))
    reader.readAsDataURL(blob)
  })
}

export function ZplViewerTab({
  incomingZpl,
}: {
  incomingZpl?: { code: string; nonce: number } | null
} = {}) {
  const [zpl, setZpl] = useState(DEFAULT_ZPL)
  const [dpmm, setDpmm] = useState<LabelaryDpmm>(8)
  const [widthIn, setWidthIn] = useState('4')
  const [heightIn, setHeightIn] = useState('6')
  const [scale, setScale] = useState(1)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [previewBlob, setPreviewBlob] = useState<Blob | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copiedImg, setCopiedImg] = useState(false)

  const viewportRef = useRef<HTMLDivElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)
  const lastIncomingNonce = useRef<number | null>(null)

  useEffect(() => {
    if (incomingZpl && incomingZpl.nonce !== lastIncomingNonce.current) {
      lastIncomingNonce.current = incomingZpl.nonce
      setZpl(incomingZpl.code)
    }
  }, [incomingZpl])

  const refresh = useCallback(async () => {
    const w = parseFloat(widthIn)
    const h = parseFloat(heightIn)
    if (!zpl.trim()) {
      setError(null)
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev)
        return null
      })
      setPreviewBlob(null)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const blob = await renderZplToBlob(zpl, { dpmm, widthIn: w, heightIn: h })
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev)
        return URL.createObjectURL(blob)
      })
      setPreviewBlob(blob)
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e)
      setError(msg)
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev)
        return null
      })
      setPreviewBlob(null)
    } finally {
      setLoading(false)
    }
  }, [zpl, dpmm, widthIn, heightIn])

  useEffect(() => {
    const t = window.setTimeout(() => {
      void refresh()
    }, 450)
    return () => clearTimeout(t)
  }, [refresh])

  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    },
    [previewUrl],
  )

  const lastFitKey = useRef('')

  const fitToWidth = useCallback(() => {
    const vp = viewportRef.current?.parentElement ?? viewportRef.current
    const img = imgRef.current
    if (!vp || !img?.naturalWidth) return
    const pad = 64
    const next = (vp.clientWidth - pad) / img.naturalWidth
    setScale(clamp(next, 0.15, 5))
  }, [])

  const onImgLoad = useCallback(() => {
    const key = `${widthIn}x${heightIn}-${dpmm}`
    if (lastFitKey.current !== key) {
      lastFitKey.current = key
      requestAnimationFrame(() => fitToWidth())
    }
  }, [dpmm, fitToWidth, heightIn, widthIn])

  const applyPreset = (w: number, h: number) => {
    setWidthIn(String(w))
    setHeightIn(String(h))
  }

  const copyZpl = async () => {
    if (!zpl.trim()) return
    try {
      await navigator.clipboard.writeText(zpl)
      toast.success('ZPL script copied')
    } catch {
      toast.error('Could not copy ZPL')
    }
  }

  const downloadZplFile = () => {
    if (!zpl.trim()) return
    const blob = new Blob([zpl], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `label-${widthIn}x${heightIn}.zpl`
    a.click()
    URL.revokeObjectURL(url)
    toast.success('ZPL file downloaded')
  }

  const downloadPng = () => {
    if (!previewBlob) {
      toast.error('Nothing to download yet')
      return
    }
    const url = URL.createObjectURL(previewBlob)
    const a = document.createElement('a')
    a.href = url
    a.download = `zpl-label-${widthIn}x${heightIn}-${dpmm}dpmm.png`
    a.click()
    URL.revokeObjectURL(url)
    toast.success('ZPL PNG saved')
  }

  const copyImage = async () => {
    if (!previewBlob) {
      toast.error('Nothing to copy')
      return
    }
    try {
      await navigator.clipboard.write([new ClipboardItem({ [previewBlob.type]: previewBlob })])
      setCopiedImg(true)
      window.setTimeout(() => setCopiedImg(false), 1600)
      toast.success('Label image copied')
    } catch {
      toast.error('Copy image not supported in this context')
    }
  }

  const handlePrint = async () => {
    if (!previewBlob) return
    try {
      const dataUrl = await blobToDataUrl(previewBlob)
      const ok = printDataUrlImage(dataUrl, `ZPL Label ${widthIn}×${heightIn} in`)
      if (!ok) toast.error('Pop-up blocked — allow pop-ups or download PNG to print')
    } catch {
      toast.error('Failed to open print preview')
    }
  }

  const lineCount = zpl ? zpl.split(/\r?\n/).length : 0

  return (
    <GenStudioShell
      leftHeader={
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
              <FileCode2 className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold leading-tight">ZPL Studio</h2>
              <p className="text-[11px] text-muted-foreground">Live thermal preview via Labelary</p>
            </div>
          </div>
          <Badge variant="outline" className="shrink-0 rounded-full font-mono text-[10.5px]">
            {dpmm} dpmm
          </Badge>
        </div>
      }
      leftBody={
        <>
          {/* Quick Snippets */}
          <div className="space-y-1.5">
            <GenSectionLabel title="Insert Snippet" />
            <div className="flex flex-wrap gap-1.5">
              {ZPL_SNIPPETS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setZpl((prev) => insertZplSnippet(prev, s.snippet))}
                  className="inline-flex items-center gap-1 rounded-lg border border-border/60 bg-background/70 px-2 py-1 text-[11px] font-medium text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors"
                >
                  <Plus className="h-3 w-3 text-primary/80" />
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* ZPL Editor */}
          <div className="space-y-2 rounded-xl border border-border/50 bg-muted/15 p-3">
            <GenSectionLabel
              title="ZPL II Source"
              action={
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-6 gap-1 px-1.5 text-[11px]"
                    onClick={() => void copyZpl()}
                    disabled={!zpl.trim()}
                  >
                    <Copy className="h-3 w-3" />
                    Copy
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-6 gap-1 px-1.5 text-[11px]"
                    onClick={downloadZplFile}
                    disabled={!zpl.trim()}
                    title="Download .zpl script"
                  >
                    <Download className="h-3 w-3" />
                    .zpl
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-6 gap-1 px-1.5 text-[11px]"
                    onClick={() => setZpl(DEFAULT_ZPL)}
                    title="Reset to sample ZPL"
                  >
                    <RotateCcw className="h-3 w-3" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-6 px-1.5 text-[11px] text-muted-foreground hover:text-destructive"
                    onClick={() => setZpl('')}
                    disabled={!zpl}
                    title="Clear ZPL"
                  >
                    <Eraser className="h-3 w-3" />
                  </Button>
                </div>
              }
            />
            <Textarea
              value={zpl}
              onChange={(e) => setZpl(e.target.value)}
              placeholder="^XA&#10;^FO40,40^A0N,40,40^FDHello^FS&#10;^XZ"
              className="min-h-[210px] resize-y rounded-lg border-border/60 bg-background font-mono text-xs leading-relaxed"
              spellCheck={false}
            />
            <div className="flex items-center justify-between text-[10.5px] font-mono text-muted-foreground">
              <span>{lineCount} lines</span>
              <span>{zpl.length} chars</span>
            </div>
          </div>

          {/* Printer & Media Settings */}
          <div className="space-y-3 rounded-xl border border-border/50 bg-muted/15 p-3">
            <GenSectionLabel title="Printer & Media" />

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <Label className="text-xs font-medium">Density</Label>
                <Select
                  value={String(dpmm)}
                  onValueChange={(v) => setDpmm(parseInt(v, 10) as LabelaryDpmm)}
                >
                  <SelectTrigger className="h-8 text-xs bg-background">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="6">6 dpmm (152 dpi)</SelectItem>
                    <SelectItem value="8">8 dpmm (203 dpi)</SelectItem>
                    <SelectItem value="12">12 dpmm (300 dpi)</SelectItem>
                    <SelectItem value="24">24 dpmm (600 dpi)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-medium">Size (inches)</Label>
                <div className="flex items-center gap-1.5">
                  <Input
                    type="number"
                    min={0.1}
                    step={0.1}
                    className="h-8 font-mono text-xs bg-background px-2"
                    value={widthIn}
                    onChange={(e) => setWidthIn(e.target.value)}
                    aria-label="Width inches"
                  />
                  <span className="text-xs text-muted-foreground">×</span>
                  <Input
                    type="number"
                    min={0.1}
                    step={0.1}
                    className="h-8 font-mono text-xs bg-background px-2"
                    value={heightIn}
                    onChange={(e) => setHeightIn(e.target.value)}
                    aria-label="Height inches"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-muted-foreground">Label Presets</span>
              <div className="flex flex-wrap gap-1.5">
                {LABEL_PRESETS.map((p) => {
                  const active = parseFloat(widthIn) === p.w && parseFloat(heightIn) === p.h
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => applyPreset(p.w, p.h)}
                      className={cn(
                        'rounded-lg border px-2.5 py-1 text-[11px] font-mono font-medium transition-colors',
                        active
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-border/60 bg-background/70 text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {p.label}&quot;
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        </>
      }
      leftFooter={
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="h-8 w-full gap-1.5 text-xs"
          onClick={() => void refresh()}
          disabled={loading}
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          {loading ? 'Rendering label…' : 'Refresh Preview'}
        </Button>
      }
      previewToolbarLeft={
        <>
          {loading ? (
            <Badge variant="outline" className="gap-1 rounded-full text-[11px]">
              <Loader2 className="h-3 w-3 animate-spin" />
              Rendering…
            </Badge>
          ) : error ? (
            <Badge
              variant="outline"
              className="gap-1 rounded-full border-destructive/40 bg-destructive/10 text-destructive text-[11px]"
            >
              <AlertCircle className="h-3 w-3" />
              Render error
            </Badge>
          ) : previewUrl ? (
            <Badge
              variant="outline"
              className="gap-1 rounded-full border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px]"
            >
              <CheckCircle2 className="h-3 w-3" />
              {widthIn}×{heightIn} in · {dpmm} dpmm
            </Badge>
          ) : (
            <Badge variant="outline" className="rounded-full text-[11px] text-muted-foreground">
              Empty ZPL
            </Badge>
          )}
          <GenZoomControls
            zoom={scale}
            onChangeZoom={setScale}
            onFit={fitToWidth}
            min={0.15}
            max={5}
            step={0.15}
          />
        </>
      }
      previewToolbarRight={
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1.5 px-2.5 text-xs"
            onClick={() => void copyImage()}
            disabled={!previewBlob}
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
            disabled={!previewBlob}
          >
            <Printer className="h-3.5 w-3.5" />
            Print
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-7 gap-1.5 px-2.5 text-xs"
            onClick={downloadPng}
            disabled={!previewBlob}
          >
            <Download className="h-3.5 w-3.5" />
            PNG
          </Button>
        </>
      }
      previewCanvas={
        <div
          ref={viewportRef}
          className="relative flex min-h-full w-full items-start justify-center p-8"
        >
          {loading && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/45 backdrop-blur-[1.5px]">
              <div className="flex items-center gap-2 rounded-full border border-border/60 bg-card px-4 py-2 text-xs font-medium shadow-md">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                Rendering via Labelary…
              </div>
            </div>
          )}

          {error && !loading && (
            <div className="my-auto max-w-md rounded-xl border border-destructive/40 bg-card/95 p-4 text-xs text-destructive shadow-sm space-y-1.5">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertCircle className="h-4 w-4 shrink-0" />
                Labelary render failed
              </div>
              <p className="text-muted-foreground leading-relaxed">{error}</p>
            </div>
          )}

          {!error && previewUrl && (
            <div
              style={{
                transform: `scale(${scale})`,
                transformOrigin: 'top center',
              }}
              className="inline-block rounded-sm border border-black/15 bg-white shadow-xl transition-transform duration-150"
            >
              <img
                ref={imgRef}
                src={previewUrl}
                alt="ZPL label preview"
                className="block max-w-none"
                onLoad={onImgLoad}
                draggable={false}
              />
            </div>
          )}

          {!loading && !error && !previewUrl && (
            <div className="my-auto flex flex-col items-center gap-2.5 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-border/50 bg-card/80">
                <FileCode2 className="h-6 w-6 text-muted-foreground/60" />
              </div>
              <p className="max-w-[240px] text-xs text-muted-foreground">
                {zpl.trim()
                  ? 'Rendering label preview…'
                  : 'Enter ZPL II commands or insert a snippet on the left to preview your thermal label.'}
              </p>
            </div>
          )}
        </div>
      }
      previewFooter={
        <>
          <span className="font-mono">
            {dpmm} dpmm ({Math.round(dpmm * 25.4)} DPI) · {widthIn}×{heightIn} in
          </span>
          <span>Live network renderer (Labelary API)</span>
        </>
      }
    />
  )
}
