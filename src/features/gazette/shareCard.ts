import type { Player } from '../../data/roster'
import type { FrontPage } from '../../engine/headlines'

export interface ShareLine {
  place: string
  player: Player
  delta: number
}

export interface ShareCard {
  page: FrontPage
  edition: string
  date: string
  lines: ShareLine[]
}

const W = 1080
const H = 1350
const M = 76
const INK = '#182a32'
const RED = '#c7432e'
const DISPLAY = '"Fraunces Variable", Georgia, serif'
const MONO = '"JetBrains Mono Variable", ui-monospace, monospace'

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line)
      line = word
    } else {
      line = next
    }
  }
  if (line) lines.push(line)
  return lines
}

function spaced(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, spacing: number, align: 'left' | 'right' | 'center' = 'left') {
  const upper = text.toUpperCase()
  const width = [...upper].reduce((sum, ch) => sum + ctx.measureText(ch).width + spacing, -spacing)
  let cursor = align === 'left' ? x : align === 'right' ? x - width : x - width / 2
  ctx.textAlign = 'left'
  for (const ch of upper) {
    ctx.fillText(ch, cursor, y)
    cursor += ctx.measureText(ch).width + spacing
  }
}

function hexPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath()
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i + Math.PI / 6
    ctx[i ? 'lineTo' : 'moveTo'](cx + r * Math.cos(a), cy + r * Math.sin(a))
  }
  ctx.closePath()
}

/** Draws the front page as a 1080×1350 image for the group chat. */
export async function renderShareCard(card: ShareCard): Promise<Blob> {
  await Promise.all([
    document.fonts.load(`900 96px ${DISPLAY}`),
    document.fonts.load(`italic 400 40px ${DISPLAY}`),
    document.fonts.load(`700 24px ${MONO}`),
  ])
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!

  const paper = ctx.createLinearGradient(0, 0, W, H)
  paper.addColorStop(0, '#f9f1de')
  paper.addColorStop(0.5, '#f5ebd5')
  paper.addColorStop(1, '#e8dbbe')
  ctx.fillStyle = paper
  ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = INK
  ctx.lineWidth = 3
  ctx.strokeRect(34, 34, W - 68, H - 68)
  ctx.lineWidth = 1
  ctx.strokeRect(44, 44, W - 88, H - 88)

  ctx.fillStyle = INK
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'center'
  ctx.font = `900 92px ${DISPLAY}`
  ctx.fillText('The Shabeb Gazette', W / 2, 168)

  ctx.fillRect(M, 198, W - 2 * M, 2)
  ctx.fillRect(M, 250, W - 2 * M, 2)
  ctx.font = `600 21px ${MONO}`
  spaced(ctx, card.edition, M + 4, 233, 4)
  spaced(ctx, card.date, W / 2, 233, 4, 'center')
  spaced(ctx, 'Price: one sheep', W - M - 4, 233, 4, 'right')

  // Fit everything between the masthead and the footer: shrink the headline first, then drop briefs.
  const TOP = 318
  const BOTTOM = H - 112
  const ROW = 70
  const deckFont = `italic 400 38px ${DISPLAY}`
  const briefFont = `400 31px ${DISPLAY}`
  ctx.font = deckFont
  const deck = wrap(ctx, card.page.deck, W - 2 * M).slice(0, 3)
  ctx.font = briefFont
  const briefs = card.page.briefs.slice(0, 3).map((brief) => wrap(ctx, brief, W - 2 * M - 46).slice(0, 2))
  const briefsHeight = (count: number) => (count ? 50 + briefs.slice(0, count).reduce((sum, lines) => sum + lines.length * 40 + 8, 0) : 0)
  const fixed = deck.length * 50 + 6 + 76 + card.lines.length * ROW

  let size = 100
  let headline: string[] = []
  let briefCount = briefs.length
  fit: for (size = 100; size >= 52; size -= 6) {
    ctx.font = `900 ${size}px ${DISPLAY}`
    headline = wrap(ctx, card.page.headline, W - 2 * M)
    for (briefCount = briefs.length; briefCount >= Math.min(1, briefs.length); briefCount--) {
      if (TOP + size * 0.98 + (headline.length - 1) * size * 1.03 + 24 + fixed + briefsHeight(briefCount) <= BOTTOM) break fit
    }
  }
  briefCount = Math.max(0, briefCount)

  let y = TOP
  ctx.fillStyle = RED
  ctx.font = `700 24px ${MONO}`
  spaced(ctx, card.page.kicker, M, y, 6)

  ctx.fillStyle = INK
  ctx.font = `900 ${size}px ${DISPLAY}`
  ctx.textAlign = 'left'
  y += size * 0.98
  for (const line of headline) {
    ctx.fillText(line, M, y)
    y += size * 1.03
  }

  ctx.font = deckFont
  y += 6 - size * 0.25
  y += 24
  for (const line of deck) {
    ctx.fillText(line, M, y)
    y += 50
  }

  y += 4
  ctx.fillRect(M, y, W - 2 * M, 5)
  ctx.fillRect(M, y + 9, W - 2 * M, 1.5)
  y += 66

  for (const line of card.lines) {
    const cy = y - 13
    hexPath(ctx, M + 27, cy, 27)
    ctx.fillStyle = line.player.colour
    ctx.fill()
    ctx.strokeStyle = INK
    ctx.lineWidth = 3
    ctx.stroke()
    ctx.fillStyle = INK
    ctx.textAlign = 'center'
    ctx.font = `800 19px ${MONO}`
    ctx.fillText(line.player.name.slice(0, 2).toUpperCase(), M + 27, cy + 7)

    ctx.textAlign = 'left'
    ctx.font = `600 21px ${MONO}`
    ctx.fillText(line.place, M + 78, y)
    ctx.font = line.place === '1ST' ? `900 44px ${DISPLAY}` : `600 38px ${DISPLAY}`
    ctx.fillText(line.player.name, M + 150, y + 2)
    ctx.textAlign = 'right'
    ctx.font = `700 28px ${MONO}`
    const delta = Math.round(line.delta)
    ctx.fillText(`${delta > 0 ? '▲' : delta < 0 ? '▼' : ''}${Math.abs(delta)}`, W - M, y)
    y += ROW
  }

  if (briefCount > 0) {
    y -= 26
    ctx.fillRect(M, y, W - 2 * M, 3)
    y += 48
    ctx.textAlign = 'left'
    ctx.font = briefFont
    for (const lines of briefs.slice(0, briefCount)) {
      ctx.fillStyle = RED
      ctx.fillText('❧', M, y)
      ctx.fillStyle = INK
      for (const line of lines) {
        ctx.fillText(line, M + 46, y)
        y += 40
      }
      y += 8
    }
  }

  ctx.textAlign = 'center'
  ctx.font = `600 19px ${MONO}`
  spaced(ctx, 'shabebcatan.web.app', W / 2, H - 72, 5, 'center')

  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not draw the image'))), 'image/png'))
}
