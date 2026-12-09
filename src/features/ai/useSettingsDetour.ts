import { useState } from 'react'
import { useSettingsSheet } from '@/app/SettingsContext'

/** Hides the sheet while the AI settings are open and brings it back after they close. */
export function useSettingsDetour() {
  const settings = useSettingsSheet()
  const [hidden, setHidden] = useState(false)
  const toSettings = () => {
    setHidden(true)
    settings.open('ai', () => setHidden(false))
  }
  return { hidden, toSettings }
}
