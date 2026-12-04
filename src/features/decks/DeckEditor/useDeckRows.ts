import { useEffect, useMemo, useReducer, useRef } from 'react'
import { type Deck, getDeckCards } from '@/db'
import { MAX_CARDS, newId, oneLine, type ParsedCard } from '@/lib'

/** A card row of the editor. `key` identifies the row, `id` the stored card (absent when new). */
export interface Row {
  key: string
  id?: string
  term: string
  definition: string
}

export const emptyRow = (): Row => ({ key: newId(), term: '', definition: '' })

const isFilled = (r: Row) => !!(r.term.trim() || r.definition.trim())

interface State {
  rows: Row[]
  /** Saving before the cards are loaded would wipe them (rows is still empty). */
  loaded: boolean
  dirty: boolean
}

type Action =
  | { type: 'loaded'; rows: Row[] }
  | { type: 'updated'; key: string; patch: Partial<Row> }
  | { type: 'added'; row: Row }
  | { type: 'removed'; keys: string[]; fallback: Row }
  | { type: 'imported'; incoming: Row[]; replaceKey?: string }
  | { type: 'reordered'; keys: string[] }

function reducer(s: State, a: Action): State {
  switch (a.type) {
    case 'loaded':
      return { ...s, rows: a.rows, loaded: true }
    case 'updated':
      return {
        ...s,
        rows: s.rows.map((r) => (r.key === a.key ? { ...r, ...a.patch } : r)),
        dirty: true,
      }
    case 'added':
      if (s.rows.length >= MAX_CARDS) return s
      return { ...s, rows: [...s.rows, a.row], dirty: true }
    case 'removed': {
      const rows = s.rows.filter((r) => !a.keys.includes(r.key))
      return { ...s, rows: rows.length ? rows : [a.fallback], dirty: true }
    }
    case 'imported': {
      // Drop the row the text was pasted into and trailing blank rows, then append.
      const kept = s.rows.filter((r) => r.key !== a.replaceKey && isFilled(r))
      return { ...s, rows: [...kept, ...a.incoming], dirty: true }
    }
    case 'reordered': {
      const byKey = new Map(s.rows.map((r) => [r.key, r]))
      const moved = new Set(a.keys)
      // A row added after the drag started is not in `keys`: keep it rather than lose it.
      const rest = s.rows.filter((r) => !moved.has(r.key))
      return { ...s, rows: [...a.keys.flatMap((k) => byKey.get(k) ?? []), ...rest], dirty: true }
    }
  }
}

export function useDeckRows(deck?: Deck) {
  const [state, dispatch] = useReducer(
    reducer,
    deck,
    (d): State => ({
      rows: d ? [] : [emptyRow(), emptyRow(), emptyRow()],
      loaded: !d,
      dirty: false,
    }),
  )
  const focusKey = useRef<string | null>(null)
  const scrollKey = useRef<string | null>(null)

  // By id, not by object: useDeck gives the cached deck first and then a fresh copy, and a
  // second load would replace what the user has already typed.
  const deckId = deck?.id
  useEffect(() => {
    if (!deckId) return
    getDeckCards(deckId).then((cards) => {
      const rows = cards.length
        ? cards.map((c) => ({
            key: c.id,
            id: c.id,
            term: c.term,
            // Inputs drop "\n"; saving would otherwise glue the lines together.
            definition: oneLine(c.definition),
          }))
        : [emptyRow()]
      dispatch({ type: 'loaded', rows })
    })
  }, [deckId])

  // Focus the row added by «Добавить карточку» once it is on screen.
  useEffect(() => {
    if (!focusKey.current) return
    const row = document.querySelector<HTMLElement>(`[data-row="${focusKey.current}"]`)
    // Scroll the row, not the input: the row's scroll-margin keeps it above the sticky
    // «Добавить карточку» bar, and the input's own scroll would ignore that margin.
    row?.querySelector('input')?.focus({ preventScroll: true })
    row?.scrollIntoView({ block: 'nearest' })
    focusKey.current = null
  })

  // Show the first imported row. Not focused: that would open the keyboard on phones. Skipped
  // when it is the first row, so a new deck keeps its title field in view. By state, not DOM:
  // removed blank rows are still playing their exit.
  useEffect(() => {
    const key = scrollKey.current
    if (!key) return
    scrollKey.current = null
    if (state.rows[0]?.key === key) return
    document.querySelector(`[data-row="${key}"]`)?.scrollIntoView({ block: 'center' })
  })

  // Stable across renders, so a keystroke re-renders only the row being edited.
  const actions = useMemo(
    () => ({
      update: (key: string, patch: Partial<Row>) => dispatch({ type: 'updated', key, patch }),
      add: () => {
        const row = emptyRow()
        focusKey.current = row.key
        dispatch({ type: 'added', row })
      },
      remove: (...keys: string[]) => dispatch({ type: 'removed', keys, fallback: emptyRow() }),
      importCards: (cards: ParsedCard[], replaceKey?: string) => {
        const incoming = cards.map((c) => ({
          key: newId(),
          term: c.term,
          definition: c.definition,
        }))
        scrollKey.current = incoming[0]?.key ?? null
        dispatch({ type: 'imported', incoming, replaceKey })
        return incoming.map((r) => r.key)
      },
      reorder: (keys: string[]) => dispatch({ type: 'reordered', keys }),
    }),
    [],
  )

  const { rows } = state
  return {
    rows,
    loaded: state.loaded,
    dirty: state.dirty,
    filled: rows.filter(isFilled).length,
    full: rows.length >= MAX_CARDS,
    ...actions,
  }
}
