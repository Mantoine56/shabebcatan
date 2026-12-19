import { useLeague } from '../../app/league'
import { href } from '../../app/router'
import { fmt, type PlayerLine } from '../../engine/stats'
import { Crest } from '../../ui/Crest'

const SIZES = [3, 4, 5, 6]
/** Games at a table size before the win rate is worth showing. */
const MIN_GAMES = 5
/** Right-hand end of every bar, as a win rate. */
const BAR_MAX = 0.6

/** Win rate at each table size against the fair share (one in n). */
export function SizeSplits({ lines }: { lines: PlayerLine[] }) {
  const { player, name } = useLeague()
  if (lines.length === 0) return <p className="text-sm text-mute">Not enough regulars in this period.</p>

  return (
    <div>
      {/* One row per player at every width. On a phone the name sits under the crest so the four columns keep their room. */}
      <div className="grid grid-cols-[auto_repeat(4,minmax(0,1fr))] gap-x-2.5 text-sm sm:grid-cols-[minmax(6.5rem,auto)_repeat(4,minmax(0,1fr))] sm:gap-x-3" role="table" aria-label="Win rate by table size">
        <div role="row" className="contents text-[0.68rem] font-medium tracking-wide text-mute">
          <div role="columnheader" className="pb-2">
            Player
          </div>
          {SIZES.map((n) => (
            <div key={n} role="columnheader" className="pb-2">
              {n} players
              <div className="num font-normal text-faint">fair {Math.round(100 / n)}%</div>
            </div>
          ))}
        </div>
        {lines.map((line) => (
          <div key={line.player} role="row" className="contents">
            <div role="rowheader" className="border-t border-line-soft py-2">
              <a href={href('player', line.player)} className="flex flex-col items-start gap-0.5 font-semibold text-ink hover:text-gold sm:flex-row sm:items-center sm:gap-2">
                <Crest player={player(line.player)} size={24} />
                <span className="max-w-[3.6rem] truncate text-[0.7rem] leading-tight sm:max-w-[7rem] sm:text-sm">{name(line.player)}</span>
              </a>
            </div>
            {SIZES.map((n) => {
              const split = line.bySize[n]
              if (!split || split.games < MIN_GAMES) {
                return (
                  <div key={n} role="cell" className="flex items-center border-t border-line-soft py-2 text-xs text-faint" title={split ? `Only ${split.games} games` : 'No games'}>
                    {split ? `${split.games} g` : '—'}
                  </div>
                )
              }
              const rate = split.wins / split.games
              const fair = 1 / n
              const above = rate >= fair
              return (
                <div key={n} role="cell" className="flex flex-col justify-center border-t border-line-soft py-2" title={`${name(line.player)} won ${fmt(split.wins)} of ${split.games} at ${n}-player tables`}>
                  <div className="flex items-baseline gap-1">
                    <span className="num text-[0.82rem] font-semibold text-ink">{Math.round(rate * 100)}%</span>
                    <span className={`text-[0.6rem] ${above ? 'text-wood' : 'text-brick'}`} aria-hidden>
                      {above ? '▲' : '▼'}
                    </span>
                    <span className="num ml-auto hidden text-[0.65rem] text-faint sm:inline">{split.games} g</span>
                  </div>
                  <div className="relative mt-1 h-1.5 rounded-full bg-ink/10" aria-hidden>
                    <div className={`h-full rounded-full ${above ? 'bg-wood' : 'bg-brick'}`} style={{ width: `${Math.min(100, (rate / BAR_MAX) * 100)}%` }} />
                    <div className="absolute -top-1 h-3.5 w-0.5 rounded bg-ink" style={{ left: `${(fair / BAR_MAX) * 100}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs leading-relaxed text-faint">
        The white tick is the fair share at that table size: one win in every n games. ▲ means above it, ▼ below. Sizes with fewer than {MIN_GAMES} games show the game
        count only.
      </p>
    </div>
  )
}
