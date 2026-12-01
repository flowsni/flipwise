import { motion } from 'motion/react'
import { IconButton } from '@/design/Button'
import { IconX } from '@/design/icons'
import { spring } from '@/design/motion'
import { t } from '@/i18n/ru'
import type { ToastOptions, ToastPlacement } from './index'

// mb-20 (80px) clears the bottom bars of the home screen (60px) and the editor (68px).
const positions: Record<ToastPlacement, string> = {
  bottom: 'self-end mb-2',
  raised: 'self-end mb-20',
  top: 'self-start mt-16',
}

export function ToastView({
  toast,
  position,
  onPause,
  onResume,
  onDismiss,
}: {
  toast: ToastOptions
  position: ToastPlacement
  onPause: () => void
  onResume: () => void
  onDismiss: () => void
}) {
  const top = position === 'top'
  return (
    <motion.div
      layout
      data-placement={position}
      initial={{ opacity: 0, y: top ? -24 : 24, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: top ? -16 : 16, scale: 0.97 }}
      transition={spring}
      // WCAG 2.2.1: pause auto-dismiss while the toast is hovered or focused.
      onMouseEnter={onPause}
      onMouseLeave={onResume}
      onFocus={onPause}
      onBlur={onResume}
      className={`pointer-events-auto col-start-1 row-start-1 flex max-w-md items-center gap-3 rounded-2xl bg-toast py-2 pr-2 pl-4 text-[1.0625rem] text-toast-ink shadow-float ${positions[position]}`}
    >
      <span title={toast.message} className="line-clamp-2 min-w-0 flex-1 [overflow-wrap:anywhere]">
        {toast.message}
      </span>
      {toast.action && (
        <button
          type="button"
          onClick={() => {
            toast.action?.onClick()
            onDismiss()
          }}
          className="min-h-11 shrink-0 rounded-xl px-4 font-semibold whitespace-nowrap text-toast-action hover:bg-white/10 dark:hover:bg-black/5"
        >
          {toast.action.label}
        </button>
      )}
      <IconButton
        label={t.app.close}
        size="sm"
        className="text-toast-ink hover:bg-white/10 dark:hover:bg-black/5"
        onClick={onDismiss}
      >
        <IconX size={18} />
      </IconButton>
    </motion.div>
  )
}
