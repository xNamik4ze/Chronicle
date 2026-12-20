import { describe, expect, it } from 'vitest'
import { whenLabel } from './whenLabel'

describe('whenLabel', () => {
  const now = new Date(2026, 11, 10, 15, 0)
  it('says today, yesterday, or the date', () => {
    expect(whenLabel(new Date(2026, 11, 10, 9, 5).toISOString(), now)).toBe('Today 09:05')
    expect(whenLabel(new Date(2026, 11, 9, 23, 59).toISOString(), now)).toBe('Yesterday 23:59')
    expect(whenLabel(new Date(2026, 11, 3, 22, 10).toISOString(), now)).toBe('3 Dec 22:10')
  })
})
