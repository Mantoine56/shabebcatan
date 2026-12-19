import type { Game, PlayerKey } from './types'

export interface Rivalry {
  a: PlayerKey
  b: PlayerKey
  /** Games both sat at. */
  shared: number
  /** Games a played without b. */
  apart: number
  aWins: number
  bWins: number
  /** Games where one finished in a higher known tier than the other. */
  aAhead: number
  bAhead: number
  /** a's win rate with b at the table, and without. null when a has never played without b. */
  aRateWith: number
  aRateWithout: number | null
  /**
   * How much b's presence moves a's results, in wins above expected per game.
   * Controls for table size: sitting with b at a six-player table is not b's fault.
   */
  swing: number
  lastShared: Game[]
}

interface Bucket {
  games: number
  wins: number
  expected: number
}

const empty = (): Bucket => ({ games: 0, wins: 0, expected: 0 })
const tier = (g: Game, p: PlayerKey) => (g.winners.includes(p) ? 1 : g.secondRecorded && g.seconds.includes(p) ? 2 : 3)

export function rivalry(games: Game[], a: PlayerKey, b: PlayerKey): Rivalry {
  const withB = empty()
  const withoutB = empty()
  let aWins = 0
  let bWins = 0
  let aAhead = 0
  let bAhead = 0
  const shared: Game[] = []

  for (const game of games) {
    if (!game.players.includes(a)) continue
    const together = game.players.includes(b)
    const bucket = together ? withB : withoutB
    const won = game.winners.includes(a) ? 1 / game.winners.length : 0
    bucket.games++
    bucket.wins += won
    bucket.expected += 1 / game.players.length
    if (!together) continue
    shared.push(game)
    if (game.winners.includes(a)) aWins++
    if (game.winners.includes(b)) bWins++
    const ta = tier(game, a)
    const tb = tier(game, b)
    if (ta < tb) aAhead++
    if (tb < ta) bAhead++
  }

  const perGame = (x: Bucket) => (x.games > 0 ? (x.wins - x.expected) / x.games : 0)
  return {
    a,
    b,
    shared: withB.games,
    apart: withoutB.games,
    aWins,
    bWins,
    aAhead,
    bAhead,
    aRateWith: withB.games ? withB.wins / withB.games : 0,
    aRateWithout: withoutB.games ? withoutB.wins / withoutB.games : null,
    swing: withoutB.games > 0 ? perGame(withB) - perGame(withoutB) : 0,
    lastShared: shared.slice(-5),
  }
}

/** Shared games needed before a pairing says anything. */
export const RIVALRY_MIN_SHARED = 15
/** Games apart needed before "with vs without" is a fair comparison. */
const RIVALRY_MIN_APART = 10

export interface Nemeses {
  /** The opponent whose presence hurts this player most. */
  nemesis: Rivalry | null
  /** The opponent whose presence helps this player most. */
  pigeon: Rivalry | null
}

export function nemeses(games: Game[], player: PlayerKey, others: PlayerKey[]): Nemeses {
  const pairs = others
    .filter((o) => o !== player)
    .map((o) => rivalry(games, player, o))
    .filter((r) => r.shared >= RIVALRY_MIN_SHARED && r.apart >= RIVALRY_MIN_APART)
  if (pairs.length === 0) return { nemesis: null, pigeon: null }
  const sorted = [...pairs].sort((x, y) => x.swing - y.swing)
  const nemesis = sorted[0].swing < 0 ? sorted[0] : null
  const pigeon = sorted[sorted.length - 1].swing > 0 ? sorted[sorted.length - 1] : null
  return { nemesis, pigeon }
}
