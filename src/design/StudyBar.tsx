import type { ReactNode, Ref } from 'react'
import { t } from '@/i18n/ru'
import { IconButton } from './Button'
import { IconX } from './icons'
import { ProgressBar } from './Progress'
import { useToastPlacement } from './Toast'

export function StudyBar({
  onClose,
  progress,
  label,
  menu,
  headerRef,
}: {
  onClose: () => void
  progress?: number
  label?: string
  menu?: ReactNode
  headerRef?: Ref<HTMLElement>
}) {
  // The bottom of a study screen holds the answer buttons.
  useToastPlacement('top')
  return (
    <header ref={headerRef} className="sticky top-0 z-30 bg-bg/85 px-safe pt-safe backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-3xl items-center gap-3 px-3 sm:px-5">
        <IconButton label={t.study.close} onClick={onClose}>
          <IconX />
        </IconButton>
        <div className="flex flex-1 flex-col gap-1">
          {progress !== undefined && <ProgressBar value={progress} label={label ?? ''} />}
        </div>
        {label && (
          <span className="min-w-12 text-right text-[0.9375rem] font-medium text-ink-2">
            {label}
          </span>
        )}
        <div className="flex min-w-11 justify-end">{menu}</div>
      </div>
    </header>
  )
}

export function shortcutsBlocked(e: KeyboardEvent): boolean {
  const el = e.target as HTMLElement | null
  if (e.defaultPrevented) return true
  if (el?.closest('input, textarea, select, [contenteditable="true"], [role="menu"]')) return true
  // Space/Enter on a focused button or link must activate it, not trigger a shortcut.
  if ((e.key === ' ' || e.key === 'Enter') && el?.closest('button, a, [role="button"]')) return true
  return !!document.querySelector('[role="dialog"]')
}
