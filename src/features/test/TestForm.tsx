import { AnimatePresence } from 'motion/react'
import { type MouseEvent, useEffect, useRef, useState } from 'react'
import type { Deck } from '@/db'
import { Button, cx, Input, Sheet, shortcutsBlocked, useWindowKeydown } from '@/design'
import { langOf, promptLangOf } from '@/features/study/cards'
import { t } from '@/i18n/ru'
import { TestQuestion } from './TestQuestion'
import { isAnswered, nextUnanswered } from './testGenerator'
import type { TestState } from './testState'

const PICK_DELAY = 250

export function TestForm({
  deck,
  state,
  onChange,
  onSubmit,
}: {
  deck: Deck
  state: TestState
  onChange: (answers: Record<string, string>) => void
  onSubmit: () => void
}) {
  const { questions, answers } = state
  const answerLang = langOf(deck, state.config.answerWith)
  const promptLang = promptLangOf(deck, state.config.answerWith)
  const [index, setIndex] = useState(
    () => nextUnanswered(questions, answers, -1) ?? questions.length - 1,
  )
  const q = questions[index]!
  const unanswered = questions.filter((x) => !isAnswered(x, answers)).length
  const lastWrittenId = questions.findLast((x) => x.type === 'written')?.id

  const [confirming, setConfirming] = useState(false)
  const confirmation = useRef<'closed' | 'open' | 'jump-after-close'>('closed')
  const headingRef = useRef<HTMLHeadingElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const cancelPick = () => clearTimeout(timer.current)
  useEffect(() => () => clearTimeout(timer.current), [])

  const goNext = () => {
    cancelPick()
    const next = nextUnanswered(questions, answers, index)
    if (next !== null) return setIndex(next)
    if (unanswered === 0) return onSubmit()
    confirmation.current = 'open'
    setConfirming(true)
  }
  const goBack = () => {
    cancelPick()
    setIndex((i) => Math.max(0, i - 1))
  }
  // The pick timer fires after the answer has re-rendered the form: it must see this render's goNext.
  const latest = useRef({ index, goNext })
  latest.current = { index, goNext }

  const set = (value: string) => onChange({ ...answers, [q.id]: value })
  const pick = (value: string) => {
    set(value)
    cancelPick()
    const from = index
    timer.current = setTimeout(() => {
      if (latest.current.index === from) latest.current.goNext()
    }, PICK_DELAY)
  }
  const focusQuestion = () => {
    const target = questions[latest.current.index]?.type === 'written' ? inputRef : headingRef
    target.current?.focus({ preventScroll: true })
  }
  // The question on screen: under mode="wait" the old one stays for its exit after `index` changes.
  const [shown, setShown] = useState(index)
  // biome-ignore lint/correctness/useExhaustiveDependencies: focus once per question that appears
  useEffect(focusQuestion, [shown])
  // Kept between written questions so iOS doesn't close the keyboard; otherwise only once the new card is in.
  const fieldMounted =
    q.type === 'written' && (shown === index || questions[shown]?.type === 'written')
  // Tapping a button would blur the field and close the keyboard, which a later focus() can't reopen on iOS.
  const keepField = (e: MouseEvent) => {
    if (q.type === 'written') e.preventDefault()
  }

  const closeConfirmation = (action?: 'jump' | 'submit') => {
    // The exiting sheet can still receive input until its animation finishes.
    if (confirmation.current !== 'open') return
    confirmation.current = action === 'jump' ? 'jump-after-close' : 'closed'
    setConfirming(false)
    if (action === 'submit') onSubmit()
  }

  // 1–4 / 1–2 pick an option, Enter moves on. Arrows and space inside the radio group only select.
  useWindowKeydown((e) => {
    // Keys during the swap would answer a question that isn't on screen yet.
    if (confirming || shown !== index || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
    // shortcutsBlocked() ignores every input, and the options are radio inputs.
    const onRadio = e.target instanceof HTMLInputElement && e.target.type === 'radio'
    if (
      onRadio
        ? e.defaultPrevented || document.querySelector('[role="dialog"]')
        : shortcutsBlocked(e)
    )
      return
    if (e.key === 'Enter') {
      e.preventDefault()
      goNext()
      return
    }
    if (q.type === 'written') return
    const values = q.type === 'choice' ? q.options : ['true', 'false']
    const value = values?.[Number(e.key) - 1]
    if (value !== undefined) pick(value)
  })

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        goNext()
      }}
      className="flex flex-1 flex-col gap-6"
    >
      {/* biome-ignore lint/a11y/useSemanticElements: Chrome won't let <fieldset> children flex-grow, and the options belong at the bottom */}
      <div
        role="group"
        aria-label={t.test.questionN(index + 1, questions.length)}
        // Written: the buttons follow the field instead of the screen bottom, which the keyboard covers.
        className={cx('flex flex-col gap-3', q.type !== 'written' && 'flex-1')}
      >
        <AnimatePresence mode="wait" initial={false}>
          <TestQuestion
            key={q.id}
            question={q}
            index={index}
            total={questions.length}
            answer={answers[q.id]}
            promptLang={promptLang}
            answerLang={answerLang}
            headingRef={headingRef}
            onAnswer={set}
            onPick={pick}
            onShown={() => setShown(index)}
          />
        </AnimatePresence>
        {fieldMounted && (
          <Input
            ref={inputRef}
            value={answers[q.id] ?? ''}
            onChange={(e) => set(e.target.value)}
            lang={answerLang}
            placeholder={t.learn.answerPlaceholder}
            aria-label={`${t.test.questionN(index + 1, questions.length)}: ${q.prompt}`}
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            enterKeyHint={q.id === lastWrittenId ? 'done' : 'next'}
            spellCheck={false}
            // A held Enter would skip a question per repeat.
            onKeyDown={(e) => e.key === 'Enter' && e.repeat && e.preventDefault()}
            className="h-14 text-lg"
          />
        )}
      </div>

      <div className="mb-4 flex gap-3">
        {index > 0 && (
          <Button variant="ghost" size="lg" onMouseDown={keepField} onClick={goBack}>
            {t.app.back}
          </Button>
        )}
        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="flex-1"
          onMouseDown={keepField}
        >
          {isAnswered(q, answers) ? t.test.next : t.test.skip}
        </Button>
      </div>

      <Sheet
        open={confirming}
        onClose={() => closeConfirmation()}
        onExitComplete={() => {
          if (confirmation.current !== 'jump-after-close') return
          confirmation.current = 'closed'
          const first = nextUnanswered(questions, answers, -1)
          if (first !== null) setIndex(first)
          // Wait for the sheet to remove inert and restore the old focus; a new question focuses itself.
          requestAnimationFrame(focusQuestion)
        }}
        title={t.test.unanswered(unanswered)}
        footer={
          <div className="flex flex-col gap-2">
            <Button variant="primary" onClick={() => closeConfirmation('jump')} data-autofocus>
              {t.test.answerSkipped}
            </Button>
            <Button variant="soft" onClick={() => closeConfirmation('submit')}>
              {t.test.submitAnyway}
            </Button>
          </div>
        }
      >
        <p className="text-ink-2">{t.test.skipsAffectScore}</p>
      </Sheet>
    </form>
  )
}
