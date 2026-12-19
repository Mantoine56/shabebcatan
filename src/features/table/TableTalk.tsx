import { Dices, Swords } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLeague } from '../../app/league'
import { href } from '../../app/router'
import { useUI } from '../../app/ui'
import { MU0, SIGMA0, moneyline, rateGame, toSPR, winOdds, type Skill } from '../../engine/rating'
import { rivalry, type Rivalry } from '../../engine/rivalries'
import { BELT_ABSENCE_LIMIT } from '../../engine/belts'
import { pointsForWin } from '../../engine/seasons'
import { lineupKey } from '../../engine/stats'
import type { Game, PlayerKey } from '../../engine/types'
import { Crest } from '../../ui/Crest'
import { PlayerLink, SectionHead, pct } from '../../ui/bits'

const MIN_SEATS = 3
const MAX_SEATS = 6
const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th', '6th']

function shuffled<T>(items: T[]): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** Tonight: seat the table before the first roll and see the odds, the stakes and the history. */
export function TableTalk({ args }: { args: string[] }) {
  const { league, roster, player, name } = useLeague()
  const ui = useUI()
  const known = useMemo(() => new Set(roster.map((p) => p.key)), [roster])
  const [seated, setSeated] = useState<PlayerKey[]>(() => [...new Set(args)].filter((k) => known.has(k)).slice(0, MAX_SEATS))

  // The table lives in the address bar so it survives a refresh and can be sent to the group.
  // Written without a navigation so tapping seats does not reload the page.
  const seat = (next: PlayerKey[]) => {
    setSeated(next)
    history.replaceState(null, '', href('table', ...next))
  }
  const toggle = (key: PlayerKey) => {
    if (seated.includes(key)) seat(seated.filter((k) => k !== key))
    else if (seated.length < MAX_SEATS) seat([...seated, key])
  }

  const bench = useMemo(
    () =>
      roster
        .filter((p) => !p.retired)
        .sort((a, b) => Number(league.active.has(b.key)) - Number(league.active.has(a.key))),
    [roster, league],
  )

  const presets = useMemo(() => {
    const options: { label: string; players: PlayerKey[] }[] = []
    const seen = new Set<string>()
    const add = (label: string, players: PlayerKey[] | undefined) => {
      if (!players || players.some((p) => !known.has(p)) || seen.has(lineupKey(players))) return
      seen.add(lineupKey(players))
      options.push({ label, players })
    }
    add('Last table', league.games.at(-1)?.players)
    for (const lineup of league.lineups) {
      if (options.length >= 3) break
      add(`Played ${lineup.games} times`, lineup.players)
    }
    return options
  }, [league, known])

  const ready = seated.length >= MIN_SEATS
  const seatedKey = lineupKey(seated)

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
      <div className="contents lg:grid lg:grid-cols-1 lg:gap-5">
        <section className="card order-1 p-4 lg:order-none">
          <SectionHead eyebrow="Before the first roll" title="Who's playing tonight?" aside={<span className="num text-sm text-mute">{seated.length}/{MAX_SEATS}</span>} />

          <div className="grid grid-cols-1 gap-2">
            {presets.map((preset) => {
              const on = lineupKey(preset.players) === seatedKey
              return (
                <button
                  key={preset.label}
                  onClick={() => seat(on ? [] : preset.players)}
                  aria-pressed={on}
                  className={`flex items-center gap-3 rounded-2xl border px-3 py-2 text-left transition-colors ${on ? 'border-gold bg-gold/10' : 'border-line-soft bg-ink/[0.03] hover:bg-ink/[0.06]'}`}
                >
                  <span className="flex shrink-0 -space-x-2">
                    {preset.players.map((p) => (
                      <Crest key={p} player={player(p)} size={26} />
                    ))}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-ink">{preset.players.map(name).join(' · ')}</span>
                    <span className="block text-xs text-faint">{preset.label}</span>
                  </span>
                </button>
              )
            })}
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {bench.map((p) => {
              const on = seated.includes(p.key)
              const full = !on && seated.length >= MAX_SEATS
              return (
                <button
                  key={p.key}
                  onClick={() => toggle(p.key)}
                  disabled={full}
                  aria-pressed={on}
                  className={`flex min-w-0 flex-col items-center gap-1 rounded-2xl border px-1 py-2.5 transition-colors disabled:opacity-40 ${on ? 'border-gold bg-gold/10' : 'border-line-soft bg-ink/[0.03] hover:bg-ink/[0.06]'}`}
                >
                  <Crest player={p} size={38} muted={!on && !league.active.has(p.key)} />
                  <span className={`w-full truncate text-center text-xs font-semibold ${on ? 'text-ink' : 'text-mute'}`}>{p.name}</span>
                </button>
              )
            })}
          </div>
          {!ready && <p className="mt-3 text-center text-sm text-faint">Seat {MIN_SEATS} to {MAX_SEATS} players to open the book.</p>}
        </section>

        {ready && (
          <div className="order-5 lg:order-none">
            <TurnOrder key={seatedKey} seated={seated} />
          </div>
        )}
      </div>

      {ready && (
        <div className="contents lg:grid lg:grid-cols-1 lg:gap-5">
          <div className="order-2 lg:order-none">
            <TheLine seated={seated} />
          </div>
          <div className="order-3 lg:order-none">
            <Stakes seated={seated} />
          </div>
          <div className="order-4 lg:order-none">
            <ExactTable seated={seated} />
          </div>
          <button className="btn btn-gold order-6 min-h-14 w-full text-base lg:order-none" onClick={() => ui.openLog({ players: seated })}>
            Game over: log the result
          </button>
        </div>
      )}
    </div>
  )
}

function useSkill(): (p: PlayerKey) => Skill {
  const { league } = useLeague()
  return (p) => league.book.skills[p] ?? { mu: MU0, sigma: SIGMA0 }
}

/** Each seated player's chance, favourite first, against the fair share of one seat in n. */
function TheLine({ seated }: { seated: PlayerKey[] }) {
  const { player } = useLeague()
  const skillOf = useSkill()
  const odds = winOdds(seated, skillOf)
  const fair = 1 / seated.length
  const order = [...seated].sort((a, b) => odds[b] - odds[a])
  const scale = Math.max(...Object.values(odds), fair) * 1.15

  return (
    <section className="card p-4">
      <SectionHead eyebrow="Win chance tonight" title="The line" />
      <div className="grid grid-cols-1 gap-3">
        {order.map((key) => {
          const p = player(key)
          return (
            <div key={key} className="flex items-center gap-3">
              <Crest player={p} size={32} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <a href={href('player', key)} className="truncate text-sm font-semibold text-ink hover:text-gold">
                    {p.name}
                  </a>
                  <span className="shrink-0 text-sm">
                    <span className="num font-semibold text-ink">{pct(odds[key])}</span>
                    <span className="num ml-2 text-mute">{moneyline(odds[key])}</span>
                  </span>
                </div>
                <div className="relative mt-1.5 h-2.5 rounded-full bg-ink/10" role="img" aria-label={`${p.name}: ${pct(odds[key])} chance, fair share ${pct(fair)}`}>
                  <div className="h-full rounded-full" style={{ width: `${(odds[key] / scale) * 100}%`, background: p.colour }} />
                  <div className="absolute -bottom-1 -top-1 w-0.5 rounded bg-ink" style={{ left: `${(fair / scale) * 100}%` }} />
                </div>
              </div>
            </div>
          )
        })}
      </div>
      <p className="mt-4 flex items-center gap-2 text-xs leading-relaxed text-faint">
        <span className="inline-block h-3 w-0.5 shrink-0 rounded bg-ink" aria-hidden />
        Fair share for {seated.length} players is {pct(fair)}. The odds come from the ratings, not from who is sitting next to the ore.
      </p>
    </section>
  )
}

function Stakes({ seated }: { seated: PlayerKey[] }) {
  const { league, name } = useLeague()
  const skillOf = useSkill()
  const n = seated.length
  const at = (key: PlayerKey | null | undefined): key is PlayerKey => !!key && seated.includes(key)
  const belt = (id: string) => league.belts.find((b) => b.id === id)

  const gains = seated
    .map((key) => {
      const game: Game = { id: 'tonight', seq: 0, era: 'app', date: null, players: seated, winners: [key], seconds: [], secondRecorded: false, flags: [] }
      return { key, gain: toSPR(rateGame(game, skillOf)[key].mu) - toSPR(skillOf(key).mu) }
    })
    .sort((a, b) => b.gain - a.gain)

  const notes: { mark: string; text: string }[] = []
  const lineal = belt('lineal')
  if (at(lineal?.holder)) notes.push({ mark: '◈', text: `${name(lineal!.holder!)} puts the Lineal Belt on the line. Anyone else who wins takes it.` })
  else if (lineal?.holder && league.beltAbsences + 1 >= BELT_ABSENCE_LIMIT) {
    notes.push({ mark: '◈', text: `${name(lineal.holder)} has skipped ${league.beltAbsences} games holding the Lineal Belt. Miss this one too and tonight's winner claims it.` })
  } else if (lineal?.holder) {
    notes.push({ mark: '◈', text: `The Lineal Belt is safe this game: ${name(lineal.holder)} is not at this table. That will be ${league.beltAbsences + 1} missed in a row; at ${BELT_ABSENCE_LIMIT} it is stripped.` })
  }
  const crown = belt('crown')
  if (at(crown?.holder)) notes.push({ mark: '♛', text: `${name(crown!.holder!)} wears the Crown. Beat them for a Giant Slayer notch.` })
  const robber = belt('robber')
  if (at(robber?.holder)) notes.push({ mark: '☗', text: `${name(robber!.holder!)} can break the Robber's Curse (${robber!.claim.toLowerCase()}).` })
  for (const key of seated) {
    const streak = league.lines[key]?.winStreak.length ?? 0
    if (streak >= 1) notes.push({ mark: '✦', text: `${name(key)} has won ${streak === 1 ? 'their last game' : `${streak} in a row`}. A win makes it ${streak + 1} straight.` })
  }
  for (const key of seated) {
    const drought = league.lines[key]?.drought.length ?? 0
    if (drought >= 8 && key !== robber?.holder) notes.push({ mark: '☂', text: `${name(key)} has gone ${drought} games without a win.` })
  }

  return (
    <section className="card p-4">
      <SectionHead eyebrow="If you win" title="What's at stake" />
      <div className="flex items-center gap-3 rounded-2xl border border-gold/30 bg-gold/10 px-4 py-3">
        <span className="num display text-4xl font-bold text-gold">{pointsForWin(n)}</span>
        <span className="text-sm leading-snug text-ink">
          season points for the winner of a {n}-player table.
          <span className="block text-xs text-mute">One per opponent beaten. Second place takes 1.</span>
        </span>
      </div>

      {notes.length > 0 && (
        <ul className="mt-3 grid grid-cols-1 gap-2">
          {notes.map((note, i) => (
            <li key={i} className="flex gap-2.5 text-sm leading-snug text-ink">
              <span className="w-4 shrink-0 text-center text-gold" aria-hidden>
                {note.mark}
              </span>
              {note.text}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 text-[0.7rem] font-medium tracking-wide text-mute">Rating gain for winning</div>
      <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2">
        {gains.map(({ key, gain }) => (
          <div key={key} className="flex items-center justify-between gap-2">
            <PlayerLink id={key} size={24} className="text-sm" />
            <span className="num shrink-0 text-sm font-semibold text-wood">+{Math.round(gain)}</span>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-faint">Underdogs gain more: beating a strong table is worth extra.</p>
    </section>
  )
}

function ExactTable({ seated }: { seated: PlayerKey[] }) {
  const { league, name, player } = useLeague()
  const lineup = league.lineups.find((l) => l.key === lineupKey(seated))

  const sharpest = useMemo(() => {
    let best: Rivalry | null = null
    for (let i = 0; i < seated.length; i++) {
      for (let j = i + 1; j < seated.length; j++) {
        const pair = rivalry(league.games, seated[i], seated[j])
        if (!best || pair.shared > best.shared) best = pair
      }
    }
    return best && best.shared > 0 ? best : null
  }, [league, seated])

  const standings = lineup ? [...seated].sort((a, b) => (lineup.wins[b] ?? 0) - (lineup.wins[a] ?? 0)) : []
  const most = lineup ? Math.max(...standings.map((p) => lineup.wins[p] ?? 0), 1) : 1

  return (
    <section className="card p-4">
      <SectionHead eyebrow="History" title="This exact table" />
      {lineup ? (
        <>
          <p className="text-sm text-mute">
            These {seated.length} have sat down together <span className="num font-semibold text-ink">{lineup.games}</span> {lineup.games === 1 ? 'time' : 'times'}.
          </p>
          <div className="mt-3 grid grid-cols-1 gap-2">
            {standings.map((key) => {
              const wins = lineup.wins[key] ?? 0
              return (
                <div key={key} className="flex items-center gap-3">
                  <Crest player={player(key)} size={26} />
                  <span className="w-20 shrink-0 truncate text-sm font-semibold">{name(key)}</span>
                  <div className="h-2 min-w-0 flex-1 rounded-full bg-ink/10" aria-hidden>
                    <div className="h-full rounded-full" style={{ width: `${(wins / most) * 100}%`, background: player(key).colour }} />
                  </div>
                  <span className="num w-8 shrink-0 text-right text-sm font-semibold">{Number.isInteger(wins) ? wins : wins.toFixed(1)}</span>
                </div>
              )
            })}
          </div>
        </>
      ) : (
        <p className="text-sm text-mute">A first meeting. This exact group has never played together, so somebody is about to go 1 and 0.</p>
      )}

      {sharpest && (
        <a href={href('rivalry', sharpest.a, sharpest.b)} className="mt-4 flex items-center gap-3 rounded-2xl border border-line-soft bg-ink/[0.03] px-3 py-3 hover:border-gold/40">
          <Swords size={18} className="shrink-0 text-gold" />
          <span className="min-w-0 flex-1 text-sm leading-snug">
            <span className="font-semibold text-ink">
              {name(sharpest.a)} {sharpest.aWins} – {sharpest.bWins} {name(sharpest.b)}
            </span>
            <span className="block text-xs text-mute">The most-played pairing here: {sharpest.shared} games together. Tale of the tape →</span>
          </span>
        </a>
      )}
    </section>
  )
}

/** Shuffles the seated players into a turn order, with a short drum roll. */
function TurnOrder({ seated }: { seated: PlayerKey[] }) {
  const { player } = useLeague()
  const still = useReducedMotion()
  const [order, setOrder] = useState<PlayerKey[] | null>(null)
  const [rolling, setRolling] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => clearInterval(timer.current), [])

  const spin = () => {
    clearInterval(timer.current)
    if (still) {
      setOrder(shuffled(seated))
      return
    }
    setRolling(true)
    let ticks = 0
    timer.current = window.setInterval(() => {
      setOrder(shuffled(seated))
      if (++ticks >= 9) {
        clearInterval(timer.current)
        setRolling(false)
      }
    }, 110)
  }

  return (
    <section className="card p-4">
      <SectionHead
        eyebrow="No arguments"
        title="Turn order"
        aside={
          <button className="btn btn-ghost" onClick={spin} disabled={rolling}>
            <Dices size={18} className={rolling ? 'animate-spin' : ''} />
            {order ? 'Again' : 'Spin'}
          </button>
        }
      />
      {order ? (
        <ol className="grid grid-cols-1 gap-2">
          <AnimatePresence initial={false}>
            {order.map((key, i) => (
              <motion.li
                key={key}
                layout={!still}
                transition={{ type: 'spring', stiffness: 520, damping: 34 }}
                className={`flex items-center gap-3 rounded-2xl border px-3 py-2 ${i === 0 && !rolling ? 'border-gold bg-gold/10' : 'border-line-soft bg-ink/[0.03]'}`}
              >
                <span className={`num w-9 shrink-0 text-sm font-semibold ${i === 0 && !rolling ? 'text-gold' : 'text-faint'}`}>{ORDINALS[i]}</span>
                <Crest player={player(key)} size={30} />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{player(key).name}</span>
                {i === 0 && !rolling && <span className="shrink-0 text-xs font-semibold text-gold">places first</span>}
              </motion.li>
            ))}
          </AnimatePresence>
        </ol>
      ) : (
        <p className="text-sm text-mute">Let the app decide who places first. It has no friends at this table.</p>
      )}
    </section>
  )
}
