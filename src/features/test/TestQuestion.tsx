import { motion, useIsPresent } from 'motion/react'
import { type RefObject, useEffect } from 'react'
import { cx, quickSpring } from '@/design'
import { SpeakButton } from '@/features/tts/SpeakButton'
import { t } from '@/i18n/ru'
import { fitClass } from '@/lib'
import { OptionRadio } from './OptionRadio'
import type { TestQuestion as Question } from './testGenerator'

export function TestQuestion({
  question: q,
  index,
  total,
  answer,
  promptLang,
  answerLang,
  headingRef,
  onAnswer,
  onPick,
  onShown,
}: {
  question: Question
  index: number
  total: number
  answer: string | undefined
  promptLang: string
  answerLang: string
  headingRef: RefObject<HTMLHeadingElement | null>
  onAnswer: (value: string) => void
  /** A tap or a 1–4 key: answers and moves on. */
  onPick: (value: string) => void
  onShown: () => void
}) {
  // A tap on the leaving question must not answer it.
  const isPresent = useIsPresent()
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per shown question
  useEffect(onShown, [])

  const option = (value: string, label: string, lang?: string) => (
    <OptionRadio
      key={value}
      name={q.id}
      value={value}
      checked={answer === value}
      onChange={() => onAnswer(value)}
      onPick={() => onPick(value)}
      lang={lang}
    >
      {label}
    </OptionRadio>
  )

  return (
    <motion.div
      inert={!isPresent}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: { duration: 0.08 } }}
      transition={quickSpring}
      // Written: the field sits right under the card, above the iPhone keyboard.
      className={cx('flex flex-col gap-6', q.type !== 'written' && 'flex-1')}
    >
      <div
        className={cx(
          'raised flex min-h-44 flex-col rounded-[1.75rem] p-5 sm:min-h-52 sm:p-7',
          // Phones: the question takes the top, the options sit in the thumb zone below.
          q.type !== 'written' && 'flex-1 sm:flex-none',
        )}
      >
        <div className="flex items-center justify-between">
          <span
            aria-hidden="true"
            className="text-[0.8125rem] font-semibold tracking-wider text-ink-3 uppercase"
          >
            {t.test.questionN(index + 1, total)}
          </span>
          <SpeakButton text={q.prompt} lang={promptLang} className="-mr-2" />
        </div>
        <h2
          ref={headingRef}
          tabIndex={-1}
          lang={promptLang}
          className={cx(
            'flex flex-1 items-center justify-center py-4 text-center leading-tight font-semibold tracking-tight wrap-anywhere outline-none',
            fitClass(q.prompt),
          )}
        >
          <span className="sr-only">{t.test.questionN(index + 1, total)}: </span>
          <span dir="auto">{q.prompt}</span>
        </h2>
        {q.type === 'truefalse' && (
          <p
            lang={answerLang}
            dir="auto"
            className="rounded-xl bg-surface-2 px-4 py-3 text-center text-lg wrap-anywhere"
          >
            {q.shown}
          </p>
        )}
      </div>

      {q.type === 'choice' && (
        <div className="grid gap-2 sm:grid-cols-2">
          {q.options?.map((o) =>
            option(o, o.trim() || t.test.blankSide, o.trim() ? answerLang : undefined),
          )}
        </div>
      )}
      {q.type === 'truefalse' && (
        <div className="flex flex-col gap-2">
          <p className="text-[0.9375rem] text-ink-2">{t.test.isThisRight}</p>
          <div className="grid grid-cols-2 gap-2">
            {option('true', t.test.true)}
            {option('false', t.test.false)}
          </div>
        </div>
      )}
    </motion.div>
  )
}
