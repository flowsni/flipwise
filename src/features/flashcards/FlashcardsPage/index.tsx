import { useEffect, useMemo, useState } from 'react'
import { NotFound } from '@/app/RouteError'
import { useBack } from '@/app/useBack'
import { type Card, type Deck, type Progress, toggleStar } from '@/db'
import { StudyBar, useToast } from '@/design'
import { BulkExamplesSheet } from '@/features/ai/BulkExamplesSheet'
import { ExamplesSheet } from '@/features/ai/ExamplesSheet'
import { isMonolingual } from '@/features/ai/prompt'
import { type FlashContent, sidesOf } from '@/features/flashcards/sentences'
import { useStudyScope } from '@/features/study/StudyScopePicker'
import {
  type ScopeOptions,
  scopeCounts,
  selectStudyCards,
  usableScope,
} from '@/features/study/scope'
import { persistSession, useRestartUndo, useSavedSession } from '@/features/study/useSavedSession'
import { useStudyRoute } from '@/features/study/useStudyRoute'
import { t } from '@/i18n/ru'
import { hasExamples, useSetting } from '@/lib'
import { CardStack, useCardHandle } from './CardStack'
import { ContentSwitch } from './ContentSwitch'
import { FlashControls } from './FlashControls'
import { FlashMenu } from './FlashMenu'
import { flashResumable, flashUnfinished, roundResults, type SavedFlash } from './flashSession'
import { NoSentences } from './NoSentences'
import { ScopeChip, ScopeSheet } from './ScopeSheet'
import { Summary } from './Summary'
import { useFlashKeys } from './useFlashKeys'
import { useFlashSession } from './useFlashSession'

export function FlashcardsPage() {
  const route = useStudyRoute({ minCards: 1 })
  if (route.status === 'missing') return <NotFound />
  if (route.status === 'loading') return null
  const { deck, cards, cardsById, progress } = route
  return (
    <ResumedFlashcards
      key={deck.id}
      deck={deck}
      cards={cards}
      cardsById={cardsById}
      progress={progress}
    />
  )
}

interface FlashcardsProps {
  deck: Deck
  cards: Card[]
  cardsById: Map<string, Card>
  /** Live: stars and the scope counters follow changes made during the session. */
  progress: Map<string, Progress>
}

/** Under the deck `key`, so one deck never starts from another deck's saved round. */
function ResumedFlashcards(props: FlashcardsProps) {
  const { ready, saved, discarded } = useSavedSession<SavedFlash>(
    props.deck.id,
    'flashcards',
    (s) => flashResumable(s, (id) => props.cardsById.has(id)),
  )
  return ready ? <Flashcards {...props} saved={saved} discarded={discarded} /> : null
}

function select(
  cards: Card[],
  progress: Map<string, Progress>,
  options: ScopeOptions,
): SavedFlash['selection'] {
  const scope = usableScope(options.scope, scopeCounts(cards, progress))
  return { scope, ids: selectStudyCards(cards, progress, { ...options, scope }) }
}

function Flashcards({
  deck,
  cards,
  cardsById,
  progress,
  saved,
  discarded,
}: FlashcardsProps & { saved?: SavedFlash; discarded?: SavedFlash }) {
  const back = useBack(`/deck/${deck.id}`)
  const toast = useToast()
  const deckId = deck.id
  const [shuffled, setShuffled] = useSetting('flash.shuffle', false)
  const [front, setFront] = useSetting<'term' | 'definition'>('flash.front', 'term')
  // A monolingual deck's examples carry explanations, not translations: words only.
  const mono = isMonolingual(deck)
  const [contentSetting, setContentSetting] = useSetting<FlashContent>('flash.content', 'words')
  const [chosen, setChosen] = useState(saved?.content ?? contentSetting)
  const content: FlashContent = !mono && chosen === 'sentences' ? 'sentences' : 'words'
  // Words and sentences are two views of one round: a card without sentences shows its word.
  const counts = useMemo(() => scopeCounts(cards, progress), [cards, progress])
  const { scope: remembered, setScope, limit, setLimit } = useStudyScope()
  // A resumed or restored round brings its own scope: like "?scope=", it wins over the remembered one.
  const [roundScope, setRoundScope] = useState(saved?.selection.scope)
  const scope = roundScope ?? remembered
  const [selection, setSelection] = useState(
    () => saved?.selection ?? select(cards, progress, { scope, limit }),
  )
  const [scopeOpen, setScopeOpen] = useState(false)
  const [examplesFor, setExamplesFor] = useState<Card | null>(null)
  const [bulkOpen, setBulkOpen] = useState(false)
  const card = useCardHandle()
  // A resumed selection may hold cards deleted since. Derived on every render: the first frame
  // after coming back shows cached cards.
  const ids = selection.ids.filter((id) => cardsById.has(id))
  const flash = useFlashSession({ deckId, cardsById, ids, shuffled, saved })
  const { queue, index, history, picked, current, done } = flash

  useEffect(() => {
    const round = { queue, index, history, picked }
    const state: SavedFlash = { version: 1, ...round, content, selection }
    persistSession(deckId, 'flashcards', state, flashUnfinished(round))
  }, [deckId, queue, index, history, picked, content, selection])

  const offerUndo = useRestartUndo<SavedFlash>(discarded, (s) => {
    setSelection(s.selection)
    setRoundScope(s.selection.scope)
    setChosen(s.content)
    flash.restore(s)
    // Written here too: the toast outlives this screen, and then no effect runs to save it.
    persistSession(deckId, 'flashcards', s, flashUnfinished(s))
  })

  // Undo while the card is still flying out would be followed by its late onSwiped.
  const undo = () => {
    if (!card.ref.current?.leaving()) flash.undo()
  }
  // Counted over the round, not the deck: a small scope or session size may have none.
  const withSentences = queue.filter((id) => hasExamples(cardsById.get(id))).length
  const empty = content === 'sentences' && !done && !withSentences
  // The empty state hides the round: its keys must not undo or star a card nobody sees.
  useFlashKeys({
    deckId,
    currentId: empty ? undefined : flash.currentId,
    done: done || empty,
    undo: empty ? () => {} : undo,
    card: card.ref,
  })

  // The remembered scope can be empty (e.g. «Избранные» without stars): say we show all cards.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only for the first selection
  useEffect(() => {
    if (!saved && ids.length && selection.scope !== scope) toast.show({ message: t.scope.fallback })
  }, [])

  const changeScope = (options: ScopeOptions) => {
    // Changing only the size must not remember a scope that came from "?scope=" or the round.
    if (options.scope !== selection.scope) {
      setScope(options.scope)
      setRoundScope(undefined)
    }
    setLimit(options.limit)
    const next = select(cards, progress, options)
    setSelection(next)
    // `selection` is still the old one here: «Отменить» brings it back with the round.
    flash.restartWithUndo(next.ids, (before) =>
      offerUndo({ version: 1, ...before, content, selection }),
    )
    setScopeOpen(false)
  }

  const changeContent = (c: FlashContent) => {
    setChosen(c)
    setContentSetting(c)
  }

  const sides = current && sidesOf(current, { deck, content, picked, front })
  // A card without sentences shows its word: it gets the word-mode menu and «Примеры».
  const shownContent: FlashContent = sides?.front.sentence ? 'sentences' : 'words'
  const { known, learning } = roundResults(history, queue)
  const contentSwitch = <ContentSwitch value={content} onChange={changeContent} mono={mono} />

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip">
      <StudyBar
        onClose={back}
        progress={queue.length ? index / queue.length : 0}
        label={done ? undefined : t.study.progress(Math.min(index + 1, queue.length), queue.length)}
        menu={
          <FlashMenu
            content={shownContent}
            shuffled={shuffled}
            onShuffle={() => {
              setShuffled(!shuffled)
              flash.reorderRest(!shuffled)
            }}
            front={front}
            onFront={setFront}
            onRestart={() =>
              flash.restartWithUndo(ids, (before) =>
                offerUndo({ version: 1, ...before, content, selection }),
              )
            }
          />
        }
      />

      <p className="sr-only" aria-live="polite">
        {flash.announce}
      </p>

      {empty ? (
        <main className="mx-auto flex w-full max-w-xl flex-1 flex-col px-4 pt-3 pb-safe sm:pt-6">
          {contentSwitch}
          <NoSentences
            onGenerate={() => setBulkOpen(true)}
            onWords={() => changeContent('words')}
          />
        </main>
      ) : done ? (
        <Summary
          known={known}
          learning={learning.length}
          onRepeat={learning.length ? () => flash.restart(learning) : undefined}
          onRestart={() => flash.restart(ids)}
          onUndo={history.length ? flash.undo : undefined}
        />
      ) : (
        <main className="mx-auto flex w-full max-w-xl flex-1 flex-col px-4 pt-3 pb-safe sm:pt-6">
          {contentSwitch}
          <ScopeChip
            scope={selection.scope}
            count={ids.length}
            onClick={() => setScopeOpen(true)}
          />
          {content === 'sentences' && withSentences < queue.length && (
            <p className="-mt-1 mb-3 text-center text-[0.8125rem] text-ink-3">
              {t.flash.sentencesPartial(withSentences, queue.length)}
            </p>
          )}
          <CardStack
            current={current}
            next={flash.next}
            sides={sides}
            starred={!!current && !!progress.get(current.id)?.starred}
            round={flash.round}
            index={index}
            enterFrom={flash.enterFrom}
            attach={card.attach}
            onSwiped={flash.swipe}
            onExamples={
              current && !sides?.front.sentence ? () => setExamplesFor(current) : undefined
            }
            onStar={() => current && toggleStar(current.id, deckId)}
          />
          <FlashControls
            canUndo={!!history.length}
            onSwipe={(dir) => card.ref.current?.swipe(dir)}
            onUndo={undo}
          />
        </main>
      )}

      <ScopeSheet
        open={scopeOpen}
        onClose={() => setScopeOpen(false)}
        counts={counts}
        scope={selection.scope}
        limit={limit}
        onApply={changeScope}
      />

      <ExamplesSheet
        card={examplesFor ? (cardsById.get(examplesFor.id) ?? null) : null}
        deck={deck}
        onClose={() => setExamplesFor(null)}
      />
      <BulkExamplesSheet
        open={bulkOpen}
        deck={deck}
        cards={cards}
        onClose={() => setBulkOpen(false)}
      />
    </div>
  )
}
