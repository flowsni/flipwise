import { motion } from 'motion/react'
import { forwardRef, type InputHTMLAttributes, type ReactNode, useId } from 'react'
import { cx } from './cx'
import { snappySpring } from './motion'

export const inputClass =
  'w-full min-h-12 rounded-xl border border-line bg-surface px-4 py-3 text-[1.0625rem] text-ink placeholder:text-ink-3 transition-[border-color,box-shadow] focus:border-plum focus:outline-none focus:ring-4 focus:ring-plum/15 dark:focus:border-sun dark:focus:ring-sun/15 aria-invalid:border-bad aria-invalid:focus:border-bad aria-invalid:focus:ring-bad/15'

export function Field({
  label,
  hint,
  children,
  id,
}: {
  label: string
  hint?: ReactNode
  children: ReactNode
  id: string
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[0.9375rem] font-medium text-ink-2">
        {label}
      </label>
      {children}
      {hint && <div className="text-[0.9375rem] text-ink-3">{hint}</div>}
    </div>
  )
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...props }, ref) {
    return <input ref={ref} dir="auto" className={cx(inputClass, className)} {...props} />
  },
)

export function Select({ className, children, ...props }: React.ComponentProps<'select'>) {
  return (
    <div className="relative">
      <select className={cx(inputClass, 'appearance-none pr-9', className)} {...props}>
        {children}
      </select>
      <svg
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-3"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
      >
        <path d="m6 9 6 6 6-6" />
      </svg>
    </div>
  )
}

export function useFieldId(prefix: string) {
  return `${prefix}-${useId()}`
}

export interface SegmentedOption<T extends string | number> {
  value: T
  label: string
  detail?: string
  disabled?: boolean
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  label,
  grid,
}: {
  value: T
  options: SegmentedOption<T>[]
  onChange: (v: T) => void
  label: string
  /** 2×2 below `sm`: four Russian labels don't fit in a row on phones up to ~450px. */
  grid?: boolean
}) {
  const name = useId()
  return (
    // layoutRoot: the highlight animates relative to the group, not to a page that shifted.
    <motion.div
      layoutRoot
      role="radiogroup"
      aria-label={label}
      className={cx(
        grid ? 'grid grid-cols-2 gap-1 sm:flex sm:gap-0' : 'flex',
        'isolate min-h-[3.25rem] rounded-xl bg-surface-2 p-1',
      )}
    >
      {options.map((o) => {
        const active = o.value === value
        return (
          <label
            key={o.value}
            className={cx(
              'relative flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center rounded-[0.6rem] px-1.5 py-2 text-center text-[0.9375rem] whitespace-nowrap font-medium transition-colors has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-plum',
              active ? 'text-ink' : 'text-ink-2',
              o.disabled ? 'cursor-not-allowed opacity-45' : 'cursor-pointer hover:text-ink',
            )}
          >
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={active}
              disabled={o.disabled}
              onChange={() => onChange(o.value)}
              className="sr-only"
            />
            {active && (
              // Behind every label (`isolate` above), or it covers the text it slides across.
              <motion.span
                layoutId={name}
                layoutDependency={value}
                transition={snappySpring}
                aria-hidden="true"
                className="raised absolute inset-0 -z-10 rounded-[0.6rem] dark:bg-surface-3"
              />
            )}
            {o.label}
            {o.detail !== undefined && (
              <span className="text-[0.8125rem] font-normal text-ink-3">{o.detail}</span>
            )}
          </label>
        )
      })}
    </motion.div>
  )
}

export function Checkbox({
  checked,
  onChange,
  children,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  children: ReactNode
}) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-1 py-2">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-6 accent-[var(--fw-primary)]"
      />
      <span className="text-[1.0625rem]">{children}</span>
    </label>
  )
}
