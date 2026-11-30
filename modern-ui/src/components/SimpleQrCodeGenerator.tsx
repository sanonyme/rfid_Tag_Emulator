import { useRef, useState, useMemo, type ReactNode } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import {
  Download,
  Copy,
  Check,
  Link2,
  QrCode,
  Wifi,
  User,
  AlignLeft,
  Mail,
  Braces,
  Printer,
  FileCode2,
  Eraser,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import { Label } from './ui/label'
import { Button } from './ui/button'
import { Textarea } from './ui/textarea'
import { Switch } from './ui/switch'
import { Slider } from './ui/slider'
import { Badge } from './ui/badge'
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

const QUICK_PRESETS = [
  { id: 'url', label: 'URL', icon: Link2, value: 'https://example.com' },
  { id: 'text', label: 'Text', icon: AlignLeft, value: 'ZEUS RFID Asset #1042' },
  {
    id: 'wifi',
    label: 'Wi-Fi',
    icon: Wifi,
    value: 'WIFI:T:WPA;S:WarehouseNet;P:password123;;',
  },
  {
    id: 'vcard',
    label: 'vCard',
    icon: User,
    value: 'BEGIN:VCARD\nVERSION:3.0\nFN:Jane Doe\nTEL:+1234567890\nEND:VCARD',
  },
  {
    id: 'email',
    label: 'Email',
    icon: Mail,
    value: 'mailto:ops@example.com?subject=RFID%20Scan',
  },
  {
    id: 'json',
    label: 'JSON',
    icon: Braces,
    value: '{"id":"BOX-1001","qty":24,"loc":"DOCK-A"}',
  },
] as const

const MAX_QR_BYTES = 2953

function detectPayloadKind(text: string): string {
  if (!text) return 'Empty'
  if (/^https?:\/\//i.test(text)) return 'URL'
  if (/^WIFI:/i.test(text)) return 'Wi-Fi'
  if (/^BEGIN:VCARD/i.test(text)) return 'vCard'
  if (/^mailto:/i.test(text)) return 'Email'
  if ((text.startsWith('{') && text.endsWith('}')) || (text.startsWith('[') && text.endsWith(']'))) {
    try {
      JSON.parse(text)
      return 'JSON'
    } catch {
      return 'Text'
    }
  }
  return 'Text'
}

export function SimpleQrCodeGenerator({
  headerSwitcher,
}: {
  headerSwitcher?: ReactNode
} = {}) {
  const [content, setContent] = useState('https://example.com')
  const [size, setSize] = useState(280)
  const [level, setLevel] = useState<ErrorLevel>('M')
  const [includeMargin, setIncludeMargin] = useState(true)
  const [fgColor, setFgColor] = useState('#000000')
  const [bgColor, setBgColor] = useState('#ffffff')
  const [zoom, setZoom] = useState(1)
  const [copiedImg, setCopiedImg] = useState(false)
  const qrRef = useRef<HTMLDivElement>(null)

  const trimmed = content.trim()
  const byteLength = useMemo(() => new TextEncoder().encode(trimmed).length, [trimmed])
  const tooLarge = byteLength > MAX_QR_BYTES
  const hasContent = trimmed.length > 0 && !tooLarge
  const payloadKind = useMemo(() => detectPayloadKind(trimmed), [trimmed])
  const displaySize = Math.min(size, 360)

  const getSvg = () => qrRef.current?.querySelector('svg') ?? null

  const exportScale = Math.max(2, (size / displaySize) * 2)

  const downloadPng = async () => {
    const svg = getSvg()
    if (!svg || !hasContent) return
    try {
      const blob = await svgToPngBlob(svg, {
        padding: 20,
        background: bgColor,
        scale: exportScale,
      })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.download = `qrcode-${Date.now()}.png`
      link.href = url
      link.click()
      URL.revokeObjectURL(url)
      toast.success('QR code PNG downloaded')
    } catch {
      toast.error('Failed to generate PNG')
    }
  }

  const downloadSvg = () => {
    const svg = getSvg()
    if (!svg || !hasContent) return
    const standalone = composeSvgsToStandaloneSvg([svg], {
      background: bgColor,
      padding: 20,
    })
    if (!standalone) return
    const blob = new Blob([standalone], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.download = `qrcode-${Date.now()}.svg`
    link.href = url
    link.click()
    URL.revokeObjectURL(url)
    toast.success('QR code SVG downloaded')
  }

  const copyToClipboard = async () => {
    const svg = getSvg()
    if (!svg || !hasContent) return
    try {
      const blob = await svgToPngBlob(svg, {
        padding: 20,
        background: bgColor,
        scale: exportScale,
      })
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      setCopiedImg(true)
      window.setTimeout(() => setCopiedImg(false), 1600)
      toast.success('QR code copied to clipboard')
    } catch {
      toast.error('Could not copy image')
    }
  }

  const handlePrint = async () => {
    const svg = getSvg()
    if (!svg || !hasContent) return
    try {
      const canvas = await composeSvgsToCanvas([svg], {
        background: bgColor,
        padding: 20,
        scale: exportScale,
      })
      if (!canvas) return
      const ok = printDataUrlImage(canvas.toDataURL('image/png'), 'QR Code')
      if (!ok) toast.error('Pop-up blocked — allow pop-ups or download PNG to print')
    } catch {
      toast.error('Failed to open print preview')
    }
  }

  const copyText = async () => {
    if (!trimmed) return
    try {
      await navigator.clipboard.writeText(trimmed)
      toast.success('Payload copied')
    } catch {
      toast.error('Could not copy text')
    }
  }

  return (
    <GenStudioShell
      leftHeader={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
              <QrCode className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold leading-tight">QR Studio</h2>
              <p className="text-[11px] text-muted-foreground">Text, URL, Wi-Fi &amp; vCard</p>
            </div>
          </div>
          {headerSwitcher}
        </div>
      }
      leftBody={
        <>
          {/* Quick Presets */}
          <div className="space-y-1.5">
            <GenSectionLabel title="Quick Presets" />
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PRESETS.map((preset) => {
                const Icon = preset.icon
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setContent(preset.value)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border/60 bg-background/70 px-2 py-1 text-[11px] font-medium text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors"
                  >
                    <Icon className="h-3 w-3 text-primary/80" />
                    {preset.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Payload */}
          <div className="space-y-2 rounded-xl border border-border/50 bg-muted/15 p-3">
            <GenSectionLabel
              title="Payload"
              action={
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 gap-1 px-2 text-[11px]"
                    onClick={() => void copyText()}
                    disabled={!trimmed}
                  >
                    <Copy className="h-3 w-3" />
                    Copy
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 gap-1 px-2 text-[11px] text-muted-foreground hover:text-destructive"
                    onClick={() => setContent('')}
                    disabled={!content}
                  >
                    <Eraser className="h-3 w-3" />
                    Clear
                  </Button>
                </div>
              }
            />
            <Textarea
              id="qr-content"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="https://example.com or any text…"
              className="min-h-[120px] resize-y rounded-lg border-border/60 bg-background font-mono text-xs leading-relaxed"
              spellCheck={false}
            />
            <div className="flex items-center justify-between text-[10.5px] text-muted-foreground">
              <span>Detected: <strong className="text-foreground font-medium">{payloadKind}</strong></span>
              <span className={cn('font-mono tabular-nums', tooLarge && 'text-destructive font-semibold')}>
                {trimmed.length} chars · {byteLength} B
              </span>
            </div>
            {tooLarge && (
              <p className="flex items-center gap-1 text-[11px] text-destructive">
                <AlertCircle className="h-3 w-3 shrink-0" />
                Exceeds QR v40 binary limit ({MAX_QR_BYTES} bytes).
              </p>
            )}
          </div>

          {/* Output & Style */}
          <div className="space-y-3 rounded-xl border border-border/50 bg-muted/15 p-3">
            <GenSectionLabel
              title="Output & Style"
              action={
                <span className="font-mono text-[10.5px] text-muted-foreground">{size}×{size}px</span>
              }
            />

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <Label className="text-xs font-medium">Render Size</Label>
                <span className="font-mono text-[11px] text-primary tabular-nums">{size}px</span>
              </div>
              <Slider
                value={[size]}
                onValueChange={([v]: number[]) => setSize(v)}
                min={160}
                max={512}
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
              <div>
                <span className="font-medium">Quiet Zone</span>
                <p className="text-[10.5px] text-muted-foreground">Standard scanner border around matrix</p>
              </div>
              <Switch
                id="qr-margin"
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
          {hasContent ? (
            <Badge
              variant="outline"
              className="gap-1 rounded-full border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px]"
            >
              <CheckCircle2 className="h-3 w-3" />
              {payloadKind} · {byteLength} B
            </Badge>
          ) : tooLarge ? (
            <Badge
              variant="outline"
              className="gap-1 rounded-full border-destructive/40 bg-destructive/10 text-destructive text-[11px]"
            >
              <AlertCircle className="h-3 w-3" />
              Too large
            </Badge>
          ) : (
            <Badge variant="outline" className="rounded-full text-[11px] text-muted-foreground">
              Empty payload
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
            disabled={!hasContent}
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
            disabled={!hasContent}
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
            disabled={!hasContent}
          >
            <FileCode2 className="h-3.5 w-3.5" />
            SVG
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-7 gap-1.5 px-2.5 text-xs"
            onClick={() => void downloadPng()}
            disabled={!hasContent}
          >
            <Download className="h-3.5 w-3.5" />
            PNG
          </Button>
        </>
      }
      previewCanvas={
        <div className="m-auto flex items-center justify-center p-8">
          {hasContent ? (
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
                  value={trimmed}
                  size={displaySize}
                  level={level}
                  includeMargin={includeMargin}
                  fgColor={fgColor}
                  bgColor={bgColor}
                />
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-border/50 bg-card/80 shadow-xs">
                <QrCode className="h-7 w-7 text-muted-foreground/60" />
              </div>
              <p className="max-w-[240px] text-xs text-muted-foreground">
                {tooLarge
                  ? 'Shorten your payload to stay under the 2,953-byte QR capacity limit.'
                  : 'Enter text, a URL, or pick a preset on the left — your QR code renders live here.'}
              </p>
            </div>
          )}
        </div>
      }
      previewFooter={
        <>
          <span>
            Export {size}×{size}px · ECC {level} ({ERROR_LEVELS.find((e) => e.value === level)?.hint}) ·{' '}
            {includeMargin ? 'Quiet Zone On' : 'No Quiet Zone'}
          </span>
          <span className="font-mono">{byteLength} bytes encoded</span>
        </>
      }
    />
  )
}
