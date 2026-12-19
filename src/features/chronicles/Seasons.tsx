import { Crown, Medal, Moon, Shield, Target, type LucideIcon } from 'lucide-react'
import { useMemo } from 'react'
import { useLeague } from '../../app/league'
import { href } from '../../app/router'
import { allSeasons, fmt, playersOfTheMonth, type SeasonAward, type SeasonSummary } from '../../engine/seasons'
import { Crest } from '../../ui/Crest'
import { PlayerLink, SectionHead } from '../../ui/bits'

const AWARD_ICON: Record<SeasonAward['id'], LucideIcon> = { champion: Crown, nights: Moon, sharpest: Target, silver: Medal, ironman: Shield }

const monthLabel = (ym: string) => new Date(`${ym}-15T12:00:00Z`).toLocaleString('en', { month: 'short', year: 'numeric', timeZone: 'UTC' })

export function Seasons() {
  const { league, player, name } = useLeague()
  const all = useMemo(() => allSeasons(league.games), [league])
  const months = useMemo(() => playersOfTheMonth(league.games), [league])

  if (all.length === 0) {
    return <div className="card p-6 text-sm text-mute">No dated games yet. The first season starts with the next game logged.</div>
  }

  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="card px-4 py-4 text-sm leading-relaxed text-mute">
        <div className="eyebrow mb-1.5">How a season is scored</div>
        <p>
          Everyone starts each calendar year on zero. <strong className="font-semibold text-ink">A win scores one point for every opponent at the table</strong>, so winning a
          six-player game is worth 5 and a three-player game is worth 2. <strong className="font-semibold text-ink">Second place scores 1.</strong> Most points on 31 December takes
          the title.
        </p>
        <p className="mt-2 text-xs text-faint">
          Seasons only cover dated games (since September 2024). The 260 older scroll games count for all-time stats, but not for any season.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start">
        {all.map((season) => (
          <SeasonCard key={season.season} season={season} />
        ))}
      </div>

      <section>
        <SectionHead eyebrow="Champions" title="Roll of honour" />
        <div className="scroll-x -mx-4 flex gap-3 px-4 pb-1">
          {all.map((season) => {
            const top = season.table[0]
            if (!top) return null
            return (
              <a key={season.season} href={href('player', top.player)} className={`card w-40 shrink-0 p-4 text-center hover:border-gold/50 ${season.live ? 'border-dashed' : ''}`}>
                <div className="display text-3xl font-black text-gold">{season.season}</div>
                <Crest player={player(top.player)} size={56} className="mx-auto mt-3" />
                <div className="mt-2 truncate font-semibold text-ink">{name(top.player)}</div>
                <div className="num mt-0.5 text-xs text-mute">
                  {fmt(top.points)} pts · {top.wins} wins
                </div>
                <div className={`mt-2 text-[0.65rem] font-bold uppercase tracking-wider ${season.live ? 'text-mute' : 'text-gold'}`}>{season.live ? 'Leading, race open' : 'Champion'}</div>
              </a>
            )
          })}
        </div>
      </section>

      {months.length > 0 && (
        <section>
          <SectionHead eyebrow="Most season points in a month" title="Player of the month" />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {months.map((m) => (
              <a key={m.month} href={href('player', m.player)} className="flex items-center gap-2.5 rounded-2xl border border-line-soft bg-ink/[0.03] px-3 py-2.5 hover:border-gold/40">
                <Crest player={player(m.player)} size={32} />
                <div className="min-w-0">
                  <div className="text-[0.68rem] font-medium tracking-wide text-faint">{monthLabel(m.month)}</div>
                  <div className="truncate text-sm font-semibold text-ink">{name(m.player)}</div>
                  <div className="num whitespace-nowrap text-[0.7rem] text-mute">
                    {fmt(m.points)} pts · {m.wins} W
                  </div>
                </div>
              </a>
            ))}
          </div>
          <p className="mt-2 text-xs text-faint">Most season points in the month, with wins alongside. Months with fewer than four games have no award.</p>
        </section>
      )}
    </div>
  )
}

function SeasonCard({ season }: { season: SeasonSummary }) {
  const champion = season.awards.find((a) => a.id === 'champion')
  const others = season.awards.filter((a) => a.id !== 'champion')
  return (
    <section className={`card overflow-hidden ${season.live ? 'border-gold/45' : ''}`}>
      <div className="flex items-end justify-between gap-3 px-4 pt-4">
        <div>
          <div className="eyebrow">Season</div>
          <h2 className="display text-4xl font-black leading-none text-ink">{season.season}</h2>
        </div>
        <div className="text-right">
          <span className={`inline-block rounded-full px-2.5 py-1 text-[0.7rem] font-bold uppercase tracking-wider ${season.live ? 'bg-gold text-[#1a1405]' : 'border border-line-soft text-mute'}`}>
            {season.live ? `${season.daysLeft} ${season.daysLeft === 1 ? 'day' : 'days'} left` : 'Final'}
          </span>
          <div className="num mt-1.5 text-xs text-mute">
            {season.games} games · {season.nights} nights
          </div>
        </div>
      </div>

      {champion && (
        <div className="mt-4 px-4">
          <Medallion award={champion} big />
        </div>
      )}

      <div className="scroll-x mt-3 px-2 pb-3">
        <table className="w-full min-w-[19.5rem] border-collapse text-[0.82rem]">
          <thead>
            <tr className="text-[0.62rem] uppercase tracking-wider text-faint">
              <th className="w-6 px-1 py-1.5 text-left font-medium">#</th>
              <th className="px-1 py-1.5 text-left font-medium">Player</th>
              <th className="px-1.5 py-1.5 text-right font-medium">Pts</th>
              <th className="px-1.5 py-1.5 text-right font-medium">W</th>
              <th className="px-1.5 py-1.5 text-right font-medium">2nd</th>
              <th className="px-1.5 py-1.5 text-right font-medium">G</th>
              <th className="px-1.5 py-1.5 text-right font-medium">
                <abbr title="Points per game" className="no-underline">
                  P/G
                </abbr>
              </th>
              <th className="px-1.5 py-1.5 text-right font-medium">
                <abbr title="Game nights with the most wins" className="no-underline">
                  Nts
                </abbr>
              </th>
            </tr>
          </thead>
          <tbody>
            {season.table.map((row, i) => (
              <tr key={row.player} className="border-t border-line-soft">
                <td className="num px-1 py-1.5 text-faint">{i + 1}</td>
                <td className="max-w-0 w-full px-1 py-1.5">
                  <PlayerLink id={row.player} size={24} className="max-w-full text-[0.85rem]" />
                </td>
                <td className={`num px-1.5 py-1.5 text-right font-bold ${i === 0 ? 'text-gold' : 'text-ink'}`}>{fmt(row.points)}</td>
                <td className="num px-1.5 py-1.5 text-right text-ink">{row.wins}</td>
                <td className="num px-1.5 py-1.5 text-right text-mute">{row.seconds}</td>
                <td className="num px-1.5 py-1.5 text-right text-mute">{row.games}</td>
                <td className="num px-1.5 py-1.5 text-right text-mute">{row.pointsPerGame.toFixed(2)}</td>
                <td className="num px-1.5 py-1.5 text-right text-mute">{row.nightsWon}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="px-1 pt-2 text-[0.68rem] leading-snug text-faint">P/G is points per game. Nts is game nights where they won the most games.</p>
      </div>
      {others.length > 0 && (
        <div className="grid grid-cols-1 gap-2 border-t border-line-soft px-4 py-4 sm:grid-cols-2">
          {others.map((award) => (
            <Medallion key={award.id} award={award} />
          ))}
        </div>
      )}
    </section>
  )
}

function Medallion({ award, big }: { award: SeasonAward; big?: boolean }) {
  const { player, name } = useLeague()
  const Icon = AWARD_ICON[award.id]
  return (
    <a
      href={href('player', award.player)}
      className={`flex items-center gap-3 rounded-2xl border px-3 py-2.5 hover:border-gold/50 ${big ? 'border-gold/40 bg-gold/[0.08]' : 'border-line-soft bg-ink/[0.03]'}`}
    >
      <Crest player={player(award.player)} size={big ? 44 : 34} />
      <div className="min-w-0">
        <div className="flex items-center gap-1.5 text-[0.66rem] font-bold uppercase tracking-wider text-gold">
          <Icon size={12} strokeWidth={2.5} aria-hidden />
          {award.title}
        </div>
        <div className={`truncate font-semibold text-ink ${big ? 'text-base' : 'text-sm'}`}>{name(award.player)}</div>
        <div className="text-[0.72rem] leading-snug text-mute">{award.detail}</div>
      </div>
    </a>
  )
}
