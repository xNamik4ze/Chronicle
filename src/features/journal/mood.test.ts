import { describe, expect, it } from 'vitest'
import { MOODS, SCORE_MAX, SCORE_MIN, clampScore, currentEmoji, scoreColor } from './mood'

describe('clampScore', () => {
  it('keeps the score in range and rounds', () => {
    expect(clampScore(0)).toBe(SCORE_MIN)
    expect(clampScore(99)).toBe(SCORE_MAX)
    expect(clampScore(6.4)).toBe(6)
    expect(clampScore(6.6)).toBe(7)
  })
})

describe('scoreColor', () => {
  it('the lowest score is deep pink, the highest is teal', () => {
    expect(scoreColor(SCORE_MIN)).toBe('hsl(342.0 58.0% 47.0%)')
    expect(scoreColor(SCORE_MAX)).toBe('hsl(168.0 64.0% 38.0%)')
  })

  it('an out-of-range score uses the nearest end colour', () => {
    expect(scoreColor(-5)).toBe(scoreColor(SCORE_MIN))
    expect(scoreColor(50)).toBe(scoreColor(SCORE_MAX))
  })

  it('each score has its own colour', () => {
    const colors = new Set(Array.from({ length: SCORE_MAX }, (_, i) => scoreColor(i + 1)))
    expect(colors.size).toBe(SCORE_MAX)
  })
})

describe('currentEmoji', () => {
  it('emotes in the current set are unchanged', () => {
    for (const mood of MOODS) expect(currentEmoji(mood.emoji)).toBe(mood.emoji)
  })

  it('old-set emoji map to the equivalent emote; those with no counterpart are unchanged', () => {
    expect(currentEmoji('😄')).toBe('😆')
    expect(currentEmoji('😢')).toBe('😭')
    expect(currentEmoji('🥱')).toBe('😴')
    expect(currentEmoji('😰')).toBe('😰')
  })

  it('each emote has its own emoji', () => {
    expect(new Set(MOODS.map((mood) => mood.emoji)).size).toBe(MOODS.length)
  })
})
