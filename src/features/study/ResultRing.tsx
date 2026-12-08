import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react'
import { useEffect } from 'react'
import { Ring } from '@/design'

export function ResultRing({
  value,
  size,
  stroke,
  color,
  track,
}: {
  value: number
  size: number
  stroke: number
  color: string
  track?: string
}) {
  const reduce = useReducedMotion()
  // One value drives the circle and the number, so they never disagree on screen.
  const progress = useMotionValue(reduce ? value : 0)
  const percent = useTransform(progress, (v) => Math.round(v * 100))
  useEffect(() => {
    if (reduce) {
      progress.set(value)
      return
    }
    const controls = animate(progress, value, {
      duration: 0.9,
      ease: [0.23, 1, 0.32, 1],
      delay: 0.15,
    })
    return () => controls.stop()
  }, [value, progress, reduce])
  return (
    <Ring value={value} size={size} stroke={stroke} color={color} track={track} progress={progress}>
      <span className="text-4xl font-bold tabular-nums">
        <motion.span>{percent}</motion.span>%
      </span>
    </Ring>
  )
}
