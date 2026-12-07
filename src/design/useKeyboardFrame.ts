import { useEffect, useState } from 'react'

type Frame = { top: number; height: number }

/** The part of the screen above the on-screen keyboard, or null when there is none. */
export function useKeyboardFrame(): Frame | null {
  const [frame, setFrame] = useState<Frame | null>(null)

  useEffect(() => {
    // iOS shrinks neither dvh nor fixed boxes under the keyboard, only the visual viewport.
    // Android is covered by `interactive-widget` in index.html.
    const vv = window.visualViewport
    if (!vv) return
    const update = () => {
      // 80px: smaller differences are browser toolbars, not a keyboard. Pinch-zoom is left alone.
      // clientHeight, not innerHeight: some iOS versions shrink innerHeight with the keyboard.
      // Under 240px (a phone in landscape) the header and footer would leave no room for the field.
      const next =
        vv.scale !== 1 || vv.height < 240 || document.documentElement.clientHeight - vv.height < 80
          ? null
          : { top: Math.round(vv.offsetTop), height: Math.round(vv.height) }
      setFrame((prev) => (prev?.top === next?.top && prev?.height === next?.height ? prev : next))
    }
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [])

  return frame
}
