import type { RatingBook } from './rating'
import { localHour, nights } from './stats'
import type { Game, PlayerKey } from './types'

export interface TrophyHolder {
  player: PlayerKey
  /** How many times they have earned it. */
  count: number
  /** The most recent game that earned it. */
  lastSeq: number
}

export interface Trophy {
  id: string
  name: string
  blurb: string
  /** Shame trophies are displayed with love, in a different colour. */
  shame?: boolean
  holders: TrophyHolder[]
}

const DEFINITIONS: Omit<Trophy, 'holders'>[] = [
  { id: 'dynasty', name: 'Dynasty', blurb: 'Won five of their own games in a row.' },
  { id: 'sweep', name: 'Clean Sweep', blurb: 'Won every game of a night with three or more games.' },
  { id: 'hattrick', name: 'Hat-Trick Night', blurb: 'Three wins in a single night.' },
  { id: 'gladiator', name: 'Six-Seat Gladiator', blurb: 'Won at a full six-player table.' },
  { id: 'odds', name: 'Against the Odds', blurb: 'Won a game the ratings gave them under a 15% chance in.' },
  { id: 'slayer', name: 'Giant Slayer', blurb: 'Won a game the top-rated player was sitting at.' },
  { id: 'wanderer', name: 'Desert Wanderer', blurb: 'Ended a drought of ten or more games.' },
  { id: 'owl', name: 'Night Owl', blurb: 'Won a game that finished after 1 a.m.' },
  { id: 'everpresent', name: 'Ever-Present', blurb: 'Sat at fifty league games in a row.' },
  { id: 'centurion', name: 'Centurion', blurb: 'One hundred games played.' },
  { id: 'medals', name: 'Everybody Gets a Medal', blurb: 'Won a game of four or more where every other player was logged as second.', shame: true },
  { id: 'surfer', name: 'Silver Surfer', blurb: 'Second place three games running.', shame: true },
  { id: 'bridesmaid', name: 'Always the Bridesmaid', blurb: 'Fifty career second places.', shame: true },
  { id: 'tourist', name: 'Scenic Route', blurb: 'Went twenty or more games without a win.', shame: true },
]

export function trophies(games: Game[], book: RatingBook): Trophy[] {
  const earned = new Map<string, Map<PlayerKey, TrophyHolder>>()
  const award = (id: string, player: PlayerKey, seq: number) => {
    const holders = earned.get(id) ?? new Map<PlayerKey, TrophyHolder>()
    const holder = holders.get(player) ?? { player, count: 0, lastSeq: seq }
    holder.count++
    holder.lastSeq = seq
    holders.set(player, holder)
    earned.set(id, holders)
  }

  const played: Record<PlayerKey, number> = {}
  const winRun: Record<PlayerKey, number> = {}
  const drought: Record<PlayerKey, number> = {}
  const secondRun: Record<PlayerKey, number> = {}
  const secondsTotal: Record<PlayerKey, number> = {}
  const attended: Record<PlayerKey, number> = {}

  for (const game of games) {
    for (const p of Object.keys(attended)) if (!game.players.includes(p)) attended[p] = 0
    for (const p of game.players) {
      played[p] = (played[p] ?? 0) + 1
      attended[p] = (attended[p] ?? 0) + 1
      if (played[p] === 100) award('centurion', p, game.seq)
      if (attended[p] === 50) award('everpresent', p, game.seq)

      if (game.winners.includes(p)) {
        if ((drought[p] ?? 0) >= 10) award('wanderer', p, game.seq)
        drought[p] = 0
        winRun[p] = (winRun[p] ?? 0) + 1
        if (winRun[p] === 5) award('dynasty', p, game.seq)
        if (game.players.length === 6) award('gladiator', p, game.seq)
        if ((book.pregameOdds[game.id]?.[p] ?? 1) < 0.15) award('odds', p, game.seq)
        const leader = book.leaderBefore[game.id]
        if (leader && leader !== p && game.players.includes(leader)) award('slayer', p, game.seq)
        if (game.date && localHour(game.date) >= 1 && localHour(game.date) < 6) award('owl', p, game.seq)
        if (game.players.length >= 4 && game.seconds.length === game.players.length - 1) award('medals', p, game.seq)
      } else {
        winRun[p] = 0
        drought[p] = (drought[p] ?? 0) + 1
        if (drought[p] === 20) award('tourist', p, game.seq)
      }

      if (game.seconds.includes(p)) {
        secondRun[p] = (secondRun[p] ?? 0) + 1
        secondsTotal[p] = (secondsTotal[p] ?? 0) + 1
        if (secondRun[p] === 3) award('surfer', p, game.seq)
        if (secondsTotal[p] === 50) award('bridesmaid', p, game.seq)
      } else {
        secondRun[p] = 0
      }
    }
  }

  for (const night of nights(games)) {
    const last = night.games[night.games.length - 1]
    if (night.sweep) award('sweep', night.mvp, last.seq)
    for (const [p, wins] of Object.entries(night.wins)) if (wins >= 3) award('hattrick', p, last.seq)
  }

  return DEFINITIONS.map((def) => ({
    ...def,
    holders: [...(earned.get(def.id)?.values() ?? [])].sort((a, b) => b.count - a.count || b.lastSeq - a.lastSeq),
  }))
}
