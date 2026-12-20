import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { spineSize } from '../look'
import { ADD_WIDTH, SPINE_GAP, SPINE_MAX, arrange, clampScroll, edgeFade, horizonFade, layout, maxScroll, norm, type ArcSpec } from '../orbit'
import type { ShelfItem } from '../types'
import { Constellation } from './Constellation'
import { Spine } from './Spine'

/** One shelf of the wheel: where it stands, what it holds and whether the Books / Films filter dims it. */
export interface OrbitShelf {
  arc: ArcSpec
  title: string
  count: string
  items: readonly ShelfItem[]
  off: boolean
  /** Shows the "+" slot at the end of the row. */
  canAdd: boolean
}

interface OrbitShelvesProps {
  shelves: readonly OrbitShelf[]
  selectedId: string | null
  litIds: ReadonlySet<string>
  dimUnlit: boolean
  stats: { current: number; saved: number; done: number }
  /** Constellation: ids to join, the anchor and the label. */
  lines: { ids: readonly string[]; anchorId: string | null; label: string }
  onSelect: (id: string) => void
  onAdd: (shelfId: string) => void
  /** The open book in the middle (NOW OPEN). */
  hub: ReactNode
  /** Floats over the stage (the search pill and the corner cards). */
  children?: ReactNode
}

/** Natural height of the "+" slot. */
const ADD_HEIGHT = 92
/** Degrees the wheel turns per press of a spin button: one slot of the outer ring. */
const SPIN_STEP = 60
/** Pixels of wheel travel per degree when turning the wheel with the mouse wheel. */
const WHEEL_PER_DEGREE = 8

const motionOn = () => document.documentElement.dataset.motion === 'on'

/** Distances below a rail, toward the centre, of the engraved name, its counter and the slider. */
const NAME_DROP = 25
const COUNT_DROP = 38
const SLIDER_DROP = 50

const rad = (deg: number) => (deg * Math.PI) / 180

/** Point at `radius` and `turn` degrees clockwise from straight up. */
function at(cx: number, cy: number, radius: number, turn: number): [number, number] {
  return [cx + radius * Math.sin(rad(turn)), cy - radius * Math.cos(rad(turn))]
}

/** SVG path of the arc between two turns. */
function arcPath(cx: number, cy: number, radius: number, from: number, to: number): string {
  const [x0, y0] = at(cx, cy, radius, from)
  const [x1, y1] = at(cx, cy, radius, to)
  return `M${x0.toFixed(1)} ${y0.toFixed(1)} A${radius} ${radius} 0 ${Math.abs(to - from) > 180 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`
}

/**
 * The orbital shelf: nine arcs of spines standing on two concentric rings around the open book, six on the outer ring and three on the inner one.
 * Turning the wheel (drag, mouse wheel on the background or the spin buttons) carries every shelf round the book; shelves sinking below the horizon
 * fade out and the hidden ones rise. Each arc also shows a fixed window of its row and slides its spines along the curve with a slider under its name.
 */
export function OrbitShelves({ shelves, selectedId, litIds, dimUnlit, stats, lines, onSelect, onAdd, hub, children }: OrbitShelvesProps) {
  const stage = useRef<HTMLElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [orbit, setOrbit] = useState(() => (motionOn() ? -38 : 0))
  // While `on`, spines glide between positions (button presses and the opening swing); `n` restarts the timer on every press.
  const [glide, setGlide] = useState({ on: false, ms: 0, n: 0 })
  const [scrolls, setScrolls] = useState<Record<string, number>>({})
  const drag = useRef<{ from: number; orbit: number; x: number; y: number; moved: boolean } | null>(null)

  useEffect(() => {
    const node = stage.current
    if (!node) return
    const measure = () => setSize({ width: node.clientWidth, height: node.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  /** Turn with a short glide (buttons), or immediately while dragging / using the wheel. */
  const pulse = useCallback((ms: number) => setGlide((current) => ({ on: true, ms, n: current.n + 1 })), [])
  const spinTo = useCallback(
    (next: number, smooth: boolean) => {
      setOrbit(next)
      if (smooth) pulse(700)
      else setGlide((current) => (current.on ? { ...current, on: false } : current))
    },
    [pulse],
  )
  useEffect(() => {
    if (!glide.on) return
    const timer = window.setTimeout(() => setGlide((current) => ({ ...current, on: false })), glide.ms)
    return () => window.clearTimeout(timer)
  }, [glide.on, glide.ms, glide.n])

  // The wheel swings into place when the page first opens.
  useEffect(() => {
    if (!motionOn()) return
    let second = 0
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        pulse(1300)
        setOrbit(0)
      })
    })
    return () => {
      cancelAnimationFrame(first)
      cancelAnimationFrame(second)
    }
  }, [pulse])

  const geometry = useMemo(() => (size.width > 0 ? layout(size.width, size.height) : null), [size])

  // Every shelf: spine sizes, where they stand along the arc, and how far the row can slide.
  const rows = useMemo(() => {
    if (!geometry) return []
    return shelves.map((shelf) => {
      const radius = shelf.arc.ring === 'inner' ? geometry.inner : geometry.outer
      const books = shelf.items.map((item) => {
        const natural = spineSize(item)
        return { item, width: natural.width * geometry.scale, height: natural.height * geometry.scale }
      })
      const placed = arrange(
        books.map((book) => book.width),
        radius,
        SPINE_GAP * geometry.scale,
        ADD_WIDTH * geometry.scale,
      )
      return { shelf, radius, books, placed, limit: maxScroll(placed.total, shelf.arc.span) }
    })
  }, [shelves, geometry])

  const scrollOf = (id: string, total: number, span: number) => clampScroll(scrolls[id] ?? 0, total, span)

  const slide = useCallback((id: string, by: number, total: number, span: number) => {
    setScrolls((current) => ({ ...current, [id]: clampScroll((current[id] ?? 0) + by, total, span) }))
  }, [])

  // The mouse wheel over a shelf slides that shelf; anywhere else it turns the wheel. Needs a non-passive listener so the page does not scroll too.
  const rowsRef = useRef(rows)
  useEffect(() => {
    rowsRef.current = rows
  }, [rows])
  const orbitRef = useRef(orbit)
  useEffect(() => {
    orbitRef.current = orbit
  }, [orbit])
  useEffect(() => {
    const node = stage.current
    if (!node) return
    const onWheel = (event: WheelEvent) => {
      if (!(event.target instanceof Element) || event.target.closest('.orbit__hub, .orbit__spin, .corner, input')) return
      event.preventDefault()
      const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX
      const shelfId = event.target.closest<HTMLElement>('[data-shelf]')?.dataset.shelf
      const row = shelfId ? rowsRef.current.find((entry) => entry.shelf.arc.id === shelfId) : undefined
      if (row && row.limit > 0) {
        slide(row.shelf.arc.id, ((delta * 0.7) / row.radius) * (180 / Math.PI), row.placed.total, row.shelf.arc.span)
        return
      }
      if (row) return
      spinTo(orbitRef.current + delta / WHEEL_PER_DEGREE, false)
    }
    node.addEventListener('wheel', onWheel, { passive: false })
    return () => node.removeEventListener('wheel', onWheel)
  }, [slide, spinTo])

  /** Angle of a pointer around the centre, clockwise from straight up. */
  function pointerTurn(event: { clientX: number; clientY: number }): number {
    const box = stage.current?.getBoundingClientRect()
    if (!box || !geometry) return 0
    return (Math.atan2(event.clientX - box.left - geometry.cx, geometry.cy - (event.clientY - box.top)) * 180) / Math.PI
  }

  function onPointerDown(event: ReactPointerEvent<HTMLElement>) {
    if (event.button !== 0 || !(event.target instanceof Element) || event.target.closest('button, input, .orbit__hub, .corner, [data-thumb], .orbit__grab')) return
    drag.current = { from: pointerTurn(event), orbit, x: event.clientX, y: event.clientY, moved: false }
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  function onPointerMove(event: ReactPointerEvent<HTMLElement>) {
    const current = drag.current
    if (!current) return
    if (!current.moved && Math.hypot(event.clientX - current.x, event.clientY - current.y) < 4) return
    current.moved = true
    spinTo(current.orbit + norm(pointerTurn(event) - current.from), false)
  }
  function onPointerUp(event: ReactPointerEvent<HTMLElement>) {
    if (drag.current && event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    // The click that follows a drag must not deselect or select anything.
    window.setTimeout(() => {
      if (drag.current) drag.current = null
    }, 0)
  }

  /** Dragging the slider thumb, or pressing on its track, slides that shelf. */
  function dragSlider(event: ReactPointerEvent<SVGElement>, row: (typeof rows)[number], turnStart: number) {
    if (!geometry) return
    event.stopPropagation()
    const grab = event.currentTarget
    grab.setPointerCapture(event.pointerId)
    const jump = (pointer: { clientX: number; clientY: number }) => {
      const along = norm(pointerTurn(pointer) - orbitRef.current - turnStart)
      const fraction = Math.max(0, Math.min(1, along / row.shelf.arc.span))
      setScrolls((current) => ({ ...current, [row.shelf.arc.id]: fraction * row.limit }))
    }
    jump(event)
    const done = () => {
      grab.removeEventListener('pointermove', jump)
      grab.removeEventListener('pointerup', done)
      grab.removeEventListener('pointercancel', done)
    }
    grab.addEventListener('pointermove', jump)
    grab.addEventListener('pointerup', done)
    grab.addEventListener('pointercancel', done)
  }

  /** Where an item is on screen, for the constellation; items that are faded out have no node. */
  const locate = useCallback((id: string) => {
    const root = stage.current
    if (!root) return null
    for (const element of root.querySelectorAll<HTMLElement>(`[data-obook="${CSS.escape(id)}"]`)) {
      if (element.dataset.vis !== '1') continue
      const box = element.getBoundingClientRect()
      return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
    }
    return null
  }, [])

  const classes = `alcove orbit${glide.on ? ' orbit--glide' : ''}`
  if (!geometry) return <section className={classes} ref={stage} aria-label="Shelves" />
  const { cx, cy, scale } = geometry
  const tall = SPINE_MAX * scale * 1.05
  const labelRadius = geometry.outer + tall + 20
  const spark = at(cx, cy, labelRadius + 38, 90)
  /** Engraved names shrink a little with the arcs on small windows, so they still fit along them. */
  const labelScale = Math.max(0.62, scale)

  return (
    <section
      className={classes}
      ref={stage}
      aria-label="Shelves"
      style={{ '--sp': scale, '--cx': `${cx}px`, '--cy': `${cy}px` } as CSSProperties}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onClickCapture={(event) => {
        if (drag.current?.moved) {
          event.stopPropagation()
          event.preventDefault()
        }
      }}
    >
      {children}

      {/* The fixed star chart behind the shelves: guide rings, spokes, degree marks and a sparkle on the horizon. */}
      <svg className="orbit__chart" width={size.width} height={size.height} aria-hidden="true">
        <defs>
          <radialGradient id="orbit-glow" cx="50%" cy="100%" r="70%">
            <stop offset="0" stopColor="#ffd98a" stopOpacity="0.2" />
            <stop offset="1" stopColor="#ffd98a" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx={cx} cy={cy + 20} r={geometry.inner + 40} fill="url(#orbit-glow)" />
        {[geometry.inner - 26, geometry.outer - SLIDER_DROP - 8, geometry.outer + tall + 6].map((radius) => (
          <path key={radius} d={`M${cx - radius} ${cy} A${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`} className="orbit__guide" />
        ))}
        {[15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165].map((degrees) => {
          const from = at(cx, cy, 120, 90 - degrees)
          const to = at(cx, cy, labelRadius - 14, 90 - degrees)
          return <line key={degrees} x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} className="orbit__spoke" />
        })}
        {[0, 30, 60, 90, 120, 150, 180].map((degrees) => {
          const [x, y] = at(cx, cy, labelRadius, 90 - degrees)
          return (
            <text key={degrees} x={x} y={y + 4} textAnchor="middle" className="orbit__degree">
              {degrees}°
            </text>
          )
        })}
        {spark[0] < size.width - 24 && (
          <path className="orbit__sparkle" transform={`translate(${spark[0]} ${cy - 6})`} d="M0 -26 Q3 -3 26 0 Q3 3 0 26 Q-3 3 -26 0 Q-3 -3 0 -26Z" />
        )}
      </svg>

      <div className="orbit__wheel">
        <svg className="orbit__bands" width={size.width} height={size.height}>
          <defs>
            <linearGradient id="orbit-rail" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#efe0b0" />
              <stop offset="0.5" stopColor="#b79b5a" />
              <stop offset="1" stopColor="#7d6733" />
            </linearGradient>
          </defs>
          <g className="orbit__turn" style={{ transform: `rotate(${orbit}deg)`, transformOrigin: `${cx}px ${cy}px` }}>
          {rows.map((entry) => {
            const { shelf, radius, placed, limit } = entry
            const turnStart = 90 - shelf.arc.start
            const turnEnd = turnStart + shelf.arc.span
            const shown = scrollOf(shelf.arc.id, placed.total, shelf.arc.span)
            const thumb = Math.max(7, shelf.arc.span * (shelf.arc.span / (limit + shelf.arc.span)))
            const thumbStart = turnStart + (limit > 0 ? (shown / limit) * (shelf.arc.span - thumb) : 0)
            const slider = radius - SLIDER_DROP
            return (
              <g key={shelf.arc.id} data-shelf={shelf.arc.id} opacity={shelf.off ? 0.3 : 1}>
                <path id={`orbit-name-${shelf.arc.id}`} d={arcPath(cx, cy, radius - NAME_DROP, turnStart, turnEnd)} className="orbit__textpath" />
                <path id={`orbit-count-${shelf.arc.id}`} d={arcPath(cx, cy, radius - COUNT_DROP, turnStart, turnEnd)} className="orbit__textpath" />
                {/* Wide invisible hit area, so the mouse wheel over the books or the gaps between them slides the shelf. */}
                <path d={arcPath(cx, cy, radius + (SPINE_MAX * scale) / 2, turnStart, turnEnd)} className="orbit__hit" strokeWidth={SPINE_MAX * scale + 20} />
                <path d={arcPath(cx, cy, radius - 1, turnStart, turnEnd)} className="orbit__shadow" />
                <path d={arcPath(cx, cy, radius - 2, turnStart, turnEnd)} className="orbit__rail" />
                <path d={arcPath(cx, cy, radius - 4.6, turnStart, turnEnd)} className="orbit__line" stroke="url(#orbit-rail)" />
                <path d={arcPath(cx, cy, radius + 0.6, turnStart, turnEnd)} className="orbit__line" stroke="url(#orbit-rail)" />
                {[turnStart, turnEnd].map((turn) => {
                  const [x0, y0] = at(cx, cy, radius - 9, turn)
                  const [x1, y1] = at(cx, cy, radius + 5, turn)
                  return <line key={turn} x1={x0} y1={y0} x2={x1} y2={y1} className="orbit__cap" />
                })}
                <text className="orbit__name" textAnchor="middle" style={{ fontSize: 11.5 * labelScale }}>
                  <textPath href={`#orbit-name-${shelf.arc.id}`} startOffset="50%">
                    {shelf.title.replace(' / watch', '').toUpperCase()}
                  </textPath>
                </text>
                <text className="orbit__count" textAnchor="middle" style={{ fontSize: 8.5 * labelScale }}>
                  <textPath href={`#orbit-count-${shelf.arc.id}`} startOffset="50%">
                    {shelf.count.toUpperCase()}
                  </textPath>
                </text>
                {limit > 0 && (
                  <g className="orbit__slider" aria-label={`Slide ${shelf.title}`}>
                    <path d={arcPath(cx, cy, slider, turnStart, turnEnd)} className="orbit__grab" strokeWidth={16} onPointerDown={(event) => dragSlider(event, entry, turnStart)} />
                    <path d={arcPath(cx, cy, slider, turnStart, turnEnd)} className="orbit__track" />
                    <path d={arcPath(cx, cy, slider, thumbStart, thumbStart + thumb)} className="orbit__thumb" data-thumb="" onPointerDown={(event) => dragSlider(event, entry, turnStart)} />
                  </g>
                )}
              </g>
            )
          })}
          </g>
        </svg>

        {rows.map(({ shelf, radius, books, placed }) => {
          const { id, span } = shelf.arc
          const turnStart = 90 - shelf.arc.start
          const shown = scrollOf(id, placed.total, span)
          const place = (turn: number, width: number, height: number) => `rotate(${turn}deg) translate(${-width / 2}px, ${-(radius + height)}px)`
          const spines = books.map(({ item, width, height }, index) => {
            const along = placed.centers[index] - shown
            const turn = turnStart + along + orbit
            const visible = horizonFade(turn) * edgeFade(along, span) * (shelf.off ? 0.3 : 1)
            return (
              <div
                key={`${id}:${item.id}`}
                className="obook"
                data-shelf={id}
                data-obook={item.id}
                data-vis={visible > 0.35 ? '1' : '0'}
                style={{ width, height, transform: place(turn, width, height), opacity: visible, visibility: visible > 0.02 ? 'visible' : 'hidden', pointerEvents: visible > 0.35 ? 'auto' : 'none', '--i': index } as CSSProperties}
              >
                <Spine item={item} selected={item.id === selectedId} onSelect={onSelect} lit={litIds.has(item.id)} dim={dimUnlit && !litIds.has(item.id)} />
              </div>
            )
          })
          const plusAlong = placed.add - shown
          const plusVisible = horizonFade(turnStart + plusAlong + orbit) * edgeFade(plusAlong, span)
          const plus =
            shelf.canAdd && !shelf.off ? (
              <div
                key={`${id}-add`}
                className="obook obook--add"
                data-shelf={id}
                style={{
                  width: ADD_WIDTH * scale,
                  height: ADD_HEIGHT * scale,
                  transform: place(turnStart + plusAlong + orbit, ADD_WIDTH * scale, ADD_HEIGHT * scale),
                  opacity: plusVisible,
                  visibility: plusVisible > 0.02 ? 'visible' : 'hidden',
                  pointerEvents: plusVisible > 0.35 ? 'auto' : 'none',
                }}
              >
                <button type="button" className="orbit__plus" aria-label={`Add to ${shelf.title}`} onClick={() => onAdd(id)}>
                  +
                </button>
              </div>
            ) : null
          return [...spines, plus]
        })}
      </div>

      <div className="orbit__horizon" aria-hidden="true" />
      {([-1, 1] as const).map((side) => (
        <button
          key={side}
          type="button"
          className="orbit__spin"
          style={{ left: cx + side * 238, top: cy - 17 }}
          aria-label={side < 0 ? 'Turn the wheel left' : 'Turn the wheel right'}
          onClick={() => spinTo(orbit + side * SPIN_STEP, true)}
        >
          {side < 0 ? '‹' : '›'}
        </button>
      ))}
      <p className="orbit__stats" style={{ left: cx, top: cy + 108 }}>
        <span>{stats.current} current</span>
        <i aria-hidden="true">·</i>
        <span>{stats.saved} saved</span>
        <i aria-hidden="true">·</i>
        <span>{stats.done} done</span>
      </p>

      <div className="orbit__hub" style={{ left: cx, top: cy }}>
        {hub}
      </div>

      <Constellation area={stage} locate={locate} ids={lines.ids} anchorId={lines.anchorId} label={lines.label} />
    </section>
  )
}
