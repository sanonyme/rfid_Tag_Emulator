import { useState, useRef, useMemo } from 'react'
import Barcode from 'react-barcode'
import { toPng } from 'html-to-image'
import { Input } from './ui/input'
import { Label } from './ui/label'
import { Button } from './ui/button'
import { Badge } from './ui/badge'
import { Switch } from './ui/switch'
import {
  Download,
  Copy,
  Check,
  Printer,
  RefreshCw,
  Tag,
  RotateCcw,
  AlertCircle,
  CheckCircle2,
  Eraser,
} from 'lucide-react'
import { toast } from 'sonner'
import { printDataUrlImage } from '@/lib/gen-barcode-utils'
import {
  GenSectionLabel,
  GenStudioShell,
  GenZoomControls,
} from './gen/GenStudioPrimitives'

interface WalmartLabelData {
  poNumber: string
  itfNumber: string
  toCountry: string
  toCode: string
  deptNumber: string
  deptCategory: string
  itemNumber: string
  supplierStk: string
  blackBorder: boolean
}

const DEFAULT_LABEL: WalmartLabelData = {
  poNumber: '0869795258',
  itfNumber: '00884968531383',
  toCountry: 'US',
  toCode: '001734',
  deptNumber: '00023',
  deptCategory: 'APPAREL',
  itemNumber: '0673388553',
  supplierStk: 'AW35100139371B',
  blackBorder: true,
}

function randomDigits(len: number): string {
  return Array.from({ length: len }, () => Math.floor(Math.random() * 10)).join('')
}

/** Standard GS1 Mod-10 check digit for 13-digit GTIN/ITF-14 payload. */
function computeMod10CheckDigit(digits13: string): string {
  let sum = 0
  for (let i = 0; i < digits13.length; i++) {
    const d = Number(digits13[i])
    sum += i % 2 === 0 ? d * 3 : d
  }
  return String((10 - (sum % 10)) % 10)
}

export function WalmartLabelGenerator() {
  const [data, setData] = useState<WalmartLabelData>(DEFAULT_LABEL)
  const [exporting, setExporting] = useState(false)
  const [zoom, setZoom] = useState(0.9)
  const [copiedImg, setCopiedImg] = useState(false)
  const labelRef = useRef<HTMLDivElement>(null)

  const update = <K extends keyof WalmartLabelData>(key: K, value: WalmartLabelData[K]) => {
    setData((prev) => ({ ...prev, [key]: value }))
  }

  const poClean = data.poNumber.trim()
  const itfDigits = useMemo(() => data.itfNumber.replace(/\D/g, ''), [data.itfNumber])

  const poHasValue = poClean.length > 0
  // ITF allows being empty; when provided, ITF requires an even number of digits (typically 14)
  const itfHasValue = itfDigits.length > 0
  const itfHasError = itfHasValue && itfDigits.length % 2 !== 0
  const canExport = !itfHasError

  const handleRandomize = () => {
    const base13 = '00' + randomDigits(11)
    const gtin14 = base13 + computeMod10CheckDigit(base13)
    setData((prev) => ({
      ...prev,
      poNumber: '0' + randomDigits(9),
      itfNumber: gtin14,
      toCode: '00' + randomDigits(4),
      deptNumber: '000' + randomDigits(2),
      itemNumber: '0' + randomDigits(9),
      supplierStk: `AW${randomDigits(11)}B`,
    }))
  }

  const handleClear = () => {
    setData((prev) => ({
      ...prev,
      poNumber: '',
      itfNumber: '',
      toCountry: '',
      toCode: '',
      deptNumber: '',
      deptCategory: '',
      itemNumber: '',
      supplierStk: '',
    }))
  }

  const handleReset = () => {
    setData(DEFAULT_LABEL)
  }

  const renderPngDataUrl = async (): Promise<string> => {
    if (!labelRef.current) throw new Error('Label preview not ready')
    return toPng(labelRef.current, {
      pixelRatio: 3,
      cacheBust: true,
      backgroundColor: data.blackBorder ? '#111111' : '#ffffff',
    })
  }

  const handleDownloadPng = async () => {
    if (!canExport) {
      toast.error('Fix barcode fields before downloading')
      return
    }
    setExporting(true)
    try {
      const dataUrl = await renderPngDataUrl()
      const a = document.createElement('a')
      a.download = poClean
        ? `walmart-label-PO-${poClean}.png`
        : itfDigits
          ? `walmart-label-ITF-${itfDigits}.png`
          : 'walmart-label.png'
      a.href = dataUrl
      a.click()
      toast.success('Walmart label PNG downloaded')
    } catch (err) {
      toast.error('Failed to export PNG', { description: String(err) })
    } finally {
      setExporting(false)
    }
  }

  const handleCopyImage = async () => {
    if (!canExport) {
      toast.error('Fix barcode fields before copying')
      return
    }
    setExporting(true)
    try {
      const dataUrl = await renderPngDataUrl()
      const res = await fetch(dataUrl)
      const blob = await res.blob()
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      setCopiedImg(true)
      window.setTimeout(() => setCopiedImg(false), 1600)
      toast.success('Walmart label copied to clipboard')
    } catch (err) {
      toast.error('Failed to copy image', { description: String(err) })
    } finally {
      setExporting(false)
    }
  }

  const handlePrint = async () => {
    if (!canExport) {
      toast.error('Fix barcode fields before printing')
      return
    }
    setExporting(true)
    try {
      const dataUrl = await renderPngDataUrl()
      const title = poClean
        ? `Walmart Label — PO ${poClean}`
        : itfDigits
          ? `Walmart Label — ITF ${itfDigits}`
          : 'Walmart Label'
      const ok = printDataUrlImage(dataUrl, title)
      if (!ok) {
        toast.error('Pop-up blocked — allow pop-ups or download PNG to print')
      }
    } catch (err) {
      toast.error('Failed to open print preview', { description: String(err) })
    } finally {
      setExporting(false)
    }
  }

  return (
    <GenStudioShell
      leftHeader={
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
              <Tag className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold leading-tight">Walmart Label</h2>
              <p className="text-[11px] text-muted-foreground">Carton shipping label studio</p>
            </div>
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleRandomize}
              className="h-7 w-7"
              title="Generate random valid values"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleReset}
              className="h-7 w-7"
              title="Reset to sample label"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleClear}
              className="h-7 w-7 text-muted-foreground hover:text-destructive"
              title="Clear all fields"
            >
              <Eraser className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      }
      leftBody={
        <>
          {/* Barcodes section */}
          <div className="space-y-3 rounded-xl border border-border/50 bg-muted/15 p-3">
            <GenSectionLabel
              title="Barcodes"
              action={
                <span className="font-mono text-[10px] text-muted-foreground">CODE128 + ITF</span>
              }
            />

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <Label htmlFor="wm-po" className="text-xs font-medium">
                  PO# (Top Barcode &amp; PO Row)
                </Label>
                <span className="font-mono text-[10px] text-muted-foreground">CODE128</span>
              </div>
              <Input
                id="wm-po"
                value={data.poNumber}
                onChange={(e) => update('poNumber', e.target.value)}
                placeholder="Optional — e.g. 0869795258"
                className="h-8 font-mono text-xs bg-background"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <Label htmlFor="wm-itf" className="text-xs font-medium">
                  GTIN / Carton Code
                </Label>
                <span
                  className={
                    itfHasError
                      ? 'font-mono text-[10px] font-semibold text-destructive'
                      : 'font-mono text-[10px] text-muted-foreground'
                  }
                >
                  ITF · {itfDigits.length} digits
                </span>
              </div>
              <Input
                id="wm-itf"
                value={data.itfNumber}
                onChange={(e) => update('itfNumber', e.target.value.replace(/\D/g, ''))}
                placeholder="Optional — e.g. 00884968531383"
                className="h-8 font-mono text-xs bg-background"
              />
              {itfHasError && (
                <p className="flex items-center gap-1 text-[11px] text-destructive">
                  <AlertCircle className="h-3 w-3 shrink-0" />
                  ITF requires an even number of digits (e.g. 14 digits), or leave empty.
                </p>
              )}
            </div>
          </div>

          {/* Label Fields */}
          <div className="space-y-3 rounded-xl border border-border/50 bg-muted/15 p-3">
            <GenSectionLabel title="Label Fields" />

            <div className="grid grid-cols-[5rem_1fr] gap-2">
              <div className="space-y-1">
                <Label htmlFor="wm-to-country" className="text-xs font-medium">
                  TO:
                </Label>
                <Input
                  id="wm-to-country"
                  value={data.toCountry}
                  onChange={(e) => update('toCountry', e.target.value.toUpperCase())}
                  placeholder="US"
                  className="h-8 font-mono text-xs uppercase bg-background"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="wm-to-code" className="text-xs font-medium">
                  Facility / DC Code
                </Label>
                <Input
                  id="wm-to-code"
                  value={data.toCode}
                  onChange={(e) => update('toCode', e.target.value)}
                  placeholder="001734"
                  className="h-8 font-mono text-xs bg-background"
                />
              </div>
            </div>

            <div className="grid grid-cols-[6.75rem_1fr] gap-2">
              <div className="space-y-1">
                <Label htmlFor="wm-dept" className="text-xs font-medium">
                  DEPT #
                </Label>
                <Input
                  id="wm-dept"
                  value={data.deptNumber}
                  onChange={(e) => update('deptNumber', e.target.value)}
                  placeholder="00023"
                  className="h-8 font-mono text-xs bg-background"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="wm-cat" className="text-xs font-medium">
                  Category Badge
                </Label>
                <Input
                  id="wm-cat"
                  value={data.deptCategory}
                  onChange={(e) => update('deptCategory', e.target.value.toUpperCase())}
                  placeholder="APPAREL"
                  className="h-8 font-mono text-xs uppercase bg-background"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label htmlFor="wm-item" className="text-xs font-medium">
                  ITEM #
                </Label>
                <Input
                  id="wm-item"
                  value={data.itemNumber}
                  onChange={(e) => update('itemNumber', e.target.value)}
                  placeholder="0673388553"
                  className="h-8 font-mono text-xs bg-background"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="wm-stk" className="text-xs font-medium">
                  SUPPLIER STK
                </Label>
                <Input
                  id="wm-stk"
                  value={data.supplierStk}
                  onChange={(e) => update('supplierStk', e.target.value.toUpperCase())}
                  placeholder="AW35100139371B"
                  className="h-8 font-mono text-xs uppercase bg-background"
                />
              </div>
            </div>
          </div>

          {/* Frame toggle */}
          <label className="flex items-center justify-between gap-2 rounded-xl border border-border/50 bg-muted/15 px-3 py-2.5 cursor-pointer">
            <div>
              <span className="text-xs font-medium">Heavy black outer frame</span>
              <p className="text-[10.5px] text-muted-foreground">
                Matches the thick black border around printed carton labels.
              </p>
            </div>
            <Switch
              id="wm-border"
              checked={data.blackBorder}
              onCheckedChange={(v) => update('blackBorder', v)}
              aria-label="Toggle heavy black outer frame"
            />
          </label>
        </>
      }
      previewToolbarLeft={
        <>
          {canExport ? (
            <Badge
              variant="outline"
              className="gap-1 rounded-full border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px]"
            >
              <CheckCircle2 className="h-3 w-3" />
              Ready · Carton Format
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className="gap-1 rounded-full border-destructive/40 bg-destructive/10 text-destructive text-[11px]"
            >
              <AlertCircle className="h-3 w-3" />
              ITF needs even digits
            </Badge>
          )}
          <GenZoomControls
            zoom={zoom}
            onChangeZoom={setZoom}
            min={0.4}
            max={1.6}
            step={0.1}
          />
        </>
      }
      previewToolbarRight={
        <>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void handleCopyImage()}
            disabled={!canExport || exporting}
            className="h-7 gap-1.5 px-2.5 text-xs"
          >
            {copiedImg ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedImg ? 'Copied' : 'Copy'}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void handlePrint()}
            disabled={!canExport || exporting}
            className="h-7 gap-1.5 px-2.5 text-xs"
          >
            <Printer className="h-3.5 w-3.5" />
            Print
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => void handleDownloadPng()}
            disabled={!canExport || exporting}
            className="h-7 gap-1.5 px-2.5 text-xs"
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
            }}
            className="transition-transform duration-150"
          >
            {/* Printable / Exportable Walmart Label Surface (exact scannable format) */}
            <div
              ref={labelRef}
              style={{
                backgroundColor: data.blackBorder ? '#111111' : '#ffffff',
                padding: data.blackBorder ? '44px 36px 56px 36px' : '16px',
                fontFamily: '"Arial Narrow", "Helvetica Neue", Arial, Helvetica, sans-serif',
                color: '#000000',
                width: data.blackBorder ? '540px' : '468px',
                boxSizing: 'border-box',
              }}
              className="shadow-xl select-none shrink-0"
            >
              {/* Inner White Label Sheet */}
              <div
                style={{
                  backgroundColor: '#ffffff',
                  border: data.blackBorder ? 'none' : '1px solid #d4d4d4',
                  width: '100%',
                  boxSizing: 'border-box',
                }}
              >
                {/* Section 1: Top PO# Code128 Barcode */}
                <div
                  style={{
                    padding: '6px 14px 4px 14px',
                    borderBottom: '2px solid #000000',
                    position: 'relative',
                  }}
                >
                  <div className="flex justify-center">
                    {poHasValue ? (
                      <Barcode
                        value={poClean}
                        format="CODE128"
                        width={2.05}
                        height={46}
                        displayValue={false}
                        background="#ffffff"
                        lineColor="#000000"
                        margin={0}
                      />
                    ) : (
                      <div className="h-[46px]" />
                    )}
                  </div>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '48px 1fr 48px',
                      alignItems: 'baseline',
                      marginTop: '3px',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '12px',
                        fontWeight: 700,
                        letterSpacing: '0.02em',
                        color: '#000000',
                      }}
                    >
                      PO#
                    </span>
                    <span
                      style={{
                        textAlign: 'center',
                        fontSize: '23px',
                        fontWeight: 500,
                        lineHeight: 1.05,
                        letterSpacing: '0.03em',
                        color: '#000000',
                      }}
                    >
                      {poClean || '\u00A0'}
                    </span>
                    <span />
                  </div>
                </div>

                {/* Section 2: Second ITF Barcode */}
                <div
                  style={{
                    padding: '8px 14px 4px 14px',
                    borderBottom: '2px solid #000000',
                  }}
                >
                  <div className="flex justify-center">
                    {itfHasValue && !itfHasError ? (
                      <Barcode
                        value={itfDigits}
                        format="ITF"
                        width={2.35}
                        height={74}
                        displayValue={false}
                        background="#ffffff"
                        lineColor="#000000"
                        margin={0}
                      />
                    ) : itfHasError ? (
                      <div className="flex h-[74px] items-center text-xs text-red-600">
                        ITF requires an even number of digits
                      </div>
                    ) : (
                      <div className="h-[74px]" />
                    )}
                  </div>
                  <div
                    style={{
                      textAlign: 'center',
                      fontSize: '26px',
                      fontWeight: 500,
                      lineHeight: 1.1,
                      letterSpacing: '0.02em',
                      marginTop: '3px',
                      color: '#000000',
                    }}
                  >
                    {itfDigits || '\u00A0'}
                  </div>
                </div>

                {/* Section 3: TO: US   001734 */}
                <div
                  style={{
                    padding: '5px 14px 4px 14px',
                    borderBottom: '2px solid #000000',
                    display: 'flex',
                    alignItems: 'baseline',
                    justifyContent: 'space-between',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '20px' }}>
                    <span
                      style={{
                        fontSize: '21px',
                        fontWeight: 800,
                        lineHeight: 1,
                        letterSpacing: '-0.02em',
                      }}
                    >
                      TO:
                    </span>
                    <span
                      style={{
                        fontSize: '34px',
                        fontWeight: 800,
                        lineHeight: 0.95,
                        letterSpacing: '-0.01em',
                      }}
                    >
                      {data.toCountry || '\u00A0'}
                    </span>
                  </div>
                  <span
                    style={{
                      fontSize: '28px',
                      fontWeight: 800,
                      lineHeight: 1,
                      letterSpacing: '0.01em',
                      marginRight: '46px',
                    }}
                  >
                    {data.toCode || '\u00A0'}
                  </span>
                </div>

                {/* Section 4: DEPT / PO / ITEM / SUPPLIER STK */}
                <div
                  style={{
                    padding: '6px 12px 8px 12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '2px',
                  }}
                >
                  {/* Row 1: [DEPT] 00023 [APPAREL] */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span
                        style={{
                          backgroundColor: '#000000',
                          color: '#ffffff',
                          fontSize: '42px',
                          fontWeight: 900,
                          lineHeight: 0.92,
                          padding: '3px 6px 2px 6px',
                          letterSpacing: '-0.03em',
                          display: 'inline-block',
                          transform: 'scaleX(0.92)',
                          transformOrigin: 'left center',
                        }}
                      >
                        DEPT
                      </span>
                      <span
                        style={{
                          fontSize: '50px',
                          fontWeight: 900,
                          lineHeight: 0.9,
                          letterSpacing: '-0.02em',
                          color: '#000000',
                          marginLeft: '-4px',
                        }}
                      >
                        {data.deptNumber || '\u00A0'}
                      </span>
                    </div>

                    {data.deptCategory.trim() && (
                      <span
                        style={{
                          backgroundColor: '#000000',
                          color: '#ffffff',
                          fontSize: '24px',
                          fontWeight: 800,
                          lineHeight: 1,
                          padding: '5px 8px',
                          letterSpacing: '0.01em',
                          display: 'inline-block',
                          alignSelf: 'flex-start',
                          marginTop: '4px',
                        }}
                      >
                        {data.deptCategory}
                      </span>
                    )}
                  </div>

                  {/* Row 2: PO 0869795258 */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'baseline',
                      gap: '14px',
                      marginTop: '1px',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '54px',
                        fontWeight: 900,
                        lineHeight: 0.92,
                        letterSpacing: '-0.04em',
                        transform: 'scaleX(0.86)',
                        transformOrigin: 'left center',
                        display: 'inline-block',
                        minWidth: '64px',
                      }}
                    >
                      PO
                    </span>
                    <span
                      style={{
                        fontSize: '54px',
                        fontWeight: 900,
                        lineHeight: 0.92,
                        letterSpacing: '-0.03em',
                        transform: 'scaleX(0.88)',
                        transformOrigin: 'left center',
                        display: 'inline-block',
                      }}
                    >
                      {poClean || '\u00A0'}
                    </span>
                  </div>

                  {/* Row 3: ITEM 0673388553 */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'baseline',
                      gap: '12px',
                      marginTop: '1px',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '54px',
                        fontWeight: 900,
                        lineHeight: 0.92,
                        letterSpacing: '-0.04em',
                        transform: 'scaleX(0.84)',
                        transformOrigin: 'left center',
                        display: 'inline-block',
                      }}
                    >
                      ITEM
                    </span>
                    <span
                      style={{
                        fontSize: '54px',
                        fontWeight: 900,
                        lineHeight: 0.92,
                        letterSpacing: '-0.03em',
                        transform: 'scaleX(0.86)',
                        transformOrigin: 'left center',
                        display: 'inline-block',
                        marginLeft: '-12px',
                      }}
                    >
                      {data.itemNumber || '\u00A0'}
                    </span>
                  </div>

                  {/* Row 4: SUPPLIER STK   AW35100139371B */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'baseline',
                      gap: '26px',
                      marginTop: '6px',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '15px',
                        fontWeight: 800,
                        letterSpacing: '0.01em',
                      }}
                    >
                      SUPPLIER STK
                    </span>
                    <span
                      style={{
                        fontSize: '15px',
                        fontWeight: 800,
                        letterSpacing: '0.02em',
                      }}
                    >
                      {data.supplierStk || '\u00A0'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      }
      previewFooter={
        <>
          <span>
            Surface: {data.blackBorder ? '540px framed' : '468px borderless'} · 3× retina PNG export
          </span>
          <span className="font-mono">
            PO {poClean || '—'} · ITF {itfDigits || '—'}
          </span>
        </>
      }
    />
  )
}
