import { useRef, type CSSProperties, type KeyboardEvent } from 'react'
import { SCORE_MAX, SCORE_MIN, clampScore, scoreColorAt } from '../mood'
import { Emote } from './Emote'
import sunUrl from '../../../assets/ornaments/sun.png'

const SEGMENT_COUNT = SCORE_MAX - SCORE_MIN + 1
const CENTER = 50
const RADIUS = 38
const BAND = 14
const SPAN_DEG = 360 / SEGMENT_COUNT

/** Sun image with a crescent rim (sun.png): crescent center and radius in the source image, to fit around the score ring. */
const SUN = { cx: 353.1, cy: 292.5, width: 660, height: 597, radius: 163.4 }
/** The crescent sits 52 units from the center, just outside the score ring (radius 45). */
const sunScale = 52 / SUN.radius

function point(deg: number): string {
  const rad = (deg * Math.PI) / 180
  return `${(CENTER + RADIUS * Math.cos(rad)).toFixed(2)} ${(CENTER + RADIUS * Math.sin(rad)).toFixed(2)}`
}

// Invisible hit areas per score, starting at 12 o'clock going clockwise.
// The visible ring is one continuous path; these arcs only serve mouse and keyboard selection.
const HIT_AREAS = Array.from({ length: SEGMENT_COUNT }, (_, i) => {
  const start = -90 + i * SPAN_DEG
  const end = -90 + (i + 1) * SPAN_DEG - 0.01
  return { score: SCORE_MIN + i, d: `M${point(start)}A${RADIUS} ${RADIUS} 0 0 1 ${point(end)}` }
})

interface MoodRingProps {
  emoji: string
  score: number
  /** Score being drawn (fractional). Pass an animated value for smooth ring and color; defaults to `score`. */
  shownScore?: number
  /** Ring size in px. */
  size?: number
  /** If provided, the ring lets you pick a score by mouse or arrow keys. */
  onScoreChange?: (score: number) => void
  /** Draw sun flames around the ring (more and brighter at higher scores). Only for the large Mood ring. */
  flames?: boolean
}

/**
 * Emote in the middle, outlined score ring around it. The filled arc length and color (pink, amber,
 * teal) follow the score, so length conveys the score too, not just color.
 */
export function MoodRing({ emoji, score, shownScore = score, size = 48, onScoreChange, flames = false }: MoodRingProps) {
  const hitRefs = useRef<(SVGPathElement | null)[]>([])
  const interactive = onScoreChange !== undefined

  function handleKeyDown(event: KeyboardEvent<SVGSVGElement>) {
    if (!onScoreChange) return
    let next: number
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next = clampScore(score + 1)
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next = clampScore(score - 1)
    else if (event.key === 'Home') next = SCORE_MIN
    else if (event.key === 'End') next = SCORE_MAX
    else return

    event.preventDefault()
    onScoreChange(next)
    requestAnimationFrame(() => hitRefs.current[next - SCORE_MIN]?.focus())
  }

  const filled = (shownScore / SCORE_MAX) * 100
  // The higher the score, the clearer the sun.
  const heat = Math.min(1, Math.max(0, (shownScore - SCORE_MIN) / (SCORE_MAX - SCORE_MIN)))
  const flameOpacity = 0.12 + 0.88 * Math.pow(heat, 1.1)

  return (
    <div
      className={interactive ? 'ring ring--interactive' : 'ring'}
      style={{ '--ring-size': `${size}px` } as CSSProperties}
    >
      <svg
        viewBox="0 0 100 100"
        role={interactive ? 'radiogroup' : 'img'}
        aria-label={interactive ? 'Mood score' : `Mood ${score} out of ${SCORE_MAX}`}
        onKeyDown={interactive ? handleKeyDown : undefined}
      >
        {flames && (
          <image
            className="ring__flames"
            href={sunUrl}
            aria-hidden="true"
            x={CENTER - SUN.cx * sunScale}
            y={CENTER - SUN.cy * sunScale}
            width={SUN.width * sunScale}
            height={SUN.height * sunScale}
            style={{ opacity: flameOpacity }}
          />
        )}
        <circle className="ring__track" cx={CENTER} cy={CENTER} r={RADIUS} strokeWidth={BAND} />
        <circle
          className="ring__fill"
          cx={CENTER}
          cy={CENTER}
          r={RADIUS}
          strokeWidth={BAND}
          stroke={scoreColorAt(shownScore)}
          pathLength={100}
          strokeDasharray={`${filled} 100`}
          transform={`rotate(-90 ${CENTER} ${CENTER})`}
        />
        <circle className="ring__edge" cx={CENTER} cy={CENTER} r={RADIUS + BAND / 2} />
        <circle className="ring__edge" cx={CENTER} cy={CENTER} r={RADIUS - BAND / 2} />
        {interactive &&
          HIT_AREAS.map((area, i) => (
            <path
              key={area.score}
              d={area.d}
              className="ring__hit"
              strokeWidth={BAND}
              ref={(el) => {
                hitRefs.current[i] = el
              }}
              role="radio"
              aria-checked={area.score === score}
              aria-label={`${area.score} out of ${SCORE_MAX}`}
              tabIndex={area.score === score ? 0 : -1}
              onClick={() => onScoreChange(area.score)}
            />
          ))}
      </svg>
      <span className="ring__center">
        {/* Keyed by emoji: a new emote remounts to play the fade-in instead of swapping instantly */}
        <span className="ring__emote" key={emoji}>
          <Emote emoji={emoji} />
        </span>
      </span>
    </div>
  )
}
