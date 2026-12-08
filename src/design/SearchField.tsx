import type { InputHTMLAttributes } from 'react'
import { IconButton } from './Button'
import { inputClass } from './Field'
import { IconSearch, IconX } from './icons'

export function SearchField({
  onChange,
  onClear,
  clearLabel,
  onKeyDown,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'className' | 'onChange' | 'value'> & {
  value: string
  onChange: (value: string) => void
  onClear: () => void
  clearLabel: string
}) {
  return (
    <div className="relative">
      <IconSearch
        size={18}
        className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-3"
      />
      <input
        type="search"
        enterKeyHint="search"
        dir="auto"
        {...props}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          onKeyDown?.(e)
          // Hides the on-screen keyboard; Enter that confirms an IME word must not. WebKit
          // reports that one with isComposing=false, only keyCode 229 gives it away.
          const ime = e.nativeEvent.isComposing || e.keyCode === 229
          if (e.key === 'Enter' && !ime) e.currentTarget.blur()
        }}
        className={`${inputClass} min-h-11 rounded-full py-2 pr-11 pl-10 [&::-webkit-search-cancel-button]:hidden`}
      />
      {props.value && (
        <IconButton
          size="sm"
          label={clearLabel}
          onClick={onClear}
          className="absolute top-1/2 right-0 -translate-y-1/2"
        >
          <IconX size={16} />
        </IconButton>
      )}
    </div>
  )
}
