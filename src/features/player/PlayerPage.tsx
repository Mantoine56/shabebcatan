import { ArrowRight } from 'lucide-react'
import { useMemo } from 'react'
import { useLeague } from '../../app/league'
import { href } from '../../app/router'
import { isProvisional, peak, spr } from '../../engine/league'
import { nemeses, rivalry, type Rivalry } from '../../engine/rivalries'
import { fmt, pointsTable } from '../../engine/seasons'
import { inScope, seasons } from '../../engine/stats'
import { finishOf, type PlayerKey } from '../../engine/types'
import { Crest } from '../../ui/Crest'
import { Delta, FormDots, SectionHead, Stat, gameLabel, pct } from '../../ui/bits'
import { RatingArc } from './RatingArc'

const H2H_MIN_SHARED = 5
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`
const signed = (x: number, digits = 1) => `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(digits)}`

/** A player's trading card and career record. */
export function PlayerPage({ args }: { args: string[] }) {
  const { league, roster, player, name } = useLeague()
  const key = args[0] ?? ''
  const known = roster.some((p) => p.key === key)
  const line = league.lines[key]

  const rivals = useMemo(() => {
    if (!line) return { nemesis: null, pigeon: null, all: [] as Rivalry[] }
    const all = league.ranking
      .filter((o) => o !== key)
      .map((o) => rivalry(league.games, key, o))
      .filter((r) => r.shared >= H2H_MIN_SHARED)
      .sort((a, b) => b.shared - a.shared)
    return { ...nemeses(league.games, key, league.ranking), all }
  }, [league, key, line])

  const seasonRows = useMemo(
    () =>
      seasons(league.games).flatMap((season) => {
        const table = pointsTable(inScope(league.games, season))
        const index = table.findIndex((row) => row.player === key)
        return index < 0 ? [] : [{ season, rank: index + 1, of: table.length, row: table[index] }]
      }),
    [league, key],
  )

  if (!known) {
    return (
      <div className="card mx-auto mt-10 max-w-sm p-8 text-center">
        <div className="display text-2xl font-semibold">No such settler</div>
        <p className="mt-2 text-sm text-mute">Nobody by that name has ever placed a road here.</p>
        <a href={href('')} className="btn btn-gold mt-5">
          Back to the island
        </a>
      </div>
    )
  }

  const p = player(key)
  const history = league.book.history[key] ?? []

  if (!line) {
    return (
      <div className="card mx-auto mt-6 max-w-md p-8 text-center" style={{ borderColor: `${p.colour}66` }}>
        <Crest player={p} size={96} className="mx-auto" />
        <div className="display mt-3 text-3xl font-bold">{p.name}</div>
        {p.nickname && <div className="mt-1 font-display italic text-mute">“{p.nickname}”</div>}
        <p className="mt-4 text-sm text-mute">No games yet. The island awaits.</p>
      </div>
    )
  }

  const provisional = isProvisional(league, key)
  const rank = league.ranking.indexOf(key) + 1
  const held = league.belts.filter((b) => b.holder === key)
  const shelf = league.trophies.flatMap((t) => {
    const holder = t.holders.find((h) => h.player === key)
    return holder ? [{ trophy: t, count: holder.count }] : []
  })
  const recent = league.games.filter((g) => g.players.includes(key)).slice(-10).reverse()
  const sizes = [3, 4, 5, 6].filter((n) => line.bySize[n])
  const run =
    line.winStreak.length > 0
      ? { label: 'Current streak', value: `${line.winStreak.length} W`, hint: line.winStreak.length === 1 ? 'Won their last game' : 'Wins in a row, and counting' }
      : { label: 'Current drought', value: `${line.drought.length}`, hint: 'Games since their last win' }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start">
      <div className="grid grid-cols-1 gap-5">
        <section
          className="relative overflow-hidden rounded-[1.5rem] border-2 p-5 shadow-[0_24px_50px_-24px_rgb(0_0_0/0.9)]"
          style={{ borderColor: p.colour, background: `radial-gradient(120% 80% at 100% 0%, ${p.colour}40, transparent 60%), linear-gradient(160deg, ${p.colour}26, #14262f 55%, #0d1b22)` }}
        >
          <div className="flex items-center justify-between font-mono text-[0.62rem] uppercase tracking-[0.18em] text-mute">
            <span>Shabeb Catan · Settler card</span>
            <span>
              No. {String(rank).padStart(2, '0')}/{String(league.ranking.length).padStart(2, '0')}
            </span>
          </div>

          <div className="mt-4 flex items-center gap-4">
            <Crest player={p} size={104} />
            <div className="min-w-0 flex-1">
              <h1 className="display truncate text-[2.1rem] font-black leading-none text-ink">{p.name}</h1>
              {p.nickname && <div className="mt-1 truncate font-display text-base italic text-mute">“{p.nickname}”</div>}
              <div className="mt-3 flex items-baseline gap-2">
                <span className="num display text-5xl font-bold leading-none" style={{ color: p.colour }}>
                  {spr(league, key)}
                </span>
                <span className="text-xs text-mute">rating</span>
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2 text-xs">
            <span className="rounded-full border border-line-soft bg-abyss/40 px-2.5 py-1 font-semibold text-ink">
              {provisional ? 'Unranked' : `${ordinal(rank)} of ${league.ranking.length}`}
            </span>
            {provisional ? (
              <span className="rounded-full border border-brick/50 bg-brick/15 px-2.5 py-1 font-semibold text-[#f0a48c]" title="Fewer than ten games: the rating is still settling.">
                Provisional
              </span>
            ) : (
              <span className="rounded-full border border-line-soft bg-abyss/40 px-2.5 py-1 text-mute">
                Peak <span className="num font-semibold text-ink">{peak(league, key)}</span>
              </span>
            )}
            {!league.active.has(key) && <span className="rounded-full border border-line-soft bg-abyss/40 px-2.5 py-1 text-mute">Lost at sea</span>}
            {held.map((b) => (
              <span key={b.id} className="rounded-full border border-gold/50 bg-gold/15 px-2.5 py-1 font-semibold text-gold" title={b.rule}>
                {b.name}
              </span>
            ))}
          </div>

          <div className="mt-4 rounded-2xl border border-line-soft bg-abyss/35 px-3 pb-1 pt-2.5">
            <RatingArc history={history} colour={p.colour} name={p.name} />
          </div>

          <div className="mt-3 flex items-center justify-between gap-3 text-xs text-mute">
            <span>Last ten</span>
            <FormDots form={line.form} />
          </div>
        </section>

        <section>
          <SectionHead eyebrow="Career" title="By the numbers" />
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <Stat label="Games" value={line.games} hint={`First seen in game ${line.firstSeq}`} />
            <Stat label="Wins" value={fmt(line.wins)} hint={line.winCredits !== line.wins ? 'Shared wins count as half' : undefined} />
            <Stat label="Win rate" value={pct(line.winPct, 1)} />
            <Stat label="Wins vs expected" value={signed(line.wae)} hint={`An average player gets ${line.expected.toFixed(1)} from the same seats`} />
            <Stat label="Win+" value={Math.round(line.winPlus)} hint="100 is average for the seats they had" />
            <Stat label="Second places" value={line.seconds} hint={`On the podium ${pct(line.podiumPct)} of the time`} />
            <Stat label="Closer rate" value={pct(line.closerPct)} hint="Podiums turned into wins" />
            <Stat label="Best win streak" value={line.bestWinStreak.length} hint={line.bestWinStreak.length ? `Ended at game ${line.bestWinStreak.endSeq}` : undefined} />
            <Stat label="Worst drought" value={line.worstDrought.length} hint="Most games in a row without a win" />
            <Stat label={run.label} value={run.value} hint={run.hint} />
          </div>
        </section>

        <section className="card p-4">
          <SectionHead eyebrow="Win rate" title="By table size" />
          <div className="grid grid-cols-1 gap-3">
            {sizes.map((n) => {
              const { games, wins } = line.bySize[n]
              const rate = wins / games
              const fair = 1 / n
              const scale = Math.max(0.5, rate * 1.1)
              return (
                <div key={n}>
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="font-semibold text-ink">{n} players</span>
                    <span className="text-mute">
                      <span className="num font-semibold text-ink">{pct(rate)}</span> of {games} · fair is {pct(fair)}
                    </span>
                  </div>
                  <div className="relative mt-1.5 h-2.5 rounded-full bg-ink/10" role="img" aria-label={`${pct(rate)} at ${n} players, against a fair ${pct(fair)}`}>
                    <div className="h-full rounded-full" style={{ width: `${Math.min(100, (rate / scale) * 100)}%`, background: p.colour }} />
                    <div className="absolute -bottom-1 -top-1 w-0.5 rounded bg-ink" style={{ left: `${(fair / scale) * 100}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
          <p className="mt-3 flex items-center gap-2 text-xs text-faint">
            <span className="inline-block h-3 w-0.5 shrink-0 rounded bg-ink" aria-hidden />
            The mark is what an even split of the table would give.
          </p>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-5">
        <section>
          <SectionHead eyebrow="Who moves the needle" title="Friends and enemies" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Foe kind="Nemesis" verb="drops" pair={rivals.nemesis} me={p.name} empty="Nobody drags them down. Yet." />
            <Foe kind="Favourite opponent" verb="climbs" pair={rivals.pigeon} me={p.name} empty="Nobody makes it easy for them." />
          </div>

          {rivals.all.length > 0 && (
            <div className="card mt-3 divide-y divide-line-soft">
              <div className="flex items-center justify-between px-4 py-2 text-[0.7rem] font-medium tracking-wide text-faint">
                <span>When both play</span>
                <span>
                  {p.name} wins – their wins
                </span>
              </div>
              {rivals.all.map((r) => (
                <a key={r.b} href={href('rivalry', key, r.b)} className="flex items-center gap-3 px-4 py-2.5 hover:bg-ink/[0.03]">
                  <Crest player={player(r.b)} size={28} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{name(r.b)}</span>
                    <span className="block text-xs text-faint">{r.shared} games together</span>
                  </span>
                  <span className="num shrink-0 text-sm">
                    <span className={r.aWins >= r.bWins ? 'font-bold text-ink' : 'text-mute'}>{r.aWins}</span>
                    <span className="mx-1 text-faint">–</span>
                    <span className={r.bWins > r.aWins ? 'font-bold text-ink' : 'text-mute'}>{r.bWins}</span>
                  </span>
                  <ArrowRight size={14} className="shrink-0 text-faint" />
                </a>
              ))}
            </div>
          )}
        </section>

        {shelf.length > 0 && (
          <section>
            <SectionHead eyebrow={`${shelf.length} earned`} title="Trophy shelf" />
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {shelf.map(({ trophy, count }) => (
                <div key={trophy.id} className={`rounded-2xl border px-3.5 py-3 ${trophy.shame ? 'border-brick/35 bg-brick/10' : 'border-gold/30 bg-gold/[0.07]'}`}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className={`text-sm font-bold ${trophy.shame ? 'text-[#f0a48c]' : 'text-gold'}`}>{trophy.name}</span>
                    {count > 1 && <span className="num shrink-0 text-sm font-semibold text-ink">×{count}</span>}
                  </div>
                  <div className="mt-1 text-xs leading-snug text-mute">{trophy.blurb}</div>
                </div>
              ))}
            </div>
          </section>
        )}

        {seasonRows.length > 0 && (
          <section>
            <SectionHead eyebrow="Season points" title="Seasons" />
            <div className="card divide-y divide-line-soft">
              {seasonRows.map(({ season, rank: place, of, row }) => (
                <div key={season} className="flex items-center gap-3 px-4 py-3">
                  <span className="num w-12 shrink-0 text-sm font-semibold text-ink">{season}</span>
                  <span className={`w-14 shrink-0 text-sm font-semibold ${place === 1 ? 'text-gold' : 'text-ink'}`}>
                    {ordinal(place)}
                    <span className="font-normal text-faint"> /{of}</span>
                  </span>
                  <span className="min-w-0 flex-1 truncate text-xs text-mute">
                    {row.wins} W · {row.seconds} 2nd · {row.games} played
                  </span>
                  <span className="num shrink-0 text-sm font-semibold">{fmt(row.points)} pts</span>
                </div>
              ))}
            </div>
          </section>
        )}

        <section>
          <SectionHead eyebrow="Most recent first" title="Last ten games" />
          <div className="card divide-y divide-line-soft">
            {recent.map((g) => {
              const finish = finishOf(g, key)
              return (
                <a key={g.id} href={href('game', g.id)} className="flex items-center gap-3 px-4 py-2.5 hover:bg-ink/[0.03]">
                  <span
                    className={`num grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-bold ${
                      finish === 'W' ? 'bg-gold text-[#1a1405]' : finish === '2' ? 'border-2 border-silver text-silver' : 'border border-line-soft text-faint'
                    }`}
                    aria-label={finish === 'W' ? 'Won' : finish === '2' ? 'Second' : 'Did not place'}
                  >
                    {finish === 'W' ? 'W' : finish === '2' ? '2' : '–'}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{finish === 'W' ? `Beat ${g.players.length - 1}` : `${name(g.winners[0])} won`}</span>
                    <span className="block truncate text-xs text-faint">
                      {gameLabel(g)} · {g.players.length} players
                    </span>
                  </span>
                  <Delta value={league.book.deltas[g.id]?.[key] ?? 0} className="shrink-0 text-sm" />
                </a>
              )
            })}
          </div>
        </section>
      </div>
    </div>
  )
}

function Foe({ kind, verb, pair, me, empty }: { kind: string; verb: string; pair: Rivalry | null; me: string; empty: string }) {
  const { player, name } = useLeague()
  if (!pair) {
    return (
      <div className="card p-4">
        <div className="eyebrow">{kind}</div>
        <p className="mt-2 text-sm text-mute">{empty}</p>
      </div>
    )
  }
  const other: PlayerKey = pair.b
  return (
    <a href={href('rivalry', pair.a, other)} className="card block p-4 hover:border-gold/40">
      <div className="eyebrow">{kind}</div>
      <div className="mt-2 flex items-center gap-2.5">
        <Crest player={player(other)} size={36} />
        <span className="truncate text-base font-bold text-ink">{name(other)}</span>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-mute">
        {me}'s win rate {verb} from <span className="num font-semibold text-ink">{pct(pair.aRateWithout ?? 0)}</span> to{' '}
        <span className="num font-semibold text-ink">{pct(pair.aRateWith)}</span> when {name(other)} sits down ({pair.shared} games together).
      </p>
    </a>
  )
}
