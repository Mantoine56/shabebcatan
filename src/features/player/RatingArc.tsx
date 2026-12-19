import { useId, useState } from 'react'
import type { RatingPoint } from '../../engine/rating'

const W = 340
const H = 104
const PAD = { top: 10, right: 8, bottom: 16, left: 8 }

/** A player's rating after every game they have played, with the starting line of 1500 for reference. */
export function RatingArc({ history, colour, name }: { history: RatingPoint[]; colour: string; name: string }) {
  const id = useId()
  const [at, setAt] = useState<number | null>(null)
  if (history.length < 2) return null

  const values = history.map((h) => h.spr)
  const min = Math.min(...values, 1500)
  const max = Math.max(...values, 1500)
  const span = max - min || 1
  const x = (i: number) => PAD.left + (i / (history.length - 1)) * (W - PAD.left - PAD.right)
  const y = (v: number) => PAD.top + (1 - (v - min) / span) * (H - PAD.top - PAD.bottom)
  const line = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')
  const area = `${line}L${x(history.length - 1).toFixed(1)} ${H - PAD.bottom}L${x(0).toFixed(1)} ${H - PAD.bottom}Z`
  const shown = at ?? history.length - 1

  const move = (clientX: number, target: SVGSVGElement) => {
    const box = target.getBoundingClientRect()
    const ratio = ((clientX - box.left) / box.width) * W
    const i = Math.round(((ratio - PAD.left) / (W - PAD.left - PAD.right)) * (history.length - 1))
    setAt(Math.max(0, Math.min(history.length - 1, i)))
  }

  return (
    <div>
      <div className="flex items-baseline justify-between text-xs text-mute">
        <span>Rating after each of {history.length} games</span>
        <span className="num text-ink">
          {at === null ? 'now' : `their game ${shown + 1}`} · {Math.round(values[shown])}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mt-1 block w-full touch-pan-y"
        role="img"
        aria-label={`${name}'s rating over ${history.length} games, from ${Math.round(values[0])} to ${Math.round(values[values.length - 1])}`}
        onPointerMove={(e) => move(e.clientX, e.currentTarget)}
        onPointerDown={(e) => move(e.clientX, e.currentTarget)}
        onPointerLeave={() => setAt(null)}
      >
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={colour} stopOpacity="0.38" />
            <stop offset="1" stopColor={colour} stopOpacity="0" />
          </linearGradient>
        </defs>
        <line x1={PAD.left} x2={W - PAD.right} y1={y(1500)} y2={y(1500)} stroke="#9ab0b8" strokeOpacity="0.35" strokeDasharray="3 5" />
        <path d={area} fill={`url(#${id})`} />
        <path d={line} fill="none" stroke={colour} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {at !== null && <line x1={x(shown)} x2={x(shown)} y1={PAD.top} y2={H - PAD.bottom} stroke="#f4ede0" strokeOpacity="0.45" />}
        <circle cx={x(shown)} cy={y(values[shown])} r="4" fill={colour} stroke="#14262f" strokeWidth="2" />
        <text x={PAD.left} y={H - 3} fontSize="9" className="num" fill="#64808b">
          first game
        </text>
        <line x1={W / 2 - 44} x2={W / 2 - 26} y1={H - 6} y2={H - 6} stroke="#9ab0b8" strokeOpacity="0.6" strokeDasharray="3 4" />
        <text x={W / 2 - 22} y={H - 3} fontSize="9" className="num" fill="#64808b">
          1500, where everyone starts
        </text>
        <text x={W - PAD.right} y={H - 3} textAnchor="end" fontSize="9" className="num" fill="#64808b">
          latest
        </text>
      </svg>
    </div>
  )
}
