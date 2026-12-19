import { ChevronLeft, ChevronRight, Pencil, RotateCcw, Share2, Trash2, TriangleAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useLeague } from '../../app/league'
import { go, href } from '../../app/router'
import { useGameActions } from '../../app/actions'
import { useUI } from '../../app/ui'
import { frontPage } from '../../engine/headlines'
import { spr } from '../../engine/league'
import { moneyline } from '../../engine/rating'
import { finishOf } from '../../engine/types'
import { Delta, gameLabel, pct, PlayerLink, SectionHead } from '../../ui/bits'
import { FrontPage } from './FrontPage'
import { renderShareCard } from './shareCard'

const FLAG_TEXT = {
  'winner-also-second': 'The winner is also listed as second place on this game.',
  'possible-duplicate': 'This looks like a second copy of the game logged just before it.',
  'co-winners': 'Two players are recorded as winners of this game.',
} as const

export function GamePage({ args }: { args: string[] }) {
  const { league, data, player, name } = useLeague()
  const ui = useUI()
  const actions = useGameActions()
  const [removing, setRemoving] = useState(false)
  const [id, mode] = args
  const [sharing, setSharing] = useState(false)
  const game = league.games.find((g) => g.id === id)
  const page = useMemo(() => (game ? frontPage(league.stories[game.id], name) : null), [game, league, name])

  if (!game || !page) {
    const removed = data.games.find((g) => g.id === id && g.deletedAt)
    return (
      <div className="card mx-auto max-w-md p-8 text-center">
        <div className="display text-2xl font-semibold">{removed ? 'This game was removed' : 'No such game'}</div>
        <p className="mt-2 text-sm text-mute">{removed ? 'It is kept in the archive and can be put back.' : 'It may have been removed, or the link is wrong.'}</p>
        <div className="mt-5 flex justify-center gap-3">
          {removed && (
            <button className="btn btn-gold" onClick={() => void actions.restore(removed.id)}>
              <RotateCcw size={16} /> Put it back
            </button>
          )}
          <a className="btn btn-ghost" href={href('')}>
            Back to the island
          </a>
        </div>
      </div>
    )
  }

  const story = league.stories[game.id]
  const deltas = league.book.deltas[game.id]
  const odds = league.book.pregameOdds[game.id]
  const previous = league.games[game.seq - 2]
  const next = league.games[game.seq]
  const editable = game.era === 'app'

  const remove = async () => {
    setRemoving(true)
    const removed = await actions.remove(game.id)
    setRemoving(false)
    if (removed) go('')
  }

  const share = async () => {
    setSharing(true)
    try {
      const order = [...game.players].sort((a, b) => 'W2-'.indexOf(finishOf(game, a)) - 'W2-'.indexOf(finishOf(game, b)) || deltas[b] - deltas[a])
      const blob = await renderShareCard({
        page,
        edition: `No. ${game.seq}`,
        date: gameLabel(game),
        lines: order.map((p) => ({ place: finishOf(game, p) === 'W' ? '1ST' : finishOf(game, p) === '2' ? '2ND' : '', player: player(p), delta: deltas[p] })),
      })
      const file = new File([blob], `shabeb-gazette-${game.seq}.png`, { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: page.headline })
      } else {
        const link = document.createElement('a')
        link.href = URL.createObjectURL(blob)
        link.download = file.name
        link.click()
        URL.revokeObjectURL(link.href)
        ui.toast({ message: 'Front page saved as an image.' })
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') ui.toast({ message: 'Could not make the image on this device.' })
    } finally {
      setSharing(false)
    }
  }

  return (
    <div className="mx-auto grid max-w-xl grid-cols-1 gap-5">
      <FrontPage key={game.id} story={story} page={page} fresh={mode === 'fresh'} />

      <div className="flex flex-wrap items-center justify-center gap-2">
        <button className="btn btn-gold" onClick={share} disabled={sharing}>
          <Share2 size={17} /> {sharing ? 'Printing…' : 'Send to the group chat'}
        </button>
        <button className="btn btn-ghost" onClick={() => ui.openLog({ players: game.players })}>
          Rematch
        </button>
        {editable && (
          <>
            <button className="btn btn-ghost !px-3.5" onClick={() => ui.openLog({ editId: game.id })} aria-label="Edit this game">
              <Pencil size={16} />
            </button>
            <button className="btn btn-ghost !px-3.5" onClick={() => void remove()} disabled={removing} aria-label="Remove this game">
              <Trash2 size={16} />
            </button>
          </>
        )}
      </div>

      {game.flags.map((flag) => (
        <a key={flag} href={href('crew')} className="flex items-center gap-3 rounded-2xl border border-brick/40 bg-brick/10 px-4 py-3 text-sm text-[#f0b3a0]">
          <TriangleAlert size={18} className="shrink-0" />
          {FLAG_TEXT[flag]}
        </a>
      ))}

      <section>
        <SectionHead eyebrow="Before and after" title="The ratings" />
        <div className="card divide-y divide-line-soft">
          {[...game.players]
            .sort((a, b) => deltas[b] - deltas[a])
            .map((p) => (
              <div key={p} className="flex items-center gap-3 px-4 py-2.5">
                <PlayerLink id={p} size={30} className="flex-1 text-sm" />
                <span className="num hidden text-xs text-faint sm:inline" title="Chance of winning before the game, from the ratings">
                  {pct(odds[p])} · {moneyline(odds[p])}
                </span>
                <Delta value={deltas[p]} className="w-12 text-right text-sm" />
                {game.seq === league.games.length && <span className="num w-12 text-right text-sm text-mute">{spr(league, p)}</span>}
              </div>
            ))}
        </div>
        <p className="mt-2 text-xs text-faint">
          {name(story.winner)} had a {pct(story.odds)} chance going in. An even table would give each player {pct(1 / game.players.length)}.
        </p>
      </section>

      <nav className="flex items-center justify-between text-sm font-semibold" aria-label="Other games">
        {previous ? (
          <a href={href('game', previous.id)} className="inline-flex items-center gap-1 text-mute hover:text-ink">
            <ChevronLeft size={16} /> No. {previous.seq}
          </a>
        ) : (
          <span />
        )}
        {next ? (
          <a href={href('game', next.id)} className="inline-flex items-center gap-1 text-mute hover:text-ink">
            No. {next.seq} <ChevronRight size={16} />
          </a>
        ) : (
          <span />
        )}
      </nav>
    </div>
  )
}
