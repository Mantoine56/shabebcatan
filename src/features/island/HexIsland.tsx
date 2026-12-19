import { Crown, Flame } from 'lucide-react'
import { motion } from 'motion/react'
import { useLeague } from '../../app/league'
import { href } from '../../app/router'
import { isProvisional, spr } from '../../engine/league'
import type { PlayerKey } from '../../engine/types'
import { GLYPH_ICONS } from '../../ui/glyphs'

const SPACING = 63
const RADIUS = 54
const WIDTH = 380
const ROW = SPACING * 1.5 + 5
const COL = SPACING * Math.sqrt(3)

/** Seats in rank order: the centre, the ring around it, then a row below and a row above. Axial (q, r). */
const SEATS: [number, number][] = [
  [0, 0],
  [-1, 0], [1, 0], [0, -1], [1, -1], [-1, 1], [0, 1],
  [-1, 2], [-2, 2], [0, 2],
  [1, -2], [0, -2], [2, -2],
]
export const ISLAND_SEATS = SEATS.length

const corner = (cx: number, cy: number, degrees: number, r = RADIUS): [number, number] => {
  const a = (degrees * Math.PI) / 180
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)]
}
const poly = (points: [number, number][]) => points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
const hex = (cx: number, cy: number, r = RADIUS) => poly([30, 90, 150, 210, 270, 330].map((d) => corner(cx, cy, d, r)))

interface Props {
  /** Players to seat, best first. */
  players: PlayerKey[]
  crown: PlayerKey | null
  robber: PlayerKey | null
  hot: PlayerKey | null
}

/**
 * The league as an island: one hex per player, the leader in the middle, each tile raised by
 * rating. The robber stands on whoever has gone longest without a win.
 */
export function HexIsland({ players, crown, robber, hot }: Props) {
  const { league, player } = useLeague()
  const seated = players.slice(0, SEATS.length)
  const ratings = seated.map((p) => spr(league, p))
  const settled = ratings.filter((_, i) => !isProvisional(league, seated[i]))
  const low = Math.min(...settled, ...(settled.length ? [] : ratings))
  const span = Math.max(...settled, low) - low || 1
  const rows = seated.map((_, i) => SEATS[i][1])
  const top = Math.min(...rows)
  const bottom = Math.max(...rows)
  const originY = 78 - top * ROW
  const height = originY + bottom * ROW + RADIUS + 18

  const tiles = seated
    .map((key, i) => {
      const [q, r] = SEATS[i]
      return { key, rank: i + 1, x: WIDTH / 2 + COL * (q + r / 2), y: originY + ROW * r, lift: isProvisional(league, key) ? 4 : 5 + 17 * ((ratings[i] - low) / span), rating: ratings[i] }
    })
    .sort((a, b) => a.y - b.y || a.x - b.x)

  return (
    <svg viewBox={`0 0 ${WIDTH} ${height}`} className="mx-auto block w-full max-w-[30rem]" role="img" aria-label="The island: every active player as a hex tile, raised by rating">
      <defs>
        <radialGradient id="shallows" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#2b6e8c" stopOpacity="0.5" />
          <stop offset="0.7" stopColor="#2b6e8c" stopOpacity="0.12" />
          <stop offset="1" stopColor="#2b6e8c" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="tile-top" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2c4b58" />
          <stop offset="1" stopColor="#16303b" />
        </linearGradient>
        <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="7" />
        </filter>
      </defs>

      <ellipse cx={WIDTH / 2} cy={(originY + originY + (top + bottom) * ROW) / 2 + 10} rx={WIDTH * 0.52} ry={((bottom - top) * ROW) / 2 + RADIUS + 46} fill="url(#shallows)" />
      {tiles.map((t, order) => {
        const p = player(t.key)
        const Icon = GLYPH_ICONS[p.glyph]
        const cy = t.y - t.lift
        const leader = t.key === crown
        const left = poly([corner(t.x, cy, 150), corner(t.x, cy, 90), corner(t.x, t.y, 90), corner(t.x, t.y, 150)])
        const right = poly([corner(t.x, cy, 90), corner(t.x, cy, 30), corner(t.x, t.y, 30), corner(t.x, t.y, 90)])
        return (
          <motion.g
            key={t.key}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30, mass: 0.9, delay: 0.05 + (t.rank - 1) * 0.045 }}
          >
            <a href={href('player', t.key)} aria-label={`${p.name}, rank ${t.rank}, rating ${t.rating}`}>
              {leader && <polygon points={hex(t.x, cy, RADIUS + 6)} fill="#e0b354" opacity="0.55" filter="url(#glow)" />}
              <polygon points={hex(t.x, t.y + 5)} fill="#000" opacity="0.35" />
              <polygon points={left} fill={p.colour} />
              <polygon points={left} fill="#081219" opacity="0.42" />
              <polygon points={right} fill={p.colour} />
              <polygon points={right} fill="#081219" opacity="0.64" />
              <polygon points={hex(t.x, cy)} fill="url(#tile-top)" stroke={leader ? '#e0b354' : p.colour} strokeWidth={leader ? 3 : 2.5} strokeLinejoin="round" />
              <polygon points={hex(t.x, cy, RADIUS - 7)} fill={p.colour} fillOpacity="0.16" stroke="#f4ede0" strokeOpacity="0.12" strokeLinejoin="round" />
              <Icon x={t.x - 12} y={cy - 33} width={24} height={24} color={p.colour} strokeWidth={2} />
              <text x={t.x} y={cy + 9} textAnchor="middle" className="fill-ink font-sans" fontSize="13" fontWeight="700">
                {p.name.length > 9 ? `${p.name.slice(0, 8)}…` : p.name}
              </text>
              <text x={t.x} y={cy + 27} textAnchor="middle" className="num" fontSize="13" fontWeight="600" fill={leader ? '#e0b354' : '#9ab0b8'}>
                {t.rating}
                {isProvisional(league, t.key) ? '?' : ''}
              </text>
              <text x={t.x - RADIUS + 15} y={cy - 16} className="num" fontSize="9.5" fontWeight="600" fill="#64808b">
                {t.rank}
              </text>
            </a>

            {leader && (
              <g className="drop-in" style={{ animationDelay: '0.7s' }}>
                <Crown x={t.x - 13} y={cy - RADIUS - 15} width={26} height={26} color="#e0b354" fill="#e0b354" fillOpacity={0.35} strokeWidth={2} />
              </g>
            )}
            {t.key === hot && t.key !== crown && <Flame x={t.x - 10} y={cy - RADIUS - 9} width={20} height={20} color="#f08a5d" fill="#f08a5d" fillOpacity={0.45} strokeWidth={2} />}
            {t.key === robber && <Robber x={t.x + RADIUS - 22} y={cy - 8} delay={0.9 + order * 0.02} />}
          </motion.g>
        )
      })}
    </svg>
  )
}

/** The robber: a plain dark pawn that parks on the longest drought. */
function Robber({ x, y, delay }: { x: number; y: number; delay: number }) {
  return (
    <g className="drop-in" style={{ animationDelay: `${delay}s` }}>
      <title>The robber: longest active drought</title>
      <ellipse cx={x} cy={y + 21} rx="11" ry="3.5" fill="#000" opacity="0.45" />
      <path d={`M${x - 9} ${y + 20}c0-9 3-13 4-20a6.5 6.5 0 1 1 10 0c1 7 4 11 4 20z`} fill="#1a1d22" stroke="#566069" strokeWidth="1.2" />
      <circle cx={x} cy={y - 5} r="6.5" fill="#22262c" stroke="#566069" strokeWidth="1.2" />
      <circle cx={x - 2} cy={y - 7} r="1.6" fill="#f4ede0" opacity="0.3" />
    </g>
  )
}
