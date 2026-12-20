import { starShape } from '../look'

/** One folded paper star (shaded by the shared `#stars-puff` filter defined once in the page). */
export function PaperStar({ paper }: { paper: number }) {
  const shape = starShape(paper)
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <g filter="url(#stars-puff)">
        {shape.facets.map((facet, index) => (
          <polygon key={index} points={facet.points} fill={facet.fill} stroke={facet.fill} strokeWidth="6" strokeLinejoin="round" />
        ))}
        {shape.creases.map((point, index) => (
          <line key={index} x1="50" y1="52" x2={point.x} y2={point.y} stroke="rgba(0,0,0,.22)" strokeWidth="1" />
        ))}
      </g>
    </svg>
  )
}
