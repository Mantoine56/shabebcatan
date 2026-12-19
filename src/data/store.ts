import type { PlayerKey, StoredGame } from '../engine/types'
import type { RosterDoc } from './roster'

export interface NewGame {
  players: PlayerKey[]
  winner: PlayerKey
  secondPlaces: PlayerKey[]
  /** false when the table did not track second place. */
  secondRecorded: boolean
  note?: string
  /** Marks a game that looked like a duplicate as genuinely played. */
  verified?: boolean
  /** Defaults to now. */
  date?: string
}

export interface LeagueData {
  /** Every stored game the app could read, including soft-deleted ones. Always what the server holds, never a guess. */
  games: StoredGame[]
  roster: RosterDoc
  /** false until the game list has loaded, from the server or from this device's saved copy. */
  ready: boolean
  /** 'live' is the real league; 'sandbox' is a private copy in this browser where nothing is saved for real. */
  mode: 'live' | 'sandbox'
  /** false when this is a saved copy and the server has not been heard from. */
  synced: boolean
  /** Stored games that were unreadable and left out. */
  skipped: number
  /** The last save was refused: this device has to be linked with the crew key first. */
  needsCrewKey: boolean
  /** Set when the league could not be loaded at all. */
  error: string | null
}

/**
 * How a save ended. Nothing is ever kept on the device to be sent later: 'saved' means the server
 * has it, and every other result means nothing was written and the user still has what they entered.
 */
export type SaveResult =
  | 'saved'
  | 'unchanged'
  /** Someone else changed the game first. */
  | 'conflict'
  /** No connection, or the server did not answer in time. */
  | 'offline'
  /** This device is not linked with the crew key. The crew-key prompt opens. */
  | 'needs-key'
  /** A save for the same game is still in progress. */
  | 'busy'
  | 'failed'

/** What to tell the user about a save that did not go through. null when nothing needs saying. */
export function explain(result: SaveResult): string | null {
  switch (result) {
    case 'conflict':
      return 'Someone else changed that game first, so nothing was saved. Have another look, then try again.'
    case 'offline':
      return 'No connection, so nothing was saved. Try again when this phone is back online.'
    case 'busy':
      return 'Still saving the last change to that. Give it a second.'
    case 'failed':
      return 'That did not save. Try again.'
    default:
      return null
  }
}

export interface Store {
  get(): LeagueData
  subscribe(listener: () => void): () => void
  /**
   * Saves a new game under the given id (from `newGameId`). Trying again with the same id after a
   * failure is safe: if an earlier attempt did get through, nothing is written twice.
   */
  addGame(id: string, game: NewGame): Promise<SaveResult>
  /**
   * Changes only the fields named in the patch. `seen` is the game as the user saw it when they
   * started editing (default: as it is now); if the stored game has changed since, nothing is written.
   */
  updateGame(id: string, patch: Partial<NewGame>, seen?: StoredGame): Promise<SaveResult>
  /** Soft delete: the game is hidden and can be restored. Its result is left exactly as it was. */
  removeGame(id: string): Promise<SaveResult>
  restoreGame(id: string): Promise<SaveResult>
  /** Saves the given fields of one player. */
  savePlayer(key: PlayerKey, changed: RosterDoc[PlayerKey]): Promise<SaveResult>
  /** Links this device using the shared crew key. Resolves false if the key is wrong. */
  claimCrewKey(key: string): Promise<boolean>
  dismissCrewKeyPrompt(): void
}

/** A fresh id for a new game: twenty letters and digits, the same shape Firestore generates. */
export function newGameId(): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
  return [...crypto.getRandomValues(new Uint8Array(20))].map((b) => alphabet[b % alphabet.length]).join('')
}

export function gameFields(game: NewGame): Omit<StoredGame, 'id'> {
  const seconds = game.secondRecorded ? [...new Set(game.secondPlaces)].filter((p) => p !== game.winner && game.players.includes(p)) : []
  return {
    date: game.date ?? new Date().toISOString(),
    players: game.players,
    winner: game.winner,
    secondPlaces: seconds,
    secondRecorded: seconds.length > 0,
    ...(game.note ? { note: game.note } : {}),
    ...(game.verified ? { verified: true } : {}),
  }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/**
 * The fields an edit actually changes. Untouched fields are not written, so an edit made from a
 * stale screen cannot put back an old value someone else has since corrected.
 */
export function changedFields(current: StoredGame, patch: Partial<NewGame>): Partial<StoredGame> {
  const fields: Partial<StoredGame> = {}
  if (patch.players && !same(patch.players, current.players)) fields.players = patch.players
  if (patch.winner !== undefined && patch.winner !== current.winner) fields.winner = patch.winner
  if (patch.secondPlaces || fields.winner !== undefined || fields.players) {
    const players = patch.players ?? current.players
    const winner = patch.winner ?? current.winner
    const seconds = [...new Set(patch.secondPlaces ?? current.secondPlaces)].filter((p) => p !== winner && players.includes(p))
    if (!same(seconds, current.secondPlaces)) fields.secondPlaces = seconds
    if (current.secondRecorded !== undefined || patch.secondRecorded !== undefined) {
      const recorded = seconds.length > 0
      if (recorded !== current.secondRecorded) fields.secondRecorded = recorded
    }
  }
  if (patch.note !== undefined && patch.note !== (current.note ?? '')) fields.note = patch.note
  if (patch.verified !== undefined && patch.verified !== (current.verified ?? false)) fields.verified = patch.verified
  if (patch.date !== undefined && patch.date !== current.date) fields.date = patch.date
  return fields
}

export abstract class BaseStore {
  protected data: LeagueData
  private listeners = new Set<() => void>()

  constructor(initial: LeagueData) {
    this.data = initial
  }

  get = (): LeagueData => this.data

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  dismissCrewKeyPrompt(): void {
    this.set({ needsCrewKey: false })
  }

  protected set(patch: Partial<LeagueData>): void {
    this.data = { ...this.data, ...patch }
    this.listeners.forEach((l) => l())
  }
}

/** Reads JSON from localStorage, treating anything unreadable as absent. */
export function readSaved<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

/** Writes JSON to localStorage. A full or blocked store is not worth failing over. */
export function writeSaved(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Private browsing or a full quota: the app still works, it just starts cold next time.
  }
}
