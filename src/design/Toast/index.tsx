import { AnimatePresence } from 'motion/react'
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'
import { ToastView } from './ToastView'
import { useToastTimer } from './useToastTimer'

export interface ToastOptions {
  message: string
  action?: { label: string; onClick: () => void }
  /** Moves focus to the action: the control that had it is gone. */
  focusAction?: boolean
  /** ms; 0 keeps the toast until dismissed. */
  duration?: number
  /** For toasts shown before a study screen mounts: without it they appear below, then jump up. */
  top?: boolean
}

/** `raised` clears a bottom action bar, `top` leaves the bottom to the answer buttons. */
export type ToastPlacement = 'bottom' | 'raised' | 'top'

interface ToastItem extends ToastOptions {
  id: number
}

interface ToastApi {
  show: (options: ToastOptions) => number
  dismiss: (id: number) => void
}

interface ToastContextValue extends ToastApi {
  setPlacement: (placement: ToastPlacement) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

function useToastContext(): ToastContextValue {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast outside ToastProvider')
  return ctx
}

export const useToast: () => ToastApi = useToastContext

/**
 * The screen decides where toasts go, not the caller: a toast outlives navigation, so the caller
 * can't know which buttons it will end up over.
 */
export function useToastPlacement(placement: ToastPlacement) {
  const { setPlacement } = useToastContext()
  useEffect(() => {
    setPlacement(placement)
    return () => setPlacement('bottom')
  }, [placement, setPlacement])
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const [placement, setPlacement] = useState<ToastPlacement>('bottom')
  const nextId = useRef(1)

  const remove = useCallback((id: number) => {
    setItems((list) => list.filter((t) => t.id !== id))
  }, [])
  const timer = useToastTimer(remove)

  const dismiss = useCallback(
    (id: number) => {
      timer.stop(id)
      remove(id)
    },
    [timer, remove],
  )

  const show = useCallback(
    (options: ToastOptions) => {
      const id = nextId.current++
      // One toast at a time keeps the bottom of the screen calm.
      const duration = options.duration ?? (options.action ? 5000 : 3000)
      setItems([{ ...options, id, duration }])
      timer.start(id, duration)
      return id
    },
    [timer],
  )

  const api = useMemo(() => ({ show, dismiss, setPlacement }), [show, dismiss])

  return (
    <ToastContext.Provider value={api}>
      {children}
      {/* Portal to <body>: sheets mark #root inert, and the «Отменить» toast must stay clickable. */}
      {createPortal(
        // One container and one grid cell: a toast that changes side is not remounted (it keeps
        // hover and focus, and is not announced twice), and a leaving one stays where it was.
        <div
          aria-live="polite"
          className="pointer-events-none fixed inset-0 z-[60] grid grid-cols-1 grid-rows-1 justify-items-center px-4 pt-safe pb-safe"
        >
          <AnimatePresence>
            {items.map((item) => (
              <ToastView
                key={item.id}
                toast={item}
                position={item.top ? 'top' : placement}
                onHold={(reason) => timer.hold(item.id, reason)}
                onRelease={(reason) => timer.release(item.id, reason)}
                onDismiss={() => dismiss(item.id)}
              />
            ))}
          </AnimatePresence>
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  )
}
