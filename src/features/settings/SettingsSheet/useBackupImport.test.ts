import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ImportOptions } from '@/lib/backupImport'
import { useBackupImport } from './useBackupImport'

const mocks = vi.hoisted(() => ({
  pickFile: vi.fn(),
  importBackup: vi.fn(),
  inspectBackup: vi.fn(),
  show: vi.fn(),
  clearQueryCache: vi.fn(),
}))
vi.mock('@/lib/files', () => ({ pickFile: mocks.pickFile }))
vi.mock('@/lib/backupImport', () => ({
  importBackup: mocks.importBackup,
  inspectBackup: mocks.inspectBackup,
}))
vi.mock('@/db', () => ({ db: {}, clearQueryCache: mocks.clearQueryCache }))
vi.mock('@/design', () => ({ useToast: () => ({ show: mocks.show }) }))

beforeEach(() => {
  vi.resetAllMocks()
  mocks.pickFile.mockResolvedValue({
    text: async () =>
      JSON.stringify({ app: 'flipwise', version: 1, exportedAt: 1, decks: [], cards: [] }),
  })
  mocks.inspectBackup.mockResolvedValue({ deckCount: 2, conflicts: [] })
})
afterEach(cleanup)

function setup() {
  const onBusyChange = vi.fn()
  const onReplaced = vi.fn()
  const hook = renderHook(() => useBackupImport({ onBusyChange, onReplaced }))
  return { ...hook, onBusyChange, onReplaced }
}

it('keeps the selected file on write failure and allows a retry', async () => {
  const { result } = setup()
  await act(() => result.current.choose())
  const pending = result.current.pending
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  mocks.importBackup.mockRejectedValueOnce(new Error('disk full'))
  await act(() => result.current.finish({ mode: 'skip' }))
  expect(result.current.pending).toBe(pending)
  expect(result.current.busy).toBe(false)
  expect(mocks.show).toHaveBeenLastCalledWith({
    message: 'Не удалось импортировать данные. Попробуйте ещё раз.',
  })
  mocks.importBackup.mockResolvedValueOnce({ status: 'imported', count: 1 })
  await act(() => result.current.finish({ mode: 'skip' }))
  expect(result.current.pending).toBeNull()
  expect(mocks.clearQueryCache).toHaveBeenCalledOnce()
  error.mockRestore()
})

it('locks settings during a write and rejects a repeated launch', async () => {
  const { result, onBusyChange } = setup()
  await act(() => result.current.choose())
  let complete!: (value: { status: 'imported'; count: number }) => void
  mocks.importBackup.mockReturnValueOnce(
    new Promise((resolve) => {
      complete = resolve
    }),
  )
  let writing!: Promise<void>
  act(() => {
    writing = result.current.finish({ mode: 'skip' })
  })
  expect(result.current.busy).toBe(true)
  expect(onBusyChange).toHaveBeenLastCalledWith(true)
  await act(() => result.current.finish({ mode: 'skip' }))
  await act(() => result.current.choose())
  expect(mocks.importBackup).toHaveBeenCalledOnce()
  expect(mocks.pickFile).toHaveBeenCalledOnce()
  await act(async () => {
    complete({ status: 'imported', count: 1 })
    await writing
  })
  expect(onBusyChange).toHaveBeenLastCalledWith(false)
})

it('refreshes a stale warning and keeps the selected file without closing settings', async () => {
  const { result, onReplaced } = setup()
  await act(() => result.current.choose())
  mocks.importBackup.mockResolvedValueOnce({ status: 'changed', deckCount: 3, conflicts: ['new'] })
  await act(() => result.current.finish({ mode: 'copies', confirmedConflicts: [] }))
  expect(result.current.inspection).toMatchObject({ deckCount: 3, conflicts: ['new'] })
  expect(result.current.pending).not.toBeNull()
  expect(onReplaced).not.toHaveBeenCalled()
  expect(mocks.clearQueryCache).not.toHaveBeenCalled()
})

it.each(['unavailable', 'failed', 'restored'])('reports undo outcome: %s', async (outcome) => {
  const { result, onReplaced } = setup()
  await act(() => result.current.choose())
  const undo =
    outcome === 'failed'
      ? vi.fn().mockRejectedValue(new Error('disk full'))
      : vi.fn().mockResolvedValue(outcome === 'restored')
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  mocks.importBackup.mockResolvedValueOnce({ status: 'imported', count: 1, undo })
  const options: ImportOptions = { mode: 'replace', expectedDeckCount: 2 }
  await act(() => result.current.finish(options))
  expect(mocks.show).not.toHaveBeenCalled()
  const notification = onReplaced.mock.calls[0]![0]
  expect(notification.focusAction).toBe(true)
  await notification.action.onClick()
  expect(mocks.show).toHaveBeenLastCalledWith({
    message: {
      unavailable: 'Отмена недоступна: данные изменились после импорта.',
      failed: 'Не удалось восстановить данные. Текущая база сохранена.',
      restored: 'Данные до импорта восстановлены',
    }[outcome],
  })
  expect(mocks.clearQueryCache).toHaveBeenCalledTimes(outcome === 'restored' ? 2 : 1)
  error.mockRestore()
})

it('imports a backup into an empty database without asking', async () => {
  mocks.inspectBackup.mockResolvedValue({ deckCount: 0, conflicts: [] })
  mocks.importBackup.mockResolvedValueOnce({ status: 'imported', count: 2 })
  const { result } = setup()
  await act(() => result.current.choose())
  expect(mocks.importBackup).toHaveBeenCalledWith({}, expect.anything(), { mode: 'skip' })
  expect(result.current.pending).toBeNull()
  expect(mocks.show).toHaveBeenLastCalledWith({ message: expect.stringContaining('2') })
})

it('asks again after a failed automatic import', async () => {
  mocks.inspectBackup.mockResolvedValue({ deckCount: 0, conflicts: [] })
  mocks.importBackup.mockRejectedValueOnce(new Error('disk full'))
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  const { result } = setup()
  await act(() => result.current.choose())
  expect(result.current.pending).not.toBeNull()
  error.mockRestore()
})
