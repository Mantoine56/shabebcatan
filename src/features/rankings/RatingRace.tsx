import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLeague } from '../../app/league'
import { isProvisional } from '../../engine/league'
import { PROVISIONAL_GAMES } from '../../engine/rating'
import type { PlayerKey } from '../../engine/types'
import { gameLabel } from '../../ui/bits'

const MAX_HIGHLIGHTED = 4
const MARGIN = { top: 26, right: 96, bottom: 30, left: 40 }
const LABEL_GAP = 16

interface Series {
  key: PlayerKey
  points: { seq: number; spr: number }[]
}

/** Rating over game number. Up to four players in colour; everyone else as quiet grey context. */
export function RatingRace() {
  const { league, player, name } = useLeague()
  const frame = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [hover, setHover] = useState<number | null>(null)

  useLayoutEffect(() => {
    const el = frame.current
    if (!el) return
    // A hidden or mid-transition frame reports zero; keep the last real width rather than blanking the chart.
    const measure = () => el.clientWidth > 0 && setWidth(el.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // The first nine games swing wildly while a rating settles, so each line starts at game ten.
  const series = useMemo<Series[]>(
    () =>
      league.ranking
        .filter((p) => !isProvisional(league, p))
        .map((key) => ({ key, points: league.book.history[key].slice(PROVISIONAL_GAMES - 1) }))
        .filter((s) => s.points.length > 1),
    [league],
  )
  const [picked, setPicked] = useState<PlayerKey[]>(() => series.slice(0, MAX_HIGHLIGHTED).map((s) => s.key))
  const highlighted = series.filter((s) => picked.includes(s.key))
  const background = series.filter((s) => !picked.includes(s.key))

  const toggle = (key: PlayerKey) =>
    setPicked((now) => (now.includes(key) ? now.filter((k) => k !== key) : [...now, key].slice(-MAX_HIGHLIGHTED)))

  const total = league.games.length
  const appStart = league.games.find((g) => g.era === 'app')?.seq ?? null
  const height = width < 520 ? 280 : 340
  const plotW = Math.max(10, width - MARGIN.left - MARGIN.right)
  const plotH = height - MARGIN.top - MARGIN.bottom

  const all = series.flatMap((s) => s.points.map((p) => p.spr))
  const lo = Math.floor(Math.min(...all, 1500) / 100) * 100
  const hi = Math.ceil(Math.max(...all, 1500) / 100) * 100
  const x = (seq: number) => MARGIN.left + ((seq - 1) / Math.max(1, total - 1)) * plotW
  const y = (spr: number) => MARGIN.top + (1 - (spr - lo) / (hi - lo || 1)) * plotH
  const path = (points: Series['points']) => points.map((p, i) => `${i ? 'L' : 'M'}${x(p.seq).toFixed(1)} ${y(p.spr).toFixed(1)}`).join('')
  const yTicks = Array.from({ length: (hi - lo) / 100 + 1 }, (_, i) => lo + i * 100)
  const xTicks = Array.from({ length: Math.floor(total / 100) }, (_, i) => (i + 1) * 100)

  // End labels sit in the right gutter, pushed apart so they never overlap.
  const labels = highlighted
    .map((s) => ({ key: s.key, last: s.points[s.points.length - 1], y: y(s.points[s.points.length - 1].spr) }))
    .sort((a, b) => a.y - b.y)
  for (let i = 1; i < labels.length; i++) labels[i].y = Math.max(labels[i].y, labels[i - 1].y + LABEL_GAP)
  for (let i = labels.length - 1; i >= 0; i--) {
    const ceiling = i === labels.length - 1 ? MARGIN.top + plotH : labels[i + 1].y - LABEL_GAP
    labels[i].y = Math.min(labels[i].y, ceiling)
  }

  const ratingAt = (s: Series, seq: number): number | null => {
    let value: number | null = null
    for (const p of s.points) {
      if (p.seq > seq) break
      value = p.spr
    }
    return value
  }

  const onMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const ratio = (event.clientX - box.left - MARGIN.left) / plotW
    setHover(Math.min(total, Math.max(1, Math.round(1 + ratio * (total - 1)))))
  }

  const hoverGame = hover ? league.games[hover - 1] : null
  const tipLeft = hover ? x(hover) : 0
  const tipOnRight = tipLeft < MARGIN.left + plotW / 2

  return (
    <div>
      <div className="scroll-x -mx-4 mb-3 flex gap-2 px-4" role="group" aria-label={`Players to highlight, up to ${MAX_HIGHLIGHTED}`}>
        {series.map((s) => (
          <button key={s.key} className="chip" aria-pressed={picked.includes(s.key)} onClick={() => toggle(s.key)}>
            <span className="h-2.5 w-2.5 rounded-full ring-2 ring-abyss/60" style={{ background: player(s.key).colour }} aria-hidden />
            {name(s.key)}
          </button>
        ))}
      </div>

      <div ref={frame} className="relative">
        {width > 0 && (
          <svg
            width={width}
            height={height}
            role="img"
            aria-label={`Rating by game number for ${highlighted.map((s) => name(s.key)).join(', ') || 'no highlighted players'}. The table above lists every current rating.`}
            className="block touch-pan-y select-none"
            onPointerMove={onMove}
            onPointerDown={onMove}
            onPointerLeave={() => setHover(null)}
          >
            {yTicks.map((tick) => (
              <g key={tick}>
                <line x1={MARGIN.left} x2={MARGIN.left + plotW} y1={y(tick)} y2={y(tick)} stroke="#9ab0b8" strokeOpacity={tick === 1500 ? 0.28 : 0.1} />
                <text x={MARGIN.left - 8} y={y(tick) + 4} textAnchor="end" className="num" fontSize="11" fill="#64808b">
                  {tick}
                </text>
              </g>
            ))}
            {xTicks.map((tick) => (
              <text key={tick} x={x(tick)} y={height - 10} textAnchor="middle" className="num" fontSize="11" fill="#64808b">
                {tick}
              </text>
            ))}
            <text x={MARGIN.left + plotW + 12} y={height - 10} className="font-sans" fontSize="11" fill="#64808b">
              game no.
            </text>

            {appStart && (
              <g>
                <line x1={x(appStart)} x2={x(appStart)} y1={MARGIN.top - 6} y2={MARGIN.top + plotH} stroke="#e0b354" strokeOpacity="0.5" strokeDasharray="3 4" />
                <text x={x(appStart) + 6} y={MARGIN.top - 12} className="font-sans" fontSize="11" fontWeight="600" fill="#9ab0b8">
                  App era begins
                </text>
              </g>
            )}

            {background.map((s) => (
              <path key={s.key} d={path(s.points)} fill="none" stroke="#9ab0b8" strokeOpacity="0.22" strokeWidth="1" strokeLinejoin="round" />
            ))}

            {highlighted.map((s) => {
              const last = s.points[s.points.length - 1]
              const colour = player(s.key).colour
              return (
                <g key={s.key}>
                  <path d={path(s.points)} fill="none" stroke={colour} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
                  {last.seq < total && (
                    <line x1={x(last.seq)} x2={x(total)} y1={y(last.spr)} y2={y(last.spr)} stroke={colour} strokeWidth="1.5" strokeDasharray="2 5" strokeOpacity="0.7" />
                  )}
                  <circle cx={x(total)} cy={y(last.spr)} r="4" fill={colour} stroke="#14262f" strokeWidth="2" />
                </g>
              )
            })}

            {labels.map((label) => {
              const endY = y(label.last.spr)
              const labelX = MARGIN.left + plotW + 12
              return (
                <g key={label.key}>
                  {Math.abs(endY - label.y) > 2 && <line x1={x(total) + 5} y1={endY} x2={labelX - 2} y2={label.y} stroke="#9ab0b8" strokeOpacity="0.35" />}
                  <text x={labelX} y={label.y + 4} className="font-sans" fontSize="12" fontWeight="600" fill="#f4ede0">
                    {name(label.key).length > 8 ? `${name(label.key).slice(0, 7)}…` : name(label.key)}
                    <tspan className="num" fontWeight="500" fill="#9ab0b8" dx="5" fontSize="11">
                      {Math.round(label.last.spr)}
                    </tspan>
                  </text>
                </g>
              )
            })}

            {hover && (
              <g pointerEvents="none">
                <line x1={x(hover)} x2={x(hover)} y1={MARGIN.top} y2={MARGIN.top + plotH} stroke="#f4ede0" strokeOpacity="0.4" />
                {highlighted.map((s) => {
                  const value = ratingAt(s, hover)
                  return value === null ? null : <circle key={s.key} cx={x(hover)} cy={y(value)} r="4.5" fill={player(s.key).colour} stroke="#14262f" strokeWidth="2" />
                })}
              </g>
            )}
          </svg>
        )}

        {hover && hoverGame && (
          <div
            className="pointer-events-none absolute top-1 z-10 min-w-36 rounded-xl border border-line bg-tile/95 px-3 py-2 text-xs shadow-xl backdrop-blur"
            style={tipOnRight ? { left: tipLeft + 12 } : { right: width - tipLeft + 12 }}
          >
            <div className="mb-1 font-semibold text-ink">
              Game {hover} <span className="font-normal text-mute">· {gameLabel(hoverGame)}</span>
            </div>
            {highlighted.length === 0 && <div className="text-mute">Pick a player above.</div>}
            {highlighted
              .map((s) => ({ s, value: ratingAt(s, hover) }))
              .sort((a, b) => (b.value ?? 0) - (a.value ?? 0))
              .map(({ s, value }) => (
                <div key={s.key} className="flex items-center justify-between gap-4 py-0.5">
                  <span className="flex items-center gap-1.5 text-ink">
                    <span className="h-2 w-2 rounded-full" style={{ background: player(s.key).colour }} aria-hidden />
                    {name(s.key)}
                  </span>
                  <span className="num text-ink">{value === null ? '—' : Math.round(value)}</span>
                </div>
              ))}
          </div>
        )}
      </div>

      <p className="mt-2 text-xs leading-relaxed text-faint">
        Up to {MAX_HIGHLIGHTED} players in colour; the rest are the grey lines behind. Each line starts at a player&rsquo;s tenth game, once the rating has settled. A dotted
        tail means they have not played since.
      </p>
    </div>
  )
}
