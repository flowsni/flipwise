import { AnimatePresence } from 'motion/react'
import { useCallback } from 'react'
import { NotFound } from '@/app/RouteError'
import { useBack } from '@/app/useBack'
import {
  type AnswerSide,
  type Card,
  type Deck,
  overrideWrong,
  type Progress,
  recordAnswer,
} from '@/db'
import { langOf, MIN_CARDS, promptLangOf } from '@/features/study/cards'
import { StudyShell } from '@/features/study/StudyShell'
import { type ScopeOptions, selectStudyCards } from '@/features/study/scope'
import { useRestartUndo } from '@/features/study/useSavedSession'
import { useStudyRoute } from '@/features/study/useStudyRoute'
import { useStudySession } from '@/features/study/useStudySession'
import { t } from '@/i18n/ru'
import { useSetting } from '@/lib'
import { LearnMenu } from './LearnMenu'
import { LearnSetup } from './LearnSetup'
import { Finished, RoundSummary } from './LearnSummaries'
import {
  acceptLearnSession,
  changeTypes,
  createLearnState,
  isFinished,
  LEARN_TYPES,
  type LearnState,
  type LearnType,
  nextQuestion,
  overrideLastWrong,
  persistedStage,
  roundProgress,
  startRound,
  submitAnswer,
  typesOf,
} from './learnEngine'
import { QuestionView } from './QuestionView'

export function LearnPage() {
  // MIN_CARDS is about distractors, so it is checked on the deck; a scope may hold one card.
  const route = useStudyRoute({ minCards: MIN_CARDS })
  if (route.status === 'missing') return <NotFound />
  if (route.status === 'loading') return null
  const { deck, cards, progress } = route
  return <Learn key={deck.id} deck={deck} cards={cards} progress={progress} />
}

const learnUnfinished = (s: LearnState | null) => !!s && !isFinished(s)

function Learn({
  deck,
  cards,
  progress,
}: {
  deck: Deck
  cards: Card[]
  progress: Map<string, Progress>
}) {
  const back = useBack(`/deck/${deck.id}`)
  const [answerWith, setAnswerWith] = useSetting<AnswerSide>('learn.answerWith', 'definition')
  const [types, setTypes] = useSetting<LearnType[]>('learn.types', ['choice', 'written'])
  const answerLang = langOf(deck, answerWith)
  const promptLang = promptLangOf(deck, answerWith)

  const revive = (saved: LearnState): LearnState => {
    if (saved.answerWith !== answerWith) setAnswerWith(saved.answerWith)
    // The pending card may have been deleted while the session was paused: then move on.
    // So does an answered question saved without its feedback: that answer is already counted.
    const alive = cards.some((c) => c.id === saved.current?.cardId)
    const resumable = alive && (!saved.answered || !!saved.feedback)
    return resumable || saved.roundOver ? saved : nextQuestion(saved, cards)
  }
  const { state, persist, ready, discarded } = useStudySession<LearnState>(deck.id, 'learn', {
    accept: acceptLearnSession,
    unfinished: learnUnfinished,
    revive,
  })
  const offerUndo = useRestartUndo(discarded, (s) => persist(revive(s)))
  const feedback = state?.feedback ?? null

  const start = (options: ScopeOptions) => {
    const ids = selectStudyCards(cards, progress, options)
    persist(
      createLearnState(
        cards,
        answerWith,
        types.filter((x) => LEARN_TYPES.includes(x)),
        Math.random,
        {},
        ids,
      ),
    )
  }

  const restart = (side: AnswerSide = answerWith) => {
    if (!state) return
    if (!isFinished(state)) offerUndo(state)
    persist(createLearnState(cards, side, typesOf(state), Math.random, {}, state.order))
  }

  const answer = (response: string) => {
    if (!state?.current || feedback) return
    const outcome = submitAnswer(state, response, answerLang)
    const id = state.current.cardId
    recordAnswer(id, deck.id, outcome.correct, persistedStage(outcome.state, id))
    const { correct, match } = outcome
    persist({ ...outcome.state, feedback: { correct, match, response, before: state } })
  }

  const iWasRight = () => {
    if (!feedback) return
    const s = overrideLastWrong(feedback.before)
    const id = feedback.before.current!.cardId
    overrideWrong(id, deck.id, persistedStage(s, id))
    persist({ ...s, feedback: { ...feedback, correct: true, match: { verdict: 'correct' } } })
  }

  const advance = useCallback(() => {
    if (!state) return
    persist(nextQuestion(state, cards))
  }, [state, cards, persist])

  // Wait until a saved session is restored, so the setup screen doesn't flash before it.
  if (!ready) return null
  if (!state) {
    return (
      <StudyShell onClose={back}>
        <LearnSetup
          cards={cards}
          progress={progress}
          answerWith={answerWith}
          onAnswerWith={setAnswerWith}
          types={types}
          onTypes={setTypes}
          onStart={start}
        />
      </StudyShell>
    )
  }

  const finished = isFinished(state)
  const round = roundProgress(state)
  const phase = finished ? 'done' : state.roundOver ? 'round' : 'question'
  const byId = new Map(cards.map((c) => [c.id, c]))
  // The other side of a card, looked up by the answer text of an option that was picked.
  const translate = (option: string) => {
    const card = cards.find((c) => (answerWith === 'term' ? c.term : c.definition) === option)
    return card && (answerWith === 'term' ? card.definition : card.term)
  }

  return (
    <StudyShell
      roomy
      onClose={back}
      progress={finished ? 1 : round.total ? round.done / round.total : 0}
      label={t.study.roundProgress(state.round.number, round.done, round.total)}
      menu={
        <LearnMenu
          answerWith={answerWith}
          onAnswerWith={(side) => {
            setAnswerWith(side)
            restart(side)
          }}
          types={typesOf(state)}
          onTypes={(next) => {
            setTypes(next)
            persist(changeTypes(state, next, cards))
          }}
          onRestart={() => restart()}
        />
      }
    >
      <AnimatePresence mode="wait">
        {phase === 'question' && state.current && (
          <QuestionView
            key={`${state.round.number}-${state.round.answered - (feedback ? 1 : 0)}-${state.current.cardId}`}
            question={state.current}
            promptLang={promptLang}
            answerLang={answerLang}
            feedback={feedback}
            translate={translate}
            onAnswer={answer}
            onContinue={advance}
            onIWasRight={iWasRight}
          />
        )}
        {phase === 'round' && (
          <RoundSummary
            key={`round-${state.round.number}`}
            number={state.round.number}
            learned={state.round.learned.map((id) => byId.get(id)).filter((c): c is Card => !!c)}
            answerWith={answerWith}
            onNext={() => persist(startRound(state, cards))}
          />
        )}
        {phase === 'done' && (
          <Finished key="done" count={state.order.length} onAgain={() => restart()} onDeck={back} />
        )}
      </AnimatePresence>
    </StudyShell>
  )
}
