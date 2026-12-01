import { cleanup, fireEvent, render } from '@testing-library/react'
import { MotionGlobalConfig } from 'motion/react'
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest'
import { type ToastPlacement, ToastProvider, useToast, useToastPlacement } from './index'

// happy-dom reports animations cancelled on unmount as unhandled errors.
beforeAll(() => {
  MotionGlobalConfig.skipAnimations = true
})
afterAll(() => {
  MotionGlobalConfig.skipAnimations = false
})
afterEach(cleanup)

function Screen({ placement }: { placement: ToastPlacement }) {
  useToastPlacement(placement)
  const toast = useToast()
  return (
    <button type="button" onClick={() => toast.show({ message: 'Готово', duration: 0 })}>
      show
    </button>
  )
}

const app = (placement: ToastPlacement) => (
  <ToastProvider>
    <Screen placement={placement} />
  </ToastProvider>
)

it('moves a shown toast without remounting it', () => {
  const view = render(app('bottom'))
  fireEvent.click(view.getByRole('button', { name: 'show' }))
  const toast = view.getByText('Готово').parentElement
  expect(toast?.dataset.placement).toBe('bottom')

  view.rerender(app('top'))
  expect(view.getByText('Готово').parentElement).toBe(toast)
  expect(toast?.dataset.placement).toBe('top')
})
