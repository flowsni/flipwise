import { db } from '@/db'
import { Button, IconDownload, IconUpload, type ToastOptions, useToast } from '@/design'
import { t } from '@/i18n/ru'
import { backupFileName, exportAll, shareOrDownloadJson } from '@/lib'
import { Section } from './Section'
import { useBackupImport } from './useBackupImport'

export function DataSection(props: {
  onBusyChange: (busy: boolean) => void
  onReplaced: (notification: ToastOptions) => void
}) {
  const toast = useToast()
  const { pending, inspection, busy, choose, finish, cancel } = useBackupImport(props)
  const { deckCount, conflicts } = inspection

  const onExport = async () => {
    const backup = await exportAll(db)
    // The share sheet on phones: iOS PWAs download files poorly.
    const result = await shareOrDownloadJson(backup, backupFileName(backup), t.settings.exportAll)
    if (result !== 'cancelled') toast.show({ message: t.settings.exported })
  }

  return (
    <Section title={t.settings.data} id="settings-data">
      <div className="grid gap-3 sm:grid-cols-2">
        <Button variant="raised" size="lg" onClick={onExport} disabled={busy}>
          <IconDownload size={20} />
          {t.settings.exportAll}
        </Button>
        <Button variant="raised" size="lg" onClick={choose} disabled={busy}>
          <IconUpload size={20} />
          {t.settings.importFile}
        </Button>
      </div>
      {pending?.kind === 'deck' && (
        <Button disabled={busy} onClick={() => finish({ mode: 'copies', confirmedConflicts: [] })}>
          {t.settings.importMerge}
        </Button>
      )}
      {pending?.kind === 'backup' && (
        <div className="flex flex-col gap-3 rounded-2xl border border-line p-4" aria-busy={busy}>
          <p className="font-medium">
            {t.settings.importMode}{' '}
            <span className="text-ink-2">({t.plural.decks(pending.decks.length)})</span>
          </p>
          {conflicts.length > 0 && (
            <p role="status">{t.settings.importConflicts(conflicts.length)}</p>
          )}
          <p>{t.settings.importReplaceWarning(deckCount)}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" disabled={busy} onClick={() => finish({ mode: 'skip' })}>
              {conflicts.length ? t.settings.importSkip : t.settings.importMerge}
            </Button>
            {conflicts.length > 0 && (
              <Button
                disabled={busy}
                onClick={() => finish({ mode: 'copies', confirmedConflicts: conflicts })}
              >
                {t.settings.importCopies}
              </Button>
            )}
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => finish({ mode: 'replace', expectedDeckCount: deckCount })}
            >
              {t.settings.importReplace}
            </Button>
            <Button variant="ghost" disabled={busy} onClick={cancel}>
              {t.app.cancel}
            </Button>
          </div>
        </div>
      )}
      <p className="text-[0.9375rem] text-ink-2">{t.settings.storageNote}</p>
    </Section>
  )
}
