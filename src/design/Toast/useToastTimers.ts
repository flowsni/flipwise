import { useMemo, useRef } from 'react'

/** Auto-dismiss timers by toast id. `onExpire` must be stable. */
export function useToastTimers(onExpire: (id: number) => void) {
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>())
  const durations = useRef(new Map<number, number>())

  return useMemo(() => {
    const pause = (id: number) => clearTimeout(timers.current.get(id))
    /** Restarts the full duration. */
    const resume = (id: number) => {
      pause(id)
      const duration = durations.current.get(id) ?? 0
      if (duration > 0)
        timers.current.set(
          id,
          setTimeout(() => onExpire(id), duration),
        )
    }
    const start = (id: number, duration: number) => {
      durations.current.set(id, duration)
      resume(id)
    }
    return { start, pause, resume }
  }, [onExpire])
}
