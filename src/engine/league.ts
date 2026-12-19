import { belts, linealBelt, type Belt, type BeltChange, type Reign } from './belts'
import { PROVISIONAL_GAMES, rateHistory, toSPR, type RatingBook } from './rating'
import { activePlayers, lineupKey, lineups, nightOf, nights, tally, type Lineup, type Night, type PlayerLine } from './stats'
import { trophies, type Trophy } from './trophies'
import type { Game, PlayerKey } from './types'

/** Everything notable about one game, captured as it happened. Feeds the front page. */
export interface GameStory {
  game: Game
  winner: PlayerKey
  /** Winner's chance as the game started, per the ratings. */
  odds: number
  /** Winner's rating gain. */
  gain: number
  /** Games the winner had gone without a win before this one. */
  droughtEnded: number
  /** Winner's streak including this game. */
  streak: number
  /** Winner's career win count including this game. */
  winNumber: number
  /** Players for whom this was a round-number appearance (50th, 100th, ...). */
  milestones: { player: PlayerKey; games: number }[]
  /** The lineal belt changed hands in this game. */
  belt: BeltChange | null
  /** The top rating changed hands in this game. */
  crown: { from: PlayerKey | null; to: PlayerKey } | null
  /** Second-place finishers on a run of three or more. */
  silverRuns: { player: PlayerKey; run: number }[]
  /** How this exact table has gone, including this game. */
  lineup: { games: number; wins: Record<PlayerKey, number> }
  /** Position of this game in its night, and the winner's wins that night so far. */
  night: { game: number; wins: number } | null
}

export interface League {
  games: Game[]
  book: RatingBook
  /** All-time counting stats. */
  lines: Record<PlayerKey, PlayerLine>
  /** Everyone who has played, best rating first, provisional players after the established ones. */
  ranking: PlayerKey[]
  active: Set<PlayerKey>
  belts: Belt[]
  reigns: Reign[]
  /** League games in a row the current Lineal Belt holder has missed. */
  beltAbsences: number
  trophies: Trophy[]
  nights: Night[]
  lineups: Lineup[]
  stories: Record<string, GameStory>
  /** Games carrying a data-quality flag that someone should look at. */
  issues: Game[]
}

export const spr = (league: League, player: PlayerKey): number => Math.round(toSPR(league.book.skills[player]?.mu ?? 25))
export const isProvisional = (league: League, player: PlayerKey): boolean => (league.lines[player]?.games ?? 0) < PROVISIONAL_GAMES
/** Highest rating since the player's tenth game. Before then, their current rating. */
export function peak(league: League, player: PlayerKey): number {
  const settled = (league.book.history[player] ?? []).slice(PROVISIONAL_GAMES - 1).map((h) => h.spr)
  return settled.length ? Math.round(Math.max(...settled)) : spr(league, player)
}

function buildStories(games: Game[], book: RatingBook, beltChanges: Record<string, BeltChange>): Record<string, GameStory> {
  const stories: Record<string, GameStory> = {}
  const drought: Record<PlayerKey, number> = {}
  const streak: Record<PlayerKey, number> = {}
  const wins: Record<PlayerKey, number> = {}
  const played: Record<PlayerKey, number> = {}
  const silver: Record<PlayerKey, number> = {}
  const tables = new Map<string, { games: number; wins: Record<PlayerKey, number> }>()
  let nightDay = ''
  let nightGames = 0
  let nightWins: Record<PlayerKey, number> = {}

  const leaderAfter = (index: number): PlayerKey | null => {
    const next = games[index + 1]
    if (next) return book.leaderBefore[next.id]
    return Object.keys(book.skills)
      .filter((p) => (book.history[p]?.length ?? 0) >= PROVISIONAL_GAMES)
      .reduce<PlayerKey | null>((best, p) => (best === null || book.skills[p].mu > book.skills[best].mu ? p : best), null)
  }

  games.forEach((game, index) => {
    const winner = game.winners[0]
    const droughtEnded = drought[winner] ?? 0
    const milestones: GameStory['milestones'] = []

    for (const p of game.players) {
      played[p] = (played[p] ?? 0) + 1
      if (played[p] % 50 === 0) milestones.push({ player: p, games: played[p] })
      if (game.winners.includes(p)) {
        wins[p] = (wins[p] ?? 0) + 1
        streak[p] = (streak[p] ?? 0) + 1
        drought[p] = 0
      } else {
        streak[p] = 0
        drought[p] = (drought[p] ?? 0) + 1
      }
      silver[p] = game.seconds.includes(p) ? (silver[p] ?? 0) + 1 : 0
    }

    const key = lineupKey(game.players)
    const table = tables.get(key) ?? { games: 0, wins: {} }
    table.games++
    for (const w of game.winners) table.wins[w] = (table.wins[w] ?? 0) + 1 / game.winners.length
    tables.set(key, table)

    let night: GameStory['night'] = null
    if (game.date) {
      const day = nightOf(game.date)
      if (day !== nightDay) {
        nightDay = day
        nightGames = 0
        nightWins = {}
      }
      nightGames++
      for (const w of game.winners) nightWins[w] = (nightWins[w] ?? 0) + 1
      night = { game: nightGames, wins: nightWins[winner] }
    }

    const before = book.leaderBefore[game.id]
    const after = leaderAfter(index)
    stories[game.id] = {
      game,
      winner,
      odds: book.pregameOdds[game.id][winner],
      gain: book.deltas[game.id][winner],
      droughtEnded,
      streak: streak[winner],
      winNumber: wins[winner],
      milestones,
      belt: beltChanges[game.id] ?? null,
      crown: after && after !== before ? { from: before, to: after } : null,
      silverRuns: game.seconds.filter((p) => silver[p] >= 3).map((p) => ({ player: p, run: silver[p] })),
      lineup: { games: table.games, wins: { ...table.wins } },
      night,
    }
  })
  return stories
}

/** Runs every calculation over the full history. Cheap enough to redo on every change. */
export function buildLeague(games: Game[]): League {
  const book = rateHistory(games)
  const lines = tally(games)
  const ranking = Object.keys(lines).sort((a, b) => {
    const pa = lines[a].games < PROVISIONAL_GAMES
    const pb = lines[b].games < PROVISIONAL_GAMES
    if (pa !== pb) return pa ? 1 : -1
    return book.skills[b].mu - book.skills[a].mu
  })
  const lineal = linealBelt(games)
  return {
    games,
    book,
    lines,
    ranking,
    active: activePlayers(games),
    belts: belts(games, lines, book),
    reigns: lineal.reigns,
    beltAbsences: lineal.missed,
    trophies: trophies(games, book),
    nights: nights(games),
    lineups: lineups(games),
    stories: buildStories(games, book, lineal.changes),
    issues: games.filter((g) => g.flags.includes('winner-also-second') || g.flags.includes('possible-duplicate')),
  }
}
