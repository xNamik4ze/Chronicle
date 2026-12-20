import { useAnimatedNumber } from '../../../core/useAnimatedNumber'
import { MOODS, SCORE_MAX, currentEmoji } from '../mood'
import type { Mood } from '../types'
import { Emote } from './Emote'
import { MoodRing } from './MoodRing'

interface MoodPanelProps {
  value: Mood
  onChange: (mood: Mood) => void
}

/** Score ring with the emote in the middle, plus the emote picker beside it. */
export function MoodPanel({ value, onChange }: MoodPanelProps) {
  // Ring, color and number animate from one value so they change smoothly together.
  const shown = useAnimatedNumber(value.score)

  return (
    <section className="mood" aria-labelledby="mood-title">
      <div className="mood__ring">
        <MoodRing
          emoji={value.emoji}
          score={value.score}
          shownScore={shown}
          size={112}
          flames
          onScoreChange={(score) => onChange({ ...value, score })}
        />
        <p className="mood__score">
          <span aria-hidden="true">
            <strong>{Math.round(shown)}</strong>/{SCORE_MAX}
          </span>
          {/* Screen readers hear only the final score, not each intermediate number. */}
          <span className="sr-only" aria-live="polite">
            {value.score} out of {SCORE_MAX}
          </span>
        </p>
      </div>

      <div className="mood__picker">
        <h2 id="mood-title" className="mood__title">
          Mood
        </h2>
        <div className="mood__emotes" role="radiogroup" aria-label="Mood emote">
          {MOODS.map((mood) => (
            <button
              key={mood.id}
              type="button"
              role="radio"
              aria-checked={mood.emoji === currentEmoji(value.emoji)}
              aria-label={mood.label}
              title={mood.label}
              className="emote-btn"
              onClick={() => onChange({ ...value, emoji: mood.emoji })}
            >
              <Emote emoji={mood.emoji} />
            </button>
          ))}
        </div>
        <p className="mood__hint">Click the ring to set your score.</p>
      </div>
    </section>
  )
}
