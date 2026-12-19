/** A player's stable key. For the original ten this is the name stored in every old game. */
export type PlayerKey = string

/** A game document exactly as it sits in the Firestore `games` collection. */
export interface StoredGame {
  id: string
  date: string
  players: PlayerKey[]
  winner: PlayerKey
  secondPlaces: PlayerKey[]
  /** false when the table did not track second place. Absent on games from the old app. */
  secondRecorded?: boolean
  note?: string
  /** Someone has looked at this game and confirmed it is real, so stop flagging it as a possible duplicate. */
  verified?: boolean
  updatedAt?: string
  deletedAt?: string | null
}

/** A game from stats.csv: finishing rank per player, no date. */
export interface LegacyGame {
  id: string
  line: number
  ranks: Record<PlayerKey, number>
}

export type GameFlag = 'winner-also-second' | 'possible-duplicate' | 'co-winners'

/** One game in the unified history, oldest first. */
export interface Game {
  id: string
  /** 1-based position in the full history. */
  seq: number
  era: 'scrolls' | 'app'
  /** ISO timestamp, or null for the undated scrolls. */
  date: string | null
  players: PlayerKey[]
  winners: PlayerKey[]
  seconds: PlayerKey[]
  /** false when nobody was recorded as second, so the runner-up is unknown rather than absent. */
  secondRecorded: boolean
  flags: GameFlag[]
  note?: string
}

export type Finish = 'W' | '2' | '-'

export function finishOf(game: Game, player: PlayerKey): Finish {
  if (game.winners.includes(player)) return 'W'
  if (game.seconds.includes(player)) return '2'
  return '-'
}
