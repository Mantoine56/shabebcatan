import { AnimatePresence, motion } from 'motion/react'
import { BookOpen, ListOrdered, Map as MapIcon, Plus, Users, UsersRound } from 'lucide-react'
import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { useLeague } from './app/league'
import { href, useRoute } from './app/router'
import { UIContext, type Toast } from './app/ui'
import type { PlayerKey } from './engine/types'
import { CrewKeySheet } from './features/crew/CrewKey'
import { Island } from './features/island/Island'
import { LogSheet } from './features/log/LogSheet'

type PageComponent = ComponentType<{ args: string[] }>
/** Every page but the home screen loads on demand, so the first paint stays small. */
const page = <K extends string>(load: () => Promise<Record<K, PageComponent>>, name: K) => lazy(() => load().then((m) => ({ default: m[name] })))

const PAGES: Record<string, PageComponent> = {
  '': Island,
  rankings: page(() => import('./features/rankings/Rankings'), 'Rankings'),
  chronicles: page(() => import('./features/chronicles/Chronicles'), 'Chronicles'),
  table: page(() => import('./features/table/TableTalk'), 'TableTalk'),
  player: page(() => import('./features/player/PlayerPage'), 'PlayerPage'),
  rivalry: page(() => import('./features/player/RivalryPage'), 'RivalryPage'),
  game: page(() => import('./features/gazette/GamePage'), 'GamePage'),
  crew: page(() => import('./features/crew/Crew'), 'Crew'),
}

const TABS = [
  { page: '', label: 'Island', icon: MapIcon },
  { page: 'rankings', label: 'Rankings', icon: ListOrdered },
  { page: 'chronicles', label: 'Chronicles', icon: BookOpen },
  { page: 'table', label: 'Tonight', icon: Users },
]

export function App() {
  const { data, store } = useLeague()
  const route = useRoute()
  const [log, setLog] = useState<{ open: boolean; start: { players?: PlayerKey[]; editId?: string } }>({ open: false, start: {} })
  const [toast, setToast] = useState<Toast | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const showToast = useCallback((next: Toast) => {
    setToast(next)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(null), next.action ? 9000 : 4000)
  }, [])
  const ui = useMemo(() => ({ openLog: (start = {}) => setLog({ open: true, start }), toast: showToast }), [showToast])

  // A crew invite link looks like https://…/#join=the-key. Use it once, then tidy the address bar.
  useEffect(() => {
    const match = location.hash.match(/^#join=(.+)$/)
    if (!match) return
    history.replaceState(null, '', location.pathname + location.search)
    void store.claimCrewKey(decodeURIComponent(match[1])).then((ok) =>
      showToast({ message: ok ? 'This phone is now part of the crew. You can log games.' : 'That invite link did not work. Ask for a fresh one.' }),
    )
  }, [store, showToast])

  const Page = PAGES[route.page] ?? Island
  const tabPage = TABS.some((t) => t.page === route.page) ? route.page : null

  return (
    <UIContext value={ui}>
      <div className="mx-auto min-h-dvh max-w-5xl px-4 pb-32 pt-[calc(0.75rem+env(safe-area-inset-top))]">
        <header className="mb-5 flex items-center justify-between">
          <a href={href('')} className="group flex items-baseline gap-2">
            <span className="display text-[1.35rem] font-bold tracking-tight text-ink">Shabeb</span>
            <span className="display text-[1.35rem] font-light italic text-gold">Catan</span>
          </a>
          <div className="flex items-center gap-2">
            {data.mode === 'live' && data.ready && !data.synced && (
              <span className="rounded-full border border-line-soft bg-ink/[0.06] px-2.5 py-1 text-[0.7rem] font-semibold text-mute" title="No word from the server. This is the copy saved on this phone; games you log will be sent when it reconnects.">
                Offline copy
              </span>
            )}
            {data.mode === 'sandbox' && (
              <span className="rounded-full border border-brick/50 bg-brick/15 px-2.5 py-1 text-[0.7rem] font-semibold text-[#f0a48c]" title="Nothing you do here is saved to the real league.">
                Sandbox
              </span>
            )}
            <a href={href('crew')} className="grid h-10 w-10 place-items-center rounded-full border border-line-soft text-mute hover:text-ink" aria-label="Crew and settings">
              <UsersRound size={18} />
            </a>
          </div>
        </header>

        {!data.ready ? (
          <Loading error={data.error} />
        ) : (
          <AnimatePresence mode="wait">
            <motion.main key={route.page + route.args.join('/')} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
              <PageBoundary>
                <Suspense fallback={<div className="py-24 text-center text-sm text-faint">Turning the page…</div>}>
                  <Page args={route.args} />
                </Suspense>
              </PageBoundary>
            </motion.main>
          </AnimatePresence>
        )}
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-[calc(0.6rem+env(safe-area-inset-bottom))]" aria-label="Main">
        <div className="relative grid w-full max-w-md grid-cols-5 items-center rounded-[1.6rem] border border-line bg-harbor/90 px-1.5 py-1.5 shadow-[0_20px_50px_-12px_rgb(0_0_0/0.9)] backdrop-blur-xl">
          {TABS.slice(0, 2).map((tab) => (
            <TabLink key={tab.page} {...tab} active={tabPage === tab.page} />
          ))}
          <div className="flex justify-center">
            <button
              onClick={() => ui.openLog()}
              disabled={!data.ready}
              className="btn-gold -mt-7 grid h-16 w-16 place-items-center rounded-full border-4 border-abyss transition-transform active:scale-95 disabled:opacity-40"
              aria-label="Log a game"
            >
              <Plus size={28} strokeWidth={2.75} />
            </button>
          </div>
          {TABS.slice(2).map((tab) => (
            <TabLink key={tab.page} {...tab} active={tabPage === tab.page} />
          ))}
        </div>
      </nav>

      <LogSheet open={log.open} start={log.start} onClose={() => setLog((l) => ({ ...l, open: false }))} />
      <CrewKeySheet />

      <AnimatePresence>
        {toast && (
          <motion.div
            className="fixed inset-x-0 bottom-28 z-[60] flex justify-center px-4"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            role="status"
          >
            <div className="flex max-w-md items-center gap-3 rounded-2xl border border-line bg-tile px-4 py-3 text-sm shadow-2xl">
              <span>{toast.message}</span>
              {toast.action && (
                <button
                  className="shrink-0 font-bold text-gold"
                  onClick={() => {
                    toast.action!.run()
                    setToast(null)
                  }}
                >
                  {toast.action.label}
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </UIContext>
  )
}

/** Keeps one broken page from taking the whole app down with it. */
class PageBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="card mx-auto mt-10 max-w-sm p-8 text-center">
        <div className="display text-xl font-semibold">This page ran aground</div>
        <p className="mt-2 text-sm text-mute">Something went wrong drawing it. The rest of the app is fine.</p>
        <button className="btn btn-ghost mt-5" onClick={() => location.reload()}>
          Reload
        </button>
      </div>
    )
  }
}

function TabLink({ page, label, icon: Icon, active }: { page: string; label: string; icon: typeof MapIcon; active: boolean }) {
  return (
    <a
      href={href(page)}
      aria-current={active ? 'page' : undefined}
      className={`flex flex-col items-center gap-0.5 rounded-2xl py-1.5 text-[0.66rem] font-semibold transition-colors ${active ? 'text-gold' : 'text-mute hover:text-ink'}`}
    >
      <Icon size={21} strokeWidth={active ? 2.4 : 1.9} />
      {label}
    </a>
  )
}

function Loading({ error }: { error: string | null }) {
  return (
    <div className="card mx-auto mt-16 max-w-sm p-8 text-center">
      {error ? (
        <>
          <div className="display text-xl font-semibold">Could not reach the league</div>
          <p className="mt-2 text-sm text-mute">{error}</p>
          <button className="btn btn-ghost mt-5" onClick={() => location.reload()}>
            Try again
          </button>
        </>
      ) : (
        <>
          <div className="display animate-pulse text-xl font-semibold text-gold">Unrolling the charts…</div>
          <p className="mt-2 text-sm text-mute">Fetching every game ever played.</p>
        </>
      )}
    </div>
  )
}
