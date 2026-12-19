import { fmt, inScope, nightOf, nights, seasons, tally } from './stats'
import type { Game, PlayerKey } from './types'

/*
 * Season points: a second way to compete, alongside the rating.
 * A win scores one point for every opponent at the table, so a six-player win (5) is worth more
 * than a three-player win (2). Second place scores 1. Everyone starts each season on zero.
 */
export const pointsForWin = (tableSize: number) => tableSize - 1
export const POINTS_FOR_SECOND = 1

export interface SeasonRow {
  player: PlayerKey
  points: number
  games: number
  wins: number
  seconds: number
  /** Game nights where this player won the most games (ties go to whoever got there first). */
  nightsWon: number
  pointsPerGame: number
}

/** Points table for any set of games, best first. Ties go to more wins, then fewer games. */
export function pointsTable(games: Game[]): SeasonRow[] {
  const rows = new Map<PlayerKey, SeasonRow>()
  const row = (player: PlayerKey) => {
    let r = rows.get(player)
    if (!r) rows.set(player, (r = { player, points: 0, games: 0, wins: 0, seconds: 0, nightsWon: 0, pointsPerGame: 0 }))
    return r
  }
  for (const game of games) {
    for (const p of game.players) {
      const r = row(p)
      r.games++
      if (game.winners.includes(p)) {
        r.wins++
        r.points += pointsForWin(game.players.length) / game.winners.length
      } else if (game.seconds.includes(p)) {
        r.seconds++
        r.points += POINTS_FOR_SECOND
      }
    }
  }
  for (const night of nights(games)) row(night.mvp).nightsWon++
  for (const r of rows.values()) r.pointsPerGame = r.points / r.games
  return [...rows.values()].sort((a, b) => b.points - a.points || b.wins - a.wins || a.games - b.games)
}

export interface SeasonAward {
  id: 'champion' | 'nights' | 'sharpest' | 'silver' | 'ironman'
  title: string
  player: PlayerKey
  detail: string
}

export interface SeasonSummary {
  season: number
  games: number
  nights: number
  table: SeasonRow[]
  /** The season is the current calendar year, so the title is still open. */
  live: boolean
  /** Days left before the season closes on 31 December. 0 for finished seasons. */
  daysLeft: number
  awards: SeasonAward[]
}

const MIN_GAMES_FOR_RATE_AWARDS = 10

export function seasonSummary(allGames: Game[], season: number, today = new Date()): SeasonSummary {
  const games = inScope(allGames, season)
  const table = pointsTable(games)
  const lines = tally(games)
  // "Today" is the league's own day, the same one a game logged right now would be filed under.
  const leagueDay = nightOf(today.toISOString())
  const live = season === Number(leagueDay.slice(0, 4))
  const daysLeft = live ? Math.round((Date.UTC(season + 1, 0, 1) - Date.parse(`${leagueDay}T00:00:00Z`)) / 86_400_000) : 0
  const awards: SeasonAward[] = []
  const best = <T,>(items: T[], score: (t: T) => number): T | undefined =>
    items.reduce<T | undefined>((top, item) => (top === undefined || score(item) > score(top) ? item : top), undefined)

  const champion = table[0]
  if (champion) {
    awards.push({ id: 'champion', title: live ? 'Leading the title race' : 'Season champion', player: champion.player, detail: `${fmt(champion.points)} points, ${champion.wins} wins` })
  }
  const nightKing = best(table, (r) => r.nightsWon)
  if (nightKing && nightKing.nightsWon > 0) {
    awards.push({ id: 'nights', title: 'Lord of the night', player: nightKing.player, detail: `Most wins on ${nightKing.nightsWon} game nights` })
  }
  const sharpest = best(Object.values(lines).filter((l) => l.games >= MIN_GAMES_FOR_RATE_AWARDS), (l) => l.wae / l.games)
  if (sharpest && sharpest.wae > 0) {
    awards.push({ id: 'sharpest', title: 'Sharpest settler', player: sharpest.player, detail: `Won ${Math.round(sharpest.winPct * 100)}% of ${sharpest.games} games, ${sharpest.winPlus.toFixed(0)} where 100 is average` })
  }
  const silver = best(table, (r) => r.seconds)
  if (silver && silver.seconds >= 3) {
    awards.push({ id: 'silver', title: 'Bridesmaid', player: silver.player, detail: `${silver.seconds} second places` })
  }
  const ironman = best(table, (r) => r.games)
  if (ironman) {
    awards.push({ id: 'ironman', title: 'Never misses', player: ironman.player, detail: `Played ${ironman.games} of ${games.length} games` })
  }

  return { season, games: games.length, nights: nights(games).length, table, live, daysLeft, awards }
}

export interface MonthAward {
  /** YYYY-MM */
  month: string
  player: PlayerKey
  points: number
  wins: number
  games: number
}

/** Player of the month for every month with at least four games, newest first. */
export function playersOfTheMonth(games: Game[]): MonthAward[] {
  const byMonth = new Map<string, Game[]>()
  for (const night of nights(games)) {
    const month = night.day.slice(0, 7)
    byMonth.set(month, [...(byMonth.get(month) ?? []), ...night.games])
  }
  return [...byMonth.entries()]
    .filter(([, played]) => played.length >= 4)
    .map(([month, played]) => {
      const top = pointsTable(played)[0]
      return { month, player: top.player, points: top.points, wins: top.wins, games: played.length }
    })
    .reverse()
}

/** Every finished or running season, newest first. */
export function allSeasons(games: Game[], today = new Date()): SeasonSummary[] {
  return seasons(games).map((season) => seasonSummary(games, season, today))
}

/** Points are whole numbers except when a co-win splits them. */
export { fmt }
