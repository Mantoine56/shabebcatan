import type { Player } from '../data/roster'
import { GLYPH_ICONS } from './glyphs'

/** Corner points of a pointy-top hexagon centred on (cx, cy). */
export function hexPoints(cx: number, cy: number, r: number, flat = false): string {
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i + (flat ? 0 : Math.PI / 6)
    return `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`
  }).join(' ')
}

interface CrestProps {
  player: Player
  size?: number
  /** Dimmed, for players who are not selected or not active. */
  muted?: boolean
  className?: string
}

/** A player's badge: an enamelled hexagon in their colour with their emblem. */
export function Crest({ player, size = 40, muted, className }: CrestProps) {
  const Icon = GLYPH_ICONS[player.glyph]
  const id = `crest-${player.key.replace(/\W/g, '')}`
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} style={{ opacity: muted ? 0.45 : 1, flexShrink: 0 }} role="img" aria-label={player.name}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={player.colour} stopOpacity="0.95" />
          <stop offset="1" stopColor={player.colour} stopOpacity="0.62" />
        </linearGradient>
      </defs>
      <polygon points={hexPoints(32, 32, 30)} fill="#0d1b22" />
      <polygon points={hexPoints(32, 32, 30)} fill={`url(#${id})`} stroke={player.colour} strokeWidth="2" strokeLinejoin="round" />
      <polygon points={hexPoints(32, 32, 23.5)} fill="#0d1b22" fillOpacity="0.78" stroke="#f4ede0" strokeOpacity="0.35" strokeWidth="1" strokeLinejoin="round" />
      <Icon x={19} y={19} width={26} height={26} color="#f4ede0" strokeWidth={1.75} />
    </svg>
  )
}
