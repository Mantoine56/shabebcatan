import type { Game, GameFlag, LegacyGame, PlayerKey, StoredGame } from './types'

const DUPLICATE_WINDOW_MS = 15 * 60 * 1000

function sameSet(a: PlayerKey[], b: PlayerKey[]): boolean {
  return a.length === b.length && a.every((p) => b.includes(p))
}

const BUILT_IN = (key: string) => key in Object.prototype

/**
 * A usable player key: a short string with something in it, that is not also the name of something
 * every JavaScript object already has ("constructor", "toString") and does not start with two
 * underscores (Firestore reserves those). The security rules apply the same test.
 */
export function isSafeKey(key: unknown): key is PlayerKey {
  return typeof key === 'string' && /[^\s\p{Z}]/u.test(key) && key.length <= 60 && !key.startsWith('__') && !BUILT_IN(key)
}

/** Whether a value read from storage is a game the engine can safely count. */
export function isSoundGame(value: unknown): value is StoredGame {
  return readGame(value) !== null
}

/**
 * Turns something read from storage into a game, or null if it cannot be counted. Optional fields
 * of the wrong type are dropped rather than trusted, and ids in the "scroll-" range are refused
 * because they belong to the bundled pre-app history. Anything refused is left out of the league
 * rather than allowed to break it; the Crew page reports how many.
 */
export function readGame(value: unknown): StoredGame | null {
  if (typeof value !== 'object' || value === null) return null
  const g = value as Record<string, unknown>
  const players = g.players
  const sound =
    typeof g.id === 'string' &&
    g.id !== '' &&
    !g.id.startsWith('scroll-') &&
    typeof g.date === 'string' &&
    Number.isFinite(Date.parse(g.date)) &&
    Array.isArray(players) &&
    players.length >= 3 &&
    players.length <= 6 &&
    players.every(isSafeKey) &&
    new Set(players).size === players.length &&
    typeof g.winner === 'string' &&
    players.includes(g.winner) &&
    Array.isArray(g.secondPlaces) &&
    g.secondPlaces.every((p) => typeof p === 'string')
  if (!sound) return null
  const game: StoredGame = { id: g.id as string, date: g.date as string, players: players as PlayerKey[], winner: g.winner as PlayerKey, secondPlaces: g.secondPlaces as PlayerKey[] }
  if (typeof g.secondRecorded === 'boolean') game.secondRecorded = g.secondRecorded
  if (typeof g.note === 'string' && g.note !== '') game.note = g.note.slice(0, 200)
  if (g.verified === true) game.verified = true
  if (typeof g.updatedAt === 'string') game.updatedAt = g.updatedAt
  if (typeof g.deletedAt === 'string') game.deletedAt = g.deletedAt
  return game
}

/** Merges the undated scrolls and the dated app-era games into one history, oldest first. */
export function unify(legacy: LegacyGame[], stored: StoredGame[]): Game[] {
  const games: Game[] = []

  for (const g of legacy) {
    const players = Object.keys(g.ranks)
    const winners = players.filter((p) => g.ranks[p] === 1)
    const seconds = players.filter((p) => g.ranks[p] === 2)
    games.push({
      id: g.id,
      seq: 0,
      era: 'scrolls',
      date: null,
      players,
      winners,
      seconds,
      secondRecorded: seconds.length > 0,
      flags: winners.length > 1 ? ['co-winners'] : [],
    })
  }

  const live = stored
    .map(readGame)
    .filter((g): g is StoredGame => g !== null && !g.deletedAt)
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date) || a.id.localeCompare(b.id))
  let previous: StoredGame | undefined
  for (const g of live) {
    const flags: GameFlag[] = []
    if (g.secondPlaces.includes(g.winner)) flags.push('winner-also-second')
    if (
      !g.verified &&
      previous &&
      Date.parse(g.date) - Date.parse(previous.date) < DUPLICATE_WINDOW_MS &&
      previous.winner === g.winner &&
      sameSet(previous.players, g.players) &&
      sameSet(previous.secondPlaces, g.secondPlaces)
    ) {
      flags.push('possible-duplicate')
    }
    const seconds = [...new Set(g.secondPlaces)].filter((p) => p !== g.winner && g.players.includes(p))
    games.push({
      id: g.id,
      seq: 0,
      era: 'app',
      date: g.date,
      players: [...g.players],
      winners: [g.winner],
      seconds,
      secondRecorded: g.secondRecorded !== false && seconds.length > 0,
      flags,
      note: g.note,
    })
    previous = g
  }

  games.forEach((g, i) => (g.seq = i + 1))
  return games
}

export interface LegacyTotals {
  totalGames: number
  totalWins: number
  totalSecondPlace: number
}

/**
 * The totals document the old app keeps in `stats/aggregate`, rebuilt from scratch with the old
 * app's own counting rules (a winner who is also listed as second counts for both). The new app
 * never reads or writes that document; `npm run recount` uses this to rebuild it before a rollback.
 */
export function legacyAggregate(legacy: LegacyGame[], stored: StoredGame[]): Record<PlayerKey, LegacyTotals> {
  const totals: Record<PlayerKey, LegacyTotals> = {}
  const row = (p: PlayerKey) => (totals[p] ??= { totalGames: 0, totalWins: 0, totalSecondPlace: 0 })
  for (const g of legacy) {
    for (const [p, rank] of Object.entries(g.ranks)) {
      const t = row(p)
      t.totalGames++
      if (rank === 1) t.totalWins++
      if (rank === 2) t.totalSecondPlace++
    }
  }
  for (const g of stored) {
    if (!isSoundGame(g) || g.deletedAt) continue
    for (const p of g.players) {
      const t = row(p)
      t.totalGames++
      if (p === g.winner) t.totalWins++
      if (g.secondPlaces.includes(p)) t.totalSecondPlace++
    }
  }
  return totals
}
