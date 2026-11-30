import type { AnswerSide } from '@/db'
import { IconRefresh, Menu, useToast } from '@/design'
import { t } from '@/i18n/ru'
import { TYPE_LABELS } from './LearnSetup'
import { LEARN_TYPES, type LearnType } from './learnEngine'

export function LearnMenu({
  answerWith,
  onAnswerWith,
  types,
  onTypes,
  onRestart,
}: {
  answerWith: AnswerSide
  onAnswerWith: (side: AnswerSide) => void
  types: LearnType[]
  onTypes: (types: LearnType[]) => void
  onRestart: () => void
}) {
  const toast = useToast()
  const toggle = (type: LearnType) => {
    const next = types.includes(type) ? types.filter((x) => x !== type) : [...types, type]
    if (!next.length) {
      toast.show({ message: t.learn.needType, top: true })
      return
    }
    onTypes(next)
  }

  return (
    <Menu
      label={t.study.options}
      sections={[
        {
          title: t.study.answerWith,
          items: (['definition', 'term'] as const).map((side) => ({
            label: side === 'definition' ? t.study.withDefinition : t.study.withTerm,
            checked: answerWith === side,
            onSelect: () => {
              if (answerWith !== side) onAnswerWith(side)
            },
          })),
        },
        {
          title: t.learn.types,
          items: LEARN_TYPES.map((type) => ({
            label: TYPE_LABELS[type],
            checked: types.includes(type),
            keepOpen: true,
            onSelect: () => toggle(type),
          })),
        },
        {
          items: [{ label: t.deck.restart, icon: <IconRefresh />, onSelect: onRestart }],
        },
      ]}
    />
  )
}
