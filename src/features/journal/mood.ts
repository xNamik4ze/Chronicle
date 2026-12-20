import type { JournalDraft, Mood } from './types'

/** Score scale. Changing this range once data exists changes the meaning of old scores. */
export const SCORE_MIN = 1
export const SCORE_MAX = 10

/** A selectable emote. */
export interface MoodOption {
  /** Image file name in `src/assets/emotes/` (e.g. `grin.png`) to replace the emoji with a custom emote. */
  id: string
  /** Value stored in the data. Keep this emoji string so old entries still match. */
  emoji: string
  label: string
}

/** Fixed emote set for quick picking, in UI order. */
export const MOODS: readonly MoodOption[] = [
  { id: 'happy', emoji: '😆', label: 'Happy' },
  { id: 'sad', emoji: '😭', label: 'Sad' },
  { id: 'tired', emoji: '🫠', label: 'Tired' },
  { id: 'angry', emoji: '😤', label: 'Angry' },
  { id: 'neutral', emoji: '😐', label: 'Neutral' },
  { id: 'study', emoji: '🤯', label: 'Studying' },
  { id: 'bored', emoji: '🙄', label: 'Bored' },
  { id: 'sleepy', emoji: '😴', label: 'Sleepy' },
  { id: 'cool', emoji: '😎', label: 'Cool' },
  { id: 'unsure', emoji: '🫣', label: 'Undecided' },
]

/**
 * Emojis from earlier sets (old entries keep them) mapped to the equivalent current emote.
 * Only used to highlight the matching cell when reopening an old day; data is not changed.
 */
const LEGACY_EMOJI: Readonly<Record<string, string>> = {
  '😄': '😆', '🥰': '😆', '🤩': '😆', '😌': '😐', '😢': '😭', '😮‍💨': '🫠', '😠': '😤',
  '🧐': '🫣', '🤔': '🫣', '📚': '🤯', '😒': '🙄', '🥱': '😴',
}

/** Current emote for a stored emoji (itself if already in the set or unmapped). */
export function currentEmoji(emoji: string): string {
  return MOODS.some((mood) => mood.emoji === emoji) ? emoji : (LEGACY_EMOJI[emoji] ?? emoji)
}

const DEFAULT_MOOD: Mood = { emoji: '😐', score: 5 }

/** Empty draft used for a day with no entry. */
export const DEFAULT_DRAFT: JournalDraft = { text: '', mood: DEFAULT_MOOD, songs: [], tasks: [] }

/** Round and limit a score to the valid range. */
export function clampScore(value: number): number {
  return Math.min(SCORE_MAX, Math.max(SCORE_MIN, Math.round(value)))
}

type Hsl = readonly [hue: number, saturation: number, lightness: number]

// Deep pink, amber, teal: three color anchors, interpolated by score.
const LOW: Hsl = [342, 58, 47]
const MID: Hsl = [38, 82, 50]
const HIGH: Hsl = [168, 64, 38]

function mix(a: Hsl, b: Hsl, t: number, hueEnd = b[0]): Hsl {
  return [a[0] + (hueEnd - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

/** Color for a score: low is deep pink, middle amber, high teal. */
export function scoreColor(score: number): string {
  return scoreColorAt(clampScore(score))
}

/** Like `scoreColor` but takes a fractional score, so color changes smoothly while the ring animates. */
export function scoreColorAt(value: number): string {
  const t = (Math.min(SCORE_MAX, Math.max(SCORE_MIN, value)) - SCORE_MIN) / (SCORE_MAX - SCORE_MIN)
  // 342 -> 398 passes through red then orange, avoiding the long way round via blue.
  const [h, s, l] = t <= 0.5 ? mix(LOW, MID, t * 2, MID[0] + 360) : mix(MID, HIGH, (t - 0.5) * 2)
  return `hsl(${(h % 360).toFixed(1)} ${s.toFixed(1)}% ${l.toFixed(1)}%)`
}
