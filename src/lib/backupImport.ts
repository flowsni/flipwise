import type { FlipwiseDB } from '@/db/db'
import type { DeckSnapshot } from '@/db/decks'
import { type Backup, exportAll } from './backup'
import { newId } from './ids'

export type ImportOptions =
  | { mode: 'replace'; expectedDeckCount: number }
  | { mode: 'skip' }
  | { mode: 'copies'; confirmedConflicts: string[] }

type ImportResult =
  | { status: 'changed'; deckCount: number; conflicts: string[] }
  | { status: 'imported'; count: number; undo?: () => Promise<boolean> }

export async function inspectBackup(db: FlipwiseDB, backup: Backup) {
  const ids = new Set(await db.decks.toCollection().primaryKeys())
  return {
    deckCount: ids.size,
    conflicts:
      backup.kind === 'deck' ? [] : backup.decks.filter((d) => ids.has(d.id)).map((d) => d.id),
  }
}

async function snapshot(db: FlipwiseDB): Promise<DeckSnapshot> {
  const { decks, cards, progress, matchRecords } = await exportAll(db)
  const sessions = await db.sessions.toArray()
  return { decks, cards, progress, sessions, matchRecords }
}

async function clear(db: FlipwiseDB) {
  await Promise.all([
    db.decks.clear(),
    db.cards.clear(),
    db.progress.clear(),
    db.sessions.clear(),
    db.matchRecords.clear(),
  ])
}

// Object key order can differ after an equivalent row is saved by another tab.
function canonical(value: unknown): string {
  return JSON.stringify(value, (_, item) =>
    item && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(
          Object.keys(item)
            .sort()
            .map((key) => [key, item[key]]),
        )
      : item,
  )
}

function restore(db: FlipwiseDB, before: DeckSnapshot, after: DeckSnapshot) {
  return db.transaction('rw', db.tables, async () => {
    if (canonical(await snapshot(db)) !== canonical(after)) return false
    await clear(db)
    await db.decks.bulkAdd(before.decks)
    await db.cards.bulkAdd(before.cards)
    await db.progress.bulkAdd(before.progress)
    await db.sessions.bulkAdd(before.sessions)
    await db.matchRecords.bulkAdd(before.matchRecords)
    return true
  })
}

export async function importBackup(
  db: FlipwiseDB,
  backup: Backup,
  options: ImportOptions,
): Promise<ImportResult> {
  return db.transaction('rw', db.tables, async () => {
    const inspection = await inspectBackup(db, backup)
    if (
      (options.mode === 'replace' && options.expectedDeckCount !== inspection.deckCount) ||
      (options.mode === 'copies' &&
        inspection.conflicts.some((id) => !options.confirmedConflicts.includes(id)))
    )
      return { status: 'changed', ...inspection }

    const before = options.mode === 'replace' ? await snapshot(db) : undefined
    if (before) await clear(db)
    const selected = options.mode === 'skip' ? skipConflicts(backup, inspection.conflicts) : backup
    await add(db, selected)
    const after = before ? await snapshot(db) : undefined
    return {
      status: 'imported',
      count: selected.decks.length,
      undo: before && after ? () => restore(db, before, after) : undefined,
    }
  })
}

function skipConflicts(backup: Backup, conflicts: string[]): Backup {
  const excluded = new Set(conflicts)
  return {
    ...backup,
    decks: backup.decks.filter((d) => !excluded.has(d.id)),
    cards: backup.cards.filter((c) => !excluded.has(c.deckId)),
    matchRecords: backup.matchRecords.filter((row) => !excluded.has(row.deckId)),
    progress: backup.progress.filter((p) => !excluded.has(p.deckId)),
  }
}

async function add(db: FlipwiseDB, backup: Backup) {
  const existingDecks = new Set(await db.decks.toCollection().primaryKeys())
  const existingCards = new Set(await db.cards.toCollection().primaryKeys())
  const forceNew = backup.kind === 'deck'
  const deckIdMap = new Map<string, string>()
  const cardIdMap = new Map<string, string>()
  const now = Date.now()
  for (const d of backup.decks) {
    deckIdMap.set(d.id, forceNew || existingDecks.has(d.id) ? newId() : d.id)
  }
  for (const c of backup.cards) {
    const deckRemapped = deckIdMap.get(c.deckId) !== c.deckId
    cardIdMap.set(c.id, deckRemapped || existingCards.has(c.id) ? newId() : c.id)
  }
  await db.decks.bulkAdd(
    backup.decks.map((d) => ({
      ...d,
      id: deckIdMap.get(d.id)!,
      ...(forceNew ? { createdAt: now, updatedAt: now } : {}),
    })),
  )
  await db.cards.bulkAdd(
    backup.cards.map((c) => ({
      ...c,
      id: cardIdMap.get(c.id)!,
      deckId: deckIdMap.get(c.deckId)!,
    })),
  )
  if (!forceNew) {
    await db.matchRecords.bulkPut(
      // Slowest first, so a repeated key in a hand-edited file keeps its fastest time.
      backup.matchRecords
        .toSorted((a, b) => b.elapsedMs - a.elapsedMs)
        .map((row) => ({ ...row, deckId: deckIdMap.get(row.deckId)! })),
    )
    await db.progress.bulkPut(
      backup.progress.map((p) => ({
        ...p,
        cardId: cardIdMap.get(p.cardId)!,
        deckId: deckIdMap.get(p.deckId)!,
      })),
    )
  }
}
