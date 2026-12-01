import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest'
import { ToastProvider, useToast } from './index'

const nativeAnimate = Object.getOwnPropertyDescriptor(Element.prototype, 'animate')
beforeAll(() => {
  delete (Element.prototype as Partial<Element>).animate
})
afterAll(() => {
  if (nativeAnimate) Object.defineProperty(Element.prototype, 'animate', nativeAnimate)
})

function Example() {
  const toast = useToast()
  return (
    <button
      type="button"
      onClick={() =>
        toast.show({
          message: 'Saved',
          action: { label: 'Undo', onClick: () => toast.show({ message: 'Restored' }) },
          focusAction: true,
        })
      }
    >
      Show
    </button>
  )
}

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

it('pauses for focus and hover independently, including focus changes within the toast', async () => {
  vi.useFakeTimers()
  render(
    <ToastProvider>
      <Example />
    </ToastProvider>,
  )
  fireEvent.click(screen.getByText('Show'))
  const undo = screen.getByText('Undo')
  const toast = undo.parentElement!
  expect(document.activeElement).toBe(undo)
  fireEvent.mouseEnter(toast)
  fireEvent.mouseLeave(toast)
  await act(() => vi.advanceTimersByTimeAsync(6000))
  expect(screen.getByText('Saved')).toBeTruthy()
  const close = screen.getByRole('button', { name: 'Закрыть' })
  act(() => close.focus())
  await act(() => vi.advanceTimersByTimeAsync(6000))
  expect(screen.getByText('Saved')).toBeTruthy()
  fireEvent.mouseEnter(toast)
  act(() => screen.getByText('Show').focus())
  await act(() => vi.advanceTimersByTimeAsync(6000))
  expect(screen.getByText('Saved')).toBeTruthy()
  fireEvent.mouseLeave(toast)
  await act(() => vi.advanceTimersByTimeAsync(5001))
  expect(vi.getTimerCount()).toBe(0)
})

it('keeps the notification shown by an undo action', () => {
  render(
    <ToastProvider>
      <Example />
    </ToastProvider>,
  )
  fireEvent.click(screen.getByText('Show'))
  fireEvent.click(screen.getByText('Undo'))
  expect(screen.getByText('Restored')).toBeTruthy()
})
