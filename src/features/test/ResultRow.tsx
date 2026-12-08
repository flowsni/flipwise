import type { ReactNode } from 'react'
import { Button, cx, IconCheck, IconX } from '@/design'
import { t } from '@/i18n/ru'
import { typoSegments } from '@/lib'
import type { TestQuestion, TestStatus } from './testGenerator'

const MARK = {
  right: <IconCheck size={20} className="text-good" />,
  almost: <span className="text-lg leading-5 font-bold text-sun-ink">≈</span>,
  wrong: <IconX size={20} className="text-bad" />,
  skipped: <span className="text-ink-3">—</span>,
}

export function ResultRow({
  q,
  given,
  status,
  matched,
  answerLang,
  onOverride,
}: {
  q: TestQuestion
  given: string
  status: TestStatus
  /** The spelling the typed answer was matched to (almost verdicts). */
  matched?: string
  answerLang: string
  onOverride: () => void
}) {
  const blankSide = <span className="italic">{t.test.blankSide}</span>
  let answerContent: ReactNode
  if (status === 'skipped') {
    answerContent = <span className="text-ink-3 italic">{t.test.noAnswer}</span>
  } else if (status === 'almost' && matched) {
    answerContent = (
      <span lang={answerLang} dir="auto">
        {typoSegments(given, matched).map((seg, i) =>
          seg.typo ? (
            // biome-ignore lint/suspicious/noArrayIndexKey: static segments
            <mark key={i} className="bg-bad-soft text-bad underline decoration-wavy">
              {seg.text}
            </mark>
          ) : (
            // biome-ignore lint/suspicious/noArrayIndexKey: static segments
            <span key={i}>{seg.text}</span>
          ),
        )}
      </span>
    )
  } else if (q.type === 'truefalse') {
    answerContent = null
    if (given === 'true') answerContent = t.test.true
    if (given === 'false') answerContent = t.test.false
  } else {
    answerContent = given.trim() ? (
      <span lang={answerLang} dir="auto">
        {given}
      </span>
    ) : (
      blankSide
    )
  }

  const answer = q.answer.trim() ? (
    <span lang={answerLang} dir="auto">
      {q.answer}
    </span>
  ) : (
    blankSide
  )
  let correctText = answer
  if (q.type === 'truefalse') {
    const verdict = q.isTrue ? t.test.true : t.test.false
    correctText = (
      <>
        {verdict} ({answer})
      </>
    )
  }
  return (
    <li className="flex gap-3 rounded-2xl border border-line bg-surface p-4">
      <span aria-hidden="true" className="mt-0.5 flex size-5 shrink-0 items-center justify-center">
        {MARK[status]}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p className="font-semibold wrap-anywhere" dir="auto">
          {q.prompt}
          {q.type === 'truefalse' && (
            <span className="font-normal text-ink-2">
              {' '}
              — <span dir="auto">{q.shown}</span>
            </span>
          )}
        </p>
        <p
          className={cx(
            'text-[0.9375rem] wrap-anywhere',
            status === 'right' && 'text-good',
            status === 'almost' && 'text-sun-ink',
            status === 'wrong' && 'text-bad',
          )}
        >
          {answerContent}
        </p>
        {status !== 'right' && (
          <p className="text-[0.9375rem]">
            <span className="text-ink-2">{t.test.correctAnswer}: </span>
            <span className="font-semibold">{correctText}</span>
          </p>
        )}
        {status === 'wrong' && q.type === 'written' && (
          <Button size="sm" variant="soft" className="mt-1 self-start" onClick={onOverride}>
            {t.test.iWasRight}
          </Button>
        )}
      </div>
    </li>
  )
}
