import type { Game, PlayerKey } from './types'

/*
 * Shabeb Power Rating: a Weng-Lin Plackett-Luce rating, truncated to what a game actually tells us.
 *
 * A table finishes in tiers: winner(s), recorded second place(s), everyone else. The order inside
 * "everyone else" is unknown, so only the observed stages contribute: each player is compared
 * against the field once per stage they survived to. Players in the tail are marked down for
 * losing to first and second, never for "tying" each other. Tied players in an observed tier
 * share the credit.
 *
 * Ratings are not zero-sum: a player the system is less sure about moves further than one it knows
 * well, so the points one player gains need not equal what the others lose.
 */

export const MU0 = 25
export const SIGMA0 = MU0 / 3
const BETA = MU0 / 6
const TAU = 0.08
const SIGMA_MIN = 1.5
/** Games before a rating stops being shown as provisional. */
export const PROVISIONAL_GAMES = 10

export interface Skill {
  mu: number
  sigma: number
}

export const toSPR = (mu: number) => 1500 + 40 * (mu - MU0)

interface Tiered {
  player: PlayerKey
  tier: number
}

function tiersOf(game: Game): { tiered: Tiered[]; observedTiers: number } {
  const hasSeconds = game.secondRecorded && game.seconds.length > 0
  const tiered = game.players.map((player) => ({
    player,
    tier: game.winners.includes(player) ? 1 : hasSeconds && game.seconds.includes(player) ? 2 : 3,
  }))
  return { tiered, observedTiers: hasSeconds ? 2 : 1 }
}

function tableScale(skills: Skill[]): number {
  return Math.sqrt(skills.reduce((sum, s) => sum + s.sigma * s.sigma + BETA * BETA, 0))
}

/** exp(mu / c) for each player, scaled by the strongest so it cannot overflow. Only ratios are ever used. */
function strengths(skills: Skill[], c: number): number[] {
  const top = Math.max(...skills.map((s) => s.mu))
  return skills.map((s) => Math.exp((s.mu - top) / c))
}

/** Chance each seated player wins, from current skills. Sums to 1. */
export function winOdds(players: PlayerKey[], skillOf: (p: PlayerKey) => Skill): Record<PlayerKey, number> {
  const skills = players.map(skillOf)
  const c = tableScale(skills)
  const strength = strengths(skills, c)
  const total = strength.reduce((a, b) => a + b, 0)
  return Object.fromEntries(players.map((p, i) => [p, strength[i] / total]))
}

/** New skills for everyone at the table after one game. Does not mutate its input. */
export function rateGame(game: Game, skillOf: (p: PlayerKey) => Skill): Record<PlayerKey, Skill> {
  const { tiered, observedTiers } = tiersOf(game)
  const before = tiered.map(({ player }) => {
    const s = skillOf(player)
    return { mu: s.mu, sigma: Math.sqrt(s.sigma * s.sigma + TAU * TAU) }
  })
  const c = tableScale(before)

  // For each observed tier q: every player's share of the strength still in contention, and how
  // many share the tier. Strengths are scaled within each stage, so a runaway leader in an earlier
  // stage cannot round everyone behind them down to zero.
  const stage: { share: number[]; size: number }[] = []
  for (let q = 1; q <= observedTiers; q++) {
    const inContention = tiered.map((t) => t.tier >= q)
    const top = Math.max(...before.filter((_, j) => inContention[j]).map((s) => s.mu))
    const strength = before.map((s, j) => (inContention[j] ? Math.exp((s.mu - top) / c) : 0))
    const remaining = strength.reduce((a, b) => a + b, 0)
    stage[q] = { share: strength.map((s) => s / remaining), size: tiered.filter((t) => t.tier === q).length }
  }

  const after: Record<PlayerKey, Skill> = {}
  tiered.forEach((t, i) => {
    let omega = 0
    let delta = 0
    for (let q = 1; q <= Math.min(t.tier, observedTiers); q++) {
      const { share: shares, size } = stage[q]
      if (size === 0) continue
      const share = shares[i]
      omega += (t.tier === q ? 1 / size : 0) - share
      delta += share * (1 - share)
    }
    const { mu, sigma } = before[i]
    const shrink = 1 - ((sigma * sigma) / (c * c)) * (sigma / c) * delta
    after[t.player] = {
      mu: mu + ((sigma * sigma) / c) * omega,
      sigma: Math.max(SIGMA_MIN, sigma * Math.sqrt(Math.max(0.01, shrink))),
    }
  })
  return after
}

export interface RatingPoint {
  seq: number
  spr: number
  delta: number
}

export interface RatingBook {
  skills: Record<PlayerKey, Skill>
  /** Rating after each game a player appeared in. */
  history: Record<PlayerKey, RatingPoint[]>
  /** Rating change per player for each game, keyed by game id. */
  deltas: Record<string, Record<PlayerKey, number>>
  /** Each player's chance of winning as the game started, keyed by game id. */
  pregameOdds: Record<string, Record<PlayerKey, number>>
  /** Who held the top established rating as each game started, keyed by game id. */
  leaderBefore: Record<string, PlayerKey | null>
}

/** Replays the whole history and returns every rating that ever was. */
export function rateHistory(games: Game[]): RatingBook {
  const skills: Record<PlayerKey, Skill> = {}
  const history: Record<PlayerKey, RatingPoint[]> = {}
  const deltas: RatingBook['deltas'] = {}
  const pregameOdds: RatingBook['pregameOdds'] = {}
  const leaderBefore: RatingBook['leaderBefore'] = {}
  const skillOf = (p: PlayerKey): Skill => skills[p] ?? { mu: MU0, sigma: SIGMA0 }

  for (const game of games) {
    leaderBefore[game.id] = currentLeader(skills, history)
    pregameOdds[game.id] = winOdds(game.players, skillOf)
    const after = rateGame(game, skillOf)
    deltas[game.id] = {}
    for (const p of game.players) {
      const delta = toSPR(after[p].mu) - toSPR(skillOf(p).mu)
      skills[p] = after[p]
      deltas[game.id][p] = delta
      ;(history[p] ??= []).push({ seq: game.seq, spr: toSPR(after[p].mu), delta })
    }
  }
  return { skills, history, deltas, pregameOdds, leaderBefore }
}

function currentLeader(skills: Record<PlayerKey, Skill>, history: Record<PlayerKey, RatingPoint[]>): PlayerKey | null {
  let leader: PlayerKey | null = null
  for (const p of Object.keys(skills)) {
    if ((history[p]?.length ?? 0) < PROVISIONAL_GAMES) continue
    if (leader === null || skills[p].mu > skills[leader].mu) leader = p
  }
  return leader
}

/** American-style betting line for a win probability: 0.25 -> "+300", 0.6 -> "-150". */
export function moneyline(p: number): string {
  if (p <= 0 || p >= 1) return '—'
  const line = p >= 0.5 ? -Math.round((p / (1 - p)) * 100) : Math.round(((1 - p) / p) * 100)
  return line > 0 ? `+${line}` : `${line}`
}
