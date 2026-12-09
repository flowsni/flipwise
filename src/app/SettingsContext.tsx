import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { type ToastOptions, useToast } from '@/design'
import { SettingsSheet } from '@/features/settings/SettingsSheet'

interface SettingsApi {
  /** `onBack` runs once the settings sheet has fully left, unless the data was replaced. */
  open: (section?: 'ai', onBack?: () => void) => void
}

const Ctx = createContext<SettingsApi>({ open: () => {} })

export function useSettingsSheet() {
  return useContext(Ctx)
}

export function SettingsProvider({
  children,
  onDataReplaced,
}: {
  children: ReactNode
  onDataReplaced: () => void
}) {
  const toast = useToast()
  const afterClose = useRef<ToastOptions | null>(null)
  const onBack = useRef<(() => void) | null>(null)
  const [notification, setNotification] = useState<ToastOptions | null>(null)
  useEffect(() => {
    if (!notification) return
    toast.show(notification)
    setNotification(null)
  }, [notification, toast])
  const [state, setState] = useState<{ open: boolean; section?: 'ai' }>({ open: false })
  const api = useMemo(
    () => ({
      open: (section?: 'ai', back?: () => void) => {
        onBack.current = back ?? null
        setState({ open: true, section })
      },
    }),
    [],
  )
  return (
    <Ctx.Provider value={api}>
      {children}
      <SettingsSheet
        onReplaced={(options) => {
          afterClose.current = options
          onBack.current = null
          onDataReplaced()
          setState({ open: false })
        }}
        onExitComplete={() => {
          setNotification(afterClose.current)
          afterClose.current = null
          // After the settings sheet's cleanup (inert, focus), so the returning sheet is not left inert.
          onBack.current?.()
          onBack.current = null
        }}
        open={state.open}
        focusSection={state.section}
        onClose={() => setState({ open: false })}
      />
    </Ctx.Provider>
  )
}
