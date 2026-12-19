import { Plus, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLeague } from '../../app/league'
import { go } from '../../app/router'
import { useUI } from '../../app/ui'
import { explain, newGameId, type NewGame, type SaveResult } from '../../data/store'
import { lineupKey } from '../../engine/stats'
import type { PlayerKey, StoredGame } from '../../engine/types'
import { Crest } from '../../ui/Crest'
import { Sheet } from '../../ui/bits'

const SESSION_WINDOW_MS = 6 * 3600 * 1000
const DOUBLE_TAP_WINDOW_MS = 2 * 60 * 1000
const PARKED_FOR_MS = 15 * 60 * 1000

interface Draft {
  seated: PlayerKey[]
  winner: PlayerKey | null
  seconds: PlayerKey[]
  note: string
}

/** A half-entered new game set aside while the user goes to add a player. Picked up when the sheet next opens. */
let parked: (Draft & { at: number }) | null = null

interface Props {
  open: boolean
  onClose: () => void
  start: { players?: PlayerKey[]; editId?: string }
}

/**
 * Logging a game. A rematch is four taps: open, winner, second, print.
 * Seat 3 to 6 players, mark first place, optionally mark second. No typing needed.
 *
 * Nothing is saved until the server confirms it. While that is happening the sheet is locked, and
 * if it cannot be saved the sheet stays open with everything still in it.
 */
export function LogSheet({ open, onClose, start }: Props) {
  const { league, store, data, roster, player, name } = useLeague()
  const ui = useUI()
  const [seated, setSeated] = useState<PlayerKey[]>([])
  const [winner, setWinner] = useState<PlayerKey | null>(null)
  const [seconds, setSeconds] = useState<PlayerKey[]>([])
  const [note, setNote] = useState('')
  const [confirmRepeat, setConfirmRepeat] = useState(false)
  // When editing: the game exactly as it was when the sheet opened. The edit is worked out against
  // this, not against whatever the league has become since, so only what was changed here is written.
  const [opened, setOpened] = useState<{ game: StoredGame; seconds: PlayerKey[]; note: string } | null>(null)
  // When adding: the id this sheet will save under. Trying again reuses it, so a retry can never make a second copy.
  const [gameId, setGameId] = useState('')
  const [saving, setSaving] = useState(false)
  const [trouble, setTrouble] = useState<string | null>(null)
  /** Counts openings of the sheet, so a save that finishes late cannot act on a different sheet. */
  const session = useRef(0)

  const editing = opened?.game
  const lastStored = useMemo(() => data.games.filter((g) => !g.deletedAt).sort((a, b) => a.date.localeCompare(b.date)).at(-1), [data.games])

  useEffect(() => {
    if (!open) return
    session.current++
    setConfirmRepeat(false)
    setSaving(false)
    setTrouble(null)
    const game = start.editId ? data.games.find((g) => g.id === start.editId) : undefined
    if (game) {
      // What the sheet shows as second place: the stored list without the winner or anyone not seated.
      const shownSeconds = [...new Set(game.secondPlaces)].filter((p) => p !== game.winner && game.players.includes(p))
      setOpened({ game, seconds: shownSeconds, note: game.note ?? '' })
      setSeated(game.players)
      setWinner(game.winner)
      setSeconds(shownSeconds)
      setNote(game.note ?? '')
      return
    }
    setOpened(null)
    setGameId(newGameId())
    const resumed = !start.players && parked && Date.now() - parked.at < PARKED_FOR_MS ? parked : null
    parked = null
    const recent = lastStored && Date.now() - Date.parse(lastStored.date) < SESSION_WINDOW_MS ? lastStored.players : []
    setSeated(resumed?.seated ?? start.players ?? recent)
    setWinner(resumed?.winner ?? null)
    setSeconds(resumed?.seconds ?? [])
    setNote(resumed?.note ?? '')
    // Reset only when the sheet opens, not when the league updates underneath it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, start])

  const presets = useMemo(() => {
    const recentKeys = new Set(league.games.slice(-80).map((g) => lineupKey(g.players)))
    const frequent = league.lineups.filter((l) => recentKeys.has(l.key)).slice(0, 3).map((l) => l.players)
    const last = lastStored ? [lastStored.players] : []
    const seen = new Set<string>()
    return [...last, ...frequent].filter((players) => {
      const key = lineupKey(players)
      if (seen.has(key)) return false
      seen.add(key)
      return true
    }).slice(0, 3)
  }, [league, lastStored])

  const bench = roster.filter((p) => !p.retired && !seated.includes(p.key))
  const full = seated.length >= 6

  const touched = () => {
    setConfirmRepeat(false)
    setTrouble(null)
  }
  const seat = (key: PlayerKey) => {
    if (full) return
    setSeated((s) => [...s, key])
    touched()
  }
  const unseat = (key: PlayerKey) => {
    setSeated((s) => s.filter((p) => p !== key))
    setSeconds((s) => s.filter((p) => p !== key))
    setWinner((w) => (w === key ? null : w))
    touched()
  }
  const seatTable = (players: PlayerKey[]) => {
    setSeated(players)
    setWinner(null)
    setSeconds([])
    touched()
  }
  const markWinner = (key: PlayerKey) => {
    setWinner((w) => (w === key ? null : key))
    setSeconds((s) => s.filter((p) => p !== key))
    touched()
  }
  const markSecond = (key: PlayerKey) => {
    setSeconds((s) => (s.includes(key) ? s.filter((p) => p !== key) : [...s, key]))
    setWinner((w) => (w === key ? null : w))
    touched()
  }

  const problem =
    seated.length < 3 ? `Seat ${3 - seated.length} more ${3 - seated.length === 1 ? 'player' : 'players'}` : !winner ? 'Tap 1st on the winner' : null

  const looksLikeRepeat =
    !editing &&
    lastStored !== undefined &&
    Date.now() - Date.parse(lastStored.date) < DOUBLE_TAP_WINDOW_MS &&
    lastStored.winner === winner &&
    lineupKey(lastStored.players) === lineupKey(seated) &&
    lineupKey(lastStored.secondPlaces) === lineupKey(seconds)

  /** The edit as a patch: only what was changed in this sheet. */
  const editPatch = (): Partial<NewGame> => {
    if (!opened || !winner) return {}
    const patch: Partial<NewGame> = {}
    const seatsChanged = lineupKey(seated) !== lineupKey(opened.game.players)
    const winnerChanged = winner !== opened.game.winner
    if (seatsChanged) patch.players = seated
    if (winnerChanged) patch.winner = winner
    // A change of table or winner changes what "second place" means, so what is shown is sent as it stands.
    if (seatsChanged || winnerChanged || lineupKey(seconds) !== lineupKey(opened.seconds)) patch.secondPlaces = seconds
    if (note.trim() !== opened.note) patch.note = note.trim()
    return patch
  }

  const explainHere = (result: SaveResult): string =>
    result === 'needs-key'
      ? `This phone needs the crew key first. Enter it, then tap ${editing ? 'Save changes' : 'Print the result'} again.`
      : result === 'conflict'
        ? 'Someone else changed this game while you had it open, so nothing was saved. Your changes are still here. Close this and open the game again to see theirs.'
        : `${explain(result) ?? 'That did not save.'} Everything you entered is still here.`

  const submit = async () => {
    if (problem || !winner || saving) return
    const mine = session.current
    let result: SaveResult
    if (opened) {
      const patch = editPatch()
      if (Object.keys(patch).length === 0) return onClose()
      setSaving(true)
      result = await store.updateGame(opened.game.id, patch, opened.game)
    } else {
      if (looksLikeRepeat && !confirmRepeat) return setConfirmRepeat(true)
      setSaving(true)
      result = await store.addGame(gameId, { players: seated, winner, secondPlaces: seconds, secondRecorded: seconds.length > 0, note: note.trim() || undefined })
    }
    // The sheet was closed and reopened for something else while this was saving: leave the new one alone.
    if (session.current !== mine) {
      if (result === 'saved') ui.toast({ message: opened ? 'Game updated.' : 'Game saved.' })
      return
    }
    setSaving(false)
    if (result === 'saved' || result === 'unchanged') {
      onClose()
      if (opened) ui.toast({ message: 'Game updated.' })
      else go('game', gameId, 'fresh')
    } else {
      setTrouble(explainHere(result))
    }
  }

  const addPlayer = () => {
    if (!editing) parked = { seated, winner, seconds, note, at: Date.now() }
    onClose()
    go('crew', 'new')
  }

  return (
    <Sheet open={open} onClose={() => !saving && onClose()} title={editing ? 'Edit game' : 'Log a game'}>
      <fieldset disabled={saving} className="m-0 min-w-0 border-0 p-0 disabled:opacity-70" aria-busy={saving}>
        {!editing && presets.length > 0 && (
          <div className="scroll-x -mx-5 mb-4 flex gap-2 px-5">
            {presets.map((players, i) => (
              <button key={lineupKey(players)} className="chip !h-auto !min-h-11 flex-col !items-start !gap-0 !py-1.5" aria-pressed={lineupKey(players) === lineupKey(seated)} onClick={() => seatTable(players)}>
                <span className="text-[0.62rem] uppercase tracking-wider opacity-70">{i === 0 && lastStored && lineupKey(lastStored.players) === lineupKey(players) ? 'Last table' : 'Regular table'}</span>
                <span>{players.map(name).join(' · ')}</span>
              </button>
            ))}
          </div>
        )}

        <div className="mb-2 flex items-baseline justify-between">
          <div className="eyebrow">At the table</div>
          <div className="num text-xs text-mute">{seated.length}/6</div>
        </div>
        {seated.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line-soft px-4 py-6 text-center text-sm text-mute">Tap players below to seat them.</div>
        ) : (
          <ul className="grid gap-2">
            {seated.map((key) => {
              const isWinner = winner === key
              const isSecond = seconds.includes(key)
              return (
                <li
                  key={key}
                  className={`flex items-center gap-3 rounded-2xl border px-3 py-2 transition-colors ${isWinner ? 'border-gold bg-gold/15' : isSecond ? 'border-silver/60 bg-silver/10' : 'border-line-soft bg-ink/[0.03]'}`}
                >
                  <Crest player={player(key)} size={38} />
                  <span className="min-w-0 flex-1 truncate font-semibold">{name(key)}</span>
                  <button className="chip !min-h-11 !px-4" aria-pressed={isWinner} onClick={() => markWinner(key)} aria-label={`${name(key)} won`}>
                    1st
                  </button>
                  <button
                    className={`chip !min-h-11 !px-4 ${isSecond ? '!border-silver !bg-silver !text-[#1a1405]' : ''}`}
                    aria-pressed={isSecond}
                    onClick={() => markSecond(key)}
                    aria-label={`${name(key)} came second`}
                  >
                    2nd
                  </button>
                  <button className="grid h-9 w-7 place-items-center text-faint hover:text-ink" onClick={() => unseat(key)} aria-label={`Remove ${name(key)} from the table`}>
                    <X size={18} />
                  </button>
                </li>
              )
            })}
          </ul>
        )}

        {(bench.length > 0 || !full) && (
          <>
            <div className="eyebrow mb-2 mt-5">On the bench</div>
            <div className="flex flex-wrap gap-2">
              {bench.map((p) => (
                <button key={p.key} className="chip !min-h-11 !pl-1.5 disabled:opacity-40" disabled={full} onClick={() => seat(p.key)}>
                  <Crest player={p} size={30} />
                  {p.name}
                </button>
              ))}
              <button className="chip !min-h-11 border-dashed" onClick={addPlayer}>
                <Plus size={16} /> New player
              </button>
            </div>
          </>
        )}

        <label className="mt-5 block">
          <span className="eyebrow">Note for the record (optional)</span>
          <input
            value={note}
            onChange={(e) => {
              setNote(e.target.value.slice(0, 140))
              setTrouble(null)
            }}
            placeholder="Monopoly on wheat at 11:45 pm"
            className="mt-2 w-full rounded-xl border border-line-soft bg-ink/[0.04] px-3 py-2.5 text-sm text-ink placeholder:text-faint"
          />
        </label>
      </fieldset>

      <div className="sticky bottom-0 -mx-5 mt-5 bg-gradient-to-t from-harbor from-70% to-transparent px-5 pb-1 pt-4">
        {seconds.length === 0 && winner && !problem && !trouble && <p className="mb-2 text-center text-xs text-mute">No second place marked. That is fine: it will be recorded as unknown.</p>}
        {trouble && (
          <p role="alert" className="mb-2 rounded-xl border border-brick/40 bg-brick/10 px-3 py-2 text-center text-xs leading-relaxed text-[#f0b3a0]">
            {trouble}
          </p>
        )}
        <button className="btn btn-gold w-full !min-h-14 text-base" disabled={problem !== null || saving} onClick={() => void submit()}>
          {problem ?? (saving ? 'Saving…' : confirmRepeat ? 'Same as the last game. Log it again?' : editing ? 'Save changes' : trouble ? 'Try again' : 'Print the result')}
        </button>
      </div>
    </Sheet>
  )
}
