import { createContext, useContext } from 'react'
import type { PlayerKey } from '../engine/types'

export interface Toast {
  message: string
  action?: { label: string; run: () => void }
}

interface UI {
  /** Opens the log-a-game sheet, optionally with a table already seated or an existing game to edit. */
  openLog: (start?: { players?: PlayerKey[]; editId?: string }) => void
  toast: (toast: Toast) => void
}

export const UIContext = createContext<UI | null>(null)

export function useUI(): UI {
  const ui = useContext(UIContext)
  if (!ui) throw new Error('useUI must be used inside the app shell')
  return ui
}
