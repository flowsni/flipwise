import type { Deck } from '@/db'

export function DeckChips({ deck }: { deck: Deck }) {
  return (
    <>
      <span className="rounded-full bg-plum-soft px-2 py-0.5 text-[0.8125rem] font-semibold text-plum-ink uppercase">
        {deck.termLang} → {deck.defLang}
      </span>
      <span className="rounded-full bg-sun-soft px-2 py-0.5 text-[0.8125rem] font-semibold text-sun-ink">
        {deck.level}
      </span>
    </>
  )
}
