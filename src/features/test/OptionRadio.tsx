import type { MouseEvent, ReactNode } from 'react'
import { cx } from '@/design'

export function OptionRadio({
  name,
  value,
  checked,
  onChange,
  onPick,
  lang,
  children,
}: {
  name: string
  value: string
  checked: boolean
  onChange: () => void
  /** A pointer tap: also fires on an already checked option, unlike `onChange`. */
  onPick?: () => void
  lang?: string
  children: ReactNode
}) {
  const pick = (e: MouseEvent) => {
    // The label re-dispatches the click to its input; arrows/space in the group arrive with detail 0.
    if (e.target instanceof HTMLInputElement || e.detail === 0) return
    onPick?.()
  }
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: keyboard picks go through the radio input, 1–4 and Enter
    <label
      lang={lang}
      onClick={pick}
      className={cx(
        'flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border-2 px-4 py-2.5 transition-colors has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-plum',
        checked ? 'border-plum bg-plum-soft dark:border-sun' : 'border-line hover:bg-surface-2',
      )}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onChange}
        className="sr-only"
      />
      <span
        className={cx(
          'grid size-5 shrink-0 place-items-center rounded-full border-2',
          checked ? 'border-plum bg-plum dark:border-sun dark:bg-sun' : 'border-ink-3',
        )}
      >
        {checked && <span className="size-2 rounded-full bg-surface" />}
      </span>
      <span className="wrap-anywhere" dir="auto">
        {children}
      </span>
    </label>
  )
}
