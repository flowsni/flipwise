import { useState } from 'react'
import { type ThemeSetting, useThemeSetting } from '@/app/theme'
import { Segmented, Sheet, type ToastOptions } from '@/design'
import { t } from '@/i18n/ru'
import { AiSection } from './AiSection'
import { DataSection } from './DataSection'
import { Section } from './Section'
import { SpeechSection } from './SpeechSection'

export function SettingsSheet({
  open,
  focusSection,
  onClose,
  onExitComplete,
  onReplaced,
}: {
  open: boolean
  focusSection?: 'ai'
  onExitComplete: () => void
  onReplaced: (notification: ToastOptions) => void
  onClose: () => void
}) {
  const [busy, setBusy] = useState(false)
  return (
    <Sheet
      open={open}
      onClose={() => !busy && onClose()}
      onExitComplete={onExitComplete}
      title={t.settings.title}
      wide
    >
      <div className="flex flex-col gap-8">
        <Appearance />
        <AiSection autoFocus={focusSection === 'ai'} />
        <SpeechSection />
        <DataSection onBusyChange={setBusy} onReplaced={onReplaced} />
        <p className="text-center text-[0.8125rem] text-ink-3">Flipwise {__APP_VERSION__}</p>
      </div>
    </Sheet>
  )
}

function Appearance() {
  const [theme, setTheme] = useThemeSetting()
  return (
    <Section title={t.settings.appearance} id="settings-appearance">
      <Segmented<ThemeSetting>
        label={t.settings.theme}
        value={theme}
        onChange={setTheme}
        options={[
          { value: 'system', label: t.settings.themeSystem },
          { value: 'light', label: t.settings.themeLight },
          { value: 'dark', label: t.settings.themeDark },
        ]}
      />
    </Section>
  )
}
