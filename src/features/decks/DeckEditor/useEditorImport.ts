import { useCallback, useState } from 'react'
import { useLocation } from 'react-router'
import { useImportedToast } from '@/features/decks/useImportedToast'
import type { ParsedCard } from '@/lib'
import type { useDeckRows } from './useDeckRows'

type Rows = Pick<ReturnType<typeof useDeckRows>, 'importCards' | 'remove'>

/** The import sheet of the editor. «Импорт текста» on the empty home opens it right away. */
export function useEditorImport(rows: Rows, clearQuery: () => void) {
  const { state } = useLocation()
  const importedToast = useImportedToast()
  const [sheet, setSheet] = useState<{ open: boolean; text: string; rowKey?: string }>(() => ({
    open: !!(state as { import?: boolean } | null)?.import,
    text: '',
  }))

  const onPasteImport = useCallback(
    (text: string, rowKey?: string) => setSheet({ open: true, text, rowKey }),
    [],
  )

  const importRows = (cards: ParsedCard[]) => {
    // A new row would be hidden by an active filter.
    clearQuery()
    const keys = rows.importCards(cards, sheet.rowKey)
    importedToast(cards.length, () => rows.remove(...keys))
  }

  return {
    sheet,
    open: () => setSheet({ open: true, text: '' }),
    close: () => setSheet((s) => ({ ...s, open: false })),
    onPasteImport,
    importRows,
  }
}
