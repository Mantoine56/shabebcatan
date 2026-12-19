import { finishOf, type Finish, type Game, type PlayerKey } from './types'

/** Where the group plays. Game nights and seasons are counted in this timezone. */
export const LEAGUE_TZ = 'America/Toronto'

/** Games logged before this local hour belong to the night before. */
const NIGHT_CUTOFF_HOUR = 6

const partsFormat = new Intl.DateTimeFormat('en-CA', { timeZone: LEAGUE_TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })

function localParts(iso: string): { year: number; month: number; day: number; hour: number } {
  const parts: Record<string, number> = {}
  for (const part of partsFormat.formatToParts(new Date(iso))) parts[part.type] = Number(part.value)
  return { year: parts.year, month: parts.month, day: parts.day, hour: parts.hour }
}

/**
 * The evening a game belongs to, as YYYY-MM-DD. Worked out from the league's own clock, so the
 * 6 a.m. cutoff holds on the nights the clocks change.
 */
export function nightOf(iso: string): string {
  const { year, month, day, hour } = localParts(iso)
  return new Date(Date.UTC(year, month - 1, day - (hour < NIGHT_CUTOFF_HOUR ? 1 : 0))).toISOString().slice(0, 10)
}

/** Local hour (0-23) the game was logged. */
export const localHour = (iso: string): number => localParts(iso).hour

/** A win count for display. Whole numbers, except that a shared win counts as a half. */
export const fmt = (n: number) => (Number.isInteger(n) ? `${n}` : n.toFixed(1))

export const seasonOf = (game: Game): number | null => (game.date ? Number(nightOf(game.date).slice(0, 4)) : null)

export type Scope = 'all' | 'app' | 'scrolls' | number

export function inScope(games: Game[], scope: Scope): Game[] {
  if (scope === 'all') return games
  if (scope === 'app' || scope === 'scrolls') return games.filter((g) => g.era === scope)
  return games.filter((g) => seasonOf(g) === scope)
}

export function seasons(games: Game[]): number[] {
  return [...new Set(games.map(seasonOf).filter((y): y is number => y !== null))].sort((a, b) => b - a)
}

export interface Run {
  length: number
  /** seq of the game that ended (or currently extends) the run. */
  endSeq: number
}

export interface PlayerLine {
  player: PlayerKey
  games: number
  /** Wins with co-wins split evenly, so the league total equals the number of games. */
  wins: number
  /** Every game the player is credited as a winner of, co-wins counted in full. */
  winCredits: number
  seconds: number
  winPct: number
  podiumPct: number
  /** Wins an average player would have from the same seats: one share of each table. */
  expected: number
  /** Wins above expected. */
  wae: number
  /** 100 = exactly average for the tables played. */
  winPlus: number
  /** Share of podium finishes converted into wins. */
  closerPct: number
  bySize: Record<number, { games: number; wins: number }>
  /** Last ten finishes, oldest first. */
  form: Finish[]
  winStreak: Run
  bestWinStreak: Run
  drought: Run
  worstDrought: Run
  secondStreak: Run
  bestSecondStreak: Run
  firstSeq: number
  lastSeq: number
}

const noRun = (): Run => ({ length: 0, endSeq: 0 })

/** Counting stats for everyone who appears in `games`. Streaks run over each player's own appearances. */
export function tally(games: Game[]): Record<PlayerKey, PlayerLine> {
  const lines: Record<PlayerKey, PlayerLine> = {}
  for (const game of games) {
    const share = 1 / game.winners.length
    for (const player of game.players) {
      const line = (lines[player] ??= {
        player,
        games: 0,
        wins: 0,
        winCredits: 0,
        seconds: 0,
        winPct: 0,
        podiumPct: 0,
        expected: 0,
        wae: 0,
        winPlus: 0,
        closerPct: 0,
        bySize: {},
        form: [],
        winStreak: noRun(),
        bestWinStreak: noRun(),
        drought: noRun(),
        worstDrought: noRun(),
        secondStreak: noRun(),
        bestSecondStreak: noRun(),
        firstSeq: game.seq,
        lastSeq: game.seq,
      })
      const finish = finishOf(game, player)
      const size = (line.bySize[game.players.length] ??= { games: 0, wins: 0 })
      line.games++
      size.games++
      line.expected += 1 / game.players.length
      line.lastSeq = game.seq
      line.form.push(finish)
      if (line.form.length > 10) line.form.shift()

      if (finish === 'W') {
        line.wins += share
        size.wins += share
        line.winCredits++
        line.winStreak = { length: line.winStreak.length + 1, endSeq: game.seq }
        if (line.winStreak.length > line.bestWinStreak.length) line.bestWinStreak = line.winStreak
        line.drought = noRun()
      } else {
        line.winStreak = noRun()
        line.drought = { length: line.drought.length + 1, endSeq: game.seq }
        if (line.drought.length > line.worstDrought.length) line.worstDrought = line.drought
      }
      if (finish === '2') {
        line.seconds++
        line.secondStreak = { length: line.secondStreak.length + 1, endSeq: game.seq }
        if (line.secondStreak.length > line.bestSecondStreak.length) line.bestSecondStreak = line.secondStreak
      } else {
        line.secondStreak = noRun()
      }
    }
  }
  for (const line of Object.values(lines)) {
    line.winPct = line.wins / line.games
    line.podiumPct = (line.winCredits + line.seconds) / line.games
    line.wae = line.wins - line.expected
    line.winPlus = (100 * line.wins) / line.expected
    line.closerPct = line.winCredits + line.seconds > 0 ? line.winCredits / (line.winCredits + line.seconds) : 0
  }
  return lines
}

/** Longest run of consecutive league games won by the same player (the old app's "win streak"). */
export function leagueWinStreaks(games: Game[]): { best: Run & { player: PlayerKey }; current: Run & { player: PlayerKey } } | null {
  if (games.length === 0) return null
  let runs: Record<PlayerKey, number> = {}
  let current = { player: '', length: 0, endSeq: 0 }
  let best = current
  for (const game of games) {
    // Every winner of a shared game keeps their own run going.
    const next: Record<PlayerKey, number> = {}
    for (const w of game.winners) next[w] = (runs[w] ?? 0) + 1
    runs = next
    const leader = game.winners.reduce((top, w) => (next[w] > next[top] ? w : top))
    current = { player: leader, length: next[leader], endSeq: game.seq }
    if (current.length > best.length) best = current
  }
  return { best, current }
}

export interface Night {
  /** YYYY-MM-DD of the evening. */
  day: string
  games: Game[]
  wins: Record<PlayerKey, number>
  /** Most wins on the night (not most season points); ties go to whoever got there first. */
  mvp: PlayerKey
  /** One player won every game of a night with at least three games. */
  sweep: boolean
}

/** Dated games grouped into game nights, oldest first. */
export function nights(games: Game[]): Night[] {
  const byDay = new Map<string, Game[]>()
  for (const game of games) {
    if (!game.date) continue
    const day = nightOf(game.date)
    byDay.set(day, [...(byDay.get(day) ?? []), game])
  }
  return [...byDay.entries()].map(([day, played]) => {
    const wins: Record<PlayerKey, number> = {}
    let mvp = played[0].winners[0]
    for (const game of played) {
      for (const w of game.winners) {
        wins[w] = (wins[w] ?? 0) + 1
        if (wins[w] > (wins[mvp] ?? 0)) mvp = w
      }
    }
    return { day, games: played, wins, mvp, sweep: played.length >= 3 && wins[mvp] === played.length }
  })
}

export interface Lineup {
  key: string
  players: PlayerKey[]
  games: number
  wins: Record<PlayerKey, number>
  lastSeq: number
}

/** One string per set of players, whatever order they were entered in. JSON, so no name can blur two tables together. */
export const lineupKey = (players: PlayerKey[]) => JSON.stringify([...players].sort())

/** Every exact group that has sat down together, most-played first. */
export function lineups(games: Game[]): Lineup[] {
  const byKey = new Map<string, Lineup>()
  for (const game of games) {
    const key = lineupKey(game.players)
    const lineup = byKey.get(key) ?? { key, players: [...game.players].sort(), games: 0, wins: {}, lastSeq: 0 }
    lineup.games++
    lineup.lastSeq = game.seq
    for (const w of game.winners) lineup.wins[w] = (lineup.wins[w] ?? 0) + 1 / game.winners.length
    byKey.set(key, lineup)
  }
  return [...byKey.values()].sort((a, b) => b.games - a.games || b.lastSeq - a.lastSeq)
}

/** Players seen in the most recent `window` league games. */
export function activePlayers(games: Game[], window = 40): Set<PlayerKey> {
  return new Set(games.slice(-window).flatMap((g) => g.players))
}
