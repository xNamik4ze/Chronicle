import { describe, expect, it } from 'vitest'
import { ARCS, arrange, clampScroll, edgeFade, horizonFade, layout, maxScroll, norm } from './orbit'

describe('orbit geometry', () => {
  it('wraps angles into (-180, 180]', () => {
    expect(norm(190)).toBe(-170)
    expect(norm(-190)).toBe(170)
    expect(norm(540)).toBe(180)
    expect(norm(0)).toBe(0)
  })

  it('fades spines at both ends of the arc but not in the middle', () => {
    expect(edgeFade(25, 50)).toBe(1)
    expect(edgeFade(0, 50)).toBeLessThan(0.5)
    expect(edgeFade(-5, 50)).toBe(0)
    expect(edgeFade(60, 50)).toBe(0)
  })

  it('lays spines out along the arc in order, with the "+" slot last', () => {
    const row = arrange([40, 40, 40], 400, 4, 34)
    expect(row.centers[0]).toBeLessThan(row.centers[1])
    expect(row.centers[1]).toBeLessThan(row.centers[2])
    expect(row.add).toBeGreaterThan(row.centers[2])
    expect(row.total).toBeGreaterThan(row.add)
    // A smaller radius packs the same spines into more degrees.
    expect(arrange([40, 40, 40], 200, 4, 34).total).toBeGreaterThan(row.total)
  })

  it('only lets a shelf slide when it is longer than its arc', () => {
    expect(maxScroll(30, 50)).toBe(0)
    expect(maxScroll(80, 50)).toBeGreaterThan(30)
    expect(clampScroll(-4, 80, 50)).toBe(0)
    expect(clampScroll(999, 80, 50)).toBe(maxScroll(80, 50))
  })

  it('keeps both rings and the books on a typical screen', () => {
    const { cx, cy, inner, outer, scale } = layout(1400, 860)
    expect(cx).toBe(700)
    expect(inner).toBeGreaterThanOrEqual(180)
    expect(outer).toBeGreaterThan(inner)
    expect(scale).toBeLessThanOrEqual(1)
    // The tallest outer spine still ends inside the stage.
    expect(cy - (outer + 170 * scale)).toBeGreaterThan(0)
    expect(700 - (outer + 170 * scale)).toBeGreaterThan(0)
  })

  it('fades spines as they sink below the horizon', () => {
    expect(horizonFade(0)).toBe(1)
    expect(horizonFade(80)).toBe(1)
    expect(horizonFade(120)).toBe(0)
    expect(horizonFade(-120)).toBe(0)
    expect(horizonFade(87)).toBeGreaterThan(0)
    expect(horizonFade(87)).toBeLessThan(1)
  })

  it('has nine unique shelves, six on the outer ring and three on the inner one, each ring divided evenly over 360°', () => {
    expect(new Set(ARCS.map((arc) => arc.id)).size).toBe(9)
    for (const [ring, count] of [['outer', 6], ['inner', 3]] as const) {
      const here = ARCS.filter((arc) => arc.ring === ring).sort((a, b) => b.start - a.start)
      expect(here).toHaveLength(count)
      // Same span, and the same step between neighbours, all the way round: the ring is divided evenly.
      expect(new Set(here.map((arc) => arc.span)).size).toBe(1)
      const steps = here.map((arc, index) => (index === 0 ? here[count - 1].start + 360 - arc.start : here[index - 1].start - arc.start))
      expect(steps.every((step) => Math.abs(step - 360 / count) < 0.001)).toBe(true)
      // Every shelf leaves a gap before the next one.
      expect(here[0].span).toBeLessThan(360 / count)
    }
  })
})
