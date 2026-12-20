/**
 * Decorative motion mode (ribbons, stars, sun rays...):
 * - 'auto': follows the OS animation setting.
 * - 'on' / 'off': forced, regardless of the OS.
 * The result is written to the `data-motion` attribute of <html> for CSS.
 */
export type MotionMode = 'auto' | 'on' | 'off'

const KEY = 'chronicle.motion'

/** Reads the saved mode from localStorage (default 'auto'). */
export function readMotionMode(): MotionMode {
  try {
    const value = localStorage.getItem(KEY)
    return value === 'on' || value === 'off' ? value : 'auto'
  } catch {
    return 'auto'
  }
}

/** Resolves the mode and sets `data-motion` on <html>. */
export function applyMotionMode(mode: MotionMode): void {
  let enabled = mode === 'on'
  if (mode === 'auto') enabled = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  document.documentElement.dataset.motion = enabled ? 'on' : 'off'
}

/** Saves the mode ('auto' clears it) and applies it. */
export function saveMotionMode(mode: MotionMode): void {
  try {
    if (mode === 'auto') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, mode)
  } catch {
    /* If saving fails, the choice lasts only for this session. */
  }
  applyMotionMode(mode)
}

/** Call once at startup; also reacts to OS setting changes while the app is open. */
export function initMotion(): void {
  applyMotionMode(readMotionMode())
  window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => applyMotionMode(readMotionMode()))
}
