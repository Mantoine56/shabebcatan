import { describe, expect, it } from 'vitest'
import type { StoredGame } from '../engine/types'
import { newPlayerKey, resolvePlayer, rosterKeys, type RosterDoc } from './roster'
import { isSafeKey } from '../engine/unify'
import { changedFields, explain, gameFields, newGameId } from './store'

const stored: StoredGame = { id: 'g', date: '2026-12-01T02:00:00.000Z', players: ['Antoine', 'Jeff', 'Nick', 'Don Jon'], winner: 'Jeff', secondPlaces: ['Nick'] }

describe('changedFields', () => {
  it('writes only what the edit touches', () => {
    expect(changedFields(stored, { verified: true })).toEqual({ verified: true })
    expect(changedFields(stored, { note: 'what a game' })).toEqual({ note: 'what a game' })
    expect(changedFields(stored, {})).toEqual({})
    expect(changedFields(stored, { players: stored.players, winner: 'Jeff', secondPlaces: ['Nick'], secondRecorded: true })).toEqual({ secondRecorded: true })
  })

  it('does not put back a result someone else corrected', () => {
    // Another phone already changed the winner to Antoine; this stale phone only confirms the game.
    const corrected = { ...stored, winner: 'Antoine' }
    expect(changedFields(corrected, { verified: true })).not.toHaveProperty('winner')
  })

  it('keeps the winner out of second place', () => {
    expect(changedFields(stored, { winner: 'Nick' })).toEqual({ winner: 'Nick', secondPlaces: [] })
    const doubled = { ...stored, winner: 'Nick', secondPlaces: ['Nick', 'Jeff'] }
    expect(changedFields(doubled, { secondPlaces: ['Nick', 'Jeff'] })).toEqual({ secondPlaces: ['Jeff'] })
  })

  it('drops seconds who are no longer at the table', () => {
    expect(changedFields(stored, { players: ['Antoine', 'Jeff', 'Don Jon'] })).toEqual({ players: ['Antoine', 'Jeff', 'Don Jon'], secondPlaces: [] })
  })
})

describe('gameFields', () => {
  it('builds a clean record', () => {
    const fields = gameFields({ players: ['A', 'B', 'C'], winner: 'A', secondPlaces: ['A', 'B', 'B', 'Z'], secondRecorded: true, date: '2026-12-01T02:00:00.000Z' })
    expect(fields).toEqual({ date: '2026-12-01T02:00:00.000Z', players: ['A', 'B', 'C'], winner: 'A', secondPlaces: ['B'], secondRecorded: true })
    expect(gameFields({ players: ['A', 'B', 'C'], winner: 'A', secondPlaces: [], secondRecorded: true }).secondRecorded).toBe(false)
  })
})

describe('roster', () => {
  it('survives malformed saved entries', () => {
    const doc = { Jeff: { name: 42, colour: 'red', glyph: 'laser', nickname: ['x'], retired: 'yes' }, Zed: null, Ann: 'text' } as unknown as RosterDoc
    expect(resolvePlayer('Jeff', doc)).toEqual({ key: 'Jeff', name: 'Jeff', colour: '#338ced', glyph: 'anchor', nickname: undefined, retired: false })
    expect(resolvePlayer('Zed', doc).name).toBe('Zed')
    expect(resolvePlayer('Ann', doc).name).toBe('Ann')
    expect(resolvePlayer('constructor', {}).name).toBe('constructor')
  })

  it('never hands out a key that would collide with a built-in', () => {
    for (const name of ['constructor', 'toString', '__proto__', 'hasOwnProperty', '__guest__']) {
      const key = newPlayerKey(name, [])
      expect(isSafeKey(key)).toBe(true)
      expect(rosterKeys({ [key]: { name } }, [])).toContain(key)
      expect(resolvePlayer(key, { [key]: { name } }).name).toBe(name)
    }
    expect(rosterKeys({ constructor: { name: 'x' } } as RosterDoc, ['toString'])).not.toContain('constructor')
    expect(newPlayerKey('Jeff', ['jeff'])).toBe('Jeff 2')
  })
})

describe('saving', () => {
  it('makes ids the rules will accept', () => {
    const ids = new Set(Array.from({ length: 200 }, newGameId))
    expect(ids.size).toBe(200)
    expect([...ids].every((id) => /^[A-Za-z0-9]{20}$/.test(id))).toBe(true)
  })

  it('has something to say for every failure and nothing for a success', () => {
    expect(explain('saved')).toBeNull()
    expect(explain('unchanged')).toBeNull()
    expect(explain('needs-key')).toBeNull()
    for (const result of ['conflict', 'offline', 'busy', 'failed'] as const) expect(explain(result)).toMatch(/\w/)
  })
})

describe('editing the oddly stored game', () => {
  const doubled: StoredGame = { id: 'odd', date: '2024-12-28T04:28:36.830Z', players: ['Antoine', 'Roudy', 'Nick', 'Don Jon'], winner: 'Roudy', secondPlaces: ['Roudy', 'Nick'] }

  it('leaves its result alone for a note', () => {
    expect(changedFields(doubled, { note: 'hello' })).toEqual({ note: 'hello' })
  })

  it('saves the second place the sheet shows when the winner changes', () => {
    // The sheet shows only Nick as second. Changing the winner sends that as it stands.
    expect(changedFields(doubled, { winner: 'Don Jon', secondPlaces: ['Nick'] })).toEqual({ winner: 'Don Jon', secondPlaces: ['Nick'] })
  })
})
