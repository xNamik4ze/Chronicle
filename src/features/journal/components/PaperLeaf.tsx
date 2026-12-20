import { useEffect } from 'react'

interface PaperLeafProps {
  /** Text shown on the turning leaf. */
  text: string
  /** `forward`: old leaf turns away, revealing the next day. `back`: previous day's leaf turns back over the page. */
  direction: 'forward' | 'back'
  onDone: () => void
}

/**
 * Overlay the leaf on the book page (parent) using screen coordinates.
 * It uses `position: fixed` so 3D rotation never grows the page scroll size
 * (no scrollbar popping up mid-flip and shifting the layout).
 */
function placeOverParent(element: HTMLDivElement | null) {
  const parent = element?.parentElement
  if (!element || !parent) return
  const rect = parent.getBoundingClientRect()
  element.style.left = `${rect.left}px`
  element.style.top = `${rect.top}px`
  element.style.width = `${rect.width}px`
  element.style.height = `${rect.height}px`
}

// Fallback in case animationend never fires (e.g. hidden tab), so the leaf is not stuck.
const SAFETY_MS = 1100

/**
 * Visual-only turning leaf (hidden from screen readers): a static copy of the journal page,
 * text on the front and blank ruled paper on the back, rotating around the left spine (see `.leaf` in index.css).
 */
export function PaperLeaf({ text, direction, onDone }: PaperLeafProps) {
  useEffect(() => {
    const timer = window.setTimeout(onDone, SAFETY_MS)
    return () => window.clearTimeout(timer)
  }, [onDone])

  return (
    <div
      ref={placeOverParent}
      className="leaf"
      data-direction={direction}
      aria-hidden="true"
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget) onDone()
      }}
    >
      <section className="paper leaf__face leaf__face--front">
        <div className="paper__label">Journal</div>
        <div className="paper__text paper__text--static">{text}</div>
      </section>
      <section className="paper leaf__face leaf__face--back">
        <div className="paper__label" />
        <div className="paper__text paper__text--static" />
      </section>
    </div>
  )
}
