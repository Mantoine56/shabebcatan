import type { GameStory } from './league'
import { moneyline } from './rating'
import { fmt } from './stats'
import type { PlayerKey } from './types'

export interface FrontPage {
  /** Small label above the headline. */
  kicker: string
  headline: string
  /** The sentence under the headline. */
  deck: string
  /** Short stat-backed side notes, most interesting first. */
  briefs: string[]
}

type Names = (player: PlayerKey) => string

const ordinal = (n: number) => {
  const tail = n % 100
  if (tail >= 11 && tail <= 13) return `${n}th`
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`
}

const list = (names: string[]) =>
  names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`

/** Stable pick from a list, so a game always prints the same headline. */
function pick<T>(options: T[], seed: string): T {
  let h = 0
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return options[h % options.length]
}

/** The front page for one game. Every line is backed by something that happened. */
export function frontPage(story: GameStory, name: Names): FrontPage {
  const { game } = story
  const W = name(story.winner)
  const seconds = game.seconds.map(name)
  const others = game.players.filter((p) => !game.winners.includes(p)).map(name)
  const pct = Math.round(story.odds * 100)
  const lead = lede(story, name, W, seconds, others, pct)

  const briefs: string[] = []
  // The winner-specific notes below describe one player; a shared win has two, so they are left out.
  const solo = game.winners.length === 1
  const gain = Math.round(story.gain)
  if (solo && gain !== 0) briefs.push(`${W} ${gain > 0 ? 'gains' : 'loses'} ${Math.abs(gain)} rating points.`)
  if (story.lineup.games >= 5) {
    const standings = Object.entries(story.lineup.wins)
      .sort((a, b) => b[1] - a[1])
      .map(([p, w]) => `${name(p)} ${fmt(w)}`)
      .join(', ')
    briefs.push(`This exact table has now met ${story.lineup.games} times: ${standings}.`)
  }
  for (const run of story.silverRuns) briefs.push(`${name(run.player)} finishes second for the ${ordinal(run.run)} game running.`)
  for (const m of story.milestones) briefs.push(`It was ${name(m.player)}'s ${ordinal(m.games)} game.`)
  if (solo && story.streak >= 2 && !lead.used.includes('streak')) briefs.push(`${W} has won ${story.streak} in a row.`)
  if (solo && story.night && story.night.wins >= 2 && !lead.used.includes('night')) briefs.push(`That is ${story.night.wins} wins tonight for ${W}.`)
  if (solo && !lead.used.includes('odds')) briefs.push(`The ratings had ${W} at ${moneyline(story.odds)} (${pct}%) before the first roll.`)

  return { kicker: lead.kicker, headline: lead.headline, deck: lead.deck, briefs: briefs.slice(0, 4) }
}

function lede(story: GameStory, name: Names, W: string, seconds: string[], others: string[], pct: number) {
  const { game } = story
  const used: string[] = []
  const out = (kicker: string, headline: string, deck: string, ...topics: string[]) => ({ kicker, headline, deck, used: [...used, ...topics] })
  const runnerUp = seconds.length ? list(seconds) : null

  if (game.winners.length > 1) {
    const winners = list(game.winners.map(name))
    return out(
      'Shared spoils',
      `${winners} share the win`,
      `The record shows ${game.winners.length} winners for game ${game.seq}. Each takes half a win and all of the credit.${runnerUp ? ` ${runnerUp} came second.` : ''}`,
    )
  }
  if (game.seq % 100 === 0) {
    return out(
      'Commemorative edition',
      `Game ${game.seq}: ${W} wins the ${ordinal(game.seq)} edition`,
      `${game.seq} games in, nobody has learned anything. ${runnerUp ? `${runnerUp} came second.` : ''}`.trim(),
    )
  }
  if (game.players.length >= 4 && seconds.length === game.players.length - 1) {
    return out(
      'Participation',
      `${W} wins. Everyone else comes second.`,
      `${seconds.length} silver medals awarded in a display of collective disappointment.`,
    )
  }
  if (story.belt?.vacated) {
    return out(
      'Vacant title',
      `${W} claims the vacant Lineal Belt`,
      `${name(story.belt.from)} was stripped of it for not turning up. The committee wishes them well, wherever they are.`,
    )
  }
  if (story.belt && story.belt.defences >= 1) {
    const { from, defences } = story.belt
    return out(
      'Title fight',
      `${W} takes the Lineal Belt from ${name(from)}`,
      `A reign of ${defences} successful ${defences === 1 ? 'defence' : 'defences'} is over. ${name(from)} is said to be reviewing the footage.`,
    )
  }
  if (story.crown && story.crown.to === story.winner && story.crown.from) {
    return out(
      'Power shift',
      `New number one: ${W} seizes the Crown`,
      `${name(story.crown.from)} drops to the chasing pack. Celebrations described as insufferable.`,
    )
  }
  if (story.droughtEnded >= 10) {
    return out(
      'Breaking',
      `The drought is over: ${W} wins after ${story.droughtEnded} games in the desert`,
      `Witnesses report ${W} stared at the board for several seconds, unsure what happens next.`,
    )
  }
  if (story.streak >= 3) {
    return out(
      'Dynasty watch',
      pick([`${W} makes it ${story.streak} in a row`, `${story.streak} straight for ${W}`, `Nobody can stop ${W}: ${story.streak} and counting`], game.id),
      `${list(others)} are advised to stop trading with ${W} immediately.`,
      'streak',
    )
  }
  if (story.odds < 0.15) {
    return out(
      'Upset',
      `Shock result: ${W} wins at ${moneyline(story.odds)}`,
      `The ratings gave ${W} a ${pct}% chance. The ratings have been asked to leave.`,
      'odds',
    )
  }
  if (story.night && story.night.wins >= 3) {
    return out('Game night', `${W} wins again; evening officially ruined`, `That is ${story.night.wins} tonight. ${list(others)} would like to play something else.`, 'night')
  }
  if (story.winNumber % 25 === 0) {
    return out('Milestone', `${W} banks career win number ${story.winNumber}`, `${runnerUp ? `${runnerUp} had the best view of it from second place.` : 'No second place was recorded for the occasion.'}`)
  }
  if (story.silverRuns.length > 0) {
    const run = story.silverRuns[0]
    return out('Tradition', `${name(run.player)} finishes second again, as is tradition`, `${W} won, but the story is ${run.run} straight silver medals for ${name(run.player)}.`)
  }
  if (story.droughtEnded >= 5) {
    return out('Relief', `${W} remembers how to win`, `A ${story.droughtEnded}-game dry spell ends. ${runnerUp ? `${runnerUp} came second.` : ''}`.trim())
  }
  if (!game.secondRecorded) {
    return out('Result', `${W} wins; nobody else worth mentioning`, `No second place was recorded. ${list(others)} have declined to comment.`)
  }
  const routine = pick(
    [
      { kicker: 'Result', headline: `${W} wins; ${runnerUp} demands a recount`, deck: `${list(others)} were also present.` },
      { kicker: 'Result', headline: `${W} takes it`, deck: `${runnerUp} came second and will be bringing it up for weeks.` },
      { kicker: 'Result', headline: `Routine victory for ${W}, sources close to ${W} report`, deck: `${runnerUp} was the nearest thing to opposition.` },
      { kicker: 'Result', headline: `${W} wins game ${game.seq}`, deck: `${runnerUp} settles for second. The rest settle for less.` },
      { kicker: 'Result', headline: `${W} on top; ${runnerUp} so close`, deck: `A ${game.players.length}-player table, one winner, several opinions about the robber.` },
      { kicker: 'Result', headline: `Another one for ${W}`, deck: `Career win number ${story.winNumber}. ${runnerUp} finished second.` },
      { kicker: 'Result', headline: `${W} wins; ${runnerUp} blames the dice`, deck: `The dice have been contacted for comment.` },
      { kicker: 'Result', headline: `${W} gets there first`, deck: `${runnerUp} was next in line. ${list(others)} will remember this.` },
      { kicker: 'Result', headline: `${W} prevails in game ${game.seq}`, deck: `${runnerUp} finishes second. Trade embargo on ${W} expected next game.` },
      { kicker: 'Result', headline: `Nobody stopped ${W}`, deck: `${list(others)} each assumed someone else would. ${runnerUp} finished second.` },
    ],
    game.id,
  )
  return out(routine.kicker, routine.headline, routine.deck)
}
