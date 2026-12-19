import { HeartCrack, Trophy as TrophyIcon } from 'lucide-react'
import { useLeague } from '../../app/league'
import { href } from '../../app/router'
import type { Trophy } from '../../engine/trophies'
import { Crest } from '../../ui/Crest'
import { SectionHead } from '../../ui/bits'

export function Trophies() {
  const { league } = useLeague()
  const proud = league.trophies.filter((t) => !t.shame)
  const shame = league.trophies.filter((t) => t.shame)
  const claimed = league.trophies.filter((t) => t.holders.length > 0).length
  return (
    <div className="grid grid-cols-1 gap-7">
      <section>
        <SectionHead eyebrow={`${claimed} of ${league.trophies.length} claimed`} title="The cabinet" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {proud.map((t) => (
            <TrophyCard key={t.id} trophy={t} />
          ))}
        </div>
      </section>
      <section>
        <SectionHead eyebrow="Earned the hard way" title="The other shelf" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {shame.map((t) => (
            <TrophyCard key={t.id} trophy={t} />
          ))}
        </div>
      </section>
    </div>
  )
}

function TrophyCard({ trophy }: { trophy: Trophy }) {
  const { player, name } = useLeague()
  const unclaimed = trophy.holders.length === 0
  const tone = trophy.shame ? 'text-[#f0a48c]' : 'text-gold'
  const Icon = trophy.shame ? HeartCrack : TrophyIcon
  return (
    <div className={`card p-4 ${trophy.shame ? 'border-brick/35 bg-brick/[0.06]' : ''} ${unclaimed ? 'opacity-55' : ''}`}>
      <div className="flex items-start gap-3">
        <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl border ${trophy.shame ? 'border-brick/40 bg-brick/15' : 'border-gold/40 bg-gold/10'} ${tone}`}>
          <Icon size={21} strokeWidth={2} aria-hidden />
        </div>
        <div className="min-w-0">
          <h3 className="display text-lg font-semibold leading-tight text-ink">{trophy.name}</h3>
          <p className="mt-0.5 text-[0.8rem] leading-snug text-mute">{trophy.blurb}</p>
        </div>
      </div>
      <div className="mt-3 border-t border-line-soft pt-3">
        {unclaimed ? (
          <div className="text-xs font-bold uppercase tracking-wider text-faint">Unclaimed</div>
        ) : (
          <div className="flex flex-wrap gap-x-3 gap-y-2">
            {trophy.holders.map((h) => (
              <a key={h.player} href={href('player', h.player)} className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink hover:text-gold">
                <Crest player={player(h.player)} size={24} />
                {name(h.player)}
                {h.count > 1 && <span className={`num text-xs font-bold ${tone}`}>×{h.count}</span>}
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
