import { useState, type KeyboardEvent } from 'react'
import { parseDuration, splitDuration } from '../stats'

interface TimeFieldsProps {
  /** Saved time in seconds; 0 means not done. */
  seconds: number
  /** Routine name, used for screen-reader labels. */
  label: string
  /** Called when the user enters a new valid value. */
  onCommit: (seconds: number) => void
  /** Called when the input cannot be parsed; the fields revert to the saved value. */
  onInvalid: () => void
}

/** Zero-pad to two digits. */
function pad(value: number): string {
  return String(value).padStart(2, '0')
}

/** Initial hour, minute, second strings from saved seconds. */
function initial(seconds: number): [string, string, string] {
  if (seconds <= 0) return ['', '', '']
  const { hours, minutes, seconds: secs } = splitDuration(seconds)
  return [pad(hours), pad(minutes), pad(secs)]
}

/**
 * Hour, minute and second fields. Saves on Enter or when focus leaves the whole group.
 * Callers should set `key` to the saved value so the fields rebuild when data changes.
 */
export function TimeFields({ seconds, label, onCommit, onInvalid }: TimeFieldsProps) {
  const [start] = useState(() => initial(seconds))
  const [hours, setHours] = useState(start[0])
  const [minutes, setMinutes] = useState(start[1])
  const [secs, setSecs] = useState(start[2])

  function reset() {
    const [h, m, s] = initial(seconds)
    setHours(h)
    setMinutes(m)
    setSecs(s)
  }

  function commit() {
    const total = parseDuration(hours, minutes, secs)
    if (total === null) {
      reset()
      onInvalid()
    } else if (total === seconds) {
      reset()
    } else {
      onCommit(total)
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter') {
      event.preventDefault()
      commit()
    } else if (event.key === 'Escape') {
      reset()
    }
  }

  const field = (value: string, set: (next: string) => void, unit: string, max: number) => (
    <input
      className="time__input"
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={value}
      maxLength={max}
      placeholder={unit}
      aria-label={`${label}: ${unit === 'hh' ? 'hours' : unit === 'mm' ? 'minutes' : 'seconds'}`}
      onChange={(event) => set(event.target.value.replace(/\D/g, ''))}
      onKeyDown={handleKeyDown}
      onFocus={(event) => event.target.select()}
    />
  )

  return (
    <span
      className="time"
      onBlur={(event) => {
        // Moving between the three fields does not save; save only when focus leaves the group.
        if (!event.currentTarget.contains(event.relatedTarget)) commit()
      }}
    >
      {field(hours, setHours, 'hh', 2)}
      <span className="time__sep" aria-hidden="true">:</span>
      {field(minutes, setMinutes, 'mm', 3)}
      <span className="time__sep" aria-hidden="true">:</span>
      {field(secs, setSecs, 'ss', 3)}
    </span>
  )
}
