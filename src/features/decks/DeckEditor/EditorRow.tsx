import { motion, Reorder, useDragControls } from 'motion/react'
import { memo } from 'react'
import { IconButton, IconGrip, IconX } from '@/design'
import { t } from '@/i18n/ru'
import { RowFields } from './RowFields'

/** The draggable shell of a row; it does not re-render while its fields are typed in. */
export const EditorRow = memo(function EditorRow({
  rowKey,
  index,
  hidden,
  draggable,
  onRemove,
}: {
  rowKey: string
  index: number
  /** Filtered out: kept mounted (focus and typed text survive) but not shown. */
  hidden: boolean
  draggable: boolean
  onRemove: (key: string) => void
}) {
  const controls = useDragControls()
  return (
    <Reorder.Item
      value={rowKey}
      dragListener={false}
      dragControls={controls}
      data-row={rowKey}
      hidden={hidden}
      // Motion moves a focused item with Space and arrows; with a filter the neighbours are
      // hidden rows, so the row must stay where it is.
      onKeyDown={(e) => {
        if (!draggable && e.target === e.currentTarget && e.key !== 'Tab') e.preventDefault()
      }}
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.15 } }}
      whileDrag={{ scale: 1.02, boxShadow: 'var(--fw-shadow-float)' }}
      className="relative flex scroll-mb-28 items-stretch gap-1 rounded-2xl border border-line bg-surface p-2"
    >
      {/* Reorder.Item makes any focus inside it the group's tab stop, which re-renders the whole
          group: moving between rows would re-measure every row. The row itself still takes it. */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: only stops focus events bubbling */}
      <div className="contents" onFocus={(e) => e.stopPropagation()}>
        {/* The number is the row's place in the whole set, also while filtering: the duplicate
            hint «№ 13» points to it. */}
        <div className="flex w-11 shrink-0 flex-col items-center">
          <span aria-hidden className="pt-1 text-[0.75rem] text-ink-3 tabular-nums">
            {index + 1}
          </span>
          {draggable && (
            <button
              type="button"
              aria-label={`${t.editor.dragRow} ${index + 1}`}
              className="flex w-full flex-1 cursor-grab touch-none items-center justify-center rounded-lg text-ink-3 hover:bg-surface-2 active:cursor-grabbing"
              onPointerDown={(e) => controls.start(e)}
            >
              <IconGrip size={18} />
            </button>
          )}
        </div>
        <RowFields rowKey={rowKey} />
        <motion.div className="flex items-center">
          <IconButton
            size="sm"
            label={`${t.editor.removeRow} ${index + 1}`}
            onClick={() => onRemove(rowKey)}
          >
            <IconX size={18} />
          </IconButton>
        </motion.div>
      </div>
    </Reorder.Item>
  )
})
