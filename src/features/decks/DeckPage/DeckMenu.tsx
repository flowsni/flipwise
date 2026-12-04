import { useNavigate } from 'react-router'
import { useBack } from '@/app/useBack'
import { type Deck, db, deleteDeck, restoreSnapshot } from '@/db'
import {
  IconDownload,
  IconEdit,
  IconShare,
  IconSparkles,
  IconTrash,
  Menu,
  useToast,
} from '@/design'
import { t } from '@/i18n/ru'
import { backupFileName, exportDeck, shareOrDownloadJson } from '@/lib'

export function DeckMenu({
  deck,
  hasCards,
  onImport,
  onBulk,
}: {
  deck: Deck
  hasCards: boolean
  onImport: () => void
  onBulk: () => void
}) {
  const navigate = useNavigate()
  const back = useBack('/')
  const toast = useToast()

  const onDelete = async () => {
    const snapshot = await deleteDeck(deck.id)
    back()
    toast.show({
      message: t.deck.deleted(deck.title),
      action: { label: t.app.undo, onClick: () => restoreSnapshot(snapshot) },
    })
  }

  const onShare = async () => {
    const data = await exportDeck(db, deck.id)
    await shareOrDownloadJson(data, backupFileName(data), deck.title)
  }

  return (
    <Menu
      label={t.app.more}
      sections={[
        {
          items: [
            {
              label: t.deck.edit,
              icon: <IconEdit />,
              onSelect: () => navigate(`/deck/${deck.id}/edit`),
            },
            { label: t.import.title, icon: <IconDownload />, onSelect: onImport },
            { label: t.deck.share, icon: <IconShare />, onSelect: onShare },
          ],
        },
        ...(hasCards
          ? [{ items: [{ label: t.bulk.open, icon: <IconSparkles />, onSelect: onBulk }] }]
          : []),
        {
          items: [{ label: t.deck.delete, icon: <IconTrash />, danger: true, onSelect: onDelete }],
        },
      ]}
    />
  )
}
