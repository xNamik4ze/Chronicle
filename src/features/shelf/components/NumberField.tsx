import { useState, type KeyboardEvent } from 'react'
import { MAX_PROGRESS } from '../schema'

interface NumberFieldProps {
  value: number
  label: string
  onSave: (next: number) => void
}

/** Small number field: type then Enter or blur saves, Esc cancels. */
export function NumberField({ value, label, onSave }: NumberFieldProps) {
  const [draft, setDraft] = useState<string | null>(null)

  function commit() {
    if (draft === null) return
    const parsed = Math.min(MAX_PROGRESS, Math.max(0, Math.floor(Number(draft) || 0)))
    setDraft(null)
    if (parsed !== value) onSave(parsed)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') event.currentTarget.blur()
    if (event.key === 'Escape') {
      setDraft(null)
      event.currentTarget.blur()
    }
  }

  return (
    <input
      className="shelf-num"
      type="text"
      inputMode="numeric"
      value={draft ?? String(value)}
      aria-label={label}
      onChange={(event) => setDraft(event.target.value.replace(/\D/g, '').slice(0, 5))}
      onBlur={commit}
      onKeyDown={handleKeyDown}
    />
  )
}
