import { useRef, useState } from 'react'
import { clearQueryCache, db } from '@/db'
import { type ToastOptions, useToast } from '@/design'
import { t } from '@/i18n/ru'
import {
  type Backup,
  BackupError,
  type BackupImportOptions,
  importBackup,
  inspectBackup,
  parseBackup,
  pickFile,
} from '@/lib'

export function useBackupImport({
  onBusyChange,
  onReplaced,
}: {
  onBusyChange: (busy: boolean) => void
  onReplaced: (notification: ToastOptions) => void
}) {
  const toast = useToast()
  const [pending, setPending] = useState<Backup | null>(null)
  const [inspection, setInspection] = useState({ deckCount: 0, conflicts: [] as string[] })
  const [busy, setBusy] = useState(false)
  const running = useRef(false)

  const lock = (value: boolean) => {
    running.current = value
    setBusy(value)
    onBusyChange(value)
  }

  const apply = async (backup: Backup, options: BackupImportOptions) => {
    const result = await importBackup(db, backup, options)
    if (result.status === 'changed') {
      setInspection(result)
      toast.show({ message: t.settings.importChanged })
      return
    }
    clearQueryCache()
    setPending(null)
    const undo = result.undo
    if (!undo) {
      toast.show({
        message: result.count ? t.settings.imported(result.count) : t.settings.importNoNew,
      })
      return
    }
    onReplaced({
      message: t.settings.imported(result.count),
      focusAction: true,
      action: {
        label: t.app.undo,
        onClick: async () => {
          try {
            if (await undo()) {
              clearQueryCache()
              toast.show({ message: t.settings.importRestored })
            } else toast.show({ message: t.settings.importUndoUnavailable })
          } catch (e) {
            console.error(e)
            toast.show({ message: t.settings.importRestoreError })
          }
        },
      },
    })
  }

  const choose = async () => {
    if (running.current) return
    lock(true)
    try {
      const file = await pickFile('application/json,.json')
      if (!file) return
      const backup = parseBackup(await file.text())
      if (backup.kind === 'deck') setPending(backup)
      const inspection = await inspectBackup(db, backup)
      setInspection(inspection)
      if (backup.kind === 'deck') await apply(backup, { mode: 'copies', confirmedConflicts: [] })
      // Nothing to merge with: no question. `skip` erases nothing even if a deck appeared meanwhile.
      else if (inspection.deckCount === 0)
        await apply(backup, { mode: 'skip' }).catch((e) => {
          setPending(backup) // in Settings the question lets the user retry
          throw e
        })
      else setPending(backup)
    } catch (e) {
      if (!(e instanceof BackupError)) console.error(e)
      toast.show({
        message: e instanceof BackupError ? t.settings.importError : t.settings.importWriteError,
      })
    } finally {
      lock(false)
    }
  }

  const finish = async (options: BackupImportOptions) => {
    if (!pending || running.current) return
    lock(true)
    try {
      await apply(pending, options)
    } catch (e) {
      console.error(e)
      toast.show({ message: t.settings.importWriteError })
    } finally {
      lock(false)
    }
  }

  return { pending, inspection, busy, choose, finish, cancel: () => setPending(null) }
}
