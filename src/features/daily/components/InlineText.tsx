import { useRef, useState, type KeyboardEvent } from 'react'

interface InlineTextProps {
  value: string
  maxLength: number
  label: string
  onSave: (next: string) => void
}

/** Click-to-edit text. Enter or blur saves, Esc cancels. */
export function InlineText({ value, maxLength, label, onSave }: InlineTextProps) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  const cancelled = useRef(false)

  function finish() {
    setEditing(false)
    const next = draft.trim()
    if (!cancelled.current && next && next !== value) onSave(next)
    cancelled.current = false
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter') event.currentTarget.blur()
    if (event.key === 'Escape') {
      cancelled.current = true
      event.currentTarget.blur()
    }
  }

  if (editing) {
    return (
      <input
        className="inline__input"
        type="text"
        value={draft}
        maxLength={maxLength}
        aria-label={`Edit ${label}`}
        autoFocus
        onChange={(event) => setDraft(event.target.value)}
        onBlur={finish}
        onKeyDown={handleKeyDown}
        onFocus={(event) => event.target.select()}
      />
    )
  }

  return (
    <button
      type="button"
      className="inline__text"
      title="Click to edit"
      onClick={() => {
        setDraft(value)
        setEditing(true)
      }}
    >
      {value}
    </button>
  )
}
