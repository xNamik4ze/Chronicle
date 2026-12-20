import type { Star } from './types'

/** Paper kinds: [shadow colour, light colour] for parchment, bronze, indigo, smoky purple and rice paper. */
const PAPERS: readonly (readonly [string, string])[] = [
  ['#9d7f45', '#f8ecc9'],
  ['#7a4d10', '#f3c764'],
  ['#111a4a', '#6377c9'],
  ['#33244f', '#a28cc4'],
  ['#a89f8a', '#fffaf0'],
]

/** One triangular facet of a folded star. */
export interface Facet {
  points: string
  fill: string
}

/** Drawing data of a star: facets plus crease endpoints. */
export interface StarShape {
  facets: Facet[]
  creases: { x: number; y: number }[]
}

const CX = 50
const CY = 52
const OUTER = 46
const INNER = 29

/** Blends two #rrggbb colours; t = 0 gives `a`, t = 1 gives `b`. */
function mix(a: string, b: string, t: number): string {
  const parts = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  const from = parts(a)
  const to = parts(b)
  return '#' + from.map((v, i) => Math.round(v + (to[i] - v) * t).toString(16).padStart(2, '0')).join('')
}

const cache = new Map<number, StarShape>()

/** Geometry of a paper star: ten facets lit from the top-left, so it looks folded and puffy. */
export function starShape(paper: number): StarShape {
  const cached = cache.get(paper)
  if (cached) return cached
  const [dark, light] = PAPERS[paper] ?? PAPERS[0]
  const pts: { x: number; y: number }[] = []
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5
    const radius = i % 2 ? INNER : OUTER
    pts.push({ x: CX + radius * Math.cos(angle), y: CY + radius * Math.sin(angle) })
  }
  const facets = pts.map((a, i) => {
    const b = pts[(i + 1) % 10]
    const mid = Math.atan2((a.y + b.y) / 2 - CY, (a.x + b.x) / 2 - CX)
    const t = 0.5 + 0.5 * Math.cos(mid - Math.atan2(-1, -1))
    const fill = mix(dark, light, 0.08 + 0.92 * t * t * (3 - 2 * t))
    return { points: `${CX},${CY} ${a.x.toFixed(1)},${a.y.toFixed(1)} ${b.x.toFixed(1)},${b.y.toFixed(1)}`, fill }
  })
  const shape = { facets, creases: pts.map((p) => ({ x: +p.x.toFixed(1), y: +p.y.toFixed(1) })) }
  cache.set(paper, shape)
  return shape
}

/** Deterministic pseudo-random value in [0, 1) from a string and a salt, so a star never moves between reloads. */
function unit(id: string, salt: number): number {
  let h = 2166136261 ^ salt
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
  h ^= h >>> 15
  h = Math.imul(h, 2246822519)
  h ^= h >>> 13
  return (h >>> 0) / 4294967296
}

/** Where a star sits inside the jar (jar-local pixels). */
export interface Slot {
  x: number
  y: number
  size: number
  row: number
}

const JAR_INNER_WIDTH = 308
const BASE_Y = 388
/** Stars that fit comfortably at full size; beyond this they shrink and pack tighter. */
const COMFORTABLE = 54

/** Packs stars in rows from the bottom of the jar up, oldest first. Positions depend only on star order and ids. */
export function layoutJar(stars: readonly Star[]): Map<string, Slot> {
  const k = stars.length <= COMFORTABLE ? 1 : Math.max(0.55, Math.sqrt(COMFORTABLE / stars.length))
  const cols = Math.max(6, Math.floor(300 / (50 * k)))
  const rows = Math.max(1, Math.ceil(stars.length / cols))
  const colStep = JAR_INNER_WIDTH / cols
  const rowStep = Math.min(42 * k, 340 / rows)
  const slots = new Map<string, Slot>()
  stars.forEach((star, index) => {
    const row = Math.floor(index / cols)
    const col = index % cols
    const size = (50 + (star.size / 100) * 14) * k
    const x = 8 + col * colStep + (unit(star.id, 1) * 10 - 5) + (row % 2) * (colStep / 2) - colStep / 4
    const y = BASE_Y - row * rowStep + (unit(star.id, 2) * 8 - 4) - size / 2
    slots.set(star.id, { x, y, size, row })
  })
  return slots
}

/** Ragged torn-paper outline for the scroll, as a CSS polygon. Same seed gives the same edge. */
export function tornEdge(seed: number): string {
  let state = (seed * 9301 + 49297) % 233280 || 1
  const next = () => {
    state = (state * 9301 + 49297) % 233280
    return state / 233280
  }
  const top = ['0% 0%']
  for (let x = 0; x <= 100; x += 1.6) top.push(`${x.toFixed(1)}% ${(next() * 3.6).toFixed(1)}%`)
  top.push('100% 0%', '100% 100%')
  const bottom: string[] = []
  for (let x = 100; x >= 0; x -= 1.6) bottom.push(`${x.toFixed(1)}% ${(100 - next() * 3.6).toFixed(1)}%`)
  return `polygon(${[...top, ...bottom, '0% 100%'].join(',')})`
}
