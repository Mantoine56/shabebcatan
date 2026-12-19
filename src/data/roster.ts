import type { PlayerKey } from '../engine/types'
import { isSafeKey } from '../engine/unify'

export const GLYPHS = [
  'wheat', 'brick', 'tree', 'mountain', 'anchor', 'sailboat', 'castle', 'sun', 'moon', 'star', 'axe', 'fish',
  'compass', 'flame', 'shield', 'dice', 'crown', 'skull', 'swords', 'gem', 'feather', 'bird', 'rabbit', 'cat',
  'dog', 'squirrel', 'turtle', 'snail', 'rat', 'ghost', 'rocket', 'pickaxe', 'beer', 'pizza', 'banana', 'bone',
] as const
export type Glyph = (typeof GLYPHS)[number]

/**
 * Player colours. The first eight are a colour-blind-checked set for dark backgrounds; the last four
 * are extras for bigger rosters. A colour is never the only cue: it always sits next to a name or crest.
 */
export const COLOURS = [
  '#d28e05', '#eb6263', '#338ced', '#00a888', '#0aac23', '#9887ef',
  '#e24d8b', '#e76624', '#8FA3B5', '#9CCB6B', '#C9B28B', '#E58CA6',
] as const

export interface Player {
  key: PlayerKey
  name: string
  colour: string
  glyph: Glyph
  /** Shown in quotes on the player card. */
  nickname?: string
  /** Hidden from the log-a-game picker; history is untouched. */
  retired?: boolean
}

/** What is stored in Firestore at config/roster: only what differs from the defaults. */
export type RosterDoc = Record<PlayerKey, Partial<Omit<Player, 'key'>>>

const FOUNDERS: Record<PlayerKey, Pick<Player, 'colour' | 'glyph'>> = {
  Antoine: { colour: '#d28e05', glyph: 'crown' },
  'Don Jon': { colour: '#eb6263', glyph: 'castle' },
  Jeff: { colour: '#338ced', glyph: 'anchor' },
  Nick: { colour: '#00a888', glyph: 'swords' },
  Chadi: { colour: '#0aac23', glyph: 'tree' },
  Roudy: { colour: '#9887ef', glyph: 'flame' },
  Mario: { colour: '#e24d8b', glyph: 'star' },
  Mike: { colour: '#e76624', glyph: 'axe' },
  Roy: { colour: '#8FA3B5', glyph: 'mountain' },
  Phuong: { colour: '#9CCB6B', glyph: 'feather' },
}

function hash(text: string): number {
  let h = 0
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return h
}

const text = (value: unknown, max: number): string | undefined => (typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined)

/**
 * A full player record for any key: saved details over founder defaults over a stable fallback.
 * Saved details are checked field by field, so a malformed roster entry cannot break a screen.
 */
export function resolvePlayer(key: PlayerKey, doc: RosterDoc): Player {
  const entry: unknown = Object.hasOwn(doc, key) ? doc[key] : undefined
  const saved = (typeof entry === 'object' && entry !== null ? entry : {}) as Record<string, unknown>
  const founder = Object.hasOwn(FOUNDERS, key) ? FOUNDERS[key] : undefined
  const colour = typeof saved.colour === 'string' && /^#[0-9a-f]{6}$/i.test(saved.colour) ? saved.colour : undefined
  const glyph = GLYPHS.find((g) => g === saved.glyph)
  return {
    key,
    name: text(saved.name, 24) ?? key,
    colour: colour ?? founder?.colour ?? COLOURS[hash(key) % COLOURS.length],
    glyph: glyph ?? founder?.glyph ?? GLYPHS[hash(key) % GLYPHS.length],
    nickname: text(saved.nickname, 32),
    retired: saved.retired === true,
  }
}

/** Everyone the app knows about: the founders, anyone saved in the roster, anyone in a game. */
export function rosterKeys(doc: RosterDoc, inGames: Iterable<PlayerKey>): PlayerKey[] {
  return [...new Set([...Object.keys(FOUNDERS), ...Object.keys(doc), ...inGames])].filter(isSafeKey)
}

/** A key for a new player: their name, made unique against existing keys. */
export function newPlayerKey(name: string, existing: PlayerKey[]): PlayerKey {
  const typed = name.trim().replace(/\s+/g, ' ')
  // "constructor", "__guest__" and friends cannot be used as a key, though they are fine as a display name.
  const prefixed = `player ${typed}`
  const base = isSafeKey(typed) ? typed : isSafeKey(prefixed) ? prefixed : `player ${Date.now().toString(36)}`
  const taken = new Set(existing.map((k) => k.toLowerCase()))
  if (!taken.has(base.toLowerCase())) return base
  let n = 2
  while (taken.has(`${base} ${n}`.toLowerCase())) n++
  return `${base} ${n}`
}
