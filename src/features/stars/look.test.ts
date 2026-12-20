import { describe, expect, it } from 'vitest'
import { layoutJar, starShape, tornEdge } from './look'
import type { Star } from './types'

const make = (count: number): Star[] =>
  Array.from({ length: count }, (_, i) => ({ id: `star-${i}`, text: 'x', createdOn: '2026-12-01', paper: i % 5, tilt: 0, size: 50, opened: 0 }))

describe('layoutJar', () => {
  it('is deterministic and keeps existing stars in place when a new one is added', () => {
    const before = layoutJar(make(20))
    const after = layoutJar(make(21))
    expect(layoutJar(make(20))).toEqual(before)
    expect(after.get('star-7')).toEqual(before.get('star-7'))
  })

  it('stacks upward: later stars sit higher', () => {
    const slots = layoutJar(make(30))
    expect(slots.get('star-29')!.y).toBeLessThan(slots.get('star-0')!.y)
  })

  it('shrinks stars when the jar is crowded and never leaves the jar bottom', () => {
    const crowded = layoutJar(make(200))
    expect(crowded.get('star-0')!.size).toBeLessThan(layoutJar(make(10)).get('star-0')!.size)
    for (const slot of crowded.values()) expect(slot.y + slot.size).toBeLessThanOrEqual(440)
  })
})

describe('starShape', () => {
  it('has ten facets and ten creases for every paper kind', () => {
    for (let paper = 0; paper < 5; paper++) {
      const shape = starShape(paper)
      expect(shape.facets).toHaveLength(10)
      expect(shape.creases).toHaveLength(10)
    }
  })
})

describe('tornEdge', () => {
  it('gives the same edge for the same seed and a different one for another seed', () => {
    expect(tornEdge(3)).toBe(tornEdge(3))
    expect(tornEdge(3)).not.toBe(tornEdge(4))
    expect(tornEdge(3).startsWith('polygon(')).toBe(true)
  })
})
