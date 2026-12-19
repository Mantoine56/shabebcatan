import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLeague } from '../../app/league'
import { href } from '../../app/router'
import { seasons } from '../../engine/stats'
import { wrapped, type WrappedCard } from '../../engine/wrapped'
import { Crest, hexPoints } from '../../ui/Crest'

/** Tints for cards that are about the league rather than one player. */
const HOUSE_TINTS = ['#2b6e8c', '#b98a2e', '#3fa56f', '#d1603d', '#8fa3b5']

const titleSize = (title: string) => (title.length > 24 ? 'text-[2rem]' : title.length > 13 ? 'text-[2.75rem]' : 'text-[4rem]')

export function Wrapped() {
  const { league, name } = useLeague()
  const years = useMemo(() => seasons(league.games), [league])
  const [picked, setPicked] = useState<number | null>(null)
  const season = picked ?? years[0]
  const cards = useMemo(() => (season ? wrapped(league, season, name) : []), [league, season, name])

  if (years.length === 0) return <div className="card p-6 text-sm text-mute">Nothing to wrap yet. Play a season first.</div>

  return (
    <section className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 className="display text-2xl font-semibold text-ink">
          Shabeb Wrapped <span className="italic text-gold">{season}</span>
        </h2>
        <div className="flex gap-2" role="tablist" aria-label="Season">
          {years.map((y) => (
            <button key={y} role="tab" aria-selected={y === season} className="chip num" onClick={() => setPicked(y)}>
              {y}
            </button>
          ))}
        </div>
      </div>
      <Deck key={season} cards={cards} season={season} />
    </section>
  )
}

function Deck({ cards, season }: { cards: WrappedCard[]; season: number }) {
  const track = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)

  useEffect(() => {
    const el = track.current
    if (!el) return
    const onScroll = () => {
      const middle = el.scrollLeft + el.clientWidth / 2
      let nearest = 0
      let gap = Infinity
      Array.from(el.children).forEach((child, i) => {
        const c = child as HTMLElement
        const distance = Math.abs(c.offsetLeft - el.offsetLeft + c.offsetWidth / 2 - middle)
        if (distance < gap) {
          gap = distance
          nearest = i
        }
      })
      setActive(nearest)
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [])

  const show = (index: number) => {
    const el = track.current
    const card = el?.children[Math.max(0, Math.min(cards.length - 1, index))] as HTMLElement | undefined
    if (el && card) el.scrollTo({ left: card.offsetLeft - el.offsetLeft - (el.clientWidth - card.offsetWidth) / 2, behavior: 'smooth' })
  }

  return (
    <div>
      <div
        ref={track}
        className="scroll-x -mx-4 flex snap-x snap-mandatory gap-3 px-4 pb-2"
        tabIndex={0}
        role="group"
        aria-roledescription="carousel"
        aria-label={`${season} season in review, ${cards.length} cards`}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') show(active + 1)
          if (e.key === 'ArrowLeft') show(active - 1)
        }}
      >
        {cards.map((card, i) => (
          <Story key={card.id} card={card} index={i} total={cards.length} season={season} />
        ))}
      </div>

      <div className="mt-3 flex items-center justify-center gap-4">
        <button className="grid h-11 w-11 place-items-center rounded-full border border-line-soft text-mute hover:text-ink disabled:opacity-30" onClick={() => show(active - 1)} disabled={active === 0} aria-label="Previous card">
          <ChevronLeft size={20} />
        </button>
        <div className="flex items-center gap-1.5">
          {cards.map((card, i) => (
            <button
              key={card.id}
              onClick={() => show(i)}
              aria-label={`Card ${i + 1}: ${card.kicker}`}
              aria-current={i === active}
              className={`h-2 rounded-full transition-all ${i === active ? 'w-6 bg-gold' : 'w-2 bg-ink/25 hover:bg-ink/50'}`}
            />
          ))}
        </div>
        <button className="grid h-11 w-11 place-items-center rounded-full border border-line-soft text-mute hover:text-ink disabled:opacity-30" onClick={() => show(active + 1)} disabled={active === cards.length - 1} aria-label="Next card">
          <ChevronRight size={20} />
        </button>
      </div>
    </div>
  )
}

function Story({ card, index, total, season }: { card: WrappedCard; index: number; total: number; season: number }) {
  const { player } = useLeague()
  const who = card.player ? player(card.player) : null
  const tint = who?.colour ?? HOUSE_TINTS[index % HOUSE_TINTS.length]
  const body = (
    <>
      {/* Big soft shapes in the card's colour, so every card reads differently at a glance. */}
      <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full opacity-60 blur-2xl" style={{ background: tint }} aria-hidden />
      <div className="pointer-events-none absolute -bottom-28 -left-16 h-64 w-64 rounded-full opacity-25 blur-3xl" style={{ background: tint }} aria-hidden />
      {who ? (
        <div className="pointer-events-none absolute -bottom-12 -right-14 rotate-12 opacity-[0.13]" aria-hidden>
          <Crest player={who} size={250} />
        </div>
      ) : (
        <svg viewBox="0 0 200 200" className="pointer-events-none absolute -right-6 top-10 h-52 w-52 opacity-40" aria-hidden>
          <polygon points={hexPoints(118, 62, 54)} fill="none" stroke="#f4ede0" strokeOpacity="0.5" strokeWidth="1.5" />
          <polygon points={hexPoints(71, 143, 54)} fill={tint} fillOpacity="0.35" stroke="#f4ede0" strokeOpacity="0.35" strokeWidth="1.5" />
          <polygon points={hexPoints(165, 143, 54)} fill="none" stroke="#e0b354" strokeOpacity="0.7" strokeWidth="1.5" />
        </svg>
      )}

      <div className="relative flex h-full flex-col">
        <div className="flex items-center justify-between font-mono text-[0.66rem] uppercase tracking-[0.18em] text-ink/70">
          <span>Shabeb Wrapped {season}</span>
          <span className="num">
            {index + 1} / {total}
          </span>
        </div>

        <div className="mt-auto">
          {who && <Crest player={who} size={76} className="mb-4 drop-shadow-[0_10px_18px_rgb(0_0_0/0.5)]" />}
          <div className="inline-block rounded-full bg-abyss/55 px-3 py-1 font-mono text-[0.7rem] font-semibold uppercase tracking-[0.16em] text-gold backdrop-blur-sm">{card.kicker}</div>
          <div className={`display mt-3 break-words font-black leading-[0.95] text-ink ${titleSize(card.title)}`}>{card.title}</div>
          <p className="mt-4 max-w-[32ch] font-display text-[1.08rem] leading-snug text-ink/85">{card.body}</p>
        </div>
      </div>
    </>
  )
  const className =
    'relative block h-[26rem] w-[86vw] max-w-[22rem] shrink-0 sm:h-[30rem] snap-center overflow-hidden rounded-[1.75rem] border border-ink/15 p-6 shadow-[0_24px_50px_-24px_rgb(0_0_0/0.9)]'
  const style = { background: `linear-gradient(155deg, color-mix(in srgb, ${tint} 62%, #0d1b22) 0%, color-mix(in srgb, ${tint} 22%, #0d1b22) 55%, #0a161c 100%)` }
  return who ? (
    <a href={href('player', who.key)} className={className} style={style} aria-label={`${card.kicker}: ${card.title}. ${card.body}`}>
      {body}
    </a>
  ) : (
    <div className={className} style={style}>
      {body}
    </div>
  )
}
