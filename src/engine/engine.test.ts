import { describe, expect, it } from 'vitest'
import fixture from '../../fixtures/live-2026-12-18.json'
import { LEGACY } from '../data/legacy'
import { frontPage } from './headlines'
import { buildLeague, isProvisional, peak, spr } from './league'
import { MU0, SIGMA0, moneyline, rateGame, winOdds, type Skill } from './rating'
import { rivalry } from './rivalries'
import { allSeasons, playersOfTheMonth, pointsTable } from './seasons'
import { inScope, leagueWinStreaks, lineupKey, nightOf, seasons, tally } from './stats'
import type { Game, StoredGame } from './types'
import { isSafeKey, isSoundGame, legacyAggregate, readGame, unify } from './unify'
import { wrapped } from './wrapped'

const legacy = LEGACY
const stored = fixture.games as unknown as StoredGame[]
const games = unify(legacy, stored)
const league = buildLeague(games)
const fresh = (): Skill => ({ mu: MU0, sigma: SIGMA0 })
const game = (over: Partial<Game>): Game => ({
  id: 'g', seq: 1, era: 'app', date: null, players: ['a', 'b', 'c', 'd'], winners: ['a'], seconds: ['b'], secondRecorded: true, flags: [], ...over,
})

describe('history', () => {
  it('reproduces the live aggregate document exactly', () => {
    expect(legacyAggregate(legacy, stored)).toEqual(fixture.aggregate)
  })

  it('unifies 260 scrolls and 202 app games in order', () => {
    expect(games).toHaveLength(462)
    expect(games.map((g) => g.seq)).toEqual(games.map((_, i) => i + 1))
    expect(games.filter((g) => g.era === 'scrolls')).toHaveLength(260)
    expect(games.every((g) => g.winners.length >= 1 && g.winners.every((w) => g.players.includes(w)))).toBe(true)
    expect(games.every((g) => g.seconds.every((s) => !g.winners.includes(s)))).toBe(true)
  })

  it('flags the known data problems without dropping them', () => {
    expect(league.issues.filter((g) => g.flags.includes('winner-also-second')).map((g) => g.id)).toEqual(['YTONYQByJKWbRoFPsbQm'])
    expect(league.issues.filter((g) => g.flags.includes('possible-duplicate'))).toHaveLength(2)
  })

  it('leaves deleted games out', () => {
    const withDeleted = stored.map((g, i) => (i === 0 ? { ...g, deletedAt: '2026-12-18T00:00:00Z' } : g))
    expect(unify(legacy, withDeleted)).toHaveLength(461)
  })
})

describe('counting stats', () => {
  it('splits co-wins so league wins equal games played', () => {
    const lines = Object.values(league.lines)
    expect(lines.reduce((sum, l) => sum + l.wins, 0)).toBeCloseTo(462, 6)
    expect(lines.reduce((sum, l) => sum + l.expected, 0)).toBeCloseTo(462, 6)
    expect(lines.reduce((sum, l) => sum + l.wae, 0)).toBeCloseTo(0, 6)
  })

  it('matches the hand-checked totals', () => {
    expect(league.lines['Antoine'].games).toBe(444)
    expect(league.lines['Antoine'].winCredits).toBe(136)
    expect(league.lines['Antoine'].bestWinStreak.length).toBe(6)
    expect(league.lines['Don Jon'].bestSecondStreak.length).toBe(7)
    expect(league.lines['Mike'].worstDrought.length).toBe(20)
    expect(league.lines['Roudy'].seconds).toBe(33) // 34 in the old totals, which double-count one game
  })

  it('scopes by era and season', () => {
    expect(inScope(games, 'app')).toHaveLength(202)
    expect(seasons(games)).toEqual([2026, 2025, 2024])
    expect(inScope(games, 2024).length + inScope(games, 2025).length + inScope(games, 2026).length).toBe(202)
    expect(Object.keys(tally(inScope(games, 2026)))).not.toContain('Roy')
  })

  it('counts a game after midnight for the night before', () => {
    expect(nightOf('2024-09-23T01:51:32.851Z')).toBe('2024-09-22')
    expect(nightOf('2025-01-01T04:30:00.000Z')).toBe('2024-12-31')
  })

  it('finds league-wide win streaks', () => {
    expect(leagueWinStreaks(games)!.best.length).toBeGreaterThanOrEqual(4)
  })
})

describe('rating', () => {
  it('rewards the winner, then second, and treats the unknown tail alike', () => {
    const after = rateGame(game({}), fresh)
    expect(after.a.mu).toBeGreaterThan(after.b.mu)
    expect(after.b.mu).toBeGreaterThan(after.c.mu)
    expect(after.c.mu).toBeCloseTo(after.d.mu, 10)
    expect(after.a.mu).toBeGreaterThan(MU0)
    expect(after.c.mu).toBeLessThan(MU0)
    expect(after.a.sigma).toBeLessThan(SIGMA0)
  })

  it('conserves rating among equals', () => {
    const after = rateGame(game({}), fresh)
    expect(Object.values(after).reduce((sum, s) => sum + s.mu - MU0, 0)).toBeCloseTo(0, 8)
  })

  it('does not punish the tail for an order nobody recorded', () => {
    const known = rateGame(game({}), fresh)
    const unknown = rateGame(game({ seconds: [], secondRecorded: false }), fresh)
    expect(unknown.b.mu).toBeCloseTo(unknown.c.mu, 10)
    expect(unknown.a.mu).toBeLessThan(known.a.mu + 1e-9)
  })

  it('pays more for beating a stronger table', () => {
    const strong = (p: string): Skill => (p === 'a' ? fresh() : { mu: 30, sigma: 3 })
    const weak = (p: string): Skill => (p === 'a' ? fresh() : { mu: 20, sigma: 3 })
    expect(rateGame(game({}), strong).a.mu).toBeGreaterThan(rateGame(game({}), weak).a.mu)
  })

  it('shares a tied tier', () => {
    const after = rateGame(game({ seconds: ['b', 'c'] }), fresh)
    expect(after.b.mu).toBeCloseTo(after.c.mu, 10)
    expect(after.b.mu).toBeGreaterThan(after.d.mu)
  })

  it('gives odds that sum to one and favour the stronger player', () => {
    const odds = winOdds(['a', 'b', 'c'], (p) => (p === 'a' ? { mu: 30, sigma: 2 } : fresh()))
    expect(odds.a + odds.b + odds.c).toBeCloseTo(1, 10)
    expect(odds.a).toBeGreaterThan(odds.b)
    expect(moneyline(0.25)).toBe('+300')
    expect(moneyline(0.6)).toBe('-150')
  })

  it('replays the real history without drifting or inflating', () => {
    const mus = Object.values(league.book.skills).map((s) => s.mu)
    expect(mus.every(Number.isFinite)).toBe(true)
    const mean = mus.reduce((a, b) => a + b, 0) / mus.length
    expect(Math.abs(mean - MU0)).toBeLessThan(1.5)
    expect(isProvisional(league, 'Phuong')).toBe(true)
    expect(league.ranking.at(-1)).toBe('Phuong')
    expect(spr(league, league.ranking[0])).toBeGreaterThan(1500)
  })
})

describe('stories', () => {
  it('has a rivalry record that adds up', () => {
    const r = rivalry(games, 'Antoine', 'Nick')
    expect(r.shared).toBe(224)
    expect(r.aRateWith).toBeLessThan(r.aRateWithout!)
    expect(r.swing).toBeLessThan(0)
  })

  it('tracks an unbroken line of belt holders', () => {
    expect(league.reigns.length).toBeGreaterThan(50)
    expect(league.active.has(league.reigns.at(-1)!.holder)).toBe(true)
    expect(league.belts.find((b) => b.id === 'lineal')!.holder).toBe(league.reigns.at(-1)!.holder)
    expect(league.belts.find((b) => b.id === 'crown')!.holder).toBe(league.ranking[0])
  })

  it('prints a front page for every game', () => {
    for (const g of games) {
      const page = frontPage(league.stories[g.id], (p) => p)
      expect(page.headline.length).toBeGreaterThan(5)
      expect(`${page.headline} ${page.deck} ${page.briefs.join(' ')}`).not.toMatch(/undefined|null|NaN/)
    }
  })

  it('prints the four-silver-medals headline for the game that earned it', () => {
    const g = games.find((x) => x.date === '2026-04-21T02:04:46.873Z')!
    expect(frontPage(league.stories[g.id], (p) => p).headline).toBe('Roudy wins. Everyone else comes second.')
  })

  it('builds a year in review for each season', () => {
    for (const season of seasons(games)) {
      const cards = wrapped(league, season, (p) => p)
      expect(cards.length).toBeGreaterThanOrEqual(5)
      expect(cards.map((c) => `${c.title} ${c.body}`).join(' ')).not.toMatch(/undefined|null|NaN/)
    }
  })
})

describe('seasons', () => {
  it('scores a point per opponent beaten, and one for second', () => {
    const table = pointsTable([
      game({ id: 'x', players: ['a', 'b', 'c', 'd', 'e', 'f'], winners: ['a'], seconds: ['b'] }),
      game({ id: 'y', players: ['a', 'b', 'c'], winners: ['b'], seconds: ['a'] }),
    ])
    expect(table.slice(0, 2).map((r) => [r.player, r.points])).toEqual([['a', 6], ['b', 3]])
    expect(table.slice(2).every((r) => r.points === 0)).toBe(true)
  })

  it('names a leader for every season and keeps the current one open', () => {
    const all = allSeasons(games, new Date('2026-12-18T12:00:00Z'))
    expect(all.map((s) => s.season)).toEqual([2026, 2025, 2024])
    expect(all[0].live).toBe(true)
    expect(all[0].daysLeft).toBe(14)
    expect(all[1].live).toBe(false)
    expect(all.every((s) => s.awards[0].id === 'champion')).toBe(true)
    expect(all.reduce((n, s) => n + s.games, 0)).toBe(202)
  })

  it('picks a player of the month', () => {
    const months = playersOfTheMonth(games)
    expect(months.length).toBeGreaterThan(15)
    expect(months.every((m) => /^\d{4}-\d{2}$/.test(m.month) && m.points > 0)).toBe(true)
  })
})

describe('review fixes', () => {
  it('leaves unreadable stored games out instead of crashing', () => {
    const good = stored[0]
    const bad = [
      { ...good, id: 'bad-date', date: 'last Tuesday' },
      { ...good, id: 'bad-dupe', players: [good.players[0], good.players[0], good.players[1]] },
      { ...good, id: 'bad-proto', players: ['constructor', 'toString', '__proto__'], winner: 'constructor', secondPlaces: [] },
      { ...good, id: 'bad-size', players: good.players.slice(0, 2) },
      { ...good, id: 'bad-winner', winner: 'Nobody' },
      { id: 'bad-empty' },
      null,
    ] as unknown as StoredGame[]
    expect(bad.some(isSoundGame)).toBe(false)
    expect(stored.every(isSoundGame)).toBe(true)
    const mixed = unify(legacy, [...stored, ...bad])
    expect(mixed).toHaveLength(462)
    expect(() => buildLeague(mixed)).not.toThrow()
    expect(legacyAggregate(legacy, [...stored, ...bad])).toEqual(fixture.aggregate)
  })

  it('drops fields it cannot trust and ids it must not accept', () => {
    const good = stored[0]
    const odd = readGame({ ...good, note: { not: 'text' }, verified: 'yes', secondRecorded: 'true', updatedAt: 5, deletedAt: 0, extra: 'field' })!
    expect(odd).toEqual({ id: good.id, date: good.date, players: good.players, winner: good.winner, secondPlaces: good.secondPlaces })
    expect(readGame({ ...good, note: 'x'.repeat(500) })!.note).toHaveLength(200)
    expect(readGame({ ...good, id: 'scroll-001' })).toBeNull()
    expect(readGame({ ...good, players: ['__guest__', ...good.players.slice(1)], winner: good.players[1] })).toBeNull()
    expect(['constructor', 'toString', '__proto__', '__guest__', '   ', '', 'x'.repeat(61), 7].some(isSafeKey)).toBe(false)
    expect(['Don Jon', 'player constructor', 'player __guest__', 'Zoë'].every(isSafeKey)).toBe(true)
    expect(['\u00a0', '\u2003\u2003'].some(isSafeKey)).toBe(false)
    expect(lineupKey(['A', 'B|C', 'D'])).not.toBe(lineupKey(['A', 'B', 'C', 'D']))
    expect(lineupKey(['B', 'A', 'C'])).toBe(lineupKey(['C', 'B', 'A']))
    // A stored game that claims a scroll id must not take over that scroll's story.
    const league2 = buildLeague(unify(legacy, [...stored, { ...good, id: 'scroll-001', winner: good.players[0] } as StoredGame]))
    expect(league2.games).toHaveLength(462)
    expect(league2.stories['scroll-001'].winner).toBe(league.stories['scroll-001'].winner)
  })

  it('rebuilds the old totals with removed games left out', () => {
    const removed = stored.map((g, i) => (i === 0 ? { ...g, deletedAt: '2026-12-18T00:00:00.000Z' } : g))
    const totals = legacyAggregate(legacy, removed)
    for (const p of stored[0].players) expect(totals[p].totalGames).toBe(fixture.aggregate[p as keyof typeof fixture.aggregate].totalGames - 1)
  })

  it('keeps the 6 a.m. night cutoff on the days the clocks change', () => {
    expect(nightOf('2026-03-08T10:30:00.000Z')).toBe('2026-03-08') // 06:30 in Toronto, after the spring change
    expect(nightOf('2026-03-08T09:30:00.000Z')).toBe('2026-03-07') // 05:30
    expect(nightOf('2026-11-01T10:30:00.000Z')).toBe('2026-10-31') // 05:30, after the autumn change
    expect(nightOf('2026-11-01T11:30:00.000Z')).toBe('2026-11-01') // 06:30
  })

  it('closes the season by the league clock, not the viewer\'s', () => {
    const lateOnNewYearsEve = new Date('2027-01-01T04:30:00.000Z') // 23:30 on Dec 31 in Toronto
    expect(allSeasons(games, lateOnNewYearsEve)[0].live).toBe(true)
    expect(allSeasons(games, lateOnNewYearsEve)[0].daysLeft).toBe(1)
    expect(allSeasons(games, new Date('2027-01-01T12:00:00.000Z'))[0].live).toBe(false)
  })

  it('carries a shared win forward in league-wide streaks', () => {
    const run = leagueWinStreaks([
      game({ id: '1', seq: 1, winners: ['a', 'b'], seconds: [] }),
      game({ id: '2', seq: 2, winners: ['b'], seconds: ['a'] }),
    ])!
    expect(run.best).toMatchObject({ player: 'b', length: 2 })
  })

  it('never reports a peak a player did not reach', () => {
    for (const p of league.ranking) {
      const settled = league.book.history[p].slice(9).map((h) => h.spr)
      if (settled.length) expect(peak(league, p)).toBe(Math.round(Math.max(...settled)))
      else expect(peak(league, p)).toBe(spr(league, p))
    }
    expect(peak(league, 'Mike')).toBeLessThan(1500)
  })

  it('says so when a win was shared', () => {
    const shared = games.filter((g) => g.winners.length > 1)
    expect(shared).toHaveLength(3)
    for (const g of shared) {
      const page = frontPage(league.stories[g.id], (p) => p)
      expect(page.headline).toContain('share the win')
      for (const w of g.winners) expect(page.headline).toContain(w)
    }
  })

  it('prints table records that add up', () => {
    for (const g of games) {
      const brief = frontPage(league.stories[g.id], (p) => p).briefs.find((b) => b.startsWith('This exact table'))
      if (!brief) continue
      const [, met, rest] = brief.match(/met (\d+) times: (.*)\.$/)!
      const wins = [...rest.matchAll(/ (\d+(?:\.\d)?)(?:,|$)/g)].reduce((sum, m) => sum + Number(m[1]), 0)
      expect(wins).toBeCloseTo(Number(met), 6)
    }
  })

  it('crowns the same season leader in the year in review as on the seasons page', () => {
    const a = (id: string, players: string[], winner: string): StoredGame => ({ id, date: `2030-02-0${id}T02:00:00.000Z`, players, winner, secondPlaces: [] })
    const season = unify([], [a('1', ['A', 'C', 'D'], 'A'), a('2', ['A', 'C', 'D'], 'A'), a('3', ['A', 'B', 'C', 'D', 'E', 'F'], 'B')])
    const small = buildLeague(season)
    const today = new Date('2031-06-01T12:00:00.000Z')
    expect(allSeasons(season, today)[0].table[0].player).toBe('B')
    const card = wrapped(small, 2030, (p) => p, today).find((c) => c.id === 'champion')!
    expect(card.title).toBe('B')
    expect(card.kicker).toBe('Season champion')
    expect(wrapped(league, 2026, (p) => p, new Date('2026-12-18T12:00:00Z')).find((c) => c.id === 'champion')!.kicker).toBe('Leading the title race')
  })

  it('has no rivalry rate for a pair who have never played apart', () => {
    expect(rivalry(games, 'Phuong', 'Antoine').aRateWithout).toBeNull()
  })

  it('stays finite at absurd ratings', () => {
    const after = rateGame(game({}), () => ({ mu: 6500, sigma: 1.5 }))
    expect(Object.values(after).every((s) => Number.isFinite(s.mu) && Number.isFinite(s.sigma))).toBe(true)
    const odds = winOdds(['a', 'b', 'c'], () => ({ mu: 6500, sigma: 1.5 }))
    expect(odds.a).toBeCloseTo(1 / 3, 10)
    // One runaway leader must not round everyone behind them down to nothing.
    const lopsided = rateGame(game({ players: ['a', 'b', 'c'], winners: ['a'], seconds: ['b'] }), (p) => ({ mu: p === 'a' ? 6500 : 25, sigma: 1.5 }))
    expect(Object.values(lopsided).every((s) => Number.isFinite(s.mu) && Number.isFinite(s.sigma))).toBe(true)
    expect(lopsided.b.mu).toBeGreaterThan(lopsided.c.mu)
  })
})
