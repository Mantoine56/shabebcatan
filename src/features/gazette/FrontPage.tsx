import { motion } from 'motion/react'
import { useLeague } from '../../app/league'
import type { FrontPage as Page } from '../../engine/headlines'
import type { GameStory } from '../../engine/league'
import { finishOf } from '../../engine/types'
import { Crest } from '../../ui/Crest'
import { gameLabel } from '../../ui/bits'

interface Props {
  story: GameStory
  page: Page
  /** Play the printing-press entrance. */
  fresh: boolean
}

/** The Shabeb Gazette: one game, printed as a newspaper front page. */
export function FrontPage({ story, page, fresh }: Props) {
  const { league, player, name } = useLeague()
  const { game } = story
  const deltas = league.book.deltas[game.id]
  const order = [...game.players].sort((a, b) => 'W2-'.indexOf(finishOf(game, a)) - 'W2-'.indexOf(finishOf(game, b)) || deltas[b] - deltas[a])
  const ink = (delay: number) =>
    fresh ? { initial: { opacity: 0, x: -3, filter: 'blur(2px)' }, animate: { opacity: 1, x: 0, filter: 'blur(0px)' }, transition: { delay, duration: 0.28 } } : {}

  return (
    <motion.article
      className="paper relative mx-auto max-w-xl overflow-hidden rounded-[0.9rem] px-5 pb-5 pt-6 sm:px-8"
      initial={fresh ? { y: 140, rotate: -3, opacity: 0 } : false}
      animate={{ y: 0, rotate: 0, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 210, damping: 22 }}
    >
      <header className="text-center">
        <div className="display text-[2.1rem] font-black leading-none tracking-tight sm:text-[2.6rem]">The Shabeb Gazette</div>
        <div className="mt-2 flex items-center justify-between border-y border-press/70 py-1 font-mono text-[0.6rem] uppercase tracking-[0.16em] text-press/75">
          <span>No. {game.seq}</span>
          <span>{gameLabel(game)}</span>
          <span>Price: one sheep</span>
        </div>
      </header>

      <motion.div {...ink(0.35)} className="mt-4 font-mono text-[0.66rem] font-bold uppercase tracking-[0.22em] text-vermilion">
        {page.kicker}
      </motion.div>
      <motion.h1 {...ink(0.45)} className="display mt-1 text-balance text-[2.15rem] font-black leading-[1.02] sm:text-[2.8rem]">
        {page.headline}
      </motion.h1>
      <motion.p {...ink(0.6)} className="mt-3 font-display text-[1.08rem] italic leading-snug text-press/85">
        {page.deck}
      </motion.p>

      <hr className="paper-rule my-4" />

      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-5">
        <div className="relative pt-1">
          <Crest player={player(story.winner)} size={104} />
          <motion.div
            className="absolute -bottom-3 -right-4 rounded-md border-[3px] border-vermilion px-2 py-0.5 font-mono text-[0.72rem] font-black uppercase tracking-[0.2em] text-vermilion"
            style={{ rotate: -14, mixBlendMode: 'multiply' }}
            initial={fresh ? { scale: 2.6, opacity: 0 } : false}
            animate={{ scale: 1, opacity: 0.9 }}
            transition={{ delay: fresh ? 0.95 : 0, type: 'spring', stiffness: 520, damping: 17 }}
          >
            Winner
          </motion.div>
        </div>

        <motion.div {...ink(0.75)}>
          <div className="font-mono text-[0.6rem] font-bold uppercase tracking-[0.2em] text-press/70">How they finished</div>
          <ol className="mt-1.5 divide-y divide-press/15">
            {order.map((p) => {
              const finish = finishOf(game, p)
              const delta = Math.round(deltas[p])
              return (
                <li key={p} className="flex items-baseline gap-2 py-1 text-[0.95rem]">
                  <span className="w-7 font-mono text-[0.7rem] font-bold text-press/60">{finish === 'W' ? '1st' : finish === '2' ? '2nd' : '—'}</span>
                  <span className={`min-w-0 flex-1 truncate ${finish === 'W' ? 'font-display text-[1.1rem] font-black' : 'font-semibold'}`}>{name(p)}</span>
                  <span className="num text-[0.82rem] font-semibold text-press/80">
                    {delta > 0 ? '▲' : delta < 0 ? '▼' : ''}
                    {Math.abs(delta)}
                  </span>
                </li>
              )
            })}
          </ol>
        </motion.div>
      </div>

      {page.briefs.length > 0 && (
        <motion.div {...ink(0.9)} className="mt-5 border-t-2 border-press pt-3">
          <div className="font-mono text-[0.6rem] font-bold uppercase tracking-[0.2em] text-press/70">In brief</div>
          <ul className="mt-1.5 grid gap-1.5 font-display text-[0.95rem] leading-snug sm:grid-cols-2 sm:gap-x-6">
            {page.briefs.map((brief) => (
              <li key={brief} className="flex gap-2">
                <span className="text-vermilion" aria-hidden>
                  ❧
                </span>
                <span>{brief}</span>
              </li>
            ))}
          </ul>
        </motion.div>
      )}

      {game.note && (
        <p className="mt-4 border-l-[3px] border-vermilion pl-3 font-display text-[0.95rem] italic text-press/85">
          From the table: “{game.note}”
        </p>
      )}

      <footer className="mt-5 border-t border-press/40 pt-2 text-center font-mono text-[0.56rem] uppercase tracking-[0.18em] text-press/60">
        All results final. Appeals may be lodged with the dice.
      </footer>
    </motion.article>
  )
}
