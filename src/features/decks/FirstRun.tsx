import { motion } from 'motion/react'
import { useNavigate } from 'react-router'
import { Button, IconDownload, IconPlus, LogoMark } from '@/design'
import { useBackupImport } from '@/features/settings/SettingsSheet/useBackupImport'
import { t } from '@/i18n/ru'

const noop = () => {}

/** The empty home: every way in is one tap, a Quizlet text or a Flipwise file alike. */
export function FirstRun() {
  const navigate = useNavigate()
  // An empty database imports with `skip`, which has nothing to undo: no `onReplaced` toast.
  const { choose, busy } = useBackupImport({ onBusyChange: noop, onReplaced: noop })
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      className="raised mx-auto mt-6 flex max-w-md flex-col items-center gap-3 rounded-card px-6 py-10 text-center"
    >
      <motion.div
        animate={{ rotate: [0, -6, 6, 0] }}
        transition={{ duration: 1.6, repeat: Infinity, repeatDelay: 2 }}
      >
        <LogoMark size={80} />
      </motion.div>
      <h2 className="text-xl font-semibold">{t.home.empty}</h2>
      <p className="text-ink-2">{t.home.emptyHint}</p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <Button variant="primary" onClick={() => navigate('/new')}>
          <IconPlus size={20} />
          {t.home.create}
        </Button>
        <Button variant="soft" onClick={() => navigate('/new', { state: { import: true } })}>
          <IconDownload size={18} />
          {t.import.title}
        </Button>
        <Button variant="soft" onClick={choose} disabled={busy}>
          <IconDownload size={18} />
          {t.settings.importFile}
        </Button>
      </div>
    </motion.div>
  )
}
