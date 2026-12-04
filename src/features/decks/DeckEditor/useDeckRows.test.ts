import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MAX_CARDS } from '@/lib'
import { useDeckRows } from './useDeckRows'

describe('useDeckRows', () => {
  it('reorders rows by key and keeps the actions stable', () => {
    const { result } = renderHook(() => useDeckRows())
    const { update, reorder } = result.current
    const [a, b, c] = result.current.rows.map((r) => r.key) as [string, string, string]
    act(() => update(b, { term: 'b' }))
    act(() => reorder([c, b, a]))
    expect(result.current.rows.map((r) => r.key)).toEqual([c, b, a])
    expect(result.current.rows[1]!.term).toBe('b')
    expect(result.current.update).toBe(update)
    expect(result.current.dirty).toBe(true)
  })

  it('adds no row past MAX_CARDS', () => {
    const { result } = renderHook(() => useDeckRows())
    act(() => {
      for (let i = 0; i < MAX_CARDS + 5; i++) result.current.add()
    })
    expect(result.current.rows).toHaveLength(MAX_CARDS)
    expect(result.current.full).toBe(true)
  })

  it('undoes an import back to the filled rows, or to one blank row', () => {
    const { result } = renderHook(() => useDeckRows())
    const first = result.current.rows[0]!.key
    act(() => result.current.update(first, { term: 'kept' }))
    let keys: string[] = []
    act(() => {
      keys = result.current.importCards([
        { term: 'a', definition: 'а' },
        { term: 'b', definition: 'б' },
      ])
    })
    expect(result.current.rows.map((r) => r.key)).toEqual([first, ...keys])
    act(() => result.current.remove(...keys))
    expect(result.current.rows.map((r) => r.term)).toEqual(['kept'])
    act(() => result.current.remove(first))
    expect(result.current.rows).toHaveLength(1)
    expect(result.current.rows[0]!.term).toBe('')
  })
})
