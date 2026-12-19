import { Pencil, Trash2, TriangleAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useLeague } from '../../app/league'
import { href } from '../../app/router'
import { useGameActions } from '../../app/actions'
import { useUI } from '../../app/ui'
import type { Game, GameFlag, PlayerKey } from '../../engine/types'
import { Crest } from '../../ui/Crest'
import { Delta, gameLabel, SectionHead } from '../../ui/bits'

const PAGE = 40

type Era = 'all' | 'app' | 'scrolls'
const ERAS: { value: Era; label: string }[] = [
  { value: 'all', label: 'Everything' },
  { value: 'app', label: 'App era' },
  { value: 'scrolls', label: 'The scrolls' },
]

const FLAG_TEXT: Record<GameFlag, string> = {
  'winner-also-second': 'The winner is also logged as second place.',
  'possible-duplicate': 'Looks like the game before it, logged minutes apart. Possibly entered twice.',
  'co-winners': 'Two players share this win.',
}

export function Archive() {
  const { league, roster } = useLeague()
  const [who, setWho] = useState<PlayerKey | null>(null)
  const [era, setEra] = useState<Era>('all')
  const [shown, setShown] = useState(PAGE)

  const games = useMemo(
    () => league.games.filter((g) => (era === 'all' || g.era === era) && (who === null || g.players.includes(who))).reverse(),
    [league, era, who],
  )
  const players = roster.filter((p) => league.lines[p.key])
  const reset = () => setShown(PAGE)

  return (
    <section>
      <SectionHead eyebrow={`${games.length} of ${league.games.length} games`} title="The archive" />

      <div className="scroll-x -mx-4 flex gap-2 px-4" role="group" aria-label="Era">
        {ERAS.map((e) => (
          <button
            key={e.value}
            className="chip"
            aria-pressed={era === e.value}
            onClick={() => {
              setEra(e.value)
              reset()
            }}
          >
            {e.label}
          </button>
        ))}
      </div>
      <div className="scroll-x -mx-4 mt-2 flex gap-2 px-4" role="group" aria-label="Filter by player">
        <button
          className="chip"
          aria-pressed={who === null}
          onClick={() => {
            setWho(null)
            reset()
          }}
        >
          Anyone
        </button>
        {players.map((p) => (
          <button
            key={p.key}
            className="chip pl-1.5"
            aria-pressed={who === p.key}
            onClick={() => {
              setWho(who === p.key ? null : p.key)
              reset()
            }}
          >
            <Crest player={p} size={24} />
            {p.name}
          </button>
        ))}
      </div>

      {games.length === 0 ? (
        <div className="card mt-4 p-6 text-sm text-mute">No games match that filter.</div>
      ) : (
        <div className="card mt-4 divide-y divide-line-soft overflow-hidden">
          {games.slice(0, shown).map((g) => (
            <Row key={g.id} game={g} />
          ))}
        </div>
      )}

      {shown < games.length && (
        <div className="mt-4 text-center">
          <button className="btn btn-ghost" onClick={() => setShown((n) => n + PAGE)}>
            Show {Math.min(PAGE, games.length - shown)} more
          </button>
        </div>
      )}
      <p className="mt-3 text-xs leading-relaxed text-faint">
        Games from the app era can be edited or removed, and a removed game can be brought back. The scrolls are the 260 games from before the app: no dates, and read-only.
      </p>
    </section>
  )
}

function Row({ game }: { game: Game }) {
  const { league, player, name } = useLeague()
  const ui = useUI()
  const actions = useGameActions()
  const story = league.stories[game.id]
  const rest = game.players.filter((p) => !game.winners.includes(p) && !game.seconds.includes(p))
  const warnings = game.flags.filter((f) => f !== 'co-winners')
  const editable = game.era === 'app'

  const remove = () => void actions.remove(game.id)

  return (
    <div className="flex items-stretch">
      <a href={href('game', game.id)} className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-3 pr-2 hover:bg-ink/[0.03] sm:pl-4">
        <span className="num w-8 shrink-0 text-right text-xs text-faint">{game.seq}</span>
        <Crest player={player(story.winner)} size={34} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-sm font-semibold text-ink">{game.winners.map(name).join(' & ')}</span>
            {warnings.length > 0 && (
              <span className="shrink-0 text-[#f0a48c]" title={warnings.map((f) => FLAG_TEXT[f]).join(' ')} role="img" aria-label={`Needs a look: ${warnings.map((f) => FLAG_TEXT[f]).join(' ')}`}>
                <TriangleAlert size={14} />
              </span>
            )}
          </div>
          <div className="truncate text-xs text-mute">
            {game.seconds.length > 0 ? (
              <>
                <span className="text-silver">2nd</span> {game.seconds.map(name).join(', ')}
              </>
            ) : (
              <span className="text-faint">No second recorded</span>
            )}
            {rest.length > 0 && <span className="text-faint"> · {rest.map(name).join(', ')}</span>}
          </div>
          <div className="mt-0.5 truncate text-[0.7rem] text-faint">
            {gameLabel(game)} · {game.players.length} players
          </div>
        </div>
        <Delta value={story.gain} className="shrink-0 text-sm" />
      </a>
      {editable ? (
        <div className="flex shrink-0 items-center pr-1.5 sm:pr-2.5">
          <button className="grid h-10 w-9 place-items-center rounded-full text-mute hover:bg-ink/10 hover:text-ink" onClick={() => ui.openLog({ editId: game.id })} aria-label={`Edit game ${game.seq}`} title="Edit">
            <Pencil size={16} />
          </button>
          <button className="grid h-10 w-9 place-items-center rounded-full text-mute hover:bg-brick/20 hover:text-[#f0a48c]" onClick={remove} aria-label={`Remove game ${game.seq}`} title="Remove">
            <Trash2 size={16} />
          </button>
        </div>
      ) : (
        <div className="w-3 shrink-0 sm:w-4" aria-hidden />
      )}
    </div>
  )
}
