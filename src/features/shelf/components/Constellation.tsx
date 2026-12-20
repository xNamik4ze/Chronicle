import { useEffect, useRef, type RefObject } from 'react'

interface Point {
  id: string
  x: number
  y: number
}

interface ConstellationProps {
  /** The stage the overlay covers (coordinates are measured against it). */
  area: RefObject<HTMLElement | null>
  /** Where an item is on screen (client pixels), or null when it is out of sight. */
  locate: (id: string) => { x: number; y: number } | null
  /** Items to connect; they are joined left to right. */
  ids: readonly string[]
  /** The id that anchors the "N connected" label, if any. */
  anchorId: string | null
  /** Text of the label next to the anchor. */
  label: string
}

/** Four-point star used as the node marker. */
const STAR = 'M0 -8 L2 -2 L8 0 L2 2 L0 8 L-2 2 L-8 0 L-2 -2 Z'

/**
 * Dashed golden Bezier curves with star nodes joining the glowing spines across the rings.
 * The wheel turns and the shelves slide, so the lines are measured and redrawn every frame (only touching the DOM when they changed).
 */
export function Constellation({ area, locate, ids, anchorId, label }: ConstellationProps) {
  const svg = useRef<SVGSVGElement>(null)
  useEffect(() => {
    const node = svg.current
    const root = area.current
    if (!node || !root || ids.length < 2) {
      if (node) node.innerHTML = ''
      return
    }
    let frame = 0
    let previous = ''
    const draw = () => {
      frame = requestAnimationFrame(draw)
      if (root.offsetParent === null) return
      const box = root.getBoundingClientRect()
      const points: Point[] = []
      for (const id of ids) {
        const at = locate(id)
        if (at) points.push({ id, x: at.x - box.left, y: at.y - box.top })
      }
      points.sort((a, b) => a.x - b.x)
      let out = ''
      if (points.length >= 2) {
        const curves = points.slice(1).map((to, index) => {
          const from = points[index]
          const dx = to.x - from.x
          const bend = (index % 2 ? -1 : 1) * (36 + Math.min(70, Math.abs(dx) * 0.14))
          return `<path class="constellation__line" d="M${from.x.toFixed(1)} ${from.y.toFixed(1)} C${(from.x + dx * 0.3).toFixed(1)} ${(from.y + bend).toFixed(1)} ${(from.x + dx * 0.7).toFixed(1)} ${(to.y + bend).toFixed(1)} ${to.x.toFixed(1)} ${to.y.toFixed(1)}"/>`
        })
        const nodes = points.map((point) => `<path class="constellation__node" d="${STAR}" transform="translate(${point.x.toFixed(1)} ${point.y.toFixed(1)}) scale(${point.id === anchorId ? 1.25 : 0.9})"/>`)
        const anchor = points.find((point) => point.id === anchorId) ?? points[0]
        out = `<g filter="url(#constellation-glow)">${curves.join('')}${nodes.join('')}</g><text x="${(anchor.x + 14).toFixed(1)}" y="${(anchor.y - 12).toFixed(1)}" class="constellation__label">${label}</text>`
      }
      if (out === previous) return
      previous = out
      node.innerHTML = `<defs><filter id="constellation-glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.4" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>${out}`
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [area, locate, ids, anchorId, label])
  return <svg ref={svg} className="constellation" aria-hidden="true" />
}
