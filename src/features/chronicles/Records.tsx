import { ArrowRight } from 'lucide-react'
import { useMemo } from 'react'
import { useLeague } from '../../app/league'
import { href } from '../../app/router'
import type { League } from '../../engine/league'
import { moneyline } from '../../engine/rating'
import { fmt, leagueWinStreaks, type PlayerLine } from '../../engine/stats'
import type { PlayerKey } from '../../engine/types'
import { Crest } from '../../ui/Crest'
import { gameLabel, pct, PlayerLink, SectionHead } from '../../ui/bits'

/** Games needed before a rate-based record counts. */
const MIN_GAMES_FOR_RATES = 30
/** Games before a rating has settled enough for its single-game swings to mean anything. */
const SETTLED_AFTER = 30

interface RecordEntry {
  id: string
  label: string
  value: string
  /** The record holder, or the whole table for lineup records. */
  holders: PlayerKey[]
  context: string
  /** seq of the game the record ended on, when there is one. */
  seq?: number
}

function best<T>(items: T[], score: (t: T) => number): T | undefined {
  return items.reduce<T | undefined>((top, item) => (top === undefined || score(item) > score(top) ? item : top), undefined)
}

function buildRecords(league: League, name: (p: PlayerKey) => string): { glory: RecordEntry[]; shame: RecordEntry[] } {
  const lines = Object.values(league.lines)
  const regulars = lines.filter((l) => l.games >= MIN_GAMES_FOR_RATES)
  const glory: RecordEntry[] = []
  const shame: RecordEntry[] = []
  const add = (list: RecordEntry[], entry: RecordEntry | undefined | false) => entry && list.push(entry)
  const run = (line: PlayerLine | undefined, id: string, label: string, pick: (l: PlayerLine) => { length: number; endSeq: number }, context: (n: number) => string): RecordEntry | undefined =>
    line && pick(line).length > 0 ? { id, label, value: `${pick(line).length}`, holders: [line.player], context: context(pick(line).length), seq: pick(line).endSeq } : undefined

  // Glory
  add(glory, run(best(lines, (l) => l.bestWinStreak.length), 'streak', 'Longest winning streak', (l) => l.bestWinStreak, (n) => `Won ${n} of their own games in a row.`))

  const leagueRun = leagueWinStreaks(league.games)?.best
  add(glory, leagueRun && { id: 'league-streak', label: 'Longest league-wide streak', value: `${leagueRun.length}`, holders: [leagueRun.player], context: `Won ${leagueRun.length} consecutive league games, no nights off.`, seq: leagueRun.endSeq })

  const mostWins = best(lines, (l) => l.wins)
  add(glory, mostWins && { id: 'wins', label: 'Most wins', value: fmt(mostWins.wins), holders: [mostWins.player], context: `From ${mostWins.games} games, a ${pct(mostWins.winPct)} win rate.` })

  const sharpest = best(regulars, (l) => l.winPct)
  add(glory, sharpest && { id: 'rate', label: 'Best win rate', value: pct(sharpest.winPct, 1), holders: [sharpest.player], context: `${fmt(sharpest.wins)} wins in ${sharpest.games} games. Minimum ${MIN_GAMES_FOR_RATES} games.` })

  const mostGames = best(lines, (l) => l.games)
  add(glory, mostGames && { id: 'games', label: 'Most games played', value: `${mostGames.games}`, holders: [mostGames.player], context: `Present for ${pct(mostGames.games / league.games.length)} of all ${league.games.length} games on record.` })

  const reign = best(league.reigns, (r) => r.defences)
  add(glory, reign && {
    id: 'reign',
    label: 'Longest Lineal Belt reign',
    value: `${reign.defences}`,
    holders: [reign.holder],
    context: `${reign.defences} successful ${reign.defences === 1 ? 'defence' : 'defences'}, starting in game ${reign.fromSeq}. The belt has had ${league.reigns.length} reigns in all.`,
    seq: reign.fromSeq,
  })

  // Rating swings only count once a rating has settled, or everyone's first game would win.
  const swings = Object.entries(league.book.history).flatMap(([player, history]) => history.slice(SETTLED_AFTER).map((h) => ({ player, ...h })))
  const jump = best(swings, (s) => s.delta)
  add(glory, jump && jump.delta > 0 && { id: 'jump', label: 'Biggest rating jump in one game', value: `+${Math.round(jump.delta)}`, holders: [jump.player], context: `Rating points gained from a single win. Counted from each player's ${SETTLED_AFTER + 1}st game on.`, seq: jump.seq })

  const upset = best(Object.values(league.stories), (s) => -s.odds)
  add(glory, upset && {
    id: 'upset',
    label: 'Biggest upset',
    value: moneyline(upset.odds),
    holders: [upset.winner],
    context: `Won with a ${pct(upset.odds)} chance against ${upset.game.players.filter((p) => p !== upset.winner).map(name).join(', ')}.`,
    seq: upset.game.seq,
  })

  const nightsWon = new Map<PlayerKey, number>()
  for (const night of league.nights) nightsWon.set(night.mvp, (nightsWon.get(night.mvp) ?? 0) + 1)
  const nightOwner = best([...nightsWon.entries()], ([, n]) => n)
  add(glory, nightOwner && { id: 'nights', label: 'Most game nights won', value: `${nightOwner[1]}`, holders: [nightOwner[0]], context: `Won the most games on ${nightOwner[1]} of ${league.nights.length} dated game nights.` })

  const table = league.lineups[0]
  add(glory, table && {
    id: 'lineup',
    label: 'Most played table',
    value: `${table.games}`,
    holders: table.players,
    context: `Wins: ${Object.entries(table.wins).sort((a, b) => b[1] - a[1]).map(([p, w]) => `${name(p)} ${Math.round(w)}`).join(', ')}.`,
    seq: table.lastSeq,
  })

  // Hall of Shame
  add(shame, run(best(lines, (l) => l.worstDrought.length), 'drought', 'Longest drought', (l) => l.worstDrought, (n) => `${n} games in a row without a win.`))
  add(shame, run(best(lines, (l) => l.bestSecondStreak.length), 'silver-run', 'Longest second-place run', (l) => l.bestSecondStreak, (n) => `Second place ${n} games running. So close, ${n} times.`))

  const silver = best(lines, (l) => l.seconds)
  add(shame, silver && { id: 'seconds', label: 'Most second places', value: `${silver.seconds}`, holders: [silver.player], context: `Runner-up in ${pct(silver.seconds / silver.games)} of ${silver.games} games.` })

  const bluntest = best(regulars, (l) => -l.winPct)
  add(shame, bluntest && { id: 'low-rate', label: 'Lowest win rate', value: pct(bluntest.winPct, 1), holders: [bluntest.player], context: `${fmt(bluntest.wins)} wins in ${bluntest.games} games. Minimum ${MIN_GAMES_FOR_RATES} games.` })

  const choker = best(regulars.filter((l) => l.winCredits + l.seconds >= 20), (l) => -l.closerPct)
  add(shame, choker && { id: 'closer', label: 'Worst closer', value: pct(choker.closerPct), holders: [choker.player], context: `Turned only ${choker.winCredits} of ${choker.winCredits + choker.seconds} top-two finishes into wins.` })

  const unlucky = best(regulars, (l) => -l.wae)
  add(shame, unlucky && unlucky.wae < 0 && { id: 'wae', label: 'Furthest below par', value: unlucky.wae.toFixed(1), holders: [unlucky.player], context: `Wins compared with what an average player would take from the same seats (${unlucky.expected.toFixed(1)}).` })

  const crash = best(swings, (s) => -s.delta)
  add(shame, crash && crash.delta < 0 && { id: 'crash', label: 'Biggest rating drop in one game', value: `${Math.round(crash.delta)}`, holders: [crash.player], context: `Rating points lost in a single game. Counted from each player's ${SETTLED_AFTER + 1}st game on.`, seq: crash.seq })

  const stripped = new Map<PlayerKey, number>()
  for (const r of league.reigns) if (r.stripped) stripped.set(r.holder, (stripped.get(r.holder) ?? 0) + 1)
  const absentee = best([...stripped.entries()], ([, n]) => n)
  add(shame, absentee && { id: 'stripped', label: 'Most belts lost by not turning up', value: `${absentee[1]}`, holders: [absentee[0]], context: 'Stripped of the Lineal Belt for missing ten league games in a row.' })

  return { glory, shame }
}

export function Records() {
  const { league, name } = useLeague()
  const { glory, shame } = useMemo(() => buildRecords(league, name), [league, name])
  return (
    <div className="grid grid-cols-1 gap-7">
      <section>
        <SectionHead eyebrow={`All ${league.games.length} games`} title="Glory" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {glory.map((r) => (
            <RecordCard key={r.id} record={r} />
          ))}
        </div>
      </section>
      <section>
        <SectionHead eyebrow="Said with love" title="Hall of Shame" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {shame.map((r) => (
            <RecordCard key={r.id} record={r} shame />
          ))}
        </div>
      </section>
    </div>
  )
}

function RecordCard({ record, shame }: { record: RecordEntry; shame?: boolean }) {
  const { league, player, name } = useLeague()
  const game = record.seq ? league.games[record.seq - 1] : undefined
  return (
    <div className={`card flex flex-col p-4 ${shame ? 'border-brick/35' : ''}`}>
      <div className={`text-[0.68rem] font-bold uppercase tracking-wider ${shame ? 'text-[#f0a48c]' : 'text-gold'}`}>{record.label}</div>
      <div className="mt-2 flex items-center justify-between gap-3">
        <div className={`display text-5xl font-black leading-none ${shame ? 'text-[#f0a48c]' : 'text-gold'}`}>{record.value}</div>
        {record.holders.length === 1 ? (
          <PlayerLink id={record.holders[0]} size={36} className="justify-end text-base" />
        ) : (
          <div className="flex -space-x-1.5" role="img" aria-label={record.holders.map(name).join(', ')}>
            {record.holders.map((p) => (
              <Crest key={p} player={player(p)} size={34} />
            ))}
          </div>
        )}
      </div>
      {record.holders.length > 1 && <div className="mt-2 text-sm font-semibold text-ink">{record.holders.map(name).join(' · ')}</div>}
      <p className="mt-2 flex-1 text-[0.8rem] leading-snug text-mute">{record.context}</p>
      {game && (
        <a href={href('game', game.id)} className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-gold hover:underline">
          {game.date ? `Game ${game.seq} · ${gameLabel(game)}` : gameLabel(game)} <ArrowRight size={13} aria-hidden />
        </a>
      )}
    </div>
  )
}
