import type { Transition } from 'motion/react'

/**
 * Spring presets. Components pick one of these instead of inventing stiffness/damping values,
 * so the whole app moves with one personality. `MotionConfig reducedMotion="user"` in App
 * turns them into instant transitions for people who prefer reduced motion.
 */

export const spring = {
  type: 'spring',
  stiffness: 520,
  damping: 34,
  mass: 0.9,
} satisfies Transition
export const softSpring = { type: 'spring', stiffness: 260, damping: 30 } satisfies Transition
export const pressSpring = { type: 'spring', stiffness: 700, damping: 30 } satisfies Transition
export const snappySpring = { type: 'spring', stiffness: 600, damping: 36 } satisfies Transition
export const enterSpring = { type: 'spring', stiffness: 380, damping: 32 } satisfies Transition
export const flipSpring = { type: 'spring', stiffness: 420, damping: 36 } satisfies Transition
export const bouncySpring = { type: 'spring', stiffness: 220, damping: 12 } satisfies Transition
export const ringSpring = { type: 'spring', stiffness: 60, damping: 18 } satisfies Transition
export const quickSpring = { type: 'spring', duration: 0.25, bounce: 0 } satisfies Transition
// No bounce: an overshooting sheet shows a gap under its bottom edge.
export const sheetSpring = { type: 'spring', duration: 0.4, bounce: 0 } satisfies Transition
export const pageSpring = { type: 'spring', duration: 0.28, bounce: 0 } satisfies Transition
