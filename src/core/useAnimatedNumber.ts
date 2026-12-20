import { useEffect, useRef, useState } from 'react'

/** Cubic ease-in-out curve for t in [0, 1]. */
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

/**
 * Returns a number that eases toward `target` instead of jumping (9 to 5 passes through 8.7, 8.1, ... 5).
 * Changing the target mid-way continues from the shown value. The first render is not animated.
 * Deliberately ignores the OS "reduce motion" setting: the user asked for this effect.
 */
export function useAnimatedNumber(target: number): number {
  const [value, setValue] = useState(target)
  const current = useRef(target)

  useEffect(() => {
    const from = current.current
    if (from === target) return

    // Longer distance takes longer, capped so the user never waits.
    const duration = Math.min(800, 280 + Math.abs(target - from) * 70)
    const start = performance.now()
    let frame = 0

    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      const next = t >= 1 ? target : from + (target - from) * easeInOutCubic(t)
      current.current = next
      setValue(next)
      if (t < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [target])

  return value
}
