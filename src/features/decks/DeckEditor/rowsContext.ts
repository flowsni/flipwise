import { createContext, useContext } from 'react'
import type { Row } from './useDeckRows'

export interface RowsContextValue {
  rows: Row[]
  indexOf: Map<string, number>
  duplicateHint: (i: number) => string | undefined
  isShown: (r: Row) => boolean
  lastShown: number
  termLang: string
  defLang: string
  filtering: boolean
  onUpdate: (key: string, patch: Partial<Row>) => void
  onRemove: (key: string) => void
  onPasteImport: (text: string, rowKey?: string) => void
  onAdd: () => void
}

// Rows are read from context, not passed down: a Reorder.Item has drag on, so each time one
// re-renders Motion re-measures every row of the list. Typing must re-render only the fields.
export const RowsContext = createContext<RowsContextValue | null>(null)

export const useRows = () => useContext(RowsContext)!
