import { motion, useReducedMotion } from 'motion/react'
import { cx, IconCheck, IconX } from '@/design'
import type { Feedback, LearnState } from '@/features/learn/learnEngine'
import { t } from '@/i18n/ru'

export function ChoiceOptions({
  question,
  feedback,
  answerLang,
  longOptions,
  onAnswer,
}: {
  question: NonNullable<LearnState['current']>
  feedback: Feedback | null
  answerLang: string
  longOptions: boolean
  onAnswer: (response: string) => void
}) {
  const reduce = useReducedMotion()
  return (
    <fieldset className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <legend className="sr-only">{t.learn.chooseAnswer}</legend>
      {question.options?.map((option, i) => {
        const isAnswer = option === question.answer
        const chosen = feedback?.response === option
        const state = !feedback ? 'idle' : isAnswer ? 'right' : chosen ? 'wrong' : 'dim'
        const marked = state === 'right' || state === 'wrong'
        return (
          <motion.button
            key={option}
            type="button"
            disabled={!!feedback}
            onClick={() => onAnswer(option)}
            whileTap={{ scale: 0.97 }}
            animate={
              state === 'right' && chosen && !reduce ? { scale: [1, 1.04, 1] } : { scale: 1 }
            }
            transition={{ duration: 0.35 }}
            lang={answerLang}
            data-shake={state === 'wrong' ? '' : undefined}
            className={cx(
              'relative flex min-h-16 items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left font-medium transition-colors',
              longOptions ? 'text-base leading-snug' : 'text-[1.05rem]',
              state === 'idle' && 'raised border-transparent hover:border-line',
              state === 'right' && 'border-good bg-good-soft',
              state === 'wrong' && 'border-bad bg-bad-soft',
              state === 'dim' && 'border-transparent bg-surface opacity-50',
            )}
          >
            <span
              className={cx(
                'shrink-0 place-items-center rounded-lg text-[0.9375rem] font-semibold',
                // The 1–4 hints only make sense where there is a keyboard. Without them the mark
                // sits on the corner: taking width after the answer would rewrap a long option.
                marked
                  ? 'absolute -top-2 -right-2 grid size-6 text-white fine:static fine:size-7'
                  : 'hidden size-7 bg-surface-2 text-ink-2 fine:grid',
                state === 'right' && 'bg-good',
                state === 'wrong' && 'bg-bad',
              )}
            >
              {state === 'right' ? (
                <IconCheck size={16} strokeWidth={3} />
              ) : state === 'wrong' ? (
                <IconX size={16} strokeWidth={3} />
              ) : (
                i + 1
              )}
            </span>
            <span className="wrap-anywhere" dir="auto">
              {option}
            </span>
          </motion.button>
        )
      })}
    </fieldset>
  )
}
