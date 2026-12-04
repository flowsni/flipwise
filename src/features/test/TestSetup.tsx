import type { AnswerSide, Card, Progress } from '@/db'
import { Button, Checkbox } from '@/design'
import { AnswerWithPicker } from '@/features/study/AnswerWithPicker'
import { SetupCard } from '@/features/study/SetupCard'
import { StudyScopePicker, useStudyScope } from '@/features/study/StudyScopePicker'
import { scopeCounts, selectStudyCards, usableScope } from '@/features/study/scope'
import { t } from '@/i18n/ru'
import { useSetting } from '@/lib'
import {
  defaultQuestionCount,
  QUESTION_TYPES,
  type QuestionType,
  type TestConfig,
} from './testGenerator'

export function TestSetup({
  cards,
  progress,
  onStart,
}: {
  cards: Card[]
  progress: Map<string, Progress>
  onStart: (c: TestConfig, cardIds: string[]) => void
}) {
  const [savedTypes, setSavedTypes] = useSetting<QuestionType[]>('test.types', [...QUESTION_TYPES])
  const [answerWith, setAnswerWith] = useSetting<AnswerSide>('test.answerWith', 'definition')
  const { scope: savedScope, setScope } = useStudyScope()
  const counts = scopeCounts(cards, progress)
  const scope = usableScope(savedScope, counts)
  const types = savedTypes.filter((x) => QUESTION_TYPES.includes(x))
  const toggle = (type: QuestionType, on: boolean) =>
    setSavedTypes(on ? [...new Set([...types, type])] : types.filter((x) => x !== type))
  const labels: Record<QuestionType, string> = {
    choice: t.learn.choice,
    truefalse: t.test.truefalse,
    written: t.learn.written,
  }

  return (
    <SetupCard
      title={t.deck.test}
      onSubmit={() => {
        if (!types.length) return
        onStart(
          { count: defaultQuestionCount(counts[scope]), types, answerWith },
          selectStudyCards(cards, progress, { scope, limit: 0 }),
        )
      }}
    >
      <StudyScopePicker counts={counts} scope={scope} onScope={setScope} />
      <fieldset className="flex flex-col">
        <legend className="mb-1 text-[0.9375rem] font-medium text-ink-2">{t.learn.types}</legend>
        {QUESTION_TYPES.map((type) => (
          <Checkbox key={type} checked={types.includes(type)} onChange={(on) => toggle(type, on)}>
            {labels[type]}
          </Checkbox>
        ))}
        {!types.length && <p className="text-[0.9375rem] text-bad">{t.learn.needType}</p>}
      </fieldset>
      <AnswerWithPicker value={answerWith} onChange={setAnswerWith} />
      <Button type="submit" variant="primary" size="lg" block disabled={!types.length}>
        {t.scope.start}
      </Button>
    </SetupCard>
  )
}
