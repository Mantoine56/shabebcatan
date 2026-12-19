import { useMemo, useState } from 'react'
import { useLeague } from '../../app/league'
import { href } from '../../app/router'
import { isProvisional, peak, spr } from '../../engine/league'
import { fmt, pointsTable } from '../../engine/seasons'
import { inScope, seasons, tally, type PlayerLine, type Scope } from '../../engine/stats'
import type { PlayerKey } from '../../engine/types'
import { Crest } from '../../ui/Crest'
import { FormDots, SectionHead, Segmented, pct } from '../../ui/bits'
import { Kryptonite } from './Kryptonite'
import { RatingRace } from './RatingRace'
import { SizeSplits } from './SizeSplits'

type Column = 'rating' | 'games' | 'wins' | 'winPct' | 'winPlus' | 'wae' | 'points' | 'seconds'

/** Games in the chosen period before a player counts as a regular for the comparisons below the table. */
const REGULAR_GAMES = 15

interface Row {
  key: PlayerKey
  line: PlayerLine
  rating: number
  peak: number
  provisional: boolean
  points: number
}

const VALUE: Record<Column, (row: Row) => number> = {
  rating: (r) => r.rating,
  games: (r) => r.line.games,
  wins: (r) => r.line.wins,
  winPct: (r) => r.line.winPct,
  winPlus: (r) => r.line.winPlus,
  wae: (r) => r.line.wae,
  points: (r) => r.points,
  seconds: (r) => r.line.seconds,
}

const signed = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(1)}`

/** How each column prints, and the short heading used when it takes the spare column on a phone. */
const SHOW: Record<Column, { short: string; print: (row: Row) => string }> = {
  rating: { short: 'Rating', print: (r) => `${r.rating}` },
  games: { short: 'Games', print: (r) => `${r.line.games}` },
  wins: { short: 'Wins', print: (r) => fmt(r.line.wins) },
  winPct: { short: 'Win%', print: (r) => pct(r.line.winPct) },
  winPlus: { short: 'Win+', print: (r) => r.line.winPlus.toFixed(0) },
  wae: { short: 'vs exp', print: (r) => signed(r.line.wae) },
  points: { short: 'Pts', print: (r) => fmt(r.points) },
  seconds: { short: '2nd', print: (r) => `${r.line.seconds}` },
}

export function Rankings(_props: { args: string[] }) {
  const { league, player, name } = useLeague()
  const [scope, setScope] = useState<Scope>('all')
  const [sort, setSort] = useState<{ column: Column; descending: boolean }>({ column: 'rating', descending: true })

  const scopeOptions = useMemo<{ value: Scope; label: string }[]>(
    () => [
      { value: 'all', label: 'All-time' },
      { value: 'app', label: 'App era' },
      ...seasons(league.games).map((y) => ({ value: y as Scope, label: `${y}` })),
      { value: 'scrolls', label: 'The Scrolls' },
    ],
    [league.games],
  )

  const games = useMemo(() => inScope(league.games, scope), [league.games, scope])

  const rows = useMemo<Row[]>(() => {
    const lines = tally(games)
    const points = new Map(pointsTable(games).map((r) => [r.player, r.points]))
    return Object.values(lines).map((line) => ({
      key: line.player,
      line,
      rating: spr(league, line.player),
      peak: peak(league, line.player),
      provisional: isProvisional(league, line.player),
      points: points.get(line.player) ?? 0,
    }))
  }, [games, league])

  const sorted = useMemo(() => {
    const value = VALUE[sort.column]
    return [...rows].sort((a, b) => {
      // A rating built on a handful of games is not comparable, so those players sit below the rest.
      if (sort.column === 'rating' && a.provisional !== b.provisional) return a.provisional ? 1 : -1
      const diff = value(b) - value(a)
      return (sort.descending ? diff : -diff) || b.rating - a.rating
    })
  }, [rows, sort])

  const regulars = useMemo(
    () => league.ranking.filter((p) => rows.some((r) => r.key === p && r.line.games >= REGULAR_GAMES)),
    [league.ranking, rows],
  )
  const regularLines = regulars.map((p) => rows.find((r) => r.key === p)!.line)

  const sortBy = (column: Column) => setSort((now) => ({ column, descending: now.column === column ? !now.descending : true }))
  // A phone has room for one stat beside the rating: whichever one the table is sorted by.
  const phoneMetric: Column = sort.column === 'rating' ? 'winPct' : sort.column
  const scopeLabel = scopeOptions.find((o) => o.value === scope)?.label ?? ''

  const head = (column: Column, label: string, className = '', title?: string) => (
    <th scope="col" className={`px-1.5 py-2.5 text-right font-medium ${className}`} aria-sort={sort.column === column ? (sort.descending ? 'descending' : 'ascending') : 'none'}>
      <button className={`inline-flex items-center gap-0.5 whitespace-nowrap ${sort.column === column ? 'text-gold' : 'hover:text-ink'}`} onClick={() => sortBy(column)} title={title}>
        {label}
        <span className="w-2 text-[0.55rem]" aria-hidden>
          {sort.column === column ? (sort.descending ? '▼' : '▲') : ''}
        </span>
      </button>
    </th>
  )
  const cell = (column: Column, row: Row, className = '') => <td className={`num px-1.5 py-2.5 text-right ${className}`}>{SHOW[column].print(row)}</td>

  return (
    <div className="grid grid-cols-1 gap-6">
      <div>
        <SectionHead eyebrow={`${games.length} games · ${scopeLabel}`} title="Rankings" />
        <Segmented value={scope} options={scopeOptions} onChange={setScope} label="Period" />
        <p className="mt-2.5 text-xs leading-relaxed text-faint">
          Games, wins and points follow the period you pick. The rating is always today&rsquo;s, built from every game ever played.
        </p>
      </div>

      <section className="card overflow-hidden">
        {/* On a phone the extra columns are hidden, so these choose what the one stat column shows and sorts by. */}
        <div className="scroll-x flex items-center gap-2 border-b border-line-soft px-3 py-2.5 sm:hidden" role="group" aria-label="Sort by">
          <span className="shrink-0 text-[0.7rem] text-faint">Sort by</span>
          {(['rating', 'winPct', 'wins', 'games', 'winPlus', 'wae', 'points', 'seconds'] as Column[]).map((column) => (
            <button key={column} className="chip min-h-8 px-3 text-xs" aria-pressed={sort.column === column} onClick={() => sortBy(column)}>
              {SHOW[column].short}
            </button>
          ))}
        </div>

        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line-soft text-[0.7rem] tracking-wide text-mute">
              <th scope="col" className="w-7 py-2.5 pl-3 text-left font-medium">
                #
              </th>
              <th scope="col" className="px-1.5 py-2.5 text-left font-medium">
                Player
              </th>
              {head('rating', 'Rating', '', 'Current rating from every game ever played. A ? marks fewer than ten games.')}
              {head('games', 'G', 'hidden sm:table-cell', 'Games played')}
              {head('wins', 'W', 'hidden sm:table-cell', 'Wins')}
              {head('winPct', 'Win%', 'hidden sm:table-cell')}
              <th scope="col" className="px-1.5 py-2.5 text-right font-medium text-gold sm:hidden">
                {SHOW[phoneMetric].short}
              </th>
              {head('winPlus', 'Win+', 'hidden sm:table-cell', '100 = an average result for the seats they had. 120 = 20% more wins than that.')}
              {head('wae', 'vs exp', 'hidden md:table-cell', 'Wins above what their seats were worth: a win at a 4-player table is expected one time in four.')}
              {head('points', 'Pts', 'hidden sm:table-cell', 'Season points: one per opponent beaten for a win, one for second place.')}
              {head('seconds', '2nd', 'hidden md:table-cell', 'Second places')}
              <th scope="col" className="py-2.5 pl-1.5 pr-3 text-right font-medium">
                Form
              </th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((row, i) => (
              <tr key={row.key} className="border-b border-line-soft last:border-0 hover:bg-ink/[0.03]">
                <td className="num py-2.5 pl-3 text-faint">{i + 1}</td>
                <td className="w-full max-w-0 px-1.5 py-2.5">
                  <a href={href('player', row.key)} className="flex min-w-0 items-center gap-2 font-semibold text-ink hover:text-gold">
                    <Crest player={player(row.key)} size={28} muted={!league.active.has(row.key)} />
                    <span className="truncate">{name(row.key)}</span>
                  </a>
                </td>
                <td className="num whitespace-nowrap px-1.5 py-2.5 text-right">
                  <span className={`font-semibold ${row.provisional ? 'text-mute' : i === 0 && sort.column === 'rating' && sort.descending ? 'text-gold' : 'text-ink'}`}>
                    {row.rating}
                    {row.provisional && <span title="Provisional: fewer than ten games">?</span>}
                  </span>
                  {!row.provisional && <span className="ml-1.5 hidden text-[0.7rem] text-faint lg:inline">peak {row.peak}</span>}
                </td>
                {cell('games', row, 'hidden text-mute sm:table-cell')}
                {cell('wins', row, 'hidden sm:table-cell')}
                {cell('winPct', row, 'hidden sm:table-cell')}
                {cell(phoneMetric, row, 'sm:hidden')}
                {cell('winPlus', row, 'hidden sm:table-cell')}
                {cell('wae', row, 'hidden text-mute md:table-cell')}
                {cell('points', row, 'hidden sm:table-cell')}
                {cell('seconds', row, 'hidden text-mute md:table-cell')}
                <td className="py-2.5 pl-1.5 pr-3">
                  <div className="flex justify-end sm:hidden">
                    <FormDots form={row.line.form.slice(-5)} />
                  </div>
                  <div className="hidden justify-end sm:flex">
                    <FormDots form={row.line.form} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <dl className="grid grid-cols-1 gap-x-6 gap-y-1 border-t border-line-soft px-4 py-3 text-xs leading-relaxed text-faint sm:grid-cols-2">
          <div>
            <dt className="inline font-semibold text-mute">Win+ </dt>
            <dd className="inline">100 is an average result for the seats they had; 120 is 20% more wins than that.</dd>
          </div>
          <div>
            <dt className="inline font-semibold text-mute">vs exp </dt>
            <dd className="inline">Wins above what those seats were worth (one in four at a four-player table).</dd>
          </div>
          <div>
            <dt className="inline font-semibold text-mute">Pts </dt>
            <dd className="inline">One point per opponent beaten for a win, one for second place.</dd>
          </div>
          <div>
            <dt className="inline font-semibold text-mute">Form </dt>
            <dd className="inline">Latest games, newest on the right. Gold is a win, a ring is second place.</dd>
          </div>
        </dl>
      </section>

      <section className="card px-4 py-4">
        <SectionHead eyebrow="Every game ever played" title="Rating race" />
        <RatingRace />
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
        <section className="card px-4 py-4">
          <SectionHead eyebrow={`Regulars · ${scopeLabel}`} title="Kryptonite" />
          <Kryptonite games={games} players={regulars} />
        </section>

        <section className="card px-4 py-4">
          <SectionHead eyebrow={`Regulars · ${scopeLabel}`} title="By table size" />
          <SizeSplits lines={regularLines} />
        </section>
      </div>
    </div>
  )
}
