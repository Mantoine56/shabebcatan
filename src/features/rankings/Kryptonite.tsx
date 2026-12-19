import { useMemo } from 'react'
import { useLeague } from '../../app/league'
import { href } from '../../app/router'
import { rivalry, RIVALRY_MIN_SHARED } from '../../engine/rivalries'
import type { Game, PlayerKey } from '../../engine/types'
import { Crest } from '../../ui/Crest'

/** Games apart needed before "with versus without" is a fair comparison. */
const MIN_APART = 10
/** A swing this large (in percentage points) gets the strongest colour. */
const FULL_COLOUR_AT = 18

function cellColour(points: number): string {
  if (points === 0) return 'rgb(154 176 184 / 0.14)'
  const strength = 0.14 + 0.62 * Math.min(1, Math.abs(points) / FULL_COLOUR_AT)
  return points < 0 ? `rgb(209 96 61 / ${strength.toFixed(2)})` : `rgb(63 165 111 / ${strength.toFixed(2)})`
}

const signed = (points: number) => (points > 0 ? `+${points}` : points < 0 ? `−${Math.abs(points)}` : '0')

/** Who ruins whose night: each row player's win rate with the column player present, versus absent. */
export function Kryptonite({ games, players: regulars }: { games: Game[]; players: PlayerKey[] }) {
  const { player, name } = useLeague()

  const { players, grid } = useMemo(() => {
    const compare = (row: PlayerKey, col: PlayerKey) => {
      if (row === col) return null
      const r = rivalry(games, row, col)
      if (r.shared < RIVALRY_MIN_SHARED || r.apart < MIN_APART || r.aRateWithout === null) return undefined
      return { points: Math.round((r.aRateWith - r.aRateWithout) * 100), shared: r.shared, withRate: r.aRateWith, withoutRate: r.aRateWithout }
    }
    // Leave out anyone with nothing to show in either direction, so the grid has no dead rows.
    const players = regulars.filter((p) => regulars.some((o) => compare(p, o) || compare(o, p)))
    return { players, grid: players.map((row) => players.map((col) => compare(row, col))) }
  }, [games, regulars])

  if (players.length < 2) {
    return (
      <p className="text-sm leading-relaxed text-mute">
        Nothing to compare in this period: it needs two players with at least {RIVALRY_MIN_SHARED} games together and {MIN_APART} apart, and here the regulars nearly always
        sat down together. Try All-time.
      </p>
    )
  }

  return (
    <div>
      <div className="scroll-x -mx-1 px-1">
        <div
          className="grid min-w-[19rem] items-center gap-[3px]"
          style={{ gridTemplateColumns: `minmax(3.4rem, auto) repeat(${players.length}, minmax(1.6rem, 1fr))` }}
          role="table"
          aria-label="Win rate change by table-mate, in percentage points"
        >
          <div role="row" className="contents">
            <div role="columnheader" className="self-end pb-1.5 pr-1 text-right text-[0.6rem] leading-tight text-faint">
              with →
            </div>
            {players.map((col) => (
              <a key={col} role="columnheader" href={href('player', col)} className="flex flex-col items-center gap-1 pb-1 text-[0.68rem] font-semibold text-ink hover:text-gold">
                {/* Names run up the column so nine of them fit across a phone. */}
                <span className="max-h-[4.5rem] rotate-180 truncate [writing-mode:vertical-rl]">{name(col)}</span>
                <Crest player={player(col)} size={20} />
              </a>
            ))}
          </div>

          {players.map((row, i) => (
            <div key={row} role="row" className="contents">
              <a role="rowheader" href={href('player', row)} className="flex min-w-0 items-center gap-1.5 pr-1.5 text-[0.7rem] font-semibold text-ink hover:text-gold sm:text-xs">
                <Crest player={player(row)} size={22} className="hidden sm:block" />
                <span className="max-w-[5rem] truncate">{name(row)}</span>
              </a>
              {grid[i].map((cell, j) => {
                const col = players[j]
                if (cell === null) return <div key={col} role="cell" className="aspect-square rounded-md bg-abyss/50" aria-hidden />
                if (cell === undefined) {
                  return (
                    <div key={col} role="cell" className="grid aspect-square place-items-center rounded-md border border-line-soft text-faint" title={`${name(row)} and ${name(col)}: too few games to say`}>
                      ·
                    </div>
                  )
                }
                return (
                  <a
                    key={col}
                    role="cell"
                    href={href('rivalry', row, col)}
                    className="num grid aspect-square place-items-center rounded-md text-[0.68rem] font-semibold text-ink transition-transform hover:scale-110 hover:ring-2 hover:ring-gold sm:text-xs"
                    style={{ background: cellColour(cell.points) }}
                    title={`${name(row)} wins ${Math.round(cell.withRate * 100)}% with ${name(col)} at the table and ${Math.round(cell.withoutRate * 100)}% without (${cell.shared} games together)`}
                    aria-label={`${name(row)} with ${name(col)}: ${signed(cell.points)} points`}
                  >
                    {signed(cell.points)}
                  </a>
                )
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-mute">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm" style={{ background: cellColour(-FULL_COLOUR_AT) }} aria-hidden /> wins less often
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm" style={{ background: cellColour(0) }} aria-hidden /> no difference
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm" style={{ background: cellColour(FULL_COLOUR_AT) }} aria-hidden /> wins more often
        </span>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-faint">
        Read across: how many percentage points the row player&rsquo;s win rate moves when the column player is at the table, compared with when they are not. A dot means
        fewer than {RIVALRY_MIN_SHARED} games together or {MIN_APART} apart. Tap a number for the full rivalry.
      </p>
    </div>
  )
}
