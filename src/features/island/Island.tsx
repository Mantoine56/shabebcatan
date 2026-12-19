import { ArrowRight, TriangleAlert } from 'lucide-react'
import { useMemo } from 'react'
import { useLeague } from '../../app/league'
import { href } from '../../app/router'
import { useUI } from '../../app/ui'
import type { BeltId } from '../../engine/belts'
import { frontPage } from '../../engine/headlines'
import { fmt, seasonSummary } from '../../engine/seasons'
import { seasons } from '../../engine/stats'
import { Crest } from '../../ui/Crest'
import { Delta, gameLabel, PlayerLink, SectionHead } from '../../ui/bits'
import { HexIsland, ISLAND_SEATS } from './HexIsland'

const SESSION_WINDOW_MS = 6 * 3600 * 1000

const BELT_MARK: Record<BeltId, string> = { crown: '♛', lineal: '◈', hotHand: '✦', robber: '☗', chalice: '♢', slayer: '⚔' }

export function Island(_props: { args: string[] }) {
  const { league, player, name } = useLeague()
  const ui = useUI()
  const latest = league.games.at(-1)
  const belt = (id: BeltId) => league.belts.find((b) => b.id === id)?.holder ?? null

  const onIsland = useMemo(() => league.ranking.filter((p) => league.active.has(p)).slice(0, ISLAND_SEATS), [league])
  const atSea = league.ranking.filter((p) => !onIsland.includes(p))

  const tonight = useMemo(() => {
    if (!latest?.date || Date.now() - Date.parse(latest.date) > SESSION_WINDOW_MS) return null
    const night = league.nights.at(-1)!
    return { night, lastTable: latest.players }
  }, [league, latest])

  const season = useMemo(() => {
    const current = seasons(league.games)[0]
    return current ? seasonSummary(league.games, current) : null
  }, [league])

  const page = latest ? frontPage(league.stories[latest.id], name) : null

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start">
      <div className="grid grid-cols-1 gap-5">
        {tonight && (
          <section className="card flex items-center justify-between gap-3 border-gold/40 px-4 py-3">
            <div className="min-w-0">
              <div className="eyebrow">Tonight</div>
              <div className="truncate text-sm text-ink">
                {tonight.night.games.length} {tonight.night.games.length === 1 ? 'game' : 'games'} ·{' '}
                {Object.entries(tonight.night.wins)
                  .sort((a, b) => b[1] - a[1])
                  .map(([p, w]) => `${name(p)} ${w}`)
                  .join(', ')}
              </div>
            </div>
            <button className="btn btn-gold shrink-0" onClick={() => ui.openLog({ players: tonight.lastTable })}>
              Rematch
            </button>
          </section>
        )}

        <section className="card overflow-hidden px-2 pb-3 pt-4">
          <div className="px-3">
            <SectionHead eyebrow={`${league.games.length} games on record`} title="The Island" />
          </div>
          <HexIsland players={onIsland} crown={belt('crown')} robber={belt('robber')} hot={belt('hotHand')} />
          <p className="px-4 text-center text-xs leading-relaxed text-faint">
            Higher rating, taller tile. The crown sits on the top rating, the robber on the longest drought.
          </p>
          {atSea.length > 0 && (
            <div className="mt-3 border-t border-line-soft px-3 pt-3">
              <div className="mb-2 text-[0.7rem] font-medium tracking-wide text-faint">Lost at sea (not seen in the last 40 games)</div>
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                {atSea.map((p) => (
                  <a key={p} href={href('player', p)} className="inline-flex items-center gap-1.5 text-sm text-mute hover:text-ink">
                    <Crest player={player(p)} size={22} muted />
                    {name(p)}
                  </a>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      <div className="grid grid-cols-1 gap-5">
        {latest && page && (
          <a href={href('game', latest.id)} className="paper group block rounded-2xl px-5 py-4 transition-transform hover:-translate-y-0.5">
            <div className="flex items-baseline justify-between gap-3 font-mono text-[0.62rem] uppercase tracking-[0.18em] text-press/70">
              <span>The Shabeb Gazette</span>
              <span>
                No. {latest.seq} · {gameLabel(latest)}
              </span>
            </div>
            <hr className="paper-rule my-2" />
            <div className="font-mono text-[0.62rem] font-semibold uppercase tracking-[0.2em] text-vermilion">{page.kicker}</div>
            <div className="display mt-1 text-[1.6rem] font-black leading-[1.05]">{page.headline}</div>
            <p className="mt-2 font-display text-[0.95rem] italic leading-snug text-press/80">{page.deck}</p>
            <div className="mt-3 flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-press/70 group-hover:text-vermilion">
              Read the front page <ArrowRight size={14} />
            </div>
          </a>
        )}

        {season && season.table.length > 1 && (
          <a href={href('chronicles', 'seasons')} className="card block px-4 py-4 hover:border-gold/40">
            <div className="flex items-baseline justify-between">
              <div className="eyebrow">{season.season} season</div>
              <div className="text-xs text-mute">{season.live ? `${season.daysLeft} days left` : 'Final'}</div>
            </div>
            <div className="mt-3 grid gap-2">
              {season.table.slice(0, 4).map((row, i) => (
                <div key={row.player} className="flex items-center gap-3">
                  <span className="num w-4 text-sm text-faint">{i + 1}</span>
                  <Crest player={player(row.player)} size={26} />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">{name(row.player)}</span>
                  <div className="h-1.5 w-20 overflow-hidden rounded-full bg-ink/10" aria-hidden>
                    <div className="h-full rounded-full bg-gold" style={{ width: `${(row.points / season.table[0].points) * 100}%`, opacity: i === 0 ? 1 : 0.55 }} />
                  </div>
                  <span className="num w-12 text-right text-sm font-semibold">{fmt(row.points)}</span>
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-faint">Season points: one per opponent beaten for a win, one for second place.</p>
          </a>
        )}

        <section>
          <SectionHead eyebrow="Currently held" title="Belts" />
          <div className="scroll-x -mx-4 flex gap-3 px-4 pb-1">
            {league.belts.map((b) => (
              <div key={b.id} className="card w-44 shrink-0 p-3.5" title={b.rule}>
                <div className="flex items-center gap-2 text-gold">
                  <span className="text-lg leading-none" aria-hidden>
                    {BELT_MARK[b.id]}
                  </span>
                  <span className="text-[0.72rem] font-bold uppercase tracking-wider">{b.name}</span>
                </div>
                {b.holder ? <PlayerLink id={b.holder} size={30} className="mt-3 text-[0.95rem]" /> : <div className="mt-3 text-sm text-faint">Vacant</div>}
                <div className="mt-2 text-xs leading-snug text-mute">{b.claim}</div>
              </div>
            ))}
          </div>
        </section>

        {league.issues.length > 0 && (
          <a href={href('crew')} className="flex items-center gap-3 rounded-2xl border border-brick/40 bg-brick/10 px-4 py-3 text-sm text-[#f0b3a0]">
            <TriangleAlert size={18} className="shrink-0" />
            <span>
              {league.issues.length} logged {league.issues.length === 1 ? 'game looks' : 'games look'} wrong. Review in Crew.
            </span>
          </a>
        )}

        <section>
          <SectionHead
            title="Latest results"
            aside={
              <a href={href('chronicles', 'archive')} className="text-sm font-semibold text-gold">
                All games
              </a>
            }
          />
          <div className="card divide-y divide-line-soft">
            {league.games
              .slice(-6)
              .reverse()
              .map((g) => {
                const story = league.stories[g.id]
                return (
                  <a key={g.id} href={href('game', g.id)} className="flex items-center gap-3 px-4 py-3 hover:bg-ink/[0.03]">
                    <Crest player={player(story.winner)} size={36} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold">
                        {name(story.winner)} <span className="font-normal text-mute">beat {g.players.length - 1}</span>
                      </div>
                      <div className="truncate text-xs text-faint">
                        {gameLabel(g)}
                        {g.seconds.length > 0 && ` · 2nd ${g.seconds.map(name).join(', ')}`}
                      </div>
                    </div>
                    <Delta value={story.gain} className="text-sm" />
                  </a>
                )
              })}
          </div>
        </section>
      </div>
    </div>
  )
}
