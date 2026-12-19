import { Check, KeyRound } from 'lucide-react'
import { useState } from 'react'
import { useLeague } from '../../app/league'
import { Sheet } from '../../ui/bits'

export function KeyForm({ onLinked }: { onLinked?: () => void }) {
  const { store } = useLeague()
  const [key, setKey] = useState('')
  const [state, setState] = useState<'idle' | 'checking' | 'wrong' | 'linked'>('idle')
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!key.trim()) return
    setState('checking')
    const ok = await store.claimCrewKey(key)
    setState(ok ? 'linked' : 'wrong')
    if (ok) onLinked?.()
  }
  if (state === 'linked') {
    return (
      <div className="flex items-center gap-2 font-semibold text-wood">
        <Check size={18} /> This phone is part of the crew.
      </div>
    )
  }
  return (
    <form onSubmit={submit} className="grid gap-2">
      <div className="flex gap-2">
        <input
          value={key}
          onChange={(e) => {
            setKey(e.target.value)
            setState('idle')
          }}
          placeholder="Crew key"
          aria-label="Crew key"
          autoCapitalize="none"
          autoCorrect="off"
          className="min-w-0 flex-1 rounded-xl border border-line-soft bg-ink/[0.04] px-3 py-2.5 text-ink placeholder:text-faint"
        />
        <button className="btn btn-gold" disabled={state === 'checking' || !key.trim()}>
          <KeyRound size={16} /> {state === 'checking' ? 'Checking…' : 'Link'}
        </button>
      </div>
      {state === 'wrong' && <p className="text-sm text-brick">That key did not work. Check the pinned message in the group chat.</p>}
    </form>
  )
}

/** Pops up when a save is refused because this phone has not been linked yet. */
export function CrewKeySheet() {
  const { data, store } = useLeague()
  return (
    <Sheet open={data.needsCrewKey} onClose={() => store.dismissCrewKeyPrompt()} title="One thing first">
      <div className="grid gap-4 pb-2 text-sm leading-relaxed text-mute">
        <p>
          This phone is not part of the crew yet, so nothing was saved. Enter the crew key (it is in the group chat); you only do this once per phone. Then do what you were
          doing again: whatever you had entered is still there.
        </p>
        <KeyForm />
      </div>
    </Sheet>
  )
}
