/**
 * Geometry of the orbital shelf: concentric arcs around the open book at the bottom of the page, turning as one wheel.
 * Angles are in degrees. A "polar" angle runs counter-clockwise from the right horizon (0 = right, 90 = top, 180 = left);
 * a "turn" is the CSS rotation clockwise from straight up (turn = 90 - polar), so the visible half is -90..90.
 */

/** Which ring a shelf stands on. */
export type Ring = 'inner' | 'outer'

/** Where a shelf sits on its ring before the wheel is turned. */
export interface ArcSpec {
  id: string
  ring: Ring
  /** Polar angle of the left end of the arc; books run clockwise from here. */
  start: number
  /** How many degrees of arc the shelf shows at once. */
  span: number
}

/** Each ring is divided evenly over the full circle: six outer shelves of 60° and three inner shelves of 120°. */
const OUTER_SLOT = 60
const INNER_SLOT = 120
/** Degrees left empty between two neighbours on the same ring. */
const OUTER_GAP = 6
const INNER_GAP = 12

/** An arc that fills `slot` degrees centred on `center`, minus the gap to its neighbours. */
function arc(id: string, ring: Ring, center: number, slot: number, gap: number): ArcSpec {
  const span = slot - gap
  return { id, ring, start: center + span / 2, span }
}

/**
 * Nine shelves around the whole wheel (angles counted from the right, 90 = straight up). At rest the upper half shows
 * Anime, Light novel & Manga and Novel on the outer ring, Reading now and part of Want to read on the inner one;
 * turning the wheel brings the rest up from under the horizon.
 */
export const ARCS: readonly ArcSpec[] = [
  arc('done-anime', 'outer', 150, OUTER_SLOT, OUTER_GAP),
  arc('done-ln-manga', 'outer', 90, OUTER_SLOT, OUTER_GAP),
  arc('done-novel', 'outer', 30, OUTER_SLOT, OUTER_GAP),
  arc('done-movie', 'outer', -30, OUTER_SLOT, OUTER_GAP),
  arc('archive', 'outer', -90, OUTER_SLOT, OUTER_GAP),
  arc('spare', 'outer', -150, OUTER_SLOT, OUTER_GAP),
  arc('active', 'inner', 125, INNER_SLOT, INNER_GAP),
  arc('want', 'inner', 5, INNER_SLOT, INNER_GAP),
  arc('favorites', 'inner', -115, INNER_SLOT, INNER_GAP),
]

/** Natural height of the tallest spine, in pixels (before the stage scale). */
export const SPINE_MAX = 170
/** Gap between neighbouring spines, in pixels before the scale. */
export const SPINE_GAP = 3
/** Width of the "+" slot at the end of a shelf, in pixels before the scale. */
export const ADD_WIDTH = 34
/** Distance of the wheel centre above the bottom edge of the stage (room for the open book and the counters under it). */
const HUB_DROP = 140
/** Radius of the inner ring: far enough out to leave the open book room at the bottom. */
const INNER_MIN = 215
/** Radial room between the books of the inner ring and the rail of the outer one (for the engraved name and the slider). */
const RING_GAP = 64
/** Degrees over which spines fade at both ends of their arc. */
const EDGE = 3

/** Pixel layout of the stage. */
export interface OrbitLayout {
  cx: number
  cy: number
  /** Radius where spines of the inner / outer ring stand. */
  inner: number
  outer: number
  /** Spine scale (1 = natural size). */
  scale: number
}

/** Fit both rings and the spine size into a stage of the given size. */
export function layout(width: number, height: number): OrbitLayout {
  const cx = width / 2
  const cy = height - HUB_DROP
  // Room above the wheel for the search pill, and beside it for the degree labels.
  const reach = Math.min(cy - 82, width / 2 - 52)
  // The inner ring must clear the open book (about 210 wide on each side); the spines then take what is left of the height, twice.
  const scale = Math.max(0.5, Math.min(1, (reach - INNER_MIN - RING_GAP) / 2 / (SPINE_MAX * 1.05)))
  const tall = SPINE_MAX * scale * 1.05
  const inner = INNER_MIN
  const outer = Math.max(inner + tall + RING_GAP, reach - tall)
  return { cx, cy, inner, outer, scale }
}

/** Wrap an angle into (-180, 180]. */
export function norm(deg: number): number {
  const wrapped = ((((deg + 180) % 360) + 360) % 360) - 180
  return wrapped === -180 ? 180 : wrapped
}

/** 1 above the horizon, 0 once the spine has sunk below it; `turn` is the spine's own turn. */
export function horizonFade(turn: number): number {
  const away = Math.abs(norm(turn))
  return Math.max(0, Math.min(1, (94 - away) / 14))
}

/** 1 inside the arc, fading to 0 over the last degrees at both ends; `at` is the position along the arc in degrees. */
export function edgeFade(at: number, span: number): number {
  return Math.max(0, Math.min(1, Math.min(at, span - at) / EDGE + 0.2))
}

/** Where each spine (and the "+" slot) stands along a shelf, in degrees from the start of the arc. */
export interface Arranged {
  /** Centre of every spine. */
  centers: number[]
  /** Centre of the "+" slot. */
  add: number
  /** Arc length of the whole row, "+" slot included. */
  total: number
}

/** Lay spines of the given widths (pixels) side by side along an arc of the given radius. */
export function arrange(widths: readonly number[], radius: number, gap: number, addWidth: number): Arranged {
  const perPixel = 180 / Math.PI / radius
  let at = 0
  const centers = widths.map((width) => {
    const middle = at + (width / 2) * perPixel
    at += (width + gap) * perPixel
    return middle
  })
  const add = at + (addWidth / 2) * perPixel
  return { centers, add, total: at + addWidth * perPixel }
}

/** The furthest a shelf can slide, in degrees (0 when everything fits). */
export function maxScroll(total: number, span: number): number {
  return Math.max(0, total - span + EDGE)
}

/** Clamp a scroll offset to what the shelf can slide. */
export function clampScroll(scroll: number, total: number, span: number): number {
  return Math.max(0, Math.min(maxScroll(total, span), scroll))
}
