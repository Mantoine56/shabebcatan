import type { PlayerKey, StoredGame } from '../engine/types'
import { readGame } from '../engine/unify'
import type { RosterDoc } from './roster'
import { BaseStore, changedFields, gameFields, readSaved, writeSaved, type NewGame, type SaveResult, type Store } from './store'

const KEY = 'shabeb.sandbox.v1'

interface Saved {
  games: StoredGame[]
  roster: RosterDoc
}

/**
 * A private copy of the league kept in this browser. Used for local development, preview links
 * and trying the app out (add ?sandbox to the URL): everything works, nothing reaches the real league.
 */
export class SandboxStore extends BaseStore implements Store {
  constructor() {
    super({ games: [], roster: {}, ready: false, mode: 'sandbox', synced: true, skipped: 0, needsCrewKey: false, error: null })
    void this.load()
  }

  private async load(): Promise<void> {
    const saved = readSaved<Saved>(KEY)
    if (saved && Array.isArray(saved.games)) return this.commit({ games: saved.games, roster: saved.roster ?? {} })
    const fixture = await import('../../fixtures/live-2026-12-18.json')
    this.commit({ games: fixture.games as unknown as StoredGame[], roster: {} })
  }

  private commit(next: Saved): void {
    const games = next.games.map(readGame).filter((g): g is StoredGame => g !== null)
    writeSaved(KEY, { games, roster: next.roster })
    this.set({ games, roster: next.roster, skipped: next.games.length - games.length, ready: true })
  }

  private change(id: string, fieldsFor: (game: StoredGame) => Partial<StoredGame>, seen?: StoredGame): SaveResult {
    const current = this.data.games.find((g) => g.id === id)
    if (!current) return 'failed'
    const fields = fieldsFor(seen ?? current)
    if (Object.keys(fields).length === 0) return 'unchanged'
    this.commit({ games: this.data.games.map((g) => (g.id === id ? { ...g, ...fields, updatedAt: new Date().toISOString() } : g)), roster: this.data.roster })
    return 'saved'
  }

  async addGame(id: string, game: NewGame): Promise<SaveResult> {
    if (this.data.games.some((g) => g.id === id)) return 'saved'
    this.commit({ games: [...this.data.games, { id, ...gameFields(game) }], roster: this.data.roster })
    return 'saved'
  }

  async updateGame(id: string, patch: Partial<NewGame>, seen?: StoredGame): Promise<SaveResult> {
    return this.change(id, (base) => changedFields(base, patch), seen)
  }

  async removeGame(id: string): Promise<SaveResult> {
    return this.change(id, (base) => (base.deletedAt ? {} : { deletedAt: new Date().toISOString() }))
  }

  async restoreGame(id: string): Promise<SaveResult> {
    return this.change(id, (base) => (base.deletedAt ? { deletedAt: null } : {}))
  }

  async savePlayer(key: PlayerKey, changed: RosterDoc[PlayerKey]): Promise<SaveResult> {
    this.commit({ games: this.data.games, roster: { ...this.data.roster, [key]: { ...this.data.roster[key], ...changed } } })
    return 'saved'
  }

  async claimCrewKey(): Promise<boolean> {
    return true
  }

  /** Throws away sandbox changes and starts again from the snapshot. */
  static reset(): void {
    try {
      localStorage.removeItem(KEY)
    } catch {
      // Nothing saved, nothing to clear.
    }
  }
}
