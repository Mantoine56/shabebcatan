import { Check, Plus, RotateCcw, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useLeague } from '../../app/league'
import { go, href } from '../../app/router'
import { useGameActions } from '../../app/actions'
import { useUI } from '../../app/ui'
import { COLOURS, GLYPHS, newPlayerKey, type Glyph, type Player } from '../../data/roster'
import { explain } from '../../data/store'
import { SandboxStore } from '../../data/sandbox'
import type { Game } from '../../engine/types'
import { Crest } from '../../ui/Crest'
import { GLYPH_ICONS } from '../../ui/glyphs'
import { gameLabel, SectionHead, Sheet } from '../../ui/bits'
import { KeyForm } from './CrewKey'

type Draft = Pick<Player, 'name' | 'colour' | 'glyph'> & { nickname: string; retired: boolean; key: string | null }

const blank = (taken: Player[]): Draft => ({
  key: null,
  name: '',
  nickname: '',
  retired: false,
  colour: COLOURS.find((c) => !taken.some((p) => p.colour === c)) ?? COLOURS[taken.length % COLOURS.length],
  glyph: GLYPHS.find((g) => !taken.some((p) => p.glyph === g)) ?? 'compass',
})

/** The crew: who plays, how they look, and the housekeeping nobody else wants to do. */
export function Crew({ args }: { args: string[] }) {
  const { league, data, store, roster, name } = useLeague()
  const ui = useUI()
  const [draft, setDraft] = useState<Draft | null>(null)
  // The player as they were when the form opened, so a save sends only what was changed in it.
  const [openedAs, setOpenedAs] = useState<Draft | null>(null)
  const edit = (p: Player) => {
    const start: Draft = { key: p.key, name: p.name, nickname: p.nickname ?? '', retired: p.retired ?? false, colour: p.colour, glyph: p.glyph }
    setOpenedAs(start)
    setDraft(start)
  }
  const removed = data.games.filter((g) => g.deletedAt).sort((a, b) => b.date.localeCompare(a.date))

  // #/crew/new opens straight onto the add-a-player form (the log sheet links here).
  useEffect(() => {
    if (args[0] === 'new') setDraft(blank(roster))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [args[0]])

  const closeDraft = () => {
    setDraft(null)
    setTrouble(null)
    if (args[0] === 'new') go('crew')
  }

  const [saving, setSaving] = useState(false)
  const [trouble, setTrouble] = useState<string | null>(null)
  const actions = useGameActions()

  const save = async () => {
    if (!draft || !draft.name.trim() || saving) return
    const key = draft.key ?? newPlayerKey(draft.name, roster.map((p) => p.key))
    const typed = { name: draft.name.trim(), colour: draft.colour, glyph: draft.glyph, nickname: draft.nickname.trim(), retired: draft.retired }
    const before = draft.key && openedAs ? { name: openedAs.name, colour: openedAs.colour, glyph: openedAs.glyph, nickname: openedAs.nickname, retired: openedAs.retired } : null
    const changed = before ? Object.fromEntries(Object.entries(typed).filter(([field, value]) => value !== before[field as keyof typeof before])) : typed
    if (Object.keys(changed).length === 0) return closeDraft()
    setSaving(true)
    setTrouble(null)
    const result = await store.savePlayer(key, changed)
    setSaving(false)
    if (result !== 'saved' && result !== 'unchanged') {
      // The form stays open with what was typed.
      return setTrouble(result === 'needs-key' ? 'This phone needs the crew key first. Enter it, then save again.' : explain(result))
    }
    ui.toast({ message: draft.key ? `${draft.name.trim()} updated.` : `${draft.name.trim()} has joined the crew.` })
    closeDraft()
  }

  return (
    <div className="mx-auto grid max-w-2xl grid-cols-1 gap-8">
      <section>
        <SectionHead
          eyebrow={`${roster.length} settlers`}
          title="The crew"
          aside={
            <button className="btn btn-gold" onClick={() => setDraft(blank(roster))}>
              <Plus size={17} /> Add a player
            </button>
          }
        />
        <div className="card divide-y divide-line-soft">
          {roster.map((p) => (
            <button
              key={p.key}
              className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-ink/[0.03]"
              onClick={() => edit(p)}
            >
              <Crest player={p} size={40} muted={p.retired} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">
                  {p.name}
                  {p.nickname && <span className="ml-2 font-display text-sm font-normal italic text-mute">“{p.nickname}”</span>}
                </div>
                <div className="text-xs text-faint">
                  {league.lines[p.key] ? `${league.lines[p.key].games} games` : 'Yet to play'}
                  {p.retired && ' · retired'}
                </div>
              </div>
              <span className="text-sm font-semibold text-gold">Edit</span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-faint">Renaming a player keeps all their history. Retiring one only hides them from the log screen.</p>
      </section>

      {league.issues.length > 0 && (
        <section>
          <SectionHead eyebrow="Needs a human" title="Games that look wrong" />
          <div className="grid gap-3">
            {league.issues.map((game) => (
              <Issue key={game.id} game={game} />
            ))}
          </div>
        </section>
      )}

      {data.skipped > 0 && (
        <div className="flex items-start gap-3 rounded-2xl border border-brick/40 bg-brick/10 px-4 py-3 text-sm text-[#f0b3a0]">
          <TriangleAlert size={18} className="mt-0.5 shrink-0" />
          <span>
            {data.skipped} stored {data.skipped === 1 ? 'game is' : 'games are'} unreadable (a bad date, a missing winner, or a table that is not 3 to 6 different players) and{' '}
            {data.skipped === 1 ? 'has' : 'have'} been left out. Nothing was deleted; fix or remove {data.skipped === 1 ? 'it' : 'them'} in the Firebase console.
          </span>
        </div>
      )}

      {removed.length > 0 && (
        <section>
          <SectionHead eyebrow="Nothing is ever really deleted" title="Removed games" />
          <div className="card divide-y divide-line-soft">
            {removed.map((g) => (
              <div key={g.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1 text-sm">
                  <div className="truncate font-semibold">{name(g.winner)} won</div>
                  <div className="truncate text-xs text-faint">
                    {gameLabel({ date: g.date, seq: 0 })} · {g.players.map(name).join(', ')}
                  </div>
                </div>
                <button className="btn btn-ghost !min-h-9 text-sm" onClick={() => void actions.restore(g.id)}>
                  <RotateCcw size={15} /> Put back
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      <AccessCard />

      <section>
        <SectionHead title="How the numbers work" />
        <div className="card grid gap-3 p-5 text-sm leading-relaxed text-mute">
          <p>
            <strong className="text-ink">Rating.</strong> Everyone starts at 1500. Winning moves you up, more so against a strong table. Second place counts for something. Players
            below the top two are not ranked against each other, because nobody wrote that down. A rating is provisional for the first ten games.
          </p>
          <p>
            <strong className="text-ink">Win+.</strong> Winning one game in four is average at a four-player table and excellent at a six-player one. Win+ compares your wins with what
            your seats were worth: 100 is exactly average, 120 is twenty percent better.
          </p>
          <p>
            <strong className="text-ink">Season points.</strong> Each calendar year is a season and everyone starts on zero. A win scores one point per opponent at the table. Second
            place scores one.
          </p>
          <p>
            <strong className="text-ink">The scrolls.</strong> The first 260 games come from the old spreadsheet. They have no dates, so they count for all-time numbers and ratings but
            not for seasons or game nights.
          </p>
        </div>
      </section>

      <Sheet open={draft !== null} onClose={closeDraft} title={draft?.key ? 'Edit player' : 'New player'}>
        {draft && (
          <div className="grid gap-5">
            <div className="flex items-center gap-4">
              <Crest player={{ key: 'draft', name: draft.name || 'New player', colour: draft.colour, glyph: draft.glyph }} size={84} />
              <div className="grid flex-1 gap-2">
                <input
                  autoFocus={!draft.key}
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value.slice(0, 24) })}
                  placeholder="Name"
                  aria-label="Name"
                  className="w-full rounded-xl border border-line-soft bg-ink/[0.04] px-3 py-2.5 text-lg font-semibold text-ink placeholder:text-faint"
                />
                <input
                  value={draft.nickname}
                  onChange={(e) => setDraft({ ...draft, nickname: e.target.value.slice(0, 32) })}
                  placeholder="Nickname (optional)"
                  aria-label="Nickname"
                  className="w-full rounded-xl border border-line-soft bg-ink/[0.04] px-3 py-2 text-sm text-ink placeholder:text-faint"
                />
              </div>
            </div>

            <div>
              <div className="eyebrow mb-2">Colour</div>
              <div className="flex flex-wrap gap-2.5">
                {COLOURS.map((c) => (
                  <button
                    key={c}
                    onClick={() => setDraft({ ...draft, colour: c })}
                    aria-label={`Colour ${c}`}
                    aria-pressed={draft.colour === c}
                    className="grid h-10 w-10 place-items-center rounded-full border-2 border-transparent aria-pressed:border-ink"
                    style={{ background: c }}
                  >
                    {draft.colour === c && <Check size={18} color="#0d1b22" strokeWidth={3} />}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="eyebrow mb-2">Emblem</div>
              <div className="grid grid-cols-9 gap-1.5">
                {GLYPHS.map((g: Glyph) => {
                  const Icon = GLYPH_ICONS[g]
                  return (
                    <button
                      key={g}
                      onClick={() => setDraft({ ...draft, glyph: g })}
                      aria-label={g}
                      aria-pressed={draft.glyph === g}
                      className="grid aspect-square place-items-center rounded-xl border border-line-soft text-mute hover:text-ink aria-pressed:border-gold aria-pressed:bg-gold/15 aria-pressed:text-gold"
                    >
                      <Icon size={20} />
                    </button>
                  )
                })}
              </div>
            </div>

            {draft.key && (
              <label className="flex items-center justify-between gap-3 rounded-2xl border border-line-soft px-4 py-3 text-sm">
                <span>
                  <span className="font-semibold text-ink">Retired</span>
                  <span className="block text-xs text-faint">Hidden from the log screen. History stays.</span>
                </span>
                <input type="checkbox" checked={draft.retired} onChange={(e) => setDraft({ ...draft, retired: e.target.checked })} className="h-5 w-5 accent-[#e0b354]" />
              </label>
            )}

            {trouble && (
              <p role="alert" className="rounded-xl border border-brick/40 bg-brick/10 px-3 py-2 text-center text-xs leading-relaxed text-[#f0b3a0]">
                {trouble}
              </p>
            )}
            <button className="btn btn-gold !min-h-13 w-full text-base" disabled={!draft.name.trim() || saving} onClick={() => void save()}>
              {saving ? 'Saving…' : draft.key ? 'Save' : 'Add to the crew'}
            </button>
            {draft.key && (
              <a href={href('player', draft.key)} className="text-center text-sm font-semibold text-gold">
                See their player page
              </a>
            )}
          </div>
        )}
      </Sheet>
    </div>
  )
}

function Issue({ game }: { game: Game }) {
  const { store, data, name } = useLeague()
  const actions = useGameActions()
  const doubled = game.flags.includes('winner-also-second')
  const winner = name(game.winners[0])
  const remove = () => void actions.remove(game.id)
  return (
    <div className="card border-brick/40 p-4">
      <div className="flex items-start gap-3">
        <TriangleAlert size={18} className="mt-0.5 shrink-0 text-brick" />
        <div className="min-w-0 flex-1">
          <a href={href('game', game.id)} className="font-semibold hover:text-gold">
            Game {game.seq} · {gameLabel(game)}
          </a>
          <p className="mt-1 text-sm text-mute">
            {doubled
              ? `${winner} is logged as both the winner and second place. The old totals count it twice.`
              : `Same table, same winner (${winner}) and same second place as the game logged minutes before. It may have been entered twice.`}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {doubled ? (
              <button
                className="btn btn-ghost !min-h-9 text-sm"
                onClick={() => {
                  const stored = data.games.find((g) => g.id === game.id)
                  if (stored) void store.updateGame(game.id, { secondPlaces: stored.secondPlaces.filter((p) => p !== stored.winner) }).then(actions.report)
                }}
              >
                Remove {winner} from second place
              </button>
            ) : (
              <>
                <button className="btn btn-ghost !min-h-9 text-sm" onClick={remove}>
                  It was entered twice: remove it
                </button>
                <button className="btn btn-ghost !min-h-9 text-sm" onClick={() => void store.updateGame(game.id, { verified: true }).then(actions.report)}>
                  Both games happened
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function AccessCard() {
  const { data } = useLeague()
  if (data.mode === 'sandbox') {
    return (
      <section>
        <SectionHead eyebrow="Practice mode" title="Sandbox" />
        <div className="card grid gap-3 p-5 text-sm leading-relaxed text-mute">
          <p>You are looking at a private copy of the league saved in this browser. Log games, add players, break things: none of it reaches the real league.</p>
          <div className="flex flex-wrap gap-2">
            <button
              className="btn btn-ghost"
              onClick={() => {
                SandboxStore.reset()
                location.reload()
              }}
            >
              <RotateCcw size={16} /> Start the sandbox over
            </button>
            {!import.meta.env.DEV && (
              <a className="btn btn-ghost" href={location.pathname}>
                Go to the real league
              </a>
            )}
          </div>
        </div>
      </section>
    )
  }
  return (
    <section>
      <SectionHead eyebrow="Who can log games" title="Crew key" />
      <div className="card grid gap-3 p-5 text-sm leading-relaxed text-mute">
        <p>Anyone with the link can look. Logging and editing needs the crew key once per phone: tap the invite link from the group chat, or type the key here.</p>
        <KeyForm />
        <p className="text-xs text-faint">
          Want to try things without touching the real record? Open the{' '}
          <a className="font-semibold text-gold" href={`${location.pathname}?sandbox`}>
            sandbox
          </a>
          .
        </p>
      </div>
    </section>
  )
}
