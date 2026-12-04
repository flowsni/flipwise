import { useCallback, useEffect, useRef } from 'react'
import { useToast } from '@/design'
import { t } from '@/i18n/ru'

/**
 * «Добавлено: N» with «Отменить», alive only while this screen is: an undo during a study
 * session would pull cards out from under it, and an editor opened before the undo would save
 * them back.
 */
export function useImportedToast() {
  const toast = useToast()
  const shown = useRef<number | null>(null)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      if (shown.current !== null) toast.dismiss(shown.current)
    }
  }, [toast])

  return useCallback(
    (count: number, undo: () => void) => {
      // The screen left while the cards were being written.
      if (!mounted.current) return
      shown.current = toast.show({
        message: t.import.added(count),
        action: { label: t.app.undo, onClick: undo },
      })
    },
    [toast],
  )
}
