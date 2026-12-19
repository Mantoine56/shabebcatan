import { AnimatePresence, motion } from 'motion/react'
import { X } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { href } from '../app/router'
import { useLeague } from '../app/league'
import type { Finish, PlayerKey } from '../engine/types'
import { Crest } from './Crest'

export function SectionHead({ eyebrow, title, aside }: { eyebrow?: string; title: string; aside?: ReactNode }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <div>
        {eyebrow && <div className="eyebrow mb-1">{eyebrow}</div>}
        <h2 className="display text-2xl font-semibold text-ink">{title}</h2>
      </div>
      {aside}
    </div>
  )
}

/** Last results as a row of marks: gold for a win, silver ring for second, a dot otherwise. */
export function FormDots({ form }: { form: Finish[] }) {
  const label = form.map((f) => (f === 'W' ? 'win' : f === '2' ? 'second' : 'no place')).join(', ')
  return (
    <span className="inline-flex items-center gap-[3px]" role="img" aria-label={`Recent form, oldest first: ${label}`}>
      {form.map((f, i) => (
        <span
          key={i}
          className={
            f === 'W'
              ? 'h-2.5 w-2.5 rounded-full bg-gold'
              : f === '2'
                ? 'h-2.5 w-2.5 rounded-full border-2 border-silver'
                : 'h-1.5 w-1.5 rounded-full bg-faint/60'
          }
        />
      ))}
    </span>
  )
}

/** A rating change, with direction carried by sign and arrow as well as colour. */
export function Delta({ value, className = '' }: { value: number; className?: string }) {
  const rounded = Math.round(value)
  if (rounded === 0) return <span className={`num text-faint ${className}`}>±0</span>
  const up = rounded > 0
  return (
    <span className={`num ${up ? 'text-wood' : 'text-brick'} ${className}`}>
      {up ? '▲' : '▼'}
      {Math.abs(rounded)}
    </span>
  )
}

/** A tiny line of a player's rating over their last games. Decorative: the number sits beside it. */
export function Sparkline({ values, colour, width = 72, height = 24 }: { values: number[]; colour: string; width?: number; height?: number }) {
  if (values.length < 2) return <svg width={width} height={height} aria-hidden />
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const x = (i: number) => 2 + (i / (values.length - 1)) * (width - 4)
  const y = (v: number) => height - 3 - ((v - min) / span) * (height - 6)
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')
  return (
    <svg width={width} height={height} aria-hidden className="overflow-visible">
      <path d={d} fill="none" stroke={colour} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={x(values.length - 1)} cy={y(values[values.length - 1])} r="3" fill={colour} stroke="#14262f" strokeWidth="2" />
    </svg>
  )
}

export function Segmented<T extends string | number>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="scroll-x -mx-4 flex gap-2 px-4" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.value)} role="tab" aria-selected={o.value === value} className="chip" onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Crest and name, linking to the player's page. */
export function PlayerLink({ id, size = 28, className = '' }: { id: PlayerKey; size?: number; className?: string }) {
  const { player } = useLeague()
  const p = player(id)
  return (
    <a href={href('player', id)} className={`inline-flex min-w-0 items-center gap-2 font-semibold text-ink hover:text-gold ${className}`}>
      <Crest player={p} size={size} />
      <span className="truncate">{p.name}</span>
    </a>
  )
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-2xl border border-line-soft bg-ink/[0.03] px-3 py-2.5">
      <div className="text-[0.7rem] font-medium tracking-wide text-mute">{label}</div>
      <div className="num mt-0.5 text-xl font-semibold text-ink">{value}</div>
      {hint && <div className="mt-0.5 text-[0.7rem] leading-snug text-faint">{hint}</div>}
    </div>
  )
}

/** A panel that slides up from the bottom of the screen. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={title}>
          <motion.div className="absolute inset-0 bg-abyss/80 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            className="relative flex max-h-[92dvh] w-full max-w-xl flex-col rounded-t-[1.75rem] border border-b-0 border-line bg-harbor shadow-2xl"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 36 }}
          >
            <div className="flex items-center justify-between px-5 pb-2 pt-4">
              <h2 className="display text-xl font-semibold">{title}</h2>
              <button className="-mr-2 grid h-10 w-10 place-items-center rounded-full text-mute hover:bg-ink/10 hover:text-ink" onClick={onClose} aria-label="Close">
                <X size={20} />
              </button>
            </div>
            <div className="overflow-y-auto px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}

const dateFormat = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' })
/** "Dec 7, 2026" for dated games, "Scroll 041" for the undated ones. */
export function gameLabel(game: { date: string | null; seq: number }): string {
  return game.date ? dateFormat.format(new Date(game.date)) : `Scroll ${String(game.seq).padStart(3, '0')}`
}

export const pct = (x: number, digits = 0) => `${(x * 100).toFixed(digits)}%`
