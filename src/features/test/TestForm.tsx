import { motion } from 'motion/react'
import { type RefObject, useEffect, useRef, useState } from 'react'
import type { Deck } from '@/db'
import { Button, cx, Input, Sheet } from '@/design'
import { langOf, promptLangOf } from '@/features/study/cards'
import { SpeakButton } from '@/features/tts/SpeakButton'
import { t } from '@/i18n/ru'
import { isAnswered } from './testGenerator'
import type { TestState } from './testState'

export function TestForm({
  deck,
  state,
  restored,
  headerRef,
  onChange,
  onSubmit,
}: {
  deck: Deck
  state: TestState
  restored: boolean
  headerRef: RefObject<HTMLElement | null>
  onChange: (answers: Record<string, string>) => void
  onSubmit: () => void
}) {
  const answerLang = langOf(deck, state.config.answerWith)
  const promptLang = promptLangOf(deck, state.config.answerWith)
  const set = (id: string, value: string) => onChange({ ...state.answers, [id]: value })
  const lastWrittenId = state.questions.findLast((q) => q.type === 'written')?.id
  const skipped = state.questions.filter((q) => !isAnswered(q, state.answers))
  const unanswered = skipped.length
  const [confirming, setConfirming] = useState(false)
  const confirmationOpen = useRef(false)
  const jumpAfterClose = useRef(false)
  const closeConfirmation = (action?: 'jump' | 'submit') => {
    // The exiting sheet can still receive input until its animation finishes.
    if (!confirmationOpen.current) return
    confirmationOpen.current = false
    setConfirming(false)
    if (action === 'jump') jumpAfterClose.current = true
    if (action === 'submit') onSubmit()
  }
  const groups = useRef(new Map<string, HTMLFieldSetElement>())
  const goToFirstUnanswered = () => {
    const first = skipped[0]
    const group = first && groups.current.get(first.id)
    const form = group?.form
    if (!group || !form) return
    group.focus({ preventScroll: true })
    const { top, height } = group.getBoundingClientRect()
    const viewport = window.visualViewport
    const viewportTop = viewport?.offsetTop ?? 0
    const headerBottom = Math.max(
      viewportTop,
      headerRef.current?.getBoundingClientRect().bottom ?? 0,
    )
    const available = viewportTop + (viewport?.height ?? window.innerHeight) - headerBottom
    const target = Math.max(
      0,
      window.scrollY + top - headerBottom - Math.max(0, (available - height) / 2),
    )
    const page = document.documentElement
    const previousPadding = Number.parseFloat(form.style.paddingBottom) || 0
    // On a short page, the shell fills the viewport even when the form ends earlier.
    const contentBottom =
      page.scrollHeight > page.clientHeight
        ? page.scrollHeight
        : form.getBoundingClientRect().bottom + window.scrollY
    const padding =
      target > 0
        ? Math.max(0, Math.ceil(target + page.clientHeight - contentBottom + previousPadding))
        : 0
    form.style.paddingBottom = padding ? `${padding}px` : ''
    window.scrollTo({ top: target })
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: jump once per restored form, never on answer edits
  useEffect(() => {
    if (!restored) return
    const frame = requestAnimationFrame(goToFirstUnanswered)
    return () => cancelAnimationFrame(frame)
  }, [])

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (unanswered) {
          confirmationOpen.current = true
          setConfirming(true)
          return
        }
        onSubmit()
      }}
      className="flex flex-col gap-4"
    >
      {state.questions.map((q, i) => (
        <motion.fieldset
          key={q.id}
          ref={(group) => {
            if (!group) return
            groups.current.set(q.id, group)
            return () => {
              groups.current.delete(q.id)
            }
          }}
          tabIndex={-1}
          initial={restored ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0, transition: { delay: Math.min(i, 6) * 0.04 } }}
          className="raised flex flex-col gap-4 rounded-[1.5rem] p-5"
        >
          <legend className="sr-only">{t.test.questionN(i + 1, state.questions.length)}</legend>
          <div className="flex items-center justify-between text-[0.8125rem] font-semibold tracking-wider text-ink-3 uppercase">
            <span aria-hidden="true">{t.test.questionN(i + 1, state.questions.length)}</span>
            <SpeakButton text={q.prompt} lang={promptLang} className="-my-2 -mr-2" />
          </div>
          <p
            lang={promptLang}
            className="text-xl leading-snug font-semibold wrap-anywhere sm:text-2xl"
          >
            {q.prompt}
          </p>

          {q.type === 'choice' && (
            <div className="grid gap-2 sm:grid-cols-2">
              {q.options?.map((option) => (
                <OptionRadio
                  key={option}
                  name={q.id}
                  value={option}
                  checked={state.answers[q.id] === option}
                  onChange={() => set(q.id, option)}
                  lang={option.trim() ? answerLang : undefined}
                >
                  {option.trim() || t.test.blankSide}
                </OptionRadio>
              ))}
            </div>
          )}

          {q.type === 'truefalse' && (
            <>
              <p
                lang={answerLang}
                className="-mt-2 rounded-xl bg-surface-2 px-4 py-3 text-lg wrap-anywhere"
              >
                {q.shown}
              </p>
              <p className="text-[0.9375rem] text-ink-2">{t.test.isThisRight}</p>
              <div className="grid grid-cols-2 gap-2">
                <OptionRadio
                  name={q.id}
                  value="true"
                  checked={state.answers[q.id] === 'true'}
                  onChange={() => set(q.id, 'true')}
                >
                  {t.test.true}
                </OptionRadio>
                <OptionRadio
                  name={q.id}
                  value="false"
                  checked={state.answers[q.id] === 'false'}
                  onChange={() => set(q.id, 'false')}
                >
                  {t.test.false}
                </OptionRadio>
              </div>
            </>
          )}

          {q.type === 'written' && (
            <Input
              value={state.answers[q.id] ?? ''}
              onChange={(e) => set(q.id, e.target.value)}
              lang={answerLang}
              placeholder={t.learn.answerPlaceholder}
              aria-label={`${t.test.questionN(i + 1, state.questions.length)}: ${q.prompt}`}
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              enterKeyHint={q.id === lastWrittenId ? 'done' : 'next'}
              spellCheck={false}
              onKeyDown={(e) => {
                // Enter moves on instead of submitting the whole test.
                if (e.key !== 'Enter') return
                e.preventDefault()
                const current = e.currentTarget
                const fields = [
                  ...(current.form?.querySelectorAll<HTMLInputElement>(
                    'input:not([type="radio"])',
                  ) ?? []),
                ]
                // First text field after this one in document order.
                const next = fields.find(
                  (el) => current.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING,
                )
                if (!next) return current.blur()
                // Plain focus() scrolls the field to the keyboard edge; centre it ourselves.
                next.focus({ preventScroll: true })
                next.scrollIntoView({ block: 'center' })
              }}
              className="h-12"
            />
          )}
        </motion.fieldset>
      ))}
      <div className="my-4 flex flex-col gap-2">
        <p role="status" className="sr-only">
          {t.test.unanswered(unanswered)}
        </p>
        {unanswered > 0 && (
          <Button
            type="button"
            variant="soft"
            size="sm"
            className="self-center"
            onClick={goToFirstUnanswered}
          >
            {t.test.unanswered(unanswered)}
          </Button>
        )}
        <Button type="submit" variant="primary" size="lg" block>
          {t.test.submit}
        </Button>
      </div>
      <Sheet
        open={confirming}
        onClose={() => closeConfirmation()}
        onExitComplete={() => {
          if (!jumpAfterClose.current) return
          jumpAfterClose.current = false
          // Wait for the sheet to remove inert and restore the old focus.
          requestAnimationFrame(goToFirstUnanswered)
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

function OptionRadio({
  name,
  value,
  checked,
  onChange,
  lang,
  children,
}: {
  name: string
  value: string
  checked: boolean
  onChange: () => void
  lang?: string
  children: React.ReactNode
}) {
  return (
    <label
      lang={lang}
      className={cx(
        'flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border-2 px-4 py-2.5 transition-colors has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-plum',
        checked ? 'border-plum bg-plum-soft dark:border-sun' : 'border-line hover:bg-surface-2',
      )}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onChange}
        className="sr-only"
      />
      <span
        className={cx(
          'grid size-5 shrink-0 place-items-center rounded-full border-2',
          checked ? 'border-plum bg-plum dark:border-sun dark:bg-sun' : 'border-ink-3',
        )}
      >
        {checked && <span className="size-2 rounded-full bg-surface" />}
      </span>
      <span className="wrap-anywhere">{children}</span>
    </label>
  )
}
