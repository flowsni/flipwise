import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useState } from 'react'
import { ScrollRestoration, useLocation, useNavigationType, useOutlet } from 'react-router'
import { pageSpring } from '@/design'
import { backNav } from './useBack'

export function RootLayout() {
  const location = useLocation()
  const outlet = useOutlet()
  const reduce = useReducedMotion()
  const study = /\/(flashcards|learn|test|match)$/.test(location.pathname)

  // POP = app start or the system's back/forward (iOS edge swipe), which already animated its own
  // snapshot. Swap pages in the same frame: `mode="wait"` would leave an empty frame between the
  // old page leaving and the new one mounting. `initial={false}` also skips in-page enter
  // animations. Latched per path: a REPLACE on the same page (search typing) must not switch
  // branches and remount it.
  // Our own «←» is a POP too, but nothing animated it: the new page slides in from the left, still
  // swapped in the same frame, or ScrollRestoration would scroll the leaving page.
  const navType = useNavigationType()
  const [page, setPage] = useState({
    path: location.pathname,
    pop: navType === 'POP',
    arrow: false,
  })
  if (page.path !== location.pathname) {
    const pop = navType === 'POP'
    setPage({ path: location.pathname, pop, arrow: pop && backNav.arrow })
  }
  const { pop, arrow } = page

  return (
    <>
      {pop ? (
        <motion.div
          key={location.pathname}
          initial={arrow && !reduce ? { opacity: 0, x: -12 } : false}
          animate={{ opacity: 1, x: 0 }}
          transition={pageSpring}
        >
          <AnimatePresence initial={false}>
            <div key="page" className="min-h-dvh">
              {outlet}
            </div>
          </AnimatePresence>
        </motion.div>
      ) : (
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={
              reduce ? { opacity: 0 } : study ? { opacity: 0, y: 16 } : { opacity: 0, x: 12 }
            }
            animate={{ opacity: 1, x: 0, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.08 } }}
            transition={pageSpring}
            className="min-h-dvh"
          >
            {outlet}
          </motion.div>
        </AnimatePresence>
      )}
      <ScrollRestoration />
    </>
  )
}
