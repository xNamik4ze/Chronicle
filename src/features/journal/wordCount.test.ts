import { describe, expect, it } from 'vitest'
import { countWords } from './wordCount'

describe('countWords', () => {
  it('counts nothing for empty or blank text', () => {
    expect(countWords('')).toBe(0)
    expect(countWords('  \n \t ')).toBe(0)
  })
  it('counts space-separated words, keeping apostrophes and hyphens inside a word', () => {
    expect(countWords('Gnomes again today.')).toBe(3)
    expect(countWords("don't over-think it")).toBe(3)
  })
  it('counts Vietnamese words with diacritics', () => {
    expect(countWords('Hôm nay trời đẹp quá')).toBe(5)
  })
  it('counts each Chinese character as one', () => {
    expect(countWords('今天天气很好')).toBe(6)
    expect(countWords('学习 hanzi 很 fun')).toBe(5)
  })
  it('ignores punctuation and line breaks', () => {
    expect(countWords('One,\ntwo... three!')).toBe(3)
  })
})
