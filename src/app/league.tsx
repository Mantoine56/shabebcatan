import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from 'react'
import { getStore } from '../data'
import { LEGACY } from '../data/legacy'
import { resolvePlayer, rosterKeys, type Player } from '../data/roster'
import type { LeagueData, Store } from '../data/store'
import { buildLeague, type League } from '../engine/league'
import type { PlayerKey } from '../engine/types'
import { unify } from '../engine/unify'

interface LeagueContext {
  data: LeagueData
  store: Store
  league: League
  /** Full details for any player key. */
  player: (key: PlayerKey) => Player
  name: (key: PlayerKey) => string
  /** Everyone the app knows, most games first. */
  roster: Player[]
}

const Context = createContext<LeagueContext | null>(null)

export function LeagueProvider({ children }: { children: ReactNode }) {
  const store = getStore()
  const data = useSyncExternalStore(store.subscribe, store.get)
  const league = useMemo(() => buildLeague(unify(LEGACY, data.games)), [data.games])
  const value = useMemo<LeagueContext>(() => {
    const cache = new Map<PlayerKey, Player>()
    const player = (key: PlayerKey) => {
      let p = cache.get(key)
      if (!p) cache.set(key, (p = resolvePlayer(key, data.roster)))
      return p
    }
    const roster = rosterKeys(data.roster, Object.keys(league.lines))
      .map(player)
      .sort((a, b) => (league.lines[b.key]?.games ?? 0) - (league.lines[a.key]?.games ?? 0))
    return { data, store, league, player, name: (key) => player(key).name, roster }
  }, [data, store, league])
  return <Context value={value}>{children}</Context>
}

export function useLeague(): LeagueContext {
  const value = useContext(Context)
  if (!value) throw new Error('useLeague must be used inside LeagueProvider')
  return value
}
