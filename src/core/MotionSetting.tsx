import { useState } from 'react'
import { readMotionMode, saveMotionMode, type MotionMode } from './motion'

/** Choices for the motion toggle. */
const OPTIONS: { value: MotionMode; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' },
]

/** Toggle for decorative motion effects (Auto / On / Off). */
export function MotionSetting() {
  const [mode, setMode] = useState<MotionMode>(readMotionMode)

  return (
    <section className="motion" aria-label="Motion effects">
      <h2 className="motion__title">Motion effects</h2>
      <p className="data__note">
        Ribbon sway, twinkling stars, the turning sun and similar touches. “Auto” follows your computer’s animation setting
        (in Windows: Settings → Accessibility → Visual effects → Animation effects). Choose “On” to see them regardless.
      </p>
      <div className="motion__choices" role="radiogroup" aria-label="Motion effects">
        {OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={mode === option.value}
            className="btn"
            onClick={() => {
              setMode(option.value)
              saveMotionMode(option.value)
            }}
          >
            {option.label}
          </button>
        ))}
      </div>
    </section>
  )
}
