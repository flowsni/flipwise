import { afterEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { appendCards, createDeck, deleteCards, getDeckCards, saveDeck } from './decks'
import { toggleStar } from './progress'

afterEach(async () => {
  await Promise.all([db.decks.clear(), db.cards.clear(), db.progress.clear()])
})

const examples = {
  items: [{ text: 'A [[word]].', translation: 'с' }],
  provider: 'anthropic',
  model: 'm',
  createdAt: 1,
}
const meta = { title: 'D', termLang: 'en', defLang: 'ru', level: 'B1' as const }

describe('saveDeck examples', () => {
  async function setup() {
    const id = await createDeck(meta, [{ term: 'word', definition: 'слово' }])
    const [card] = await getDeckCards(id)
    await db.cards.update(card!.id, { examples })
    return { id, cardId: card!.id }
  }

  it('keeps examples when only the translation changes', async () => {
    const { id, cardId } = await setup()
    await saveDeck(id, meta, [{ id: cardId, term: 'word', definition: 'слово (сущ.)' }])
    const card = (await getDeckCards(id))[0]!
    expect(card.definition).toBe('слово (сущ.)')
    expect(card.examples).toMatchObject(examples)
  })

  it('drops examples when the word changes', async () => {
    const { id, cardId } = await setup()
    await saveDeck(id, meta, [{ id: cardId, term: 'words', definition: 'слово' }])
    expect((await getDeckCards(id))[0]!.examples).toBeUndefined()
  })

  it('records the old translation on legacy examples when the translation changes', async () => {
    const { id, cardId } = await setup() // examples without `definition`
    await saveDeck(id, meta, [{ id: cardId, term: 'word', definition: 'новое' }])
    expect((await getDeckCards(id))[0]!.examples).toEqual({ ...examples, definition: 'слово' })
  })
})

describe('appendCards and deleteCards', () => {
  it('returns the new ids and removes exactly those cards with their progress', async () => {
    const id = await createDeck(meta, [{ term: 'old', definition: 'старое' }])
    const ids = await appendCards(id, [
      { term: 'a', definition: 'а' },
      { term: 'b', definition: 'б' },
    ])
    const cards = await getDeckCards(id)
    expect(cards.map((c) => c.id).slice(1)).toEqual(ids)
    const old = cards[0]!.id
    for (const cardId of [old, ...ids]) await toggleStar(cardId, id)
    await deleteCards(ids)
    expect((await getDeckCards(id)).map((c) => c.id)).toEqual([old])
    expect((await db.progress.toArray()).map((p) => p.cardId)).toEqual([old])
  })
})
