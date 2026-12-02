import { createContext, useContext } from 'react'
import type { AddDefaults } from '../tasks/QuickAdd'

export interface SheetApi {
  /** Opens a task for editing. */
  openTask: (id: string) => void
  /** Opens the add form as a window (the + button). */
  openAdd: (defaults?: AddDefaults) => void
}

export const SheetContext = createContext<SheetApi>({ openTask: () => {}, openAdd: () => {} })

export function useSheet(): SheetApi {
  return useContext(SheetContext)
}
