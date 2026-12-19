import type { League } from './league'
import { moneyline } from './rating'
import { rivalry } from './rivalries'
import { seasonSummary } from './seasons'
import { fmt, inScope, lineups, nights, tally } from './stats'
import type { PlayerKey } from './types'

export interface WrappedCard {
  id: string
  kicker: string
  /** The big line: usually a player name or a number. */
  title: string
  body: string
  player?: PlayerKey
}

type Names = (player: PlayerKey) => string

const monthName = (ym: string) => new Date(`${ym}-15T12:00:00Z`).toLocaleString('en', { month: 'long' })

/** The year in review, as a deck of cards. Empty when the season has no games. */
export function wrapped(league: League, season: number, name: Names, today = new Date()): WrappedCard[] {
  const games = inScope(league.games, season)
  if (games.length === 0) return []
  const lines = Object.values(tally(games))
  const seasonNights = nights(games)
  const cards: WrappedCard[] = []
  const most = <T,>(items: T[], score: (t: T) => number) => items.reduce((best, item) => (score(item) > score(best) ? item : best))

  const byMonth = new Map<string, number>()
  for (const night of seasonNights) byMonth.set(night.day.slice(0, 7), (byMonth.get(night.day.slice(0, 7)) ?? 0) + night.games.length)
  const [busyMonth, busyGames] = most([...byMonth.entries()], ([, n]) => n)
  cards.push({
    id: 'season',
    kicker: `The ${season} season`,
    title: `${games.length} games`,
    body: `Played across ${seasonNights.length} nights. ${monthName(busyMonth)} was the busiest month with ${busyGames} games.`,
  })

  // The same title the Seasons page awards: most season points, and still open until the year ends.
  const summary = seasonSummary(league.games, season, today)
  const top = summary.table[0]
  const champion = lines.find((l) => l.player === top.player)!
  cards.push({
    id: 'champion',
    kicker: summary.live ? 'Leading the title race' : 'Season champion',
    title: name(champion.player),
    body: `${fmt(top.points)} points from ${fmt(champion.wins)} wins in ${champion.games} games (${Math.round(champion.winPct * 100)}%), ${champion.wae >= 0 ? '+' : ''}${champion.wae.toFixed(1)} wins against what their seats were worth.${summary.live ? ` ${summary.daysLeft} days left.` : ''}`,
    player: champion.player,
  })

  const climbs = lines
    .filter((l) => l.games >= 8)
    .map((l) => {
      const history = league.book.history[l.player]
      const during = history.filter((h) => h.seq >= games[0].seq && h.seq <= games[games.length - 1].seq)
      const before = history.filter((h) => h.seq < games[0].seq).at(-1)?.spr ?? 1500
      return { player: l.player, change: (during.at(-1)?.spr ?? before) - before }
    })
  if (climbs.length > 0) {
    const climber = most(climbs, (c) => c.change)
    const faller = most(climbs, (c) => -c.change)
    if (climber.change > 0) {
      cards.push({ id: 'climber', kicker: 'Biggest climber', title: name(climber.player), body: `Up ${Math.round(climber.change)} rating points over the season.`, player: climber.player })
    }
    if (faller.change < 0 && faller.player !== climber.player) {
      cards.push({ id: 'faller', kicker: 'Rough year', title: name(faller.player), body: `Down ${Math.round(-faller.change)} rating points. There is always next season.`, player: faller.player })
    }
  }

  const marathon = most(seasonNights, (n) => n.games.length)
  if (marathon.games.length >= 3) {
    cards.push({
      id: 'marathon',
      kicker: 'Longest night',
      title: `${marathon.games.length} games`,
      body: `On ${new Date(`${marathon.day}T12:00:00Z`).toLocaleDateString('en', { month: 'long', day: 'numeric' })}. ${name(marathon.mvp)} won ${marathon.wins[marathon.mvp]} of them${marathon.sweep ? ', which is all of them' : ''}.`,
      player: marathon.mvp,
    })
  }

  const drought = most(lines, (l) => l.worstDrought.length)
  if (drought.worstDrought.length >= 6) {
    cards.push({
      id: 'drought',
      kicker: 'Longest drought',
      title: name(drought.player),
      body: `${drought.worstDrought.length} games in a row without a win. The robber sends his regards.`,
      player: drought.player,
    })
  }

  const silver = most(lines, (l) => l.seconds)
  if (silver.seconds >= 5) {
    cards.push({ id: 'silver', kicker: 'Bridesmaid of the year', title: name(silver.player), body: `${silver.seconds} second places. So close, ${silver.seconds} times.`, player: silver.player })
  }

  const regulars = lines.filter((l) => l.games >= 10).map((l) => l.player)
  let fiercest: ReturnType<typeof rivalry> | null = null
  for (let i = 0; i < regulars.length; i++) {
    for (let j = i + 1; j < regulars.length; j++) {
      const pair = rivalry(games, regulars[i], regulars[j])
      const closeness = pair.shared - Math.abs(pair.aWins - pair.bWins) * 3
      if (!fiercest || closeness > fiercest.shared - Math.abs(fiercest.aWins - fiercest.bWins) * 3) fiercest = pair
    }
  }
  if (fiercest && fiercest.shared >= 10) {
    cards.push({
      id: 'rivalry',
      kicker: 'Rivalry of the year',
      title: `${name(fiercest.a)} v ${name(fiercest.b)}`,
      body: `${fiercest.shared} games together: ${name(fiercest.a)} won ${fiercest.aWins}, ${name(fiercest.b)} won ${fiercest.bWins}.`,
    })
  }

  const table = lineups(games)[0]
  if (table && table.games >= 4) {
    const standings = Object.entries(table.wins).sort((a, b) => b[1] - a[1]).map(([p, w]) => `${name(p)} ${fmt(w)}`).join(', ')
    cards.push({ id: 'table', kicker: 'Table of the year', title: table.players.map(name).join(' · '), body: `Sat down together ${table.games} times. Wins: ${standings}.` })
  }

  const upset = most(games, (g) => -league.stories[g.id].odds)
  const story = league.stories[upset.id]
  if (story.odds < 0.2) {
    cards.push({
      id: 'upset',
      kicker: 'Upset of the year',
      title: name(story.winner),
      body: `Won game ${upset.seq} at ${moneyline(story.odds)}, a ${Math.round(story.odds * 100)}% chance against ${upset.players.filter((p) => p !== story.winner).map(name).join(', ')}.`,
      player: story.winner,
    })
  }

  return cards
}
