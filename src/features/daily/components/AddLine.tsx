import { useState, type KeyboardEvent } from 'react'

interface AddLineProps {
  placeholder: string
  label: string
  maxLength: number
  disabled?: boolean
  onAdd: (text: string) => Promise<void>
}

/** Input row always shown at the bottom of a card: type then Enter or click + to add. */
export function AddLine({ placeholder, label, maxLength, disabled = false, onAdd }: AddLineProps) {
  const [text, setText] = useState('')
  const [pending, setPending] = useState(false)

  async function submit() {
    const value = text.trim()
    if (!value || pending || disabled) return
    setPending(true)
    try {
      await onAdd(value)
      setText('')
    } finally {
      setPending(false)
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter') {
      event.preventDefault()
      void submit()
    }
  }

  return (
    <div className="plan plan--new daily__line">
      <span className="plan__dot plan__dot--new" aria-hidden="true" />
      <input
        className="plan__input"
        type="text"
        value={text}
        maxLength={maxLength}
        placeholder={placeholder}
        aria-label={label}
        disabled={disabled}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={handleKeyDown}
      />
      <button type="button" className="songs__add" onClick={() => void submit()} disabled={pending || disabled} aria-label={`Add ${label}`} title="Add (Enter)">
        +
      </button>
    </div>
  )
}
