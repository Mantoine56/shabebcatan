import { useEffect, useRef } from 'react'
import { go } from '../../app/router'
import { Archive } from './Archive'
import { Nights } from './Nights'
import { Records } from './Records'
import { Seasons } from './Seasons'
import { Trophies } from './Trophies'
import { Wrapped } from './Wrapped'

const TABS = [
  { value: 'seasons', label: 'Seasons', view: Seasons },
  { value: 'records', label: 'Records', view: Records },
  { value: 'trophies', label: 'Trophies', view: Trophies },
  { value: 'nights', label: 'Nights', view: Nights },
  { value: 'archive', label: 'Archive', view: Archive },
  { value: 'wrapped', label: 'Wrapped', view: Wrapped },
] as const

/** The league's history, one tab per way of looking at it. The tab lives in the URL: #/chronicles/records. */
export function Chronicles({ args }: { args: string[] }) {
  const tab = TABS.find((t) => t.value === args[0]) ?? TABS[0]
  const View = tab.view
  const active = useRef<HTMLButtonElement>(null)
  // On a phone the later tabs sit off-screen; bring the current one into view.
  useEffect(() => {
    active.current?.scrollIntoView({ inline: 'center', block: 'nearest' })
  }, [tab.value])
  return (
    <div className="grid grid-cols-1 gap-5">
      <div>
        <div className="eyebrow mb-1">The official record</div>
        <h1 className="display text-3xl font-semibold text-ink">Chronicles</h1>
      </div>
      <div className="scroll-x -mx-4 flex gap-2 px-4" role="tablist" aria-label="Chronicles sections">
        {TABS.map((t) => (
          <button key={t.value} ref={t.value === tab.value ? active : undefined} role="tab" aria-selected={t.value === tab.value} className="chip" onClick={() => go('chronicles', t.value)}>
            {t.label}
          </button>
        ))}
      </div>
      <View />
    </div>
  )
}
