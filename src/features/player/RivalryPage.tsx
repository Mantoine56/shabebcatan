import { useMemo } from 'react'
import { useLeague } from '../../app/league'
import { href } from '../../app/router'
import { isProvisional, spr } from '../../engine/league'
import { rivalry } from '../../engine/rivalries'
import type { PlayerKey } from '../../engine/types'
import { Crest } from '../../ui/Crest'
import { SectionHead, gameLabel, pct } from '../../ui/bits'

/** Shared games needed before the verdict names a winner. */
const VERDICT_MIN_SHARED = 10

interface Row {
  label: string
  a: number
  b: number
  show: (v: number) => string
  hint?: string
}

/** The tale of the tape: two players, everything between them. */
export function RivalryPage({ args }: { args: string[] }) {
  const { league, roster, player, name } = useLeague()
  const played = league.ranking
  const pickable = roster.filter((p) => league.lines[p.key]).map((p) => p.key)

  const a: PlayerKey | undefined = played.includes(args[0]) ? args[0] : played[0]
  const b: PlayerKey | undefined = played.includes(args[1]) && args[1] !== a ? args[1] : played.find((p) => p !== a)

  const data = useMemo(() => {
    if (!a || !b) return null
    return {
      ab: rivalry(league.games, a, b),
      ba: rivalry(league.games, b, a),
      shared: league.games.filter((g) => g.players.includes(a) && g.players.includes(b)),
    }
  }, [league, a, b])

  if (!a || !b || !data) {
    return (
      <div className="card mx-auto mt-10 max-w-sm p-8 text-center">
        <div className="display text-2xl font-semibold">No rivalry yet</div>
        <p className="mt-2 text-sm text-mute">It takes two players with a history to have a feud.</p>
        <a href={href('')} className="btn btn-gold mt-5">
          Back to the island
        </a>
      </div>
    )
  }

  const { ab, ba, shared } = data
  const pa = player(a)
  const pb = player(b)
  const setSide = (side: 'a' | 'b', key: PlayerKey) => {
    const next = side === 'a' ? [key, key === b ? a : b] : [key === a ? b : a, key]
    location.hash = href('rivalry', ...next)
  }

  const rows: Row[] = [
    { label: 'Wins when both play', a: ab.aWins, b: ab.bWins, show: String },
    { label: 'Finished ahead', a: ab.aAhead, b: ab.bAhead, show: String, hint: 'A higher known finish than the other' },
    { label: 'Win rate with the other at the table', a: ab.aRateWith, b: ba.aRateWith, show: (v) => pct(v) },
    // A player who has never sat down without the other has no "without" rate to show.
    { label: 'Win rate without them', a: ab.aRateWithout ?? NaN, b: ba.aRateWithout ?? NaN, show: (v) => (Number.isNaN(v) ? 'n/a' : pct(v)) },
    { label: 'Rating', a: spr(league, a), b: spr(league, b), show: String },
    { label: 'Career win rate', a: league.lines[a].winPct, b: league.lines[b].winPct, show: (v) => pct(v, 1) },
    { label: 'Career games', a: league.lines[a].games, b: league.lines[b].games, show: String },
  ]

  return (
    <div className="mx-auto grid max-w-2xl grid-cols-1 gap-5">
      <section className="card p-4">
        <Picker label="In the near corner" value={a} options={pickable} onPick={(k) => setSide('a', k)} />
        <div className="mt-3">
          <Picker label="In the far corner" value={b} options={pickable} onPick={(k) => setSide('b', k)} />
        </div>
      </section>

      <section
        className="relative overflow-hidden rounded-[1.5rem] border border-line px-4 pb-5 pt-4 shadow-[0_24px_50px_-24px_rgb(0_0_0/0.9)]"
        style={{ background: `linear-gradient(100deg, ${pa.colour}47, #14262f 42%, #14262f 58%, ${pb.colour}47)` }}
      >
        <div className="text-center font-mono text-[0.62rem] uppercase tracking-[0.2em] text-gold">Tale of the tape</div>
        <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
          <Corner id={a} />
          <div className="text-center">
            <div className="display text-2xl font-black leading-none text-gold">vs</div>
            <div className="num mt-2 text-[0.7rem] text-mute">{ab.shared} games</div>
          </div>
          <Corner id={b} />
        </div>

        <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-3">
          <div className="num text-right text-5xl font-bold leading-none" style={{ color: pa.colour }}>
            {ab.aWins}
          </div>
          <div className="pb-1 text-[0.7rem] font-medium tracking-wide text-mute">wins</div>
          <div className="num text-5xl font-bold leading-none" style={{ color: pb.colour }}>
            {ab.bWins}
          </div>
        </div>
        <p className="mx-auto mt-4 max-w-md text-center font-display text-[1.05rem] italic leading-snug text-ink">{verdict(ab.aWins, ab.bWins, ab.shared, pa.name, pb.name)}</p>
      </section>

      {ab.shared === 0 ? (
        <div className="card p-6 text-center text-sm text-mute">These two have never sat at the same table. Somebody arrange it.</div>
      ) : (
        <>
          <section className="card divide-y divide-line-soft">
            {rows.map((row) => {
              const lead = row.a === row.b || Number.isNaN(row.a) || Number.isNaN(row.b) ? null : row.a > row.b ? 'a' : 'b'
              return (
                <div key={row.label} className="grid grid-cols-[4.5rem_minmax(0,1fr)_4.5rem] items-center gap-2 px-4 py-3">
                  <Value text={row.show(row.a)} lead={lead === 'a'} />
                  <div className="text-center">
                    <div className="text-xs font-medium text-mute">{row.label}</div>
                    {row.hint && <div className="text-[0.66rem] leading-tight text-faint">{row.hint}</div>}
                  </div>
                  <Value text={row.show(row.b)} lead={lead === 'b'} right />
                </div>
              )
            })}
          </section>

          <section>
            <SectionHead eyebrow="Most recent first" title="Last ten meetings" />
            <div className="card divide-y divide-line-soft">
              {shared
                .slice(-10)
                .reverse()
                .map((g) => {
                  const winner = g.winners[0]
                  const side = g.winners.includes(a) ? a : g.winners.includes(b) ? b : null
                  return (
                    <a key={g.id} href={href('game', g.id)} className="flex items-center gap-3 px-4 py-2.5 hover:bg-ink/[0.03]">
                      <Crest player={player(winner)} size={30} muted={side === null} />
                      <span className="min-w-0 flex-1">
                        <span className={`block truncate text-sm font-semibold ${side ? 'text-ink' : 'text-mute'}`}>
                          {name(winner)} won{side === null ? ' (neither of them)' : ''}
                        </span>
                        <span className="block truncate text-xs text-faint">
                          {gameLabel(g)} · {g.players.length} players
                        </span>
                      </span>
                      {side && (
                        <span className="shrink-0 rounded-full px-2 py-0.5 text-[0.7rem] font-bold text-[#0d1b22]" style={{ background: player(side).colour }}>
                          {name(side)}
                        </span>
                      )}
                    </a>
                  )
                })}
            </div>
          </section>
        </>
      )}
    </div>
  )
}

/** One line on who has the edge, from wins when both are at the table. */
function verdict(aWins: number, bWins: number, shared: number, aName: string, bName: string): string {
  if (shared === 0) return 'No history. No bad blood. Not yet.'
  if (shared < VERDICT_MIN_SHARED) return `Only ${shared} ${shared === 1 ? 'game' : 'games'} together. Far too early to call.`
  const gap = Math.abs(aWins - bWins)
  const decided = aWins + bWins
  const leader = aWins > bWins ? aName : bName
  const trailer = aWins > bWins ? bName : aName
  if (gap === 0) return `Dead level after ${shared} games. Too close to call, and neither will admit it.`
  if (decided === 0 || gap / decided < 0.08) return `Too close to call: ${leader} is ${gap} ${gap === 1 ? 'win' : 'wins'} up after ${shared} games.`
  if (gap / decided < 0.2) return `${leader} has the edge, ${gap} wins clear of ${trailer} over ${shared} games.`
  return `${leader} owns this one: ${Math.max(aWins, bWins)} wins to ${Math.min(aWins, bWins)}. ${trailer} would rather not discuss it.`
}

function Corner({ id }: { id: PlayerKey }) {
  const { league, player } = useLeague()
  const p = player(id)
  return (
    <a href={href('player', id)} className="flex min-w-0 flex-col items-center gap-1.5 text-center">
      <Crest player={p} size={88} />
      <span className="display w-full truncate text-xl font-black leading-tight text-ink">{p.name}</span>
      <span className="num text-sm text-mute">
        {spr(league, id)}
        {isProvisional(league, id) ? '?' : ''}
      </span>
    </a>
  )
}

function Value({ text, lead, right }: { text: string; lead: boolean; right?: boolean }) {
  return (
    <div className={`num text-lg ${right ? 'text-right' : ''} ${lead ? 'font-bold text-gold' : 'text-mute'}`}>
      {text}
      {lead && <span className="sr-only"> (higher)</span>}
    </div>
  )
}

function Picker({ label, value, options, onPick }: { label: string; value: PlayerKey; options: PlayerKey[]; onPick: (key: PlayerKey) => void }) {
  const { player } = useLeague()
  return (
    <div>
      <div className="mb-1.5 text-[0.7rem] font-medium tracking-wide text-mute">{label}</div>
      <div className="scroll-x -mx-4 flex gap-1.5 px-4" role="radiogroup" aria-label={label}>
        {options.map((key) => {
          const p = player(key)
          const on = key === value
          return (
            <button
              key={key}
              role="radio"
              aria-checked={on}
              ref={on ? (el) => el?.scrollIntoView({ inline: 'center', block: 'nearest' }) : undefined}
              onClick={() => onPick(key)}
              className={`flex shrink-0 items-center gap-1.5 rounded-full border py-1 pl-1 pr-3 text-xs font-semibold transition-colors ${on ? 'border-gold bg-gold/15 text-ink' : 'border-line-soft bg-ink/[0.03] text-mute hover:text-ink'}`}
            >
              <Crest player={p} size={24} muted={!on} />
              {p.name}
            </button>
          )
        })}
      </div>
    </div>
  )
}
