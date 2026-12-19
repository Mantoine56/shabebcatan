import { Sparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useLeague } from '../../app/league'
import { href } from '../../app/router'
import { Crest } from '../../ui/Crest'
import { PlayerLink, SectionHead } from '../../ui/bits'

const PAGE = 20
const dayFormat = new Intl.DateTimeFormat('en', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const dayLabel = (day: string) => dayFormat.format(new Date(`${day}T12:00:00Z`))

export function Nights() {
  const { league, player, name } = useLeague()
  const [shown, setShown] = useState(PAGE)
  const all = useMemo(() => [...league.nights].reverse(), [league])
  const sweeps = all.filter((n) => n.sweep).length

  if (all.length === 0) return <div className="card p-6 text-sm text-mute">No dated game nights yet.</div>

  return (
    <section>
      <SectionHead eyebrow={`${all.length} nights · ${sweeps} clean ${sweeps === 1 ? 'sweep' : 'sweeps'}`} title="Game nights" />
      <p className="-mt-1 mb-3 text-xs text-faint">A game that finishes after midnight counts for the night before. The undated scroll games have no nights.</p>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {all.slice(0, shown).map((night) => (
          <article key={night.day} className={`card p-4 ${night.sweep ? 'border-gold/45' : ''}`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="display text-lg font-semibold leading-tight text-ink">{dayLabel(night.day)}</h3>
                <div className="num mt-0.5 text-xs text-mute">
                  {night.games.length} {night.games.length === 1 ? 'game' : 'games'}
                </div>
              </div>
              {night.sweep && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gold px-2.5 py-1 text-[0.66rem] font-bold uppercase tracking-wider text-[#1a1405]">
                  <Sparkles size={12} strokeWidth={2.5} aria-hidden /> Clean sweep
                </span>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              <div>
                <div className="text-[0.62rem] font-bold uppercase tracking-wider text-gold">MVP</div>
                <PlayerLink id={night.mvp} size={30} className="mt-0.5 text-[0.95rem]" />
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1.5 border-l border-line-soft pl-4">
                {Object.entries(night.wins)
                  .sort((a, b) => b[1] - a[1])
                  .map(([p, wins]) => (
                    <span key={p} className="inline-flex items-center gap-1.5 text-sm text-mute" title={`${name(p)}: ${wins} ${wins === 1 ? 'win' : 'wins'}`}>
                      <Crest player={player(p)} size={22} />
                      <span className="font-semibold text-ink">{name(p)}</span>
                      <span className="num font-semibold text-mute">×{wins}</span>
                    </span>
                  ))}
              </div>
            </div>

            <ol className="mt-3 grid grid-cols-1 gap-1 border-t border-line-soft pt-2.5">
              {night.games.map((g, i) => (
                <li key={g.id}>
                  <a href={href('game', g.id)} className="flex items-center gap-2 rounded-lg px-1 py-1 text-sm hover:bg-ink/[0.04]">
                    <span className="num w-5 text-xs text-faint">{i + 1}</span>
                    <span className="min-w-0 flex-1 truncate">
                      <span className="font-semibold text-ink">{g.winners.map(name).join(' & ')}</span>
                      <span className="text-mute"> beat {g.players.filter((p) => !g.winners.includes(p)).map(name).join(', ')}</span>
                    </span>
                    <span className="num shrink-0 text-xs text-faint">No. {g.seq}</span>
                  </a>
                </li>
              ))}
            </ol>
          </article>
        ))}
      </div>
      {shown < all.length && (
        <div className="mt-4 text-center">
          <button className="btn btn-ghost" onClick={() => setShown((n) => n + PAGE)}>
            Show {Math.min(PAGE, all.length - shown)} more nights
          </button>
        </div>
      )}
    </section>
  )
}
