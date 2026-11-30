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
  const shownGiven =
    q.type === 'truefalse' ? (
      given === 'true' ? (
        t.test.true
      ) : given === 'false' ? (
        t.test.false
      ) : (
        ''
      )
    ) : given.trim() ? (
      <span lang={answerLang}>{given}</span>
    ) : (
      blankSide
    )
  const answer = q.answer.trim() ? <span lang={answerLang}>{q.answer}</span> : blankSide
  const correctText =
    q.type === 'truefalse' ? (
      <>
        {q.isTrue ? t.test.true : t.test.false} ({answer})
      </>
    ) : (
      answer
    )
  return (
    <li className="flex gap-3 rounded-2xl border border-line bg-surface p-4">
      <span aria-hidden="true" className="mt-0.5 flex size-5 shrink-0 items-center justify-center">
        {MARK[status]}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p className="font-semibold wrap-anywhere">
          {q.prompt}
          {q.type === 'truefalse' && <span className="font-normal text-ink-2"> — {q.shown}</span>}
        </p>
        <p
          className={cx(
            'text-[0.9375rem] wrap-anywhere',
            status === 'right' && 'text-good',
            status === 'almost' && 'text-sun-ink',
            status === 'wrong' && 'text-bad',
          )}
        >
          {status === 'skipped' ? (
            <span className="text-ink-3 italic">{t.test.noAnswer}</span>
          ) : status === 'almost' && matched ? (
            <span lang={answerLang}>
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
          ) : (
            shownGiven
          )}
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
