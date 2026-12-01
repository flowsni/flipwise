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
  open: (section?: 'ai') => void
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
  const [notification, setNotification] = useState<ToastOptions | null>(null)
  useEffect(() => {
    if (!notification) return
    toast.show(notification)
    setNotification(null)
  }, [notification, toast])
  const [state, setState] = useState<{ open: boolean; section?: 'ai' }>({ open: false })
  const api = useMemo(() => ({ open: (section?: 'ai') => setState({ open: true, section }) }), [])
  return (
    <Ctx.Provider value={api}>
      {children}
      <SettingsSheet
        onReplaced={(options) => {
          afterClose.current = options
          onDataReplaced()
          setState({ open: false })
        }}
        onExitComplete={() => {
          setNotification(afterClose.current)
          afterClose.current = null
        }}
        open={state.open}
        focusSection={state.section}
        onClose={() => setState({ open: false })}
      />
    </Ctx.Provider>
  )
}
