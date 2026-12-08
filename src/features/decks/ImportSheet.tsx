import { useEffect, useMemo, useState } from 'react'
import { Button, Checkbox, cx, Input, inputClass, SegmentedField, Sheet } from '@/design'
import { t } from '@/i18n/ru'
import {
  type CardSeparator,
  findDuplicates,
  guessOptions,
  type ParsedCard,
  parseImport,
  type TermSeparator,
} from '@/lib'

type TermKind = 'tab' | 'comma' | 'custom'
type CardKind = 'newline' | 'semicolon' | 'custom'

function termKind(sep: TermSeparator): TermKind {
  return typeof sep === 'string' ? sep : 'custom'
}
function cardKind(sep: CardSeparator): CardKind {
  return typeof sep === 'string' ? sep : 'custom'
}

export function ImportSheet({
  open,
  onClose,
  onImport,
  initialText = '',
  existingTerms = [],
  lang,
  room = Number.POSITIVE_INFINITY,
}: {
  open: boolean
  onClose: () => void
  onImport: (cards: ParsedCard[]) => void
  initialText?: string
  existingTerms?: readonly string[]
  lang?: string
  /** How many more cards the deck can take (see `MAX_CARDS`); the rest of the import is dropped. */
  room?: number
}) {
  const [text, setText] = useState(initialText)
  const [termSep, setTermSep] = useState<TermKind>('tab')
  const [termCustom, setTermCustom] = useState(' - ')
  const [cardSep, setCardSep] = useState<CardKind>('newline')
  const [cardCustom, setCardCustom] = useState('\\n\\n')
  const [skipDuplicates, setSkipDuplicates] = useState(true)

  useEffect(() => {
    if (!open) return
    setText(initialText)
    if (initialText) {
      const g = guessOptions(initialText)
      setTermSep(termKind(g.termSep))
      if (typeof g.termSep !== 'string') setTermCustom(g.termSep.custom)
      setCardSep(cardKind(g.cardSep))
    }
  }, [open, initialText])

  const result = useMemo(
    () =>
      parseImport(text, {
        termSep: termSep === 'custom' ? { custom: termCustom } : termSep,
        cardSep: cardSep === 'custom' ? { custom: cardCustom } : cardSep,
      }),
    [text, termSep, termCustom, cardSep, cardCustom],
  )

  const onTextChange = (value: string) => {
    if (!text && value) {
      const g = guessOptions(value)
      setTermSep(termKind(g.termSep))
      if (typeof g.termSep !== 'string') setTermCustom(g.termSep.custom)
      setCardSep(cardKind(g.cardSep))
    }
    setText(value)
  }

  // A card is a duplicate when its term is already in the deck or earlier in the import.
  const isDuplicate = findDuplicates([...existingTerms, ...result.cards.map((c) => c.term)], lang)
    .slice(existingTerms.length)
    .map((first) => first >= 0)
  const duplicateCount = isDuplicate.filter(Boolean).length
  const wanted = skipDuplicates ? result.cards.filter((_, i) => !isDuplicate[i]) : result.cards
  const toImport = wanted.slice(0, room)
  const count = toImport.length
  const full = room <= 0
  // A line of its own: these don't fit in the button. An empty field is not an error yet.
  const problem = full ? t.import.full : text.trim() && !result.cards.length && t.import.nothing

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t.import.title}
      wide
      tall
      footer={
        <>
          {problem && <p className="mb-2 text-center text-[0.9375rem] text-bad">{problem}</p>}
          <Button
            variant="primary"
            size="lg"
            block
            disabled={!count}
            onClick={() => {
              onImport(toImport)
              onClose()
            }}
          >
            {count ? t.import.submit(count) : t.import.submitEmpty}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-[0.9375rem] text-ink-2">{t.import.hint}</p>
        <textarea
          data-autofocus
          value={text}
          onChange={(e) => onTextChange(e.target.value)}
          placeholder={t.import.placeholder}
          aria-label={t.import.title}
          rows={6}
          dir="auto"
          spellCheck={false}
          className={`${inputClass} min-h-36 resize-y font-mono text-base leading-relaxed`}
          onKeyDown={(e) => {
            // Let users type real tabs, like in a spreadsheet.
            if (e.key === 'Tab' && !e.shiftKey && termSep === 'tab') {
              e.preventDefault()
              const el = e.currentTarget
              const { selectionStart: s, selectionEnd: end } = el
              const next = `${text.slice(0, s)}\t${text.slice(end)}`
              setText(next)
              requestAnimationFrame(() => el.setSelectionRange(s + 1, s + 1))
            }
          }}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <SegmentedField
            label={t.import.termSep}
            value={termSep}
            onChange={setTermSep}
            options={[
              { value: 'tab', label: t.import.tab },
              { value: 'comma', label: t.import.comma },
              { value: 'custom', label: t.import.custom },
            ]}
          >
            {termSep === 'custom' && (
              <Input
                aria-label={t.import.termSep}
                value={termCustom}
                onChange={(e) => setTermCustom(e.target.value)}
                placeholder={t.import.customPlaceholder}
              />
            )}
          </SegmentedField>
          <SegmentedField
            label={t.import.cardSep}
            value={cardSep}
            onChange={setCardSep}
            options={[
              { value: 'newline', label: t.import.newline },
              { value: 'semicolon', label: ';' },
              { value: 'custom', label: t.import.custom },
            ]}
          >
            {cardSep === 'custom' && (
              <Input
                aria-label={t.import.cardSep}
                value={cardCustom}
                onChange={(e) => setCardCustom(e.target.value)}
              />
            )}
          </SegmentedField>
        </div>

        <div>
          <div className="mb-2 flex flex-wrap items-baseline gap-x-2" aria-live="polite">
            <span className="font-semibold">{t.import.found(result.cards.length)}</span>
            {result.skipped.length > 0 && (
              <span className="text-[0.9375rem] text-ink-3">
                · {t.import.skipped(result.skipped.length)}
              </span>
            )}
            {duplicateCount > 0 && (
              <span className="text-[0.9375rem] text-sun-ink">
                · {t.import.duplicates(duplicateCount)}
              </span>
            )}
          </div>
          {wanted.length > count && !full && (
            <p className="mb-2 text-[0.9375rem] text-sun-ink">{t.import.trimmed(count)}</p>
          )}
          {duplicateCount > 0 && (
            <Checkbox checked={skipDuplicates} onChange={setSkipDuplicates}>
              {t.import.skipDuplicates}
            </Checkbox>
          )}
          {result.cards.length > 0 && (
            <PreviewTable
              cards={result.cards}
              skipped={result.skipped}
              struck={skipDuplicates ? isDuplicate : []}
            />
          )}
        </div>
      </div>
    </Sheet>
  )
}

const PREVIEW_ROWS = 200

function PreviewTable({
  cards,
  skipped,
  struck,
}: {
  cards: readonly ParsedCard[]
  skipped: readonly string[]
  /** Duplicates that will not be imported, by card index. */
  struck: readonly boolean[]
}) {
  return (
    // overflow-clip, not hidden: hidden would make this the scroller and break the sticky head.
    // One scroll for the whole sheet.
    <div className="overflow-clip rounded-xl border border-line">
      <table className="w-full text-start text-[0.9375rem]">
        <thead className="sticky -top-2 bg-surface-2 text-ink-2">
          <tr>
            <th className="w-10 px-3 py-2 font-medium">#</th>
            <th className="px-3 py-2 font-medium">{t.editor.term}</th>
            <th className="px-3 py-2 font-medium">{t.editor.definition}</th>
          </tr>
        </thead>
        <tbody>
          {skipped.slice(0, PREVIEW_ROWS).map((line, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: preview rows have no identity
            <tr key={`s${i}`} className="border-t border-line align-top text-ink-3">
              <td className="px-3 py-2">
                <span aria-hidden="true">—</span>
                <span className="sr-only">{t.import.skippedRow}</span>
              </td>
              <td colSpan={2} className="px-3 py-2 wrap-anywhere">
                {line}
              </td>
            </tr>
          ))}
          {cards.slice(0, PREVIEW_ROWS).map((c, i) => (
            <tr
              // biome-ignore lint/suspicious/noArrayIndexKey: preview rows have no identity
              key={i}
              className={cx(
                'border-t border-line align-top',
                struck[i] && 'text-ink-3 line-through',
              )}
            >
              <td className="px-3 py-2 text-ink-3 tabular-nums">{i + 1}</td>
              <td className="px-3 py-2 wrap-anywhere" dir="auto">
                {c.term}
              </td>
              <td className="px-3 py-2 wrap-anywhere text-ink-2" dir="auto">
                {c.definition}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
