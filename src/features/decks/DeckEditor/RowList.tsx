import { AnimatePresence, Reorder } from 'motion/react'
import { memo, type ReactElement, useRef } from 'react'
import { EditorRow } from './EditorRow'
import { useRows } from './rowsContext'

/** Renders only when the order of rows changes. */
export const RowList = memo(function RowList({
  keys,
  onReorder,
}: {
  keys: string[]
  onReorder: (keys: string[]) => void
}) {
  return (
    <Reorder.Group axis="y" values={keys} onReorder={onReorder} className="flex flex-col gap-2.5">
      <AnimatePresence initial={false} presenceAffectsLayout={false}>
        {keys.map((k) => (
          <RowSlot key={k} rowKey={k} />
        ))}
      </AnimatePresence>
    </Reorder.Group>
  )
})

function RowSlot({ rowKey }: { rowKey: string }) {
  const c = useRows()
  // A removed row is gone from the context while it animates out: keep what it last rendered.
  const el = useRef<ReactElement | null>(null)
  const i = c.indexOf.get(rowKey)
  if (i !== undefined)
    el.current = (
      <EditorRow
        rowKey={rowKey}
        index={i}
        hidden={!c.isShown(c.rows[i]!)}
        draggable={!c.filtering}
        onRemove={c.onRemove}
      />
    )
  return el.current
}
