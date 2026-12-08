import { memo, type ReactElement, useRef } from 'react'
import { inputClass } from '@/design'
import { t } from '@/i18n/ru'
import { type RowsContextValue, useRows } from './rowsContext'
import type { Row } from './useDeckRows'

export function RowFields({ rowKey }: { rowKey: string }) {
  const c = useRows()
  // Keeps the last fields while a removed row animates out.
  const el = useRef<ReactElement | null>(null)
  const i = c.indexOf.get(rowKey)
  if (i !== undefined)
    el.current = (
      <Fields
        row={c.rows[i]!}
        index={i}
        termLang={c.termLang}
        defLang={c.defLang}
        duplicateOf={c.duplicateHint(i)}
        // Enter adds a card in the last row you can see (with a filter, not the deck's last one).
        isLast={i === c.lastShown}
        onUpdate={c.onUpdate}
        onPasteImport={c.onPasteImport}
        onAdd={c.onAdd}
      />
    )
  return el.current
}

const Fields = memo(function Fields({
  row,
  index,
  termLang,
  defLang,
  duplicateOf,
  isLast,
  onUpdate,
  onPasteImport,
  onAdd,
}: Pick<RowsContextValue, 'termLang' | 'defLang' | 'onUpdate' | 'onPasteImport' | 'onAdd'> & {
  row: Row
  index: number
  duplicateOf?: string
  isLast: boolean
}) {
  const hintId = `dup-${row.key}`
  const onPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text')
    const lines = text.split(/\r?\n/).filter((l) => l.trim())
    if (lines.length >= 2 || text.includes('\t')) {
      e.preventDefault()
      // The pasted cards replace the row only when it is empty.
      onPasteImport(text, row.term || row.definition ? undefined : row.key)
    }
  }
  return (
    <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
      <input
        aria-label={`${t.editor.term} ${index + 1}`}
        placeholder={t.editor.term}
        lang={termLang}
        dir="auto"
        enterKeyHint="next"
        autoCapitalize="none"
        autoCorrect="off"
        value={row.term}
        aria-describedby={duplicateOf ? hintId : undefined}
        onChange={(e) => onUpdate(row.key, { term: e.target.value })}
        onPaste={onPaste}
        className={`${inputClass} border-transparent bg-surface-2 font-medium`}
      />
      <input
        aria-label={`${t.editor.definition} ${index + 1}`}
        placeholder={t.editor.definition}
        lang={defLang}
        dir="auto"
        enterKeyHint="next"
        autoCapitalize="none"
        autoCorrect="off"
        value={row.definition}
        onChange={(e) => onUpdate(row.key, { definition: e.target.value })}
        onPaste={onPaste}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && isLast) {
            e.preventDefault()
            onAdd()
          }
        }}
        className={`${inputClass} border-transparent bg-surface-2`}
      />
      {duplicateOf && (
        <p id={hintId} className="px-1 text-[0.875rem] text-sun-ink sm:col-span-2">
          {duplicateOf}
        </p>
      )}
    </div>
  )
})
