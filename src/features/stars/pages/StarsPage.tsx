import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { errorMessage } from '../../../core/api'
import { parseDateKey } from '../../../core/dateKey'
import { PageHeader } from '../../../core/PageHeader'
import { useQuery } from '../../../core/query'
import { useAnimatedNumber } from '../../../core/useAnimatedNumber'
import { PaperStar } from '../components/PaperStar'
import type { JarScene, JarStar } from '../jar3d/jarScene.js'
import { layoutJar, tornEdge } from '../look'
import { starsRepo } from '../repository'
import { MAX_REASON } from '../schema'
import type { Star } from '../types'
import '../stars.css'

interface StarsPageProps {
  title: string
  tagline: string
  /** Incremented after importing a backup to reload data. */
  reloadToken: number
}

/** What the scroll shows: nothing chosen, a star's reason, or a blank paper to write on. */
type View = { kind: 'idle' } | { kind: 'read'; id: string } | { kind: 'write' }

/** Design size of the stage; the whole stage is scaled down to fit narrower windows. */
const STAGE_WIDTH = 1392
const STAGE_HEIGHT = 760

const motionOn = () => document.documentElement.dataset.motion === 'on'
const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** Plays a Web Animation and waits for it; resolves at once when motion effects are off. */
async function play(element: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions): Promise<void> {
  if (!motionOn()) return
  try {
    await element.animate(keyframes, options).finished
  } catch {
    // A cancelled animation just means the next one took over.
  }
}

/** True while the user has not turned motion effects off (the jar then falls and flies instead of just appearing). */
const jarMotion = () => motionOn()

/** A random element of a non-empty list. */
function randomOf<T>(list: readonly T[]): T {
  return list[Math.floor(Math.random() * list.length)]
}

function writtenOn(star: Star): string {
  return parseDateKey(star.createdOn).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

/** Stars tab: a jar of paper stars, each holding a reason to keep going. */
export function StarsPage({ title, tagline, reloadToken }: StarsPageProps) {
  const query = useQuery(() => starsRepo.list(), [reloadToken])
  const stars = useMemo<Star[]>(() => (query.status === 'ready' ? query.value : []), [query])
  const slots = useMemo(() => layoutJar(stars), [stars])

  const [view, setView] = useState<View>({ kind: 'idle' })
  const [draft, setDraft] = useState('')
  const [hint, setHint] = useState('')
  const [litId, setLitId] = useState<string | null>(null)
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [tearSeed, setTearSeed] = useState(1)
  const [shaking, setShaking] = useState(false)
  const [scale, setScale] = useState(1)
  // Ids present on first load drop into the jar; stars folded later arrive by flying in.
  const [entering, setEntering] = useState<ReadonlySet<string>>(new Set())
  const enteredOnce = useRef(false)

  // The 3D jar: 'pending' until WebGL is ready, 'off' when this browser cannot draw it (the flat jar is shown then).
  const [glState, setGlState] = useState<'pending' | 'on' | 'off'>('pending')
  const [jar, setJar] = useState<JarScene | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const jarStars = useRef(new Map<string, JarStar>())
  const folding = useRef(new Set<string>())
  const held = useRef<JarStar | null>(null)
  const syncedOnce = useRef(false)

  const busy = useRef(false)
  const starEls = useRef(new Map<string, HTMLElement>())
  const frame = useRef<HTMLDivElement>(null)
  const scrollBox = useRef<HTMLDivElement>(null)
  const clip = useRef<HTMLDivElement>(null)
  const roller = useRef<HTMLDivElement>(null)
  const area = useRef<HTMLTextAreaElement>(null)

  // Scale the fixed-size stage to the available width.
  useLayoutEffect(() => {
    const node = frame.current
    if (!node) return
    const fit = () => setScale(Math.min(1, node.clientWidth / STAGE_WIDTH))
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (query.status !== 'ready' || enteredOnce.current) return
    enteredOnce.current = true
    setEntering(new Set(query.value.map((star) => star.id)))
  }, [query])

  // Load three.js only once the jar is on screen, then keep drawing only while it stays visible.
  useEffect(() => {
    const node = canvas.current
    if (!node) return
    const pieces = jarStars.current
    let scene: JarScene | null = null
    let cancelled = false
    let loading = false
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.some((entry) => entry.isIntersecting)
      if (scene) {
        scene.setActive(visible)
        return
      }
      if (!visible || loading) return
      loading = true
      import('../jar3d/jarScene.js')
        .then(({ createJarScene }) => {
          if (cancelled) return
          scene = createJarScene(node, { motion: jarMotion() })
          setJar(scene)
          setGlState('on')
        })
        .catch(() => {
          if (!cancelled) setGlState('off')
        })
    })
    observer.observe(node)
    return () => {
      cancelled = true
      observer.disconnect()
      scene?.dispose()
      pieces.clear()
      syncedOnce.current = false
      setJar(null)
    }
  }, [])

  // Keep the 3D stars in step with the saved list: first load drops them in, later changes add or remove single stars.
  useEffect(() => {
    if (!jar || query.status !== 'ready') return
    jar.setMotion(jarMotion())
    const known = jarStars.current
    const ids = new Set(stars.map((star) => star.id))
    for (const [id, item] of [...known]) {
      if (!ids.has(id)) {
        known.delete(id)
        void jar.dismiss(item)
      }
    }
    const fresh = stars.filter((star) => !known.has(star.id) && !folding.current.has(star.id))
    if (fresh.length === 0) {
      syncedOnce.current = true
      return
    }
    if (!syncedOnce.current) jar.setCrowd(stars.length)
    const step = Math.min(30, 3000 / fresh.length)
    fresh.forEach((star, index) => {
      const delay = jarMotion() ? 300 + index * step : 0
      known.set(star.id, jar.addStar({ paper: star.paper, size: star.size }, { delay, seed: 100 + index }))
    })
    if (!jarMotion()) jar.settle()
    syncedOnce.current = true
  }, [jar, query, stars])

  const readCount = stars.reduce((sum, star) => sum + star.opened, 0)
  const shownStars = useAnimatedNumber(stars.length)
  const shownReads = useAnimatedNumber(readCount)

  const reading = view.kind === 'read' ? (stars.find((star) => star.id === view.id) ?? null) : null

  const rollUp = useCallback(async () => {
    const box = scrollBox.current
    if (!box || !clip.current || !roller.current) return
    const width = box.offsetWidth
    const options: KeyframeAnimationOptions = { duration: 750, easing: 'ease-in', fill: 'both' }
    void play(roller.current, [{ transform: 'none' }, { transform: `translateX(${-width + 60}px)` }], options)
    await play(clip.current, [{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 100% 0 0)' }], options)
  }, [])

  const reveal = useCallback(async () => {
    const box = scrollBox.current
    if (!box || !clip.current || !roller.current) return
    const width = box.offsetWidth
    const options: KeyframeAnimationOptions = { duration: 850, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'both' }
    void play(roller.current, [{ transform: `translateX(${-width + 60}px)` }, { transform: 'none' }], options)
    await play(clip.current, [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], options)
    roller.current.getAnimations().forEach((animation) => animation.cancel())
    clip.current.getAnimations().forEach((animation) => animation.cancel())
  }, [])

  /** Swaps what the scroll shows between a roll-up and a reveal. */
  async function swap(next: View) {
    setTearSeed((seed) => seed + 1)
    setView(next)
    setConfirmRemove(false)
    await nextFrame()
  }

  /** Lets the star currently held at the reading spot fall back into the jar. */
  function dropHeld() {
    const piece = held.current
    held.current = null
    if (jar && piece) void jar.returnToJar(piece)
  }

  async function openStar(star: Star) {
    if (busy.current) return
    busy.current = true
    setHint('')
    setLitId(star.id)
    try {
      const source = starEls.current.get(star.id)
      const box = scrollBox.current
      const piece = jarStars.current.get(star.id)
      if (jar && piece) {
        jar.setMotion(jarMotion())
        dropHeld()
        await Promise.all([rollUp(), jar.flyOut(piece)])
        held.current = piece
        await swap({ kind: 'read', id: star.id })
        await reveal()
      } else if (source && box && motionOn()) {
        const from = source.getBoundingClientRect()
        const target = box.getBoundingClientRect()
        const flying = source.cloneNode(true) as HTMLElement
        flying.classList.add('st-flying')
        Object.assign(flying.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px`, translate: 'none', transform: 'none' })
        document.body.appendChild(flying)
        source.style.visibility = 'hidden'
        await play(
          flying,
          [{ transform: 'rotate(0)' }, { transform: `translate(${target.left + target.width * 0.34 - from.left}px, ${target.top + target.height / 2 - from.top - from.height / 2}px) rotate(540deg) scale(2)` }],
          { duration: 900, easing: 'cubic-bezier(.3,.8,.3,1)', fill: 'forwards' },
        )
        void play(flying, [{ opacity: 1 }, { opacity: 0 }], { duration: 500, delay: 250, fill: 'forwards' })
        await swap({ kind: 'read', id: star.id })
        await reveal()
        flying.remove()
        source.style.visibility = ''
      } else {
        await swap({ kind: 'read', id: star.id })
        await reveal()
      }
      await starsRepo.open(star.id)
    } catch (cause) {
      setHint(errorMessage(cause, 'Could not open that star.'))
    } finally {
      starEls.current.get(star.id)?.style.removeProperty('visibility')
      document.querySelectorAll('.st-flying').forEach((node) => node.remove())
      busy.current = false
    }
  }

  async function drawRandom() {
    if (busy.current || stars.length === 0) return
    if (jar) {
      jar.setMotion(jarMotion())
      await jar.shake()
    } else {
      setShaking(true)
      if (motionOn()) await wait(880)
      setShaking(false)
    }
    await openStar(randomOf(stars))
  }

  async function startWriting() {
    if (busy.current) return
    busy.current = true
    setHint('')
    setLitId(null)
    try {
      dropHeld()
      await rollUp()
      setDraft('')
      await swap({ kind: 'write' })
      await reveal()
      area.current?.focus()
      setHint('Write on the paper, then fold it.')
    } finally {
      busy.current = false
    }
  }

  async function foldStar() {
    if (busy.current) return
    const text = draft.trim()
    if (!text) {
      setHint('The paper is still empty.')
      return
    }
    busy.current = true
    setHint('')
    try {
      const created = await starsRepo.add({ text })
      if (jar) {
        folding.current.add(created.id)
        jar.setMotion(jarMotion())
        await rollUp()
        await swap({ kind: 'idle' })
        const piece = await jar.spawnHeld({ paper: created.paper, size: created.size })
        void reveal()
        await jar.returnToJar(piece)
        jarStars.current.set(created.id, piece)
        folding.current.delete(created.id)
        return
      }
      setPendingId(created.id)
      await rollUp()
      await swap({ kind: 'idle' })
      await reveal()
      // Wait for the refetch to put the new star in the jar, then fly the folded paper into its slot.
      for (let tries = 0; tries < 60 && !starEls.current.get(created.id); tries++) await wait(30)
      const target = starEls.current.get(created.id)
      const box = scrollBox.current
      if (target && box && motionOn()) {
        const to = target.getBoundingClientRect()
        const from = box.getBoundingClientRect()
        const flying = target.cloneNode(true) as HTMLElement
        flying.classList.add('st-flying')
        Object.assign(flying.style, { left: `${from.left + from.width * 0.3}px`, top: `${from.top + from.height / 2 - to.height / 2}px`, width: `${to.width}px`, height: `${to.height}px`, translate: 'none', transform: 'none', visibility: 'visible' })
        document.body.appendChild(flying)
        const dx = to.left - (from.left + from.width * 0.3)
        const dy = to.top - (from.top + from.height / 2 - to.height / 2)
        await play(
          flying,
          [
            { transform: 'rotate(0) scale(.2)', offset: 0 },
            { transform: 'rotate(180deg) scale(1.3)', offset: 0.25 },
            { transform: `translate(${dx * 0.6}px, ${dy - 150}px) rotate(540deg) scale(1)`, offset: 0.65 },
            { transform: `translate(${dx}px, ${dy}px) rotate(${720 + created.tilt}deg) scale(1)` },
          ],
          { duration: 1500, easing: 'ease-in-out', fill: 'forwards' },
        )
        flying.remove()
      }
    } catch (cause) {
      setHint(errorMessage(cause, 'Could not fold that star.'))
    } finally {
      folding.current.clear()
      document.querySelectorAll('.st-flying').forEach((node) => node.remove())
      setPendingId(null)
      busy.current = false
    }
  }

  async function removeStar(star: Star) {
    if (busy.current) return
    busy.current = true
    try {
      await rollUp()
      await starsRepo.remove(star.id)
      const piece = jarStars.current.get(star.id)
      if (jar && piece) {
        jarStars.current.delete(star.id)
        if (held.current === piece) held.current = null
        void jar.dismiss(piece)
      }
      setLitId(null)
      await swap({ kind: 'idle' })
      await reveal()
    } catch (cause) {
      setHint(errorMessage(cause, 'Could not remove that star.'))
    } finally {
      busy.current = false
    }
  }

  /** Hover and click on 3D stars: the canvas ignores the mouse, so the frame listens and asks the scene what is underneath. */
  const pointerDown = useRef<[number, number] | null>(null)
  const overUi = (event: { target: EventTarget }) => (event.target as HTMLElement).closest('button, textarea') !== null
  function onFrameMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!jar) return
    if (overUi(event)) {
      jar.setHover(null)
      event.currentTarget.style.cursor = ''
      return
    }
    const hit = jar.pick(event.clientX, event.clientY)
    jar.setHover(hit)
    event.currentTarget.style.cursor = hit ? 'pointer' : ''
  }
  function onFrameUp(event: React.PointerEvent<HTMLDivElement>) {
    const start = pointerDown.current
    pointerDown.current = null
    if (!jar || !start || overUi(event)) return
    if (Math.hypot(event.clientX - start[0], event.clientY - start[1]) > 6) return
    const hit = jar.pick(event.clientX, event.clientY)
    if (!hit) return
    for (const [id, piece] of jarStars.current) {
      if (piece !== hit) continue
      const star = stars.find((item) => item.id === id)
      if (star) void openStar(star)
    }
  }

  const writing = view.kind === 'write'
  const edge = tornEdge(tearSeed)
  const jarFull: CSSProperties = { '--s': scale } as CSSProperties

  return (
    <main className="page st-page">
      <PageHeader title={title} tagline={tagline} />

      {query.status === 'error' && (
        <p className="shelf-error" role="alert">
          Could not load your stars. Check that the terminal running the app is still open.
        </p>
      )}

      <svg width="0" height="0" className="st-defs" aria-hidden="true">
        <defs>
          <filter id="stars-puff" x="-15%" y="-15%" width="130%" height="130%">
            <feGaussianBlur in="SourceAlpha" stdDeviation="2.2" result="b" />
            <feSpecularLighting in="b" surfaceScale="5" specularConstant=".9" specularExponent="22" lightingColor="#fff" result="s">
              <feDistantLight azimuth="225" elevation="52" />
            </feSpecularLighting>
            <feComposite in="s" in2="SourceAlpha" operator="in" result="s2" />
            <feComposite in="SourceGraphic" in2="s2" operator="arithmetic" k1="0" k2="1" k3=".85" k4="0" />
          </filter>
        </defs>
      </svg>

      <div
        className="st-frame"
        ref={frame}
        style={{ height: STAGE_HEIGHT * scale, ...jarFull }}
        onPointerMove={onFrameMove}
        onPointerLeave={() => jar?.setHover(null)}
        onPointerDown={(event) => {
          pointerDown.current = [event.clientX, event.clientY]
        }}
        onPointerUp={onFrameUp}
      >
        <div className="st-stage" style={{ width: STAGE_WIDTH, height: STAGE_HEIGHT, transform: `scale(${scale})` }}>
          <svg className="st-deco" width={STAGE_WIDTH} height={STAGE_HEIGHT} fill="none" aria-hidden="true">
            <g stroke="rgba(214,178,94,.22)">
              <circle cx="0" cy="790" r="260" />
              <circle cx="0" cy="790" r="200" />
              <circle cx="1392" cy="-40" r="240" />
              <circle cx="1392" cy="-40" r="180" />
            </g>
            <g stroke="rgba(232,200,114,.35)">
              <polyline points="4,532 74,592 134,542 114,672 54,712" />
              <polyline points="1144,62 1194,102 1254,77 1304,132" />
              <polyline points="1204,512 1254,552 1334,532" />
            </g>
            <g fill="#e8c872">
              {[[4, 532], [74, 592], [134, 542], [114, 672], [1144, 62], [1194, 102], [1254, 77], [1304, 132], [1204, 512], [1254, 552], [1334, 532]].map(([x, y]) => (
                <circle key={`${x}-${y}`} cx={x} cy={y} r="2.5" />
              ))}
            </g>
          </svg>
          {[[1254, 192, 18], [834, 42, 14], [384, 252, 12], [1294, 312, 16], [144, 142, 12], [294, 452, 14], [1154, 412, 12]].map(([x, y, size], index) => (
            <span key={index} className="st-sparkle" style={{ left: x, top: y, fontSize: size, animationDelay: `${index * 0.5}s` }} aria-hidden="true">
              ✦
            </span>
          ))}

          <div className="st-counts">
            <div>
              <span className="st-counts__icon">☆</span>
              <div>
                <b>{Math.round(shownStars)}</b>
                <span>
                  {stars.length === 1 ? 'star' : 'stars'}
                  <br />
                  in the jar
                </span>
              </div>
            </div>
            <div>
              <span className="st-counts__icon">✧</span>
              <div>
                <b>{Math.round(shownReads)}</b>
                <span>
                  {readCount === 1 ? 'time' : 'times'}
                  <br />
                  read
                </span>
              </div>
            </div>
          </div>

          <div className="st-scroll" ref={scrollBox}>
            <div className="st-clip" ref={clip}>
              <div className={`st-paper${view.kind === 'idle' ? ' st-paper--empty' : ''}`} style={{ clipPath: edge }}>
                {view.kind === 'idle' && (
                  <>
                    <q>{stars.length === 0 ? 'The jar is empty. Fold your first star.' : 'Tap a star to read why you started.'}</q>
                    <small>{stars.length === 0 ? 'one reason is enough' : 'or draw one at random'}</small>
                  </>
                )}
                {reading && (
                  <>
                    <q>{reading.text}</q>
                    <small>— written {writtenOn(reading)}</small>
                    <div className="st-paper__actions">
                      {confirmRemove ? (
                        <>
                          <span>Let this star go?</span>
                          <button type="button" onClick={() => void removeStar(reading)}>
                            Yes
                          </button>
                          <button type="button" onClick={() => setConfirmRemove(false)}>
                            No
                          </button>
                        </>
                      ) : (
                        <button type="button" onClick={() => setConfirmRemove(true)}>
                          Let this star go
                        </button>
                      )}
                    </div>
                  </>
                )}
                {writing && (
                  <>
                    <textarea
                      ref={area}
                      value={draft}
                      maxLength={MAX_REASON}
                      placeholder="Why do you keep going? (1–2 lines)"
                      aria-label="Your reason"
                      onChange={(event) => setDraft(event.target.value)}
                    />
                    <small>
                      today · {draft.length}/{MAX_REASON}
                    </small>
                  </>
                )}
              </div>
            </div>
            <div className="st-roller" ref={roller} />
          </div>

          <canvas ref={canvas} className="st-gl" hidden={glState === 'off'} role="img" aria-label="A glass jar full of folded paper stars" />
          {glState === 'off' && (
          <div className={`st-jarwrap${shaking ? ' st-jarwrap--shake' : ''}`}>
            <div className="st-shelf" />
            <div className="st-loose" aria-hidden="true">
              {[[20, 548, 42, 200, 2], [64, 556, 36, 20, 0], [300, 550, 40, 330, 1], [342, 558, 36, 80, 3]].map(([x, y, size, tilt, paper]) => (
                <span key={x} style={{ left: x, top: y, width: size, height: size, transform: `rotate(${tilt}deg)` }}>
                  <PaperStar paper={paper} />
                </span>
              ))}
            </div>
            <div className="st-jar">
              <div className="st-jar__stars">
                {stars.map((star, index) => {
                  const slot = slots.get(star.id)
                  if (!slot) return null
                  const style = {
                    left: slot.x,
                    top: slot.y,
                    width: slot.size,
                    height: slot.size,
                    transform: `rotate(${star.tilt}deg)`,
                    visibility: pendingId === star.id ? 'hidden' : undefined,
                    '--row': slot.row,
                    '--j': (index * 37) % 160,
                  } as CSSProperties
                  return (
                    <button
                      key={star.id}
                      type="button"
                      className={`st-star${litId === star.id ? ' st-star--lit' : ''}${entering.has(star.id) ? ' st-star--enter' : ''}`}
                      style={style}
                      ref={(node) => {
                        if (node) starEls.current.set(star.id, node)
                        else starEls.current.delete(star.id)
                      }}
                      aria-label={`Open the star written ${writtenOn(star)}`}
                      onClick={() => void openStar(star)}
                    >
                      <PaperStar paper={star.paper} />
                    </button>
                  )
                })}
              </div>
              <div className="st-glass" />
            </div>
            <div className="st-neck" />
            <div className="st-lid" />
            <div className="st-twine" />
            <svg className="st-bow" viewBox="0 0 110 120" aria-hidden="true">
              <g fill="none" stroke="#dcc08a" strokeWidth="4.5" strokeLinecap="round">
                <path d="M14 22 C34 -8 58 2 40 24 C60 34 38 46 14 22" />
                <path d="M14 22 C-6 -4 -4 30 14 22" />
                <path d="M14 22 C26 52 44 62 46 84" />
                <path d="M14 22 C4 48 16 66 12 92" />
              </g>
              <circle cx="14" cy="22" r="6" fill="#b8975c" />
              <g transform="translate(8 92)">
                <path d="M10 0 a14 14 0 1 0 14 18 a11 11 0 0 1 -14 -18z" fill="#f0d27c" stroke="#8a6a25" strokeWidth="1.3" />
                <path d="M26 6 l1.8 4 4 .6 -3 3 .8 4.2 -3.6 -2 -3.6 2 .8 -4.2 -3 -3 4 -.6z" fill="#f6e3a4" stroke="#8a6a25" strokeWidth=".8" />
              </g>
            </svg>
            {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((index) => (
              <span
                key={index}
                className="st-rise"
                style={{ left: 110 + ((index * 53) % 150), fontSize: 8 + ((index * 5) % 10), animationDelay: `${(index * 0.7) % 6}s`, '--x': `${((index * 31) % 80) - 40}px` } as CSSProperties}
                aria-hidden="true"
              >
                {index % 3 ? '✦' : '✧'}
              </span>
            ))}
          </div>
          )}

          <div className="st-buttons">
            <button type="button" className="st-btn st-btn--gold" onClick={() => void (writing ? foldStar() : startWriting())}>
              ★ {writing ? 'Fold it into a star' : 'Fold a star'}
            </button>
            <button type="button" className="st-btn" onClick={() => void drawRandom()} disabled={stars.length === 0 || writing}>
              ✧ Draw at random
            </button>
          </div>
          <p className="st-hint" role="status">
            {hint}
          </p>
          <div className="st-phases" aria-hidden="true">
            {['', 'dot', 'dot', 'dot', 'g', 'h', 'f now', 'g', 'h', 'dot', 'dot', 'dot', ''].map((kind, index) => (
              <i key={index} className={kind} />
            ))}
          </div>
          <div className="st-phases__caption" aria-hidden="true">
            KEEP GOING
          </div>
        </div>
      </div>
    </main>
  )
}
