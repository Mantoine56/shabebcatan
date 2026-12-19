import type { RatingBook } from './rating'
import { PROVISIONAL_GAMES } from './rating'
import { activePlayers, type PlayerLine } from './stats'
import type { Game, PlayerKey } from './types'

export interface Reign {
  holder: PlayerKey
  /** Game the belt was won in. */
  fromSeq: number
  /** Games played as holder and not lost. */
  defences: number
  /** The reign ended because the holder stopped turning up, not because they lost. */
  stripped?: boolean
}

export interface BeltChange {
  from: PlayerKey
  defences: number
  /** true when the previous holder was stripped for inactivity rather than beaten. */
  vacated: boolean
}

/** League games a holder may miss before the belt is declared vacant. */
export const BELT_ABSENCE_LIMIT = 10

/**
 * The Lineal Belt. Whoever won the first game ever holds it. It changes hands when the holder
 * sits down and someone else wins. A holder who misses ten league games in a row is stripped,
 * and the winner of that tenth game claims the vacant belt.
 */
export function linealBelt(games: Game[]): { reigns: Reign[]; changes: Record<string, BeltChange>; missed: number } {
  const reigns: Reign[] = []
  const changes: Record<string, BeltChange> = {}
  let missed = 0
  for (const game of games) {
    const current = reigns[reigns.length - 1]
    if (!current) {
      reigns.push({ holder: game.winners[0], fromSeq: game.seq, defences: 0 })
      continue
    }
    const present = game.players.includes(current.holder)
    if (present && game.winners.includes(current.holder)) {
      current.defences++
      missed = 0
      continue
    }
    if (!present && ++missed < BELT_ABSENCE_LIMIT) continue
    current.stripped = !present
    changes[game.id] = { from: current.holder, defences: current.defences, vacated: !present }
    reigns.push({ holder: game.winners[0], fromSeq: game.seq, defences: 0 })
    missed = 0
  }
  return { reigns, changes, missed }
}

export type BeltId = 'crown' | 'lineal' | 'hotHand' | 'robber' | 'chalice' | 'slayer'

export interface Belt {
  id: BeltId
  name: string
  holder: PlayerKey | null
  /** What the holder did to earn it, e.g. "4 straight wins". */
  claim: string
  /** What the belt is for, in one line. */
  rule: string
}

export function belts(games: Game[], lines: Record<PlayerKey, PlayerLine>, book: RatingBook): Belt[] {
  const active = activePlayers(games)
  const established = Object.values(lines).filter((l) => l.games >= PROVISIONAL_GAMES)
  const top = <T,>(items: T[], score: (t: T) => number): T | null =>
    items.reduce<T | null>((best, item) => (best === null || score(item) > score(best) ? item : best), null)

  const crown = top(established, (l) => book.skills[l.player].mu)
  const reign = linealBelt(games).reigns.at(-1) ?? null
  const hot = top(established.filter((l) => l.winStreak.length >= 2), (l) => l.winStreak.length * 1000 + l.winStreak.endSeq)
  const cursed = top(established.filter((l) => active.has(l.player) && l.drought.length >= 3), (l) => l.drought.length)
  const silver = top(established.filter((l) => active.has(l.player)), (l) => l.form.filter((f) => f === '2').length * 1000 + l.lastSeq)

  let slayer: { player: PlayerKey; victim: PlayerKey; seq: number } | null = null
  for (const game of games) {
    const leader = book.leaderBefore[game.id]
    if (leader && game.players.includes(leader) && !game.winners.includes(leader)) {
      slayer = { player: game.winners[0], victim: leader, seq: game.seq }
    }
  }

  const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`
  return [
    {
      id: 'crown',
      name: 'The Crown',
      holder: crown?.player ?? null,
      claim: crown ? 'Highest rating in the league' : '',
      rule: 'Worn by whoever holds the top rating.',
    },
    {
      id: 'lineal',
      name: 'The Lineal Belt',
      holder: reign?.holder ?? null,
      claim: reign ? `${plural(reign.defences, 'defence')} since game ${reign.fromSeq}` : '',
      rule: `To be the champ, beat the champ. Miss ${BELT_ABSENCE_LIMIT} games in a row and it is declared vacant.`,
    },
    {
      id: 'hotHand',
      name: 'The Hot Hand',
      holder: hot?.player ?? null,
      claim: hot ? `${hot.winStreak.length} straight wins` : 'Nobody is on a streak',
      rule: 'Longest active winning streak, two or more.',
    },
    {
      id: 'robber',
      name: "The Robber's Curse",
      holder: cursed?.player ?? null,
      claim: cursed ? `${plural(cursed.drought.length, 'game')} without a win` : 'Nobody is cursed',
      rule: 'Longest active drought among the regulars. The robber moves in until they win.',
    },
    {
      id: 'chalice',
      name: 'The Silver Chalice',
      holder: silver && silver.form.includes('2') ? silver.player : null,
      claim: silver ? `${plural(silver.form.filter((f) => f === '2').length, 'second place')} in the last ${silver.form.length}` : '',
      rule: 'Most second places in their last ten games. So close.',
    },
    {
      id: 'slayer',
      name: 'Giant Slayer',
      holder: slayer?.player ?? null,
      claim: slayer ? `Took down the top seed in game ${slayer.seq}` : '',
      rule: 'The last player to win a game the top-rated player sat at.',
    },
  ]
}
