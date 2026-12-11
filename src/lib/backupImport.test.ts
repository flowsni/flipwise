import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FlipwiseDB } from '@/db/db'
import { type Backup, exportAll, parseBackup } from './backup'
import { importBackup, inspectBackup } from './backupImport'

let db: FlipwiseDB
let file: Backup
let n = 0
const deck = (id: string) => ({
  id,
  title: 'Same title',
  termLang: 'en',
  defLang: 'ru',
  level: 'A1' as const,
  createdAt: 1,
  updatedAt: 1,
})

async function rows() {
  const { decks, cards, progress, matchRecords } = await exportAll(db)
  return { decks, cards, progress, matchRecords, sessions: await db.sessions.toArray() }
}

beforeEach(async () => {
  db = new FlipwiseDB(`backup-safety-${n++}`)
  await db.decks.add(deck('old'))
  await db.matchRecords.add({ deckId: 'old', pairCount: 6, elapsedMs: 9000 })
  await db.cards.add({
    id: 'old-card',
    deckId: 'old',
    term: 'old',
    definition: 'old',
    position: 0,
    createdAt: 1,
    updatedAt: 1,
  })
  await db.progress.add({
    cardId: 'old-card',
    deckId: 'old',
    flash: 'known',
    learnStage: 2,
    correct: 1,
    wrong: 0,
    lastSeenAt: 1,
  })
  await db.sessions.bulkAdd(
    ['learn', 'test'].map((mode) => ({
      id: `old:${mode}`,
      deckId: 'old',
      mode: mode as 'learn' | 'test',
      state: { answers: ['old-card'], nested: { ok: true } },
      updatedAt: 1,
    })),
  )
  file = parseBackup(
    JSON.stringify({
      app: 'flipwise',
      version: 1,
      exportedAt: 1,
      decks: [deck('new')],
      cards: [
        {
          id: 'new-card',
          deckId: 'new',
          term: 'new',
          definition: 'new',
          position: 0,
          createdAt: 1,
          updatedAt: 1,
        },
      ],
      progress: [
        {
          cardId: 'new-card',
          deckId: 'new',
          flash: 'learning',
          learnStage: 1,
          correct: 2,
          wrong: 1,
          lastSeenAt: 2,
        },
      ],
    }),
  )
})

afterEach(async () => {
  vi.restoreAllMocks()
  await db.delete()
})

async function replace() {
  const result = await importBackup(db, file, { mode: 'replace', expectedDeckCount: 1 })
  if (result.status !== 'imported' || !result.undo) throw new Error('Expected undo')
  return result.undo
}

describe('replacement and undo', () => {
  it('restores study sessions and personal records with the original decks', async () => {
    const before = await rows()
    const undo = await replace()
    expect(await db.sessions.count()).toBe(0)
    expect(await db.matchRecords.count()).toBe(0)
    expect((await db.decks.toArray()).map((d) => d.id)).toEqual(['new'])
    expect(await undo()).toBe(true)
    expect(await rows()).toEqual(before)
    expect(await undo()).toBe(false)
  })

  it('updates the count without writes when another tab adds a deck', async () => {
    await db.decks.add(deck('other'))
    const before = await rows()
    expect(await importBackup(db, file, { mode: 'replace', expectedDeckCount: 1 })).toEqual({
      status: 'changed',
      deckCount: 2,
      conflicts: [],
    })
    expect(await rows()).toEqual(before)
    const result = await importBackup(db, file, { mode: 'replace', expectedDeckCount: 2 })
    expect(result.status).toBe('imported')
  })

  it.each(['decks', 'cards', 'progress', 'sessions', 'matchRecords'] as const)(
    'refuses undo after a %s row is added',
    async (table) => {
      const undo = await replace()
      if (table === 'decks') await db.decks.add(deck('extra'))
      if (table === 'cards') await db.cards.put({ ...file.cards[0]!, id: 'extra' })
      if (table === 'progress') await db.progress.put({ ...file.progress[0]!, cardId: 'extra' })
      if (table === 'matchRecords')
        await db.matchRecords.add({ deckId: 'new', pairCount: 3, elapsedMs: 6000 })
      if (table === 'sessions')
        await db.sessions.put({
          id: 'new:test',
          deckId: 'new',
          mode: 'test',
          state: {},
          updatedAt: 1,
        })
      const current = await rows()
      expect(await undo()).toBe(false)
      expect(await rows()).toEqual(current)
    },
  )

  it.each(['decks', 'cards', 'progress'] as const)(
    'refuses undo after a %s field changes with the same ID',
    async (table) => {
      const undo = await replace()
      if (table === 'decks') await db.decks.update('new', { title: 'edited' })
      if (table === 'cards') await db.cards.update('new-card', { definition: 'edited' })
      if (table === 'progress') await db.progress.update('new-card', { wrong: 99 })
      const current = await rows()
      expect(await undo()).toBe(false)
      expect(await rows()).toEqual(current)
    },
  )

  it('accepts equivalent data with different object key order', async () => {
    const undo = await replace()
    const d = (await db.decks.get('new'))!
    const { updatedAt, ...rest } = d
    await db.decks.put({ updatedAt, ...rest })
    expect(await undo()).toBe(true)
  })

  it('refuses undo after an imported row is removed', async () => {
    const undo = await replace()
    await db.cards.delete('new-card')
    const current = await rows()
    expect(await undo()).toBe(false)
    expect(await rows()).toEqual(current)
  })

  it.each(['decks', 'cards', 'progress'] as const)(
    'rolls back replacement when writing %s fails',
    async (table) => {
      const before = await rows()
      const method = table === 'progress' ? 'bulkPut' : 'bulkAdd'
      vi.spyOn(db[table], method).mockRejectedValueOnce(new Error('disk full'))
      await expect(replace()).rejects.toThrow('disk full')
      expect(await rows()).toEqual(before)
    },
  )

  it.each(['decks', 'cards', 'progress', 'sessions', 'matchRecords'] as const)(
    'rolls back undo when restoring %s fails',
    async (table) => {
      const undo = await replace()
      const imported = await rows()
      vi.spyOn(db[table], 'bulkAdd').mockRejectedValueOnce(new Error('disk full'))
      await expect(undo()).rejects.toThrow('disk full')
      expect(await rows()).toEqual(imported)
    },
  )
})

describe('adding a backup', () => {
  it('skips matching decks with their cards and progress; keeps same titles with different IDs', async () => {
    const old = await exportAll(db)
    const combined = {
      ...file,
      decks: [...old.decks, ...file.decks],
      cards: [...old.cards, ...file.cards],
      progress: [...old.progress, ...file.progress],
    }
    expect(await inspectBackup(db, combined)).toEqual({ deckCount: 1, conflicts: ['old'] })
    expect(await importBackup(db, combined, { mode: 'skip' })).toMatchObject({
      status: 'imported',
      count: 1,
    })
    expect((await rows()).decks).toHaveLength(2)
    expect((await rows()).cards).toHaveLength(2)
    expect((await rows()).progress).toHaveLength(2)
    expect((await rows()).sessions).toHaveLength(2)
    expect(await importBackup(db, combined, { mode: 'skip' })).toMatchObject({
      status: 'imported',
      count: 0,
    })
    expect((await rows()).cards).toHaveLength(2)
  })

  it('uses current IDs for skip even if a new conflict appeared', async () => {
    expect((await inspectBackup(db, file)).conflicts).toEqual([])
    await db.decks.add(deck('new'))
    expect(await importBackup(db, file, { mode: 'skip' })).toMatchObject({
      status: 'imported',
      count: 0,
    })
    expect(await db.cards.count()).toBe(1)
  })

  it('imports a hand-edited file that repeats a match record', async () => {
    const row = { deckId: 'new', pairCount: 2, elapsedMs: 5000 }
    file = { ...file, matchRecords: [{ ...row, elapsedMs: 4000 }, row] }
    await replace()
    expect(await db.decks.count()).toBe(1)
    expect(await db.matchRecords.toArray()).toEqual([{ ...row, elapsedMs: 4000 }])
  })

  it('creates copies only after explicit consent, preserving card and progress relations', async () => {
    const backup = await exportAll(db)
    const before = await rows()
    expect(
      await importBackup(db, backup, { mode: 'copies', confirmedConflicts: [] }),
    ).toMatchObject({ status: 'changed', conflicts: ['old'] })
    expect(await rows()).toEqual(before)
    expect(
      await importBackup(db, backup, { mode: 'copies', confirmedConflicts: ['old'] }),
    ).toMatchObject({ status: 'imported', count: 1 })
    const copy = (await db.decks.toArray()).find((d) => d.id !== 'old')!
    const card = (await db.cards.where('deckId').equals(copy.id).toArray())[0]!
    expect((await db.matchRecords.get([copy.id, 6]))?.elapsedMs).toBe(9000)
    expect(card.id).not.toBe('old-card')
    expect((await db.progress.get(card.id))?.deckId).toBe(copy.id)
  })

  it('requires a new choice when the conflict IDs change but their count stays the same', async () => {
    const backup = { ...file, decks: [deck('old'), ...file.decks] }
    expect((await inspectBackup(db, backup)).conflicts).toEqual(['old'])
    await db.decks.delete('old')
    await db.decks.add(deck('new'))
    const before = await rows()
    expect(await importBackup(db, backup, { mode: 'copies', confirmedConflicts: ['old'] })).toEqual(
      { status: 'changed', deckCount: 1, conflicts: ['new'] },
    )
    expect(await rows()).toEqual(before)
  })
})
