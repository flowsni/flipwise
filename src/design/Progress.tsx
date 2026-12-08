import { type MotionValue, motion, useTransform } from 'motion/react'
import { ringSpring, softSpring } from './motion'

export function ProgressBar({ value, label }: { value: number; label: string }) {
  const pct = Math.max(0, Math.min(1, value))
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct * 100)}
      className="h-1.5 w-full overflow-hidden rounded-full bg-surface-3"
    >
      <motion.div
        className="h-full origin-left rounded-full bg-gradient-to-r from-coral to-sun"
        initial={false}
        animate={{ scaleX: pct }}
        transition={softSpring}
      />
    </div>
  )
}

/** Circular progress ring. With `progress` (0–1) the caller drives the fill instead of `value`. */
export function Ring({
  value,
  size = 48,
  stroke = 5,
  color = 'var(--fw-coral)',
  track = 'var(--fw-surface-3)',
  progress,
  children,
}: {
  value: number
  size?: number
  stroke?: number
  color?: string
  track?: string
  progress?: MotionValue<number>
  children?: React.ReactNode
}) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const pct = Math.max(0, Math.min(1, value))
  const arc = {
    cx: size / 2,
    cy: size / 2,
    r,
    stroke: color,
    strokeWidth: stroke,
    strokeLinecap: 'round' as const,
    fill: 'none',
  }
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        {progress ? (
          <DrivenArc {...arc} progress={progress} />
        ) : (
          <motion.circle
            {...arc}
            strokeDasharray={c}
            initial={false}
            animate={{ strokeDashoffset: c * (1 - pct) }}
            transition={ringSpring}
          />
        )}
      </svg>
      {children && <div className="absolute inset-0 grid place-items-center">{children}</div>}
    </div>
  )
}

function DrivenArc({
  progress,
  ...arc
}: React.ComponentProps<typeof motion.circle> & { progress: MotionValue<number> }) {
  // A round cap draws a dot even at zero length.
  const opacity = useTransform(progress, (v) => (v > 0 ? 1 : 0))
  return <motion.circle {...arc} style={{ pathLength: progress, opacity }} />
}
