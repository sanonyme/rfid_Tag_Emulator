import type { WorldArt } from './workshop-world'

// Drawn once into the bounded 1x scene cache. All scenery remains behind gameplay,
// while animated overlays (aurora, campfire, room beacons, snowmen scarves, smoke,
// bunting, clouds, shooting stars) run in drawVillageAtmosphere at display rate.
const INK = '#16353d'
const SNOW = '#f2f9f4'
const SNOW_SHADE = '#c6dedd'
const noise = (i: number) => {
  const n = Math.sin(i * 127.1 + 31.7) * 43758.5453
  return n - Math.floor(n)
}

/** Shared horizontal anchor ratios for interactive floor props so engine & art agree. */
export const PROP_ANCHORS = {
  snowman: 0.19,
  campfire: 0.62,
  mailbox: 0.12,
} as const

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, dark: boolean, tint = '255, 206, 120', strength = 1) {
  const light = ctx.createRadialGradient(x, y, 0, x, y, r)
  light.addColorStop(0, `rgba(${tint}, ${(dark ? 0.28 : 0.14) * strength})`)
  light.addColorStop(1, `rgba(${tint}, 0)`)
  ctx.fillStyle = light
  ctx.fillRect(Math.round(x - r), Math.round(y - r), Math.round(r * 2), Math.round(r * 2))
}

function pine(ctx: CanvasRenderingContext2D, x: number, base: number, h: number, color: string, snow: boolean) {
  x = Math.round(x)
  base = Math.round(base)
  ctx.fillStyle = color
  for (let row = 0; row < h; row += 2) {
    const half = Math.round((row / h) * h * 0.27 + (Math.floor(row / 8) % 2 ? 1 : -1))
    ctx.fillRect(x - Math.max(1, half), base - h + row, Math.max(2, half * 2 + 1), 2)
    if (snow && row > h * 0.36 && row % 8 === 0) {
      ctx.fillStyle = '#d3e7e5'
      ctx.fillRect(x - half, base - h + row, Math.max(2, Math.round(half * 0.78)), 1)
      ctx.fillStyle = color
    }
  }
}

function windowLight(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, dark: boolean, mint = false) {
  glow(ctx, x + w / 2, y + h / 2, w * 2.2, dark, mint ? '164, 240, 212' : '255, 206, 120')
  ctx.fillStyle = '#20383a'
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4)
  ctx.fillStyle = mint ? '#a6dec9' : '#f2be72'
  ctx.fillRect(x, y, w, h)
  ctx.fillStyle = mint ? '#daf9e6' : '#ffe9ad'
  ctx.fillRect(x + 1, y + 1, w - 2, Math.max(2, Math.floor(h / 2) - 1))
  ctx.fillStyle = '#826a48'
  ctx.fillRect(x + Math.floor(w / 2), y, 1, h)
  ctx.fillRect(x, y + Math.floor(h / 2), w, 1)
  ctx.fillStyle = SNOW
  ctx.fillRect(x - 3, y + h + 2, w + 6, 2)
  ctx.fillStyle = SNOW_SHADE
  ctx.fillRect(x - 2, y + h + 4, w + 4, 1)
}

function snowRoof(ctx: CanvasRenderingContext2D, half: number, wallH: number, rise: number) {
  ctx.fillStyle = SNOW
  for (let x = -half - 6; x <= half + 5; x += 3) {
    const y = Math.round(-wallH - rise + (Math.abs(x) / (half + 6)) * rise)
    ctx.fillRect(x, y - 2, 4, 4)
    if (Math.abs(x) > half * 0.72 && x % 2) ctx.fillRect(x, y + 2, 2, 3)
  }
  ctx.fillStyle = SNOW_SHADE
  for (let x = -half - 4; x <= half + 3; x += 6) {
    const y = Math.round(-wallH - rise + (Math.abs(x) / (half + 6)) * rise)
    ctx.fillRect(x, y + 2, 3, 1)
  }
}

function house(ctx: CanvasRenderingContext2D, cx: number, base: number, art: WorldArt, dark: boolean, main: boolean, scale = 1) {
  const half = main ? 86 : 42
  const wallH = main ? 52 : 31
  const rise = main ? (art.key === 'home' ? 35 : art.key === 'edge' || art.key === 'cnct' ? 19 : 29) : 20
  ctx.save()
  ctx.translate(Math.round(cx), Math.round(base))
  ctx.scale(scale, scale)

  // Timber cabin body + planking
  ctx.fillStyle = INK
  ctx.fillRect(-half - 2, -wallH, half * 2 + 4, wallH + 3)
  ctx.fillStyle = art.wall
  ctx.fillRect(-half, -wallH, half * 2, wallH)
  ctx.fillStyle = 'rgba(255, 232, 186, .12)'
  for (let y = -wallH + 7; y < 0; y += 7) ctx.fillRect(-half + 3, y, half * 2 - 6, 1)
  ctx.fillStyle = 'rgba(9, 34, 38, .22)'
  ctx.fillRect(half - 26, -wallH, 26, wallH)
  ctx.fillStyle = '#334540'
  for (const x of [-half + 4, -25, 24, half - 7]) ctx.fillRect(x, -wallH + 3, 3, wallH - 3)
  // Stone foundation
  ctx.fillStyle = '#5c4a3f'
  ctx.fillRect(-half - 5, -3, half * 2 + 10, 5)
  ctx.fillStyle = '#7c6859'
  for (let x = -half - 3; x < half + 3; x += 10) ctx.fillRect(x, -2, 6, 2)

  // Oversized snowy eaves
  ctx.fillStyle = INK
  ctx.beginPath()
  ctx.moveTo(-half - 9, -wallH + 4)
  ctx.lineTo(0, -wallH - rise - 3)
  ctx.lineTo(half + 10, -wallH + 4)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = art.roof
  ctx.beginPath()
  ctx.moveTo(-half - 6, -wallH + 1)
  ctx.lineTo(0, -wallH - rise)
  ctx.lineTo(half + 6, -wallH + 1)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = 'rgba(14, 36, 39, .24)'
  ctx.beginPath()
  ctx.moveTo(0, -wallH - rise)
  ctx.lineTo(half + 6, -wallH + 1)
  ctx.lineTo(0, -wallH + 1)
  ctx.fill()
  snowRoof(ctx, half, wallH, rise)

  // Brick chimney
  ctx.fillStyle = '#a8634d'
  ctx.fillRect(-half + 24, -wallH - rise + 2, 10, 15)
  ctx.fillStyle = '#c57e64'
  ctx.fillRect(-half + 25, -wallH - rise + 5, 4, 2)
  ctx.fillRect(-half + 29, -wallH - rise + 9, 4, 2)
  ctx.fillStyle = SNOW
  ctx.fillRect(-half + 22, -wallH - rise + 1, 14, 3)

  if (!main) {
    windowLight(ctx, -25, -22, 14, 14, dark)
    windowLight(ctx, 11, -22, 14, 14, dark)
    ctx.restore()
    return
  }

  if (art.key === 'general') {
    ctx.fillStyle = INK
    ctx.fillRect(-16, -wallH - rise - 21, 32, 28)
    ctx.fillStyle = art.wall
    ctx.fillRect(-13, -wallH - rise - 19, 26, 25)
    ctx.fillStyle = '#f8f0d0'
    ctx.fillRect(-9, -wallH - rise - 15, 18, 18)
    ctx.fillStyle = '#335954'
    ctx.fillRect(-1, -wallH - rise - 12, 2, 8)
    ctx.fillRect(-1, -wallH - rise - 6, 6, 2)
    ctx.fillStyle = art.roof
    ctx.fillRect(-17, -wallH - rise - 24, 34, 4)
    ctx.fillStyle = SNOW
    ctx.fillRect(-19, -wallH - rise - 25, 38, 3)
  }
  if (art.key === 'qa') {
    ctx.fillStyle = '#a6d6cc'
    ctx.beginPath()
    ctx.moveTo(-64, -wallH - 1)
    ctx.lineTo(0, -wallH - rise + 5)
    ctx.lineTo(64, -wallH - 1)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = '#e6f7e6'
    ctx.lineWidth = 2
    for (const x of [-42, -21, 0, 21, 42]) {
      ctx.beginPath()
      ctx.moveTo(x * 0.3, -wallH - rise + 7)
      ctx.lineTo(x, -wallH - 2)
      ctx.stroke()
    }
  }
  if (art.key === 'cnct') {
    ctx.fillStyle = INK
    ctx.fillRect(-48, -wallH - rise - 13, 4, 21)
    ctx.fillRect(44, -wallH - rise - 13, 4, 21)
    ctx.strokeStyle = '#c5d1b0'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(-46, -wallH - rise - 10)
    ctx.quadraticCurveTo(0, -wallH + 3, 46, -wallH - rise - 10)
    ctx.stroke()
    ctx.fillStyle = art.accent
    ctx.fillRect(-50, -wallH - rise - 15, 8, 3)
    ctx.fillRect(42, -wallH - rise - 15, 8, 3)
  }
  if (art.key === 'ui') {
    ctx.fillStyle = INK
    ctx.fillRect(-17, -wallH - rise + 9, 34, 18)
    ctx.fillStyle = art.wall
    ctx.fillRect(-14, -wallH - rise + 11, 28, 16)
    ctx.fillStyle = '#f2dc9b'
    ctx.fillRect(-9, -wallH - rise + 14, 18, 10)
    ctx.fillStyle = art.accent
    ctx.fillRect(-19, -wallH - rise + 7, 38, 3)
    ctx.fillStyle = SNOW
    ctx.fillRect(-21, -wallH - rise + 6, 42, 2)
  }

  // Doorway / Depot bay
  if (art.key === 'vsbl') {
    ctx.fillStyle = '#253e38'
    ctx.fillRect(-27, -36, 54, 36)
    ctx.fillStyle = '#849a7f'
    ctx.fillRect(-24, -33, 23, 33)
    ctx.fillRect(2, -33, 22, 33)
    ctx.fillStyle = '#c8d4b4'
    ctx.fillRect(-21, -30, 17, 2)
    ctx.fillRect(5, -30, 16, 2)
    ctx.fillStyle = '#425b50'
    ctx.fillRect(-5, -18, 2, 7)
    ctx.fillRect(5, -18, 2, 7)
  } else {
    ctx.fillStyle = '#243c39'
    ctx.fillRect(-13, -32, 26, 32)
    ctx.fillStyle = art.key === 'home' ? '#a55f49' : '#7f5643'
    ctx.fillRect(-10, -29, 20, 29)
    ctx.fillStyle = '#e7c17e'
    ctx.fillRect(4, -15, 2, 2)
    // Festive wreath
    ctx.fillStyle = '#245841'
    ctx.fillRect(-5, -24, 10, 10)
    ctx.fillStyle = '#75ad7e'
    ctx.fillRect(-3, -23, 6, 2)
    ctx.fillRect(-4, -21, 2, 5)
    ctx.fillStyle = '#de6358'
    ctx.fillRect(-2, -16, 4, 3)
  }

  const mint = art.key === 'qa'
  const bigWindow = art.key === 'ui' || art.key === 'qa'
  windowLight(ctx, -67, -33, bigWindow ? 30 : 20, 22, dark, mint)
  windowLight(ctx, bigWindow ? 37 : 47, -33, bigWindow ? 30 : 20, 22, dark, mint)

  // Engraved timber signboard
  ctx.fillStyle = '#223937'
  ctx.fillRect(-47, -wallH + 5, 94, 11)
  ctx.fillStyle = '#c49d5d'
  ctx.fillRect(-46, -wallH + 6, 92, 1)
  ctx.fillStyle = '#f8e6b8'
  ctx.font = 'bold 6.5px ui-monospace, monospace'
  ctx.textAlign = 'center'
  ctx.fillText(art.label, 0, -wallH + 13)

  if (art.key === 'home' || art.key === 'support') {
    ctx.fillStyle = '#69513c'
    ctx.fillRect(-half - 9, 1, half * 2 + 18, 4)
    for (const side of [-1, 1]) {
      ctx.fillRect(side * (half - 4) - 2, -33, 4, 34)
      ctx.fillRect(side < 0 ? -half + 1 : 29, -14, half - 30, 3)
      for (let n = 0; n < 3; n++) ctx.fillRect(side * (37 + n * 14), -12, 2, 13)
    }
  }
  // Garland & warm fairy pips under eaves
  ctx.fillStyle = '#224a3b'
  for (let x = -half + 6; x < half; x += 8) ctx.fillRect(x, -wallH + 1 + Math.floor(Math.abs(x) / 32), 8, 3)
  ctx.fillStyle = '#f2c166'
  for (const x of [-69, -35, 35, 69]) ctx.fillRect(x, -wallH + 6, 2, 2)
  ctx.restore()
}

function lamp(ctx: CanvasRenderingContext2D, x: number, base: number, dark: boolean) {
  x = Math.round(x)
  glow(ctx, x, base - 38, 28, dark, '255, 206, 120', 1.15)
  ctx.fillStyle = '#244146'
  ctx.fillRect(x - 1, base - 39, 3, 39)
  ctx.fillRect(x - 4, base - 2, 9, 3)
  ctx.fillRect(x - 5, base - 46, 11, 12)
  ctx.fillStyle = '#f6cc82'
  ctx.fillRect(x - 3, base - 43, 7, 7)
  ctx.fillStyle = '#fff0bc'
  ctx.fillRect(x - 2, base - 42, 3, 5)
  ctx.fillStyle = SNOW
  ctx.fillRect(x - 6, base - 48, 13, 3)
  ctx.fillStyle = '#295b43'
  ctx.fillRect(x - 4, base - 25, 9, 4)
  ctx.fillStyle = '#c8584e'
  ctx.fillRect(x - 2, base - 24, 5, 3)
}

function crate(ctx: CanvasRenderingContext2D, x: number, base: number) {
  ctx.fillStyle = '#62513f'
  ctx.fillRect(x, base - 15, 23, 15)
  ctx.fillStyle = '#9f7c53'
  ctx.fillRect(x + 2, base - 13, 19, 11)
  ctx.fillStyle = '#e0deb9'
  ctx.fillRect(x + 7, base - 11, 10, 6)
  ctx.fillStyle = '#5e888a'
  ctx.fillRect(x + 9, base - 10, 6, 1)
  ctx.fillRect(x + 9, base - 8, 6, 1)
  ctx.fillStyle = SNOW
  ctx.fillRect(x - 1, base - 16, 25, 2)
}

function stall(ctx: CanvasRenderingContext2D, x: number, base: number, art: WorldArt, dark: boolean) {
  ctx.save()
  ctx.translate(Math.round(x), Math.round(base))
  ctx.fillStyle = '#60483b'
  ctx.fillRect(-43, -44, 3, 44)
  ctx.fillRect(40, -44, 3, 44)
  ctx.fillStyle = '#96714c'
  ctx.fillRect(-42, -20, 84, 20)
  ctx.fillStyle = '#c49a6a'
  ctx.fillRect(-44, -22, 88, 3)
  ctx.fillStyle = '#5b4237'
  ctx.fillRect(-36, -16, 72, 12)
  glow(ctx, 0, -28, 36, dark)
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 ? '#eee6c7' : art.roof
    ctx.fillRect(-48 + i * 12, -46, 12, 12)
    ctx.fillRect(-48 + i * 12, -35, 11, 3)
  }
  ctx.fillStyle = SNOW
  ctx.fillRect(-49, -48, 98, 3)
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = '#ebd4a6'
    ctx.fillRect(-27 + i * 17, -29, 9, 7)
    ctx.fillStyle = '#7c5741'
    ctx.fillRect(-26 + i * 17, -30, 7, 2)
  }
  ctx.restore()
}

function drawStaticSnowman(ctx: CanvasRenderingContext2D, x: number, base: number) {
  x = Math.round(x)
  base = Math.round(base)
  // Soft shadow
  ctx.fillStyle = 'rgba(38, 72, 84, 0.2)'
  ctx.fillRect(x - 11, base - 1, 22, 3)
  // Lower snow body
  ctx.fillStyle = '#bfd8da'
  ctx.fillRect(x - 9, base - 12, 18, 12)
  ctx.fillStyle = SNOW
  ctx.fillRect(x - 8, base - 12, 14, 11)
  // Mid snow body
  ctx.fillStyle = '#bfd8da'
  ctx.fillRect(x - 7, base - 21, 14, 10)
  ctx.fillStyle = SNOW
  ctx.fillRect(x - 6, base - 21, 11, 9)
  // Stick arms
  ctx.fillStyle = '#5c3f2c'
  ctx.fillRect(x - 13, base - 18, 6, 2)
  ctx.fillRect(x - 15, base - 20, 2, 2)
  ctx.fillRect(x + 7, base - 18, 6, 2)
  ctx.fillRect(x + 13, base - 20, 2, 2)
  // Coal buttons
  ctx.fillStyle = '#1f2937'
  ctx.fillRect(x - 1, base - 16, 2, 2)
  ctx.fillRect(x - 1, base - 11, 2, 2)
  // Scarf collar
  ctx.fillStyle = '#c83e48'
  ctx.fillRect(x - 6, base - 22, 12, 3)
  ctx.fillStyle = '#f2c166'
  ctx.fillRect(x - 4, base - 22, 2, 3)
  ctx.fillRect(x + 2, base - 22, 2, 3)
  // Head
  ctx.fillStyle = '#bfd8da'
  ctx.fillRect(x - 5, base - 30, 10, 8)
  ctx.fillStyle = SNOW
  ctx.fillRect(x - 4, base - 30, 8, 7)
  // Eyes & carrot nose
  ctx.fillStyle = '#111827'
  ctx.fillRect(x - 2, base - 28, 2, 2)
  ctx.fillRect(x + 2, base - 28, 2, 2)
  ctx.fillStyle = '#f97316'
  ctx.fillRect(x + 1, base - 26, 5, 2)
  // Top hat
  ctx.fillStyle = '#1e293b'
  ctx.fillRect(x - 7, base - 32, 14, 2)
  ctx.fillRect(x - 5, base - 39, 10, 7)
  ctx.fillStyle = '#c83e48'
  ctx.fillRect(x - 5, base - 34, 10, 2)
}

function drawStaticCampfirePit(ctx: CanvasRenderingContext2D, x: number, base: number) {
  x = Math.round(x)
  base = Math.round(base)
  // Stone fire ring
  ctx.fillStyle = '#3b4a52'
  ctx.fillRect(x - 12, base - 3, 24, 5)
  ctx.fillStyle = '#6c7e86'
  for (const dx of [-10, -5, 0, 5, 9]) ctx.fillRect(x + dx, base - 3, 4, 3)
  // Crossed logs
  ctx.fillStyle = '#5e3c28'
  ctx.fillRect(x - 8, base - 6, 16, 4)
  ctx.fillStyle = '#85583a'
  ctx.fillRect(x - 6, base - 7, 12, 3)
}

function drawHomeMailboxPost(ctx: CanvasRenderingContext2D, x: number, base: number) {
  x = Math.round(x)
  base = Math.round(base)
  ctx.fillStyle = '#5f4331'
  ctx.fillRect(x - 2, base - 20, 4, 20)
  ctx.fillStyle = '#334e68'
  ctx.fillRect(x - 7, base - 28, 14, 9)
  ctx.fillStyle = '#486581'
  ctx.fillRect(x - 6, base - 27, 12, 4)
  ctx.fillStyle = SNOW
  ctx.fillRect(x - 8, base - 30, 16, 3)
  // Little crimson postal flag
  ctx.fillStyle = '#dc2626'
  ctx.fillRect(x + 5, base - 33, 2, 7)
  ctx.fillRect(x + 7, base - 33, 3, 3)
}

function roomLandmarks(ctx: CanvasRenderingContext2D, width: number, base: number, art: WorldArt, dark: boolean) {
  const left = Math.round(width * 0.2)
  const right = Math.round(width * 0.74)
  ctx.save()
  if (width >= 620) {
    if (art.key === 'general' || art.key === 'support') stall(ctx, left, base, art, dark)
    else if (art.key !== 'home') house(ctx, width * 0.15, base - 8, art, dark, false, 0.95)
    if (art.key === 'home') {
      for (let i = 0; i < 5; i++) {
        pine(ctx, width * 0.13 + i * 18, base - 2, 42 + (i % 3) * 14, '#27534a', true)
      }
      // Firewood shelter
      ctx.fillStyle = '#624937'
      ctx.fillRect(right - 21, base - 19, 42, 19)
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = '#b48b5f'
        ctx.fillRect(right - 18 + i * 6, base - 16, 5, 5)
        ctx.fillRect(right - 15 + i * 6, base - 9, 5, 5)
      }
      ctx.fillStyle = SNOW
      ctx.fillRect(right - 24, base - 21, 48, 3)
    }
    if (art.key === 'general') {
      // Town noticeboard
      ctx.fillStyle = '#72573f'
      ctx.fillRect(right - 21, base - 36, 3, 37)
      ctx.fillRect(right + 18, base - 36, 3, 37)
      ctx.fillStyle = '#3e5e50'
      ctx.fillRect(right - 24, base - 44, 48, 30)
      ctx.fillStyle = '#eedca9'
      ctx.fillRect(right - 18, base - 38, 13, 16)
      ctx.fillStyle = '#b8d8cb'
      ctx.fillRect(right + 2, base - 36, 15, 14)
      ctx.fillStyle = art.roof
      ctx.fillRect(right - 13, base - 39, 3, 3)
      ctx.fillRect(right + 7, base - 37, 3, 3)
      ctx.fillStyle = SNOW
      ctx.fillRect(right - 27, base - 46, 54, 3)
    }
    if (art.key === 'vsbl') {
      crate(ctx, left + 31, base)
      crate(ctx, right - 24, base)
      crate(ctx, right + 2, base)
      crate(ctx, right - 11, base - 15)
    }
    if (art.key === 'qa' || art.key === 'edge' || art.key === 'cnct') {
      ctx.fillStyle = '#527071'
      ctx.fillRect(right - 27, base - 18, 54, 4)
      ctx.fillRect(right - 23, base - 14, 3, 14)
      ctx.fillRect(right + 20, base - 14, 3, 14)
      windowLight(ctx, right - 17, base - 36, 18, 13, dark, true)
      ctx.fillStyle = art.accent
      ctx.fillRect(right + 8, base - 28, 11, 10)
      if (art.key === 'qa') {
        for (let i = 0; i < 3; i++) {
          ctx.fillStyle = '#c4ebd0'
          ctx.fillRect(right - 18 + i * 11, base - 49, 6, 9)
        }
      }
      if (art.key === 'cnct') {
        ctx.fillStyle = '#bd986a'
        ctx.fillRect(left + 38, base - 20, 21, 20)
        ctx.fillStyle = INK
        ctx.fillRect(left + 36, base - 18, 25, 3)
        ctx.fillRect(left + 36, base - 5, 25, 3)
      }
    }
    if (art.key === 'ui') {
      ctx.strokeStyle = '#8c7154'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(right - 21, base)
      ctx.lineTo(right, base - 50)
      ctx.lineTo(right + 21, base)
      ctx.stroke()
      ctx.fillStyle = '#f2ead2'
      ctx.fillRect(right - 19, base - 44, 38, 30)
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = ['#e08572', '#e0ba60', '#7eb291', '#74a8c0', '#b8cbc0', '#e4d9b7'][i]
        ctx.fillRect(right - 13 + (i % 3) * 10, base - 39 + Math.floor(i / 3) * 10, 8, 8)
      }
    }
  }
  const mainX = width * (art.key === 'home' ? 0.44 : 0.47)
  if (width < 620) {
    const x = Math.round(mainX - 99)
    if (art.key === 'general' || art.key === 'support') {
      ctx.save()
      ctx.translate(x, base)
      ctx.scale(0.48, 0.62)
      stall(ctx, 0, 0, art, dark)
      ctx.restore()
    }
    if (art.key === 'home') {
      ctx.fillStyle = '#6e523b'
      ctx.fillRect(x - 11, base - 13, 28, 13)
      ctx.fillStyle = '#b79463'
      for (let i = 0; i < 4; i++) ctx.fillRect(x - 9 + i * 6, base - 11, 4, 8)
      ctx.fillStyle = SNOW
      ctx.fillRect(x - 13, base - 15, 31, 2)
    }
    if (art.key === 'qa') {
      ctx.fillStyle = '#567b76'
      ctx.fillRect(x - 17, base - 19, 34, 3)
      ctx.fillRect(x - 14, base - 16, 2, 16)
      ctx.fillRect(x + 11, base - 16, 2, 16)
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = '#b9dbbd'
        ctx.fillRect(x - 12 + i * 9, base - 30, 5, 10)
        ctx.fillStyle = '#7b9995'
        ctx.fillRect(x - 12 + i * 9, base - 31, 5, 2)
      }
    }
    if (art.key === 'ui') {
      ctx.fillStyle = '#7d6449'
      ctx.fillRect(x - 14, base - 30, 28, 21)
      ctx.fillRect(x - 10, base - 9, 2, 9)
      ctx.fillRect(x + 8, base - 9, 2, 9)
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = ['#d6816e', '#d9b65f', '#7eab8e', '#75a5bb', '#b8cbc0', '#e4d9b7'][i]
        ctx.fillRect(x - 10 + (i % 3) * 7, base - 26 + Math.floor(i / 3) * 8, 5, 6)
      }
    }
    if (art.key === 'cnct') {
      ctx.fillStyle = '#ba9363'
      ctx.fillRect(x - 12, base - 20, 24, 20)
      ctx.fillStyle = INK
      ctx.fillRect(x - 14, base - 18, 28, 3)
      ctx.fillRect(x - 14, base - 5, 28, 3)
    }
  }
  if (art.key === 'edge') {
    const x = Math.round(mainX + (width < 620 ? 42 : 65))
    ctx.fillStyle = INK
    ctx.fillRect(x - 2, base - 90, 4, 46)
    ctx.fillStyle = '#b6d3ca'
    ctx.fillRect(x - 14, base - 91, 28, 4)
    ctx.fillRect(x - 8, base - 95, 16, 4)
    ctx.fillStyle = art.accent
    ctx.fillRect(x - 2, base - 99, 4, 4)
  }
  if (art.key === 'vsbl') {
    const x = Math.round(mainX - (width < 620 ? 91 : 110))
    ctx.fillStyle = '#7c9985'
    ctx.fillRect(x - 15, base - 44, 4, 44)
    ctx.fillRect(x + 12, base - 44, 4, 44)
    ctx.fillRect(x - 15, base - 46, 31, 6)
    ctx.fillStyle = '#b4e5b9'
    ctx.fillRect(x - 9, base - 39, 19, 2)
  }
  ctx.restore()
}

function layout(width: number, groundY: number, art: WorldArt) {
  return { x: width * (art.key === 'home' ? 0.44 : 0.47), base: groundY - 9, scale: width < 620 ? 0.82 : 1 }
}

export function paintVillageBackdrop(ctx: CanvasRenderingContext2D, width: number, groundY: number, dark: boolean, art: WorldArt) {
  ctx.save()
  const sky = ctx.createLinearGradient(0, 0, 0, groundY)
  if (dark) {
    sky.addColorStop(0, art.light === 'dusk' ? '#091829' : '#081d2b')
    sky.addColorStop(0.42, art.light === 'dusk' ? '#173449' : '#153a46')
    sky.addColorStop(0.78, '#2b585f')
    sky.addColorStop(1, '#58787a')
  } else if (art.light === 'dawn') {
    sky.addColorStop(0, '#6e9bb8')
    sky.addColorStop(0.45, '#b6cad0')
    sky.addColorStop(0.8, '#e8d4bc')
    sky.addColorStop(1, '#f7e4be')
  } else if (art.light === 'dusk') {
    sky.addColorStop(0, '#5a7ea0')
    sky.addColorStop(0.5, '#a8b0be')
    sky.addColorStop(0.82, '#e2be9e')
    sky.addColorStop(1, '#f4d3a2')
  } else {
    sky.addColorStop(0, '#6ca3c4')
    sky.addColorStop(0.55, '#b5d6de')
    sky.addColorStop(1, '#eaf2e2')
  }
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, width, groundY + 1)

  if (groundY < 50) {
    ctx.fillStyle = dark ? '#5b7d7e' : '#a6c7ca'
    ctx.beginPath()
    ctx.moveTo(0, groundY)
    ctx.lineTo(0, 18)
    ctx.lineTo(20, 12)
    ctx.lineTo(41, 20)
    ctx.lineTo(67, 14)
    ctx.lineTo(width, 23)
    ctx.lineTo(width, groundY)
    ctx.fill()
    for (let i = 0; i < 4; i++) pine(ctx, 5 + i * 21, groundY - 2, 8 + (i % 3), dark ? '#315b52' : '#71998b', false)
    ctx.fillStyle = art.wall
    ctx.fillRect(55, groundY - 7, 12, 7)
    ctx.fillStyle = art.roof
    ctx.fillRect(53, groundY - 9, 16, 3)
    ctx.fillStyle = '#f2cd8e'
    ctx.fillRect(59, groundY - 5, 3, 3)
    ctx.restore()
    return
  }

  // Crescent moon or pale winter sun
  const mx = Math.round(width * 0.8)
  const my = Math.round(Math.min(48, groundY * 0.22))
  if (dark) {
    glow(ctx, mx, my, 36, dark, '220, 240, 210', 1)
    ctx.fillStyle = '#f0f5d4'
    ctx.fillRect(mx - 5, my - 8, 10, 16)
    ctx.fillRect(mx - 8, my - 5, 16, 10)
    ctx.fillStyle = '#123140'
    ctx.fillRect(mx + 1, my - 9, 9, 13)
  } else {
    glow(ctx, mx, my, 42, false, '255, 244, 196', 2)
    ctx.fillStyle = '#fff6d1'
    ctx.fillRect(mx - 5, my - 5, 10, 10)
    ctx.fillRect(mx - 7, my - 3, 14, 6)
    ctx.fillRect(mx - 3, my - 7, 6, 14)
  }

  // Three alpine mountain planes with snow-capped ridge highlights
  for (let layer = 0; layer < 2; layer++) {
    ctx.fillStyle = dark ? (layer ? '#476b70' : '#2b4f5a') : layer ? '#b5cece' : '#96b4bc'
    ctx.beginPath()
    ctx.moveTo(0, groundY)
    const stepX = layer ? 56 : 74
    for (let x = -60; x <= width + 100; x += stepX) {
      const peak = (layer ? 34 : 58) + noise(x + layer * 53) * (layer ? 20 : 38)
      ctx.lineTo(x, groundY - 24 + layer * 8)
      ctx.lineTo(x + stepX * 0.48, groundY - peak)
    }
    ctx.lineTo(width, groundY)
    ctx.closePath()
    ctx.fill()

    // Snow caps on peaks
    ctx.fillStyle = dark ? (layer ? '#7ea3a3' : '#5e8891') : '#eef6f2'
    for (let x = -60; x <= width + 100; x += stepX) {
      const peak = (layer ? 34 : 58) + noise(x + layer * 53) * (layer ? 20 : 38)
      const px = Math.round(x + stepX * 0.48)
      const py = Math.round(groundY - peak)
      ctx.beginPath()
      ctx.moveTo(px, py)
      ctx.lineTo(px - 11, py + 11)
      ctx.lineTo(px - 3, py + 8)
      ctx.lineTo(px + 2, py + 12)
      ctx.lineTo(px + 10, py + 10)
      ctx.closePath()
      ctx.fill()
    }
  }

  // Evergreen forest treeline
  for (let i = 0; i < Math.ceil(width / 20); i++) {
    const x = i * 22 + noise(i + 9) * 12
    pine(ctx, x, groundY - 10, 16 + Math.floor(noise(i + 5) * 26), dark ? '#345e57' : '#7ba49a', i % 2 === 0)
  }

  // Rolling snowbank ridge
  ctx.fillStyle = dark ? '#a6c4c4' : '#e4eee4'
  ctx.beginPath()
  ctx.moveTo(0, groundY)
  ctx.lineTo(0, groundY - 11)
  for (let x = 0; x <= width + 16; x += 16) ctx.lineTo(x, groundY - 12 - Math.round(Math.sin(x * 0.018) * 3.5))
  ctx.lineTo(width, groundY)
  ctx.closePath()
  ctx.fill()

  if (width >= 300) {
    const L = layout(width, groundY, art)
    roomLandmarks(ctx, width, L.base, art, dark)
    if (width >= 620 && art.key !== 'home') {
      house(ctx, L.x + 110, L.base, art, dark, false, 0.85)
    }
    house(ctx, L.x, L.base, art, dark, true, L.scale)

    if (art.key === 'edge') {
      const x = Math.round(L.x + (width < 620 ? 42 : 65))
      ctx.fillStyle = '#33575d'
      ctx.fillRect(x - 1, L.base - 82, 3, 30)
      ctx.fillStyle = '#a7c5bd'
      ctx.fillRect(x - 13, L.base - 86, 27, 3)
    }

    // Street lamps framing the square
    if (width >= 480) {
      lamp(ctx, width * 0.06, groundY - 2, dark)
      lamp(ctx, width * 0.82, groundY - 2, dark)
    }

    // Cozy village bench + campfire pit + festive snowman (+ mailbox in Home)
    if (width >= 460) {
      const fireX = Math.round(width * PROP_ANCHORS.campfire)
      // Bench slightly behind/right of the campfire
      ctx.fillStyle = '#765c43'
      ctx.fillRect(fireX + 18, groundY - 17, 34, 3)
      ctx.fillRect(fireX + 18, groundY - 11, 34, 3)
      ctx.fillStyle = '#34565a'
      ctx.fillRect(fireX + 21, groundY - 14, 2, 13)
      ctx.fillRect(fireX + 46, groundY - 14, 2, 13)
      drawStaticCampfirePit(ctx, fireX, groundY - 1)
      drawStaticSnowman(ctx, Math.round(width * PROP_ANCHORS.snowman), groundY - 1)
      if (art.key === 'home') {
        drawHomeMailboxPost(ctx, Math.round(width * PROP_ANCHORS.mailbox), groundY - 1)
      }
    }

    // Snowdrifts separating architecture from walk lane
    ctx.fillStyle = dark ? '#d7e7df' : '#f4faf0'
    for (let x = 0; x < width; x += 37) {
      const y = groundY - 4 - Math.floor(noise(x) * 3)
      ctx.fillRect(x, y, 29, 3)
      ctx.fillRect(x + 7, y - 2, 15, 2)
    }
  }
  ctx.restore()
}

export function drawVillageAtmosphere(ctx: CanvasRenderingContext2D, width: number, groundY: number, t: number, dark: boolean, art: WorldArt) {
  if (width < 300 || groundY < 100) return
  const L = layout(width, groundY, art)
  ctx.save()

  // 1. Living sky: Aurora Borealis + twinkling stars + shooting star (dark/dusk) OR drifting pixel clouds (day)
  if (dark) {
    // Twinkling stars
    for (let i = 0; i < 42; i++) {
      const sx = Math.round(noise(i * 3 + 1) * width)
      const sy = Math.round(8 + noise(i * 7 + 81) * Math.min(92, groundY * 0.45))
      const twinkle = 0.25 + 0.65 * Math.abs(Math.sin(t * (1.2 + (i % 4) * 0.4) + i * 2.1))
      ctx.globalAlpha = twinkle
      ctx.fillStyle = i % 5 === 0 ? '#fde68a' : '#e0f2fe'
      ctx.fillRect(sx, sy, i % 9 === 0 ? 2 : 1, 1)
    }
    // Shimmering pixel Aurora Borealis curtains across the arctic sky
    const auroraCols = Math.min(64, Math.floor(width / 12))
    const colW = Math.ceil(width / auroraCols)
    for (let i = 0; i < auroraCols; i++) {
      const p = i / auroraCols
      const wave = Math.sin(p * 7.5 + t * 0.45) * 14 + Math.cos(p * 13 - t * 0.3) * 6
      const bandTop = Math.round(16 + wave + Math.sin(p * Math.PI) * 8)
      const bandH = Math.round(22 + Math.sin(p * 9 + t * 0.7) * 9)
      const fade = Math.sin(p * Math.PI) * (0.14 + 0.08 * Math.sin(t * 0.8 + i * 0.35))
      ctx.globalAlpha = Math.max(0, fade)
      ctx.fillStyle = i % 3 === 0 ? '#4ade80' : i % 3 === 1 ? '#2dd4bf' : '#a78bfa'
      ctx.fillRect(i * colW, bandTop, colW - 2, bandH)
      ctx.globalAlpha = Math.max(0, fade * 0.7)
      ctx.fillStyle = '#bbf7d0'
      ctx.fillRect(i * colW, bandTop + Math.floor(bandH * 0.45), colW - 2, 4)
    }
    // Occasional shooting star streaking across the upper sky
    const shootCycle = t % 11.5
    if (shootCycle < 0.75) {
      const k = shootCycle / 0.75
      const sx = Math.round(width * 0.18 + k * width * 0.32)
      const sy = Math.round(14 + k * 34)
      ctx.globalAlpha = Math.sin(k * Math.PI) * 0.9
      ctx.fillStyle = '#fef9c3'
      ctx.fillRect(sx, sy, 3, 2)
      ctx.globalAlpha = Math.sin(k * Math.PI) * 0.45
      ctx.fillRect(sx - 6, sy - 2, 6, 1)
      ctx.fillRect(sx - 12, sy - 4, 6, 1)
    }
  } else {
    // Soft drifting pixel clouds in daylight
    ctx.fillStyle = '#ffffff'
    for (let i = 0; i < 4; i++) {
      const span = width + 140
      const cx = Math.round(((i * 230 + t * (5 + i * 1.4)) % span) - 70)
      const cy = 18 + (i % 3) * 16
      ctx.globalAlpha = 0.48
      ctx.fillRect(cx, cy, 38, 6)
      ctx.fillRect(cx + 8, cy - 5, 22, 5)
      ctx.fillRect(cx + 14, cy - 8, 10, 3)
    }
  }
  ctx.globalAlpha = 1

  // 2. Festive string-light bunting slung high above the village
  const left = 10
  const end = width - 104
  const bulbCount = Math.min(28, Math.floor((end - left) / 28))
  const cableY = (p: number) => 22 + Math.sin(p * Math.PI * 2) * 6 + p * 5
  ctx.lineWidth = 1
  ctx.strokeStyle = dark ? '#6e8c81' : '#657e70'
  ctx.beginPath()
  ctx.moveTo(left, cableY(0))
  for (let i = 1; i <= 48; i++) {
    const p = i / 48
    ctx.lineTo(left + p * (end - left), cableY(p))
  }
  ctx.stroke()
  const colors = ['#f7d586', '#e07a64', '#b8d99a', '#f7d586', '#8ec7d4']
  for (let i = 0; i < bulbCount; i++) {
    const p = (i + 0.5) / bulbCount
    const x = Math.round(left + p * (end - left))
    const y = Math.round(cableY(p))
    const pulse = 0.78 + Math.sin(t * 2.1 + i * 0.9) * 0.2
    ctx.fillStyle = colors[i % colors.length]
    ctx.globalAlpha = (dark ? 0.16 : 0.08) * pulse
    ctx.fillRect(x - 3, y, 8, 8)
    ctx.globalAlpha = pulse
    ctx.fillRect(x, y + 2, 2, 3)
    ctx.fillStyle = '#fffce0'
    ctx.fillRect(x, y + 2, 1, 1)
  }
  ctx.globalAlpha = 1

  // 3. Chimney smoke puffs curling into the winter sky
  const chimneyX = L.x - 57 * L.scale
  const roofRise = art.key === 'home' ? 35 : art.key === 'edge' || art.key === 'cnct' ? 19 : 29
  for (let i = 0; i < 5; i++) {
    const age = (t * 0.18 + i / 5) % 1
    ctx.globalAlpha = Math.sin(age * Math.PI) * (dark ? 0.24 : 0.34)
    ctx.fillStyle = dark ? '#cde0d4' : '#fdfbf0'
    const x = Math.round(chimneyX + age * 26 + Math.sin(t * 1.4 + i) * 3)
    const y = Math.round(L.base - (52 + roofRise) * L.scale - age * 28)
    ctx.fillRect(x, y, 4 + Math.floor(age * 7), 3 + Math.floor(age * 4))
  }
  ctx.globalAlpha = 1

  // 4. Crackling animated campfire flames, dancing light pool & rising amber embers
  if (width >= 460) {
    const fx = Math.round(width * PROP_ANCHORS.campfire)
    const fy = groundY - 5
    const flicker = 0.85 + 0.15 * Math.sin(t * 14) + 0.08 * Math.cos(t * 23)
    glow(ctx, fx, fy - 5, 34 * flicker, dark, '255, 168, 72', dark ? 1.45 : 1.1)

    const h1 = 8 + Math.round(Math.sin(t * 12) * 2.5)
    const h2 = 6 + Math.round(Math.cos(t * 15 + 1) * 2)
    ctx.fillStyle = '#dc2626'
    ctx.fillRect(fx - 5, fy - h1 + 2, 10, h1 - 1)
    ctx.fillStyle = '#f97316'
    ctx.fillRect(fx - 4, fy - h1, 8, h1 - 1)
    ctx.fillRect(fx - 6, fy - h2, 3, h2 - 1)
    ctx.fillRect(fx + 3, fy - h2 + 1, 3, h2 - 2)
    ctx.fillStyle = '#facc15'
    ctx.fillRect(fx - 2, fy - Math.max(3, h1 - 3), 5, Math.max(3, h1 - 3))
    ctx.fillStyle = '#fef9c3'
    ctx.fillRect(fx - 1, fy - 4, 2, 3)

    // Rising glowing embers
    for (let i = 0; i < 4; i++) {
      const age = (t * 0.55 + i * 0.25) % 1
      const ex = Math.round(fx + Math.sin(t * 3 + i * 2.4) * (4 + age * 6))
      const ey = Math.round(fy - 8 - age * 28)
      ctx.globalAlpha = (1 - age) * 0.85
      ctx.fillStyle = i % 2 === 0 ? '#fde047' : '#fb923c'
      ctx.fillRect(ex, ey, 2, 2)
    }
    ctx.globalAlpha = 1

    // Fluttering scarf tail on the snowman
    const sx = Math.round(width * PROP_ANCHORS.snowman)
    const sway = Math.round(Math.sin(t * 3.2) * 1.5)
    ctx.fillStyle = '#c83e48'
    ctx.fillRect(sx + 5, groundY - 22, 4, 2)
    ctx.fillRect(sx + 8, groundY - 21 + sway, 3, 2)
  }

  // 5. Room-specific animated signatures
  if (art.key === 'edge') {
    const x = Math.round(L.x + (width < 620 ? 42 : 65))
    const y = L.base - 99
    const pulse = (t * 0.9) % 1
    ctx.globalAlpha = (1 - pulse) * 0.65
    ctx.strokeStyle = art.accent
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.arc(x, y, 5 + pulse * 18, Math.PI * 1.05, Math.PI * 1.95)
    ctx.stroke()
    ctx.globalAlpha = 0.85
    ctx.fillStyle = Math.floor(t * 2.5) % 2 === 0 ? '#4ade80' : '#14532d'
    ctx.fillRect(x - 1, y - 1, 3, 3)
  } else if (art.key === 'vsbl') {
    const x = Math.round(L.x - (width < 620 ? 91 : 110))
    const scanY = L.base - 36 + Math.round(((Math.sin(t * 2.6) + 1) / 2) * 32)
    ctx.globalAlpha = 0.45
    ctx.fillStyle = '#38bdf8'
    ctx.fillRect(x - 11, scanY, 23, 2)
  } else if (art.key === 'cnct') {
    const p = (t * 0.45) % 1
    const px = Math.round(L.x + (-46 + p * 92) * L.scale)
    const py = Math.round(L.base - (52 + 19 + 10) * L.scale + Math.sin(p * Math.PI) * 18 * L.scale)
    ctx.fillStyle = '#7dd3fc'
    ctx.fillRect(px - 2, py - 1, 4, 3)
  } else if (art.key === 'support' && width >= 620) {
    const sx = Math.round(width * 0.2)
    for (let i = 0; i < 3; i++) {
      const age = (t * 0.35 + i / 3) % 1
      ctx.globalAlpha = Math.sin(age * Math.PI) * 0.45
      ctx.fillStyle = '#fffbeb'
      ctx.fillRect(sx - 18 + i * 17 + Math.round(Math.sin(t * 2 + i) * 2), Math.round(L.base - 32 - age * 14), 2, 2)
    }
  } else if (art.key === 'qa' && width >= 620) {
    const rx = Math.round(width * 0.74)
    for (let i = 0; i < 3; i++) {
      const age = (t * 0.7 + i * 0.33) % 1
      ctx.globalAlpha = (1 - age) * 0.7
      ctx.fillStyle = '#6ee7b7'
      ctx.fillRect(rx - 16 + i * 11, Math.round(L.base - 49 - age * 10), 2, 2)
    }
  }
  ctx.restore()
}
