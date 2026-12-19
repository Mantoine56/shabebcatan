import { explain, type SaveResult } from '../data/store'
import { useLeague } from './league'
import { useUI } from './ui'

/** Removing and restoring games, with the toast and Undo that go with them. Used from several screens. */
export function useGameActions() {
  const { store } = useLeague()
  const ui = useUI()

  /** Tells the user about a save that did not go through. Returns whether it was saved. */
  const report = (result: SaveResult): boolean => {
    const text = explain(result)
    if (text) ui.toast({ message: text })
    return result === 'saved'
  }

  const restore = async (id: string): Promise<boolean> => report(await store.restoreGame(id))

  const remove = async (id: string): Promise<boolean> => {
    const removed = report(await store.removeGame(id))
    if (removed) ui.toast({ message: 'Game removed.', action: { label: 'Undo', run: () => void restore(id) } })
    return removed
  }

  return { report, remove, restore }
}
