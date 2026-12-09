import { Button, EmptyState, IconSparkles } from '@/design'
import { t } from '@/i18n/ru'

export function NoKey({ onSettings }: { onSettings: () => void }) {
  return (
    <EmptyState
      className="py-6"
      icon={<IconSparkles size={30} />}
      text={t.examples.noKey}
      actions={
        <Button variant="primary" size="lg" onClick={onSettings}>
          {t.examples.openSettings}
        </Button>
      }
    />
  )
}
