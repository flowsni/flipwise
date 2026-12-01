import { useEffect, useMemo, useRef } from 'react'

/** Why the toast must not disappear yet (WCAG 2.2.1); each reason ends on its own. */
export type Hold = 'hover' | 'focus'

/** The auto-dismiss timer of the one toast on screen. `onExpire` must be stable. */
export function useToastTimer(onExpire: (id: number) => void) {
  const current = useRef({ id: 0, duration: 0, holds: new Set<Hold>() })
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  return useMemo(() => {
    /** Restarts the full duration unless something holds the toast. */
    const restart = () => {
      clearTimeout(timer.current)
      const { id, duration, holds } = current.current
      if (duration > 0 && !holds.size)
        timer.current = setTimeout(() => {
          current.current.duration = 0
          onExpire(id)
        }, duration)
    }
    // A replaced toast still fires mouseleave and blur while it leaves: other ids are ignored.
    const update = (id: number, change: (toast: typeof current.current) => void) => {
      if (id !== current.current.id) return
      change(current.current)
      restart()
    }
    return {
      start(id: number, duration: number) {
        current.current = { id, duration, holds: new Set() }
        restart()
      },
      stop: (id: number) =>
        update(id, (toast) => {
          toast.duration = 0
        }),
      hold: (id: number, reason: Hold) => update(id, (toast) => toast.holds.add(reason)),
      release: (id: number, reason: Hold) => update(id, (toast) => toast.holds.delete(reason)),
    }
  }, [onExpire])
}
