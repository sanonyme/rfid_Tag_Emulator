import { useState } from 'react'
import type { ReaderVendor } from '../../types/electron'
import { VENDOR_META } from '@/lib/netscan-utils'

function faviconUrl(domain: string, size: number): string {
  return `https://www.google.com/s2/favicons?domain=${domain}&sz=${Math.max(32, size * 2)}`
}

function faviconFallbackUrl(domain: string): string {
  return `https://icons.duckduckgo.com/ip3/${domain}.ico`
}

export function VendorLogo({ vendor, size = 26 }: { vendor: ReaderVendor; size?: number }) {
  const def = VENDOR_META[vendor] ?? VENDOR_META.unknown
  const [stage, setStage] = useState<'primary' | 'fallback' | 'monogram'>(
    def.domain ? 'primary' : 'monogram',
  )
  const s = `${size}px`

  if (stage !== 'monogram' && def.domain) {
    const src = stage === 'primary' ? faviconUrl(def.domain, size) : faviconFallbackUrl(def.domain)
    return (
      <div
        title={def.title}
        aria-label={def.title}
        className="flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white shadow-xs ring-1 ring-black/10"
        style={{ width: s, height: s }}
      >
        <img
          src={src}
          alt={def.title}
          width={size - 5}
          height={size - 5}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setStage(stage === 'primary' ? 'fallback' : 'monogram')}
          style={{ display: 'block', objectFit: 'contain' }}
        />
      </div>
    )
  }

  return (
    <div
      title={def.title}
      aria-label={def.title}
      className="flex shrink-0 items-center justify-center rounded-lg font-bold tracking-tight shadow-xs ring-1 ring-black/10"
      style={{
        width: s,
        height: s,
        backgroundColor: def.bg,
        color: def.fg,
        fontSize: size <= 20 ? '8px' : '10px',
        letterSpacing: '-0.02em',
        lineHeight: 1,
      }}
    >
      {def.letters}
    </div>
  )
}
