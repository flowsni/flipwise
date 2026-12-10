import { AnimatePresence } from 'motion/react'
import { memo } from 'react'
import { useNavigate } from 'react-router'
import { type Card, type Deck, type Progress, toggleStar } from '@/db'
import {
  Button,
  cx,
  EmptyState,
  IconButton,
  IconEdit,
  IconSparkles,
  IconTrash,
  Menu,
  SectionHeader,
} from '@/design'
import { CardRow, cardListClass } from '@/features/decks/CardRow'
import { StarButton } from '@/features/decks/StarButton'
import { t } from '@/i18n/ru'
import { hasExamples } from '@/lib'

export function CardList({
  deck,
  cards,
  progress,
  highlight,
  onImport,
  onExamples,
  onDelete,
}: {
  deck: Deck
  cards: Card[]
  progress: Map<string, Progress>
  highlight: ReadonlySet<string>
  onImport: () => void
  onExamples: (card: Card) => void
  onDelete: (card: Card) => void
}) {
  const navigate = useNavigate()
  const edit = () => navigate(`/deck/${deck.id}/edit`)
  return (
    <section className="mt-10" aria-labelledby="cards-title">
      <SectionHeader
        id="cards-title"
        className="mb-3"
        title={t.deck.cardsTitle}
        action={
          <Button size="sm" variant="ghost" onClick={edit}>
            <IconEdit size={16} />
            {t.deck.edit}
          </Button>
        }
      />
      {cards.length === 0 ? (
        <EmptyState
          boxed
          text={t.deck.noCards}
          actions={
            <>
              <Button variant="primary" onClick={edit}>
                {t.deck.addCards}
              </Button>
              <Button variant="soft" onClick={onImport}>
                {t.import.title}
              </Button>
            </>
          }
        />
      ) : (
        <ul id="deck-cards" className={cardListClass}>
          {/* Rows no longer use `layout`, so presence needn't re-render all of them on every update. */}
          <AnimatePresence initial={false} presenceAffectsLayout={false}>
            {cards.map((card) => (
              <DeckCardItem
                key={card.id}
                card={card}
                deck={deck}
                starred={!!progress.get(card.id)?.starred}
                highlighted={highlight.has(card.id)}
                onExamples={onExamples}
                onDelete={onDelete}
              />
            ))}
          </AnimatePresence>
        </ul>
      )}
    </section>
  )
}

/** Memoized: starring one card re-renders one row, not the whole list. */
const DeckCardItem = memo(function DeckCardItem({
  card,
  deck,
  starred,
  highlighted,
  onExamples,
  onDelete,
}: {
  card: Card
  deck: Deck
  starred: boolean
  highlighted: boolean
  onExamples: (card: Card) => void
  onDelete: (card: Card) => void
}) {
  return (
    <CardRow card={card} deck={deck} speakLang={deck.termLang} highlighted={highlighted}>
      <StarButton
        term={card.term}
        starred={starred}
        onToggle={() => toggleStar(card.id, deck.id)}
      />
      <ExamplesButton term={card.term} has={hasExamples(card)} onOpen={() => onExamples(card)} />
      <Menu
        label={`${t.app.more}: ${card.term}`}
        sections={[
          {
            items: [
              {
                label: t.deck.deleteCard,
                icon: <IconTrash />,
                danger: true,
                onSelect: () => onDelete(card),
              },
            ],
          },
        ]}
      />
    </CardRow>
  )
})

/** Styled like `StarButton`: outline without examples, filled `text-primary` with them. */
function ExamplesButton({ term, has, onOpen }: { term: string; has: boolean; onOpen: () => void }) {
  return (
    <IconButton
      label={has ? t.examples.openHas(term) : t.examples.open(term)}
      size="sm"
      className={cx(has ? 'text-primary hover:text-primary' : 'text-ink-3')}
      onClick={(e) => {
        e.stopPropagation()
        onOpen()
      }}
    >
      <IconSparkles size={18} fill={has ? 'currentColor' : 'none'} />
    </IconButton>
  )
}
