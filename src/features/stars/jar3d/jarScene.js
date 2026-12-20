/* Standalone WebGL jar of paper stars (three.js + cannon-es). Types live in jarScene.d.ts. */
import * as THREE from 'three'
import * as CANNON from 'cannon-es'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

/** Paper kinds: parchment, bronze gold, indigo, smoky purple, rice paper. */
const PAPERS = [
  { color: 0xecd9a8, rough: 0.7, metal: 0 },
  { color: 0xe0a02c, rough: 0.32, metal: 0.72 },
  { color: 0x34459e, rough: 0.5, metal: 0 },
  { color: 0x8c6cbc, rough: 0.5, metal: 0 },
  { color: 0xf8f2e4, rough: 0.76, metal: 0 },
]

const BASE_GLOW = 0.06
const JAR_R = 1.5
const FLOOR = 0.12
const MOUTH = new THREE.Vector3(0, 5.5, 0.3)
const HELD_SCALE = 3.1
export const HOLD = new THREE.Vector3(3.2, 4.3, 1.8)

const ease = {
  inOut: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  out: (t) => 1 - Math.pow(1 - t, 3),
}

/** A pillowy five-point paper star: 10 facets per side, puffed at the middle, creased between facets. */
const RIM = 0.022

function starGeometry(R = 0.3, r = 0.18, puff = 0.16, n = 3) {
  const ring = []
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const rad = i % 2 ? r : R
    ring.push([Math.cos(a) * rad, Math.sin(a) * rad])
  }
  const pos = []
  const uv = []
  const idx = []
  for (const side of [1, -1]) {
    for (let i = 0; i < 10; i++) {
      const A = ring[i]
      const B = ring[(i + 1) % 10]
      const base = pos.length / 3
      const at = {}
      let count = 0
      for (let a = 0; a <= n; a++) {
        for (let b = 0; b <= n - a; b++) {
          const u = a / n
          const v = b / n
          const x = A[0] * u + B[0] * v
          const y = A[1] * u + B[1] * v
          const w = u + v
          const z = side * (puff * Math.pow(Math.max(0, 1 - w * w), 0.8) + RIM)
          pos.push(x, y, z)
          uv.push(x / (R * 2) + 0.5, y / (R * 2) + 0.5)
          at[`${a},${b}`] = base + count++
        }
      }
      const tri = (p, q, s) => (side === 1 ? idx.push(p, q, s) : idx.push(p, s, q))
      for (let a = 0; a < n; a++) {
        for (let b = 0; a + b < n; b++) {
          tri(at[`${a},${b}`], at[`${a + 1},${b}`], at[`${a},${b + 1}`])
          if (a + b + 2 <= n) tri(at[`${a + 1},${b}`], at[`${a + 1},${b + 1}`], at[`${a},${b + 1}`])
        }
      }
    }
  }
  // thin wall around the rim joining the top and bottom surfaces
  for (let i = 0; i < 10; i++) {
    const A = ring[i]
    const B = ring[(i + 1) % 10]
    const base = pos.length / 3
    pos.push(A[0], A[1], RIM, B[0], B[1], RIM, B[0], B[1], -RIM, A[0], A[1], -RIM)
    uv.push(0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5)
    idx.push(base, base + 3, base + 1, base + 1, base + 3, base + 2)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

function noiseTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const x = c.getContext('2d')
  const img = x.createImageData(128, 128)
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 215 + Math.random() * 40
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v
    img.data[i + 3] = 255
  }
  x.putImageData(img, 0, 0)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function glowTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const x = c.getContext('2d')
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, inner)
  g.addColorStop(1, outer)
  x.fillStyle = g
  x.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
}

function stripeTexture() {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 4
  const x = c.getContext('2d')
  x.fillStyle = '#777'
  x.fillRect(0, 0, 64, 4)
  x.fillStyle = '#fff'
  x.fillRect(0, 0, 32, 4)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = THREE.RepeatWrapping
  t.repeat.set(48, 1)
  return t
}

/** Seeded random so a given jar fills the same way every time. */
function rng(seed) {
  let s = seed >>> 0 || 1
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296)
}

export function createJarScene(canvas, options = {}) {
  let motion = options.motion !== false
  let sizeFactor = 1
  const ms = (value) => (motion ? value : 1)
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  const scene = new THREE.Scene()
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environmentIntensity = 0.32
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60)

  const key = new THREE.DirectionalLight(0xfff0d2, 2.5)
  key.position.set(4, 8, 6)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  Object.assign(key.shadow.camera, { left: -3.5, right: 3.5, top: 6, bottom: -1, near: 1, far: 22 })
  key.shadow.bias = -0.0006
  key.shadow.radius = 4
  const rim = new THREE.DirectionalLight(0x86a4ff, 1.6)
  rim.position.set(-6, 4, -4)
  const inner = new THREE.PointLight(0xffc27a, 11, 7, 1.4)
  inner.position.set(0, 2.1, 0.2)
  scene.add(key, rim, inner, new THREE.AmbientLight(0x8090c0, 0.12))

  const world = new THREE.Group()
  scene.add(world)

  const profile = [
    [0.0, 0], [1.3, 0], [1.46, 0.1], [1.52, 0.3], [1.52, 3.3], [1.47, 3.65], [1.34, 3.92], [1.27, 4.08], [1.27, 4.55], [1.34, 4.58], [1.34, 4.68], [1.27, 4.7],
  ].map(([x, y]) => new THREE.Vector2(x, y))
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xcfe2ff, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.16, ior: 1.46,
    envMapIntensity: 1.1, side: THREE.DoubleSide, specularIntensity: 1, clearcoat: 1, clearcoatRoughness: 0.04, depthWrite: false,
  })
  const jar = new THREE.Mesh(new THREE.LatheGeometry(profile, 96), glassMat)
  jar.renderOrder = 5
  // far inner wall painted night-blue so the stars read like in a real jar against a dark room
  const backing = new THREE.Mesh(
    new THREE.LatheGeometry(profile.map((v) => new THREE.Vector2(v.x * 0.985, v.y)), 64),
    new THREE.MeshBasicMaterial({ color: 0x0b1233, side: THREE.BackSide, transparent: true, opacity: 0.9, depthWrite: false }),
  )
  backing.renderOrder = 0
  const wall2 = new THREE.Mesh(new THREE.LatheGeometry(profile.map((v) => new THREE.Vector2(Math.max(0, v.x - 0.07), v.y + (v.y > 0.2 ? 0 : 0.12))), 96), glassMat.clone())
  wall2.material.opacity = 0.09
  wall2.renderOrder = 4
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.34, 1.4, 0.16, 96), glassMat.clone())
  base.material.opacity = 0.22
  base.position.y = 0.09
  base.renderOrder = 4
  const jarGroup = new THREE.Group()
  jarGroup.add(backing, wall2, base, jar)
  world.add(jarGroup)

  // --- lid, twine, bow, charm
  const gold = new THREE.MeshStandardMaterial({ color: 0xe8c370, metalness: 1, roughness: 0.3, bumpMap: stripeTexture(), bumpScale: 2 })
  const goldPlain = new THREE.MeshStandardMaterial({ color: 0xe8c370, metalness: 1, roughness: 0.28 })
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.3, 120), gold)
  lid.position.y = 4.86
  const lidTop = new THREE.Mesh(new THREE.CylinderGeometry(1.43, 1.41, 0.05, 120), goldPlain)
  lidTop.position.y = 5.03
  const lidLip = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.42, 0.05, 120), goldPlain)
  lidLip.position.y = 4.71
  // the lid is its own group so it can lift off whenever a star goes in or out
  const lidGroup = new THREE.Group()
  lidGroup.add(lid, lidTop, lidLip)
  jarGroup.add(lidGroup)
  let lidUsers = 0
  let lidAmount = 0
  const needLid = () => { lidUsers++ }
  const releaseLid = (afterMs = 500) => setTimeout(() => { lidUsers = Math.max(0, lidUsers - 1) }, afterMs)

  const twineMat = new THREE.MeshStandardMaterial({ color: 0xd8bb80, roughness: 0.95, metalness: 0 })
  for (const y of [4.36, 4.28]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.042, 10, 96), twineMat)
    ring.rotation.x = Math.PI / 2
    ring.position.y = y
    jarGroup.add(ring)
  }
  const bow = new THREE.Group()
  bow.position.set(1.0, 4.34, 0.85)
  bow.rotation.y = 0.65
  const tube = (pts, rad = 0.032, closed = false) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed), 40, rad, 8, closed), twineMat)
  bow.add(
    tube([[0, 0, 0], [0.22, 0.28, 0.02], [0.5, 0.22, 0.04], [0.28, -0.02, 0.02], [0, 0, 0]]),
    tube([[0, 0, 0], [-0.2, 0.24, 0.02], [-0.46, 0.14, 0.03], [-0.26, -0.04, 0.02], [0, 0, 0]]),
    tube([[0, 0, 0], [0.12, -0.4, 0.05], [0.3, -0.8, 0.02]]),
    tube([[0, 0, 0], [-0.08, -0.45, 0.04], [-0.14, -0.95, 0.03]]),
  )
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 16), twineMat)
  bow.add(knot)
  const crescent = new THREE.Shape()
  crescent.absarc(0, 0, 0.17, Math.PI * 0.2, Math.PI * 1.8, false)
  crescent.absarc(0.07, 0, 0.14, Math.PI * 1.75, Math.PI * 0.25, true)
  const charm = new THREE.Mesh(new THREE.ExtrudeGeometry(crescent, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 }), goldPlain)
  charm.position.set(-0.14, -1.12, 0)
  charm.rotation.z = 0.5
  bow.add(charm)
  jarGroup.add(bow)

  // --- glass shelf, contact shadow, loose stars
  const slab = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 0.26, 3.3),
    new THREE.MeshPhysicalMaterial({ color: 0x8fb0e6, roughness: 0.1, transparent: true, opacity: 0.38, ior: 1.5, envMapIntensity: 0.9, clearcoat: 1, depthWrite: false }),
  )
  slab.position.y = -0.13
  slab.renderOrder = 1
  slab.receiveShadow = true
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(slab.geometry), new THREE.LineBasicMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0.55 }))
  edges.position.copy(slab.position)
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(2.1, 48),
    new THREE.MeshBasicMaterial({ map: glowTexture('rgba(0,0,0,.75)', 'rgba(0,0,0,0)'), transparent: true, depthWrite: false }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.012
  world.add(slab, edges, shadow)

  const noise = noiseTexture()
  const geometry = starGeometry()
  const TONES = [0.92, 1, 1.07]
  const shared = new Map()
  const makeMaterial = (paper, tone = 1) => {
    const key = `${paper}-${tone}`
    if (!shared.has(key)) {
      const p = PAPERS[paper]
      const color = new THREE.Color(p.color).multiplyScalar(TONES[tone])
      shared.set(key, new THREE.MeshPhysicalMaterial({
        color, roughness: p.rough, metalness: p.metal, map: noise, bumpMap: noise, bumpScale: 0.35,
        sheen: 0.25, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xffffff), emissive: color.clone(), emissiveIntensity: BASE_GLOW,
      }))
    }
    return shared.get(key)
  }
  const makeMesh = (paper, tone = 1) => {
    const mesh = new THREE.Mesh(geometry, makeMaterial(paper, tone))
    mesh.castShadow = true
    mesh.receiveShadow = true
    return mesh
  }
  /** Brightens one star; only stars that glow get their own material, the rest share. */
  function glow(star, value) {
    if (value <= BASE_GLOW + 0.001) {
      star.mesh.material = star.baseMat
      return
    }
    star.ownMat ??= star.baseMat.clone()
    star.mesh.material = star.ownMat
    star.ownMat.emissiveIntensity = value
  }
  ;[[-2.35, 0.78, 0.18, 0.4, 2], [-1.95, 1.05, 0.15, 2.4, 0], [2.3, 0.7, 0.18, 1.1, 1], [2.05, 1.05, 0.15, 3.6, 3]].forEach(([x, z, y, rot, paper]) => {
    const m = makeMesh(paper)
    m.scale.setScalar(1.15)
    m.position.set(x, y - 0.04, z)
    m.rotation.set(-Math.PI / 2 + 0.15, 0, rot)
    world.add(m)
  })

  const phys = new CANNON.World({ gravity: new CANNON.Vec3(0, -20, 0) })
  phys.allowSleep = true
  phys.broadphase = new CANNON.SAPBroadphase(phys)
  phys.solver.iterations = 12
  const matStar = new CANNON.Material('star')
  phys.addContactMaterial(new CANNON.ContactMaterial(matStar, matStar, { friction: 0.35, restitution: 0.12 }))
  const floor = new CANNON.Body({ mass: 0, shape: new CANNON.Plane(), material: matStar })
  floor.quaternion.setFromEuler(-Math.PI / 2, 0, 0)
  floor.position.y = FLOOR
  phys.addBody(floor)
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2
    const wall = new CANNON.Body({ mass: 0, material: matStar, shape: new CANNON.Box(new CANNON.Vec3(0.2, 3, 0.3)) })
    wall.position.set(Math.cos(a) * (JAR_R + 0.3), 3, Math.sin(a) * (JAR_R + 0.3))
    wall.quaternion.setFromEuler(0, -a + Math.PI / 2, 0)
    phys.addBody(wall)
  }

  // --- soft warm halo behind the jar and slow dust in the air
  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(6.5, 6.5),
    new THREE.MeshBasicMaterial({ map: glowTexture('rgba(255,205,130,.55)', 'rgba(255,190,110,0)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5 }),
  )
  halo.position.set(0, 2.6, -2.6)
  world.add(halo)
  const DN = 70
  const dPos = new Float32Array(DN * 3)
  const dSeed = new Float32Array(DN)
  for (let i = 0; i < DN; i++) {
    dSeed[i] = Math.random() * 100
    dPos[i * 3] = (Math.random() - 0.5) * 9
    dPos[i * 3 + 1] = Math.random() * 7
    dPos[i * 3 + 2] = (Math.random() - 0.3) * 5
  }
  const dGeo = new THREE.BufferGeometry()
  dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3))
  world.add(new THREE.Points(dGeo, new THREE.PointsMaterial({ map: glowTexture('rgba(255,240,200,1)', 'rgba(255,240,200,0)'), size: 0.1, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 })))

  // --- particles drifting up from the mouth
  const PN = 36
  const pPos = new Float32Array(PN * 3)
  const pLife = new Float32Array(PN)
  const pGeo = new THREE.BufferGeometry()
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3))
  const sparkle = new THREE.Points(pGeo, new THREE.PointsMaterial({ map: glowTexture('rgba(255,235,170,1)', 'rgba(255,200,100,0)'), size: 0.28, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9 }))
  for (let i = 0; i < PN; i++) pLife[i] = Math.random()
  world.add(sparkle)

  const stars = []
  const spawnQueue = []
  let fillHeld = false
  let simClock = 0
  const bodyFor = (pos, rand, factor = sizeFactor) => {
    const body = new CANNON.Body({ mass: 1, material: matStar, shape: new CANNON.Sphere(0.235 * factor), linearDamping: 0.04, angularDamping: 0.55, sleepSpeedLimit: 0.15, sleepTimeLimit: 0.6 })
    body.position.set(pos.x, pos.y, pos.z)
    body.quaternion.setFromEuler(rand() * 6.28, rand() * 6.28, rand() * 6.28)
    return body
  }
  function addStar(data, { delay = 0, seed = 1, at = null } = {}) {
    const mesh = makeMesh(data.paper, (data.size ?? 50) % 3)
    mesh.visible = false
    mesh.scale.setScalar((0.9 + ((data.size ?? 50) / 100) * 0.25) * sizeFactor)
    world.add(mesh)
    const star = { data, mesh, body: null, state: 'pending', scaleBase: mesh.scale.x, factor: sizeFactor, baseMat: mesh.material, ownMat: null }
    stars.push(star)
    const rand = rng(seed)
    const spawn = () => {
      const a = rand() * 6.28
      const rad = rand() * 0.7
      const pos = at ?? new THREE.Vector3(Math.cos(a) * rad, 5.1 + rand() * 0.5, Math.sin(a) * rad)
      star.body = bodyFor(pos, rand, star.factor)
      star.body.angularVelocity.set((rand() - 0.5) * 6, (rand() - 0.5) * 6, (rand() - 0.5) * 6)
      phys.addBody(star.body)
      mesh.visible = true
      star.state = 'jar'
    }
    if (delay) {
      if (!fillHeld) {
        fillHeld = true
        needLid()
      }
      spawnQueue.push({ at: delay / 1000, spawn })
    }
    else spawn()
    return star
  }

  // --- tweens run inside the frame loop
  const tweens = []
  const tween = (ms, step, easing = ease.inOut) =>
    new Promise((resolve) => tweens.push({ start: performance.now(), ms, step, easing, resolve }))

  const bez = (a, b, c, t, out) => out.set(0, 0, 0).addScaledVector(a, (1 - t) * (1 - t)).addScaledVector(b, 2 * (1 - t) * t).addScaledVector(c, t * t)
  const faceQ = new THREE.Quaternion()

  /** Lifts a star out of the jar to the reading spot beside the scroll. */
  function flyOut(star) {
    needLid()
    if (star.body) {
      phys.removeBody(star.body)
      star.body = null
    }
    star.state = 'flying'
    const p0 = star.mesh.position.clone()
    const q0 = star.mesh.quaternion.clone()
    const s0 = star.mesh.scale.x
    faceQ.setFromEuler(new THREE.Euler(0.25, -0.35, 0.15))
    const q1 = faceQ.clone()
    const tmp = new THREE.Vector3()
    const spin = new THREE.Quaternion()
    return tween(ms(1250), (t) => {
      bez(p0, MOUTH, HOLD, t, tmp)
      star.mesh.position.copy(tmp)
      star.mesh.quaternion.slerpQuaternions(q0, q1, t)
      spin.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI * 4 * (1 - t))
      star.mesh.quaternion.premultiply(spin)
      star.mesh.scale.setScalar(s0 + (HELD_SCALE - s0) * t)
      glow(star, BASE_GLOW + 0.5 * t)
    }).then(() => {
      star.state = 'held'
      releaseLid(300)
    })
  }

  /** Brings a star from the reading spot back over the jar mouth and lets it fall in. */
  function returnToJar(star, seed = 7) {
    needLid()
    star.state = 'flying'
    const p0 = star.mesh.position.clone()
    const q0 = star.mesh.quaternion.clone()
    const rand = rng(seed + Math.floor(p0.x * 100))
    const end = new THREE.Vector3((rand() - 0.5) * 0.7, 5.3, (rand() - 0.5) * 0.7)
    const mid = MOUTH.clone().add(new THREE.Vector3(0.5, 0.6, 0.4))
    const q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * 6, rand() * 6, rand() * 6))
    const tmp = new THREE.Vector3()
    const target = star.scaleBase
    const s0 = star.mesh.scale.x
    return tween(ms(900), (t) => {
      bez(p0, mid, end, t, tmp)
      star.mesh.position.copy(tmp)
      star.mesh.quaternion.slerpQuaternions(q0, q1, t)
      star.mesh.scale.setScalar(s0 + (target - s0) * t)
      glow(star, 0.56 - 0.5 * t)
    }).then(() => {
      star.body = bodyFor(end, rand, star.factor)
      star.body.quaternion.set(q1.x, q1.y, q1.z, q1.w)
      star.body.velocity.set(0, -3, 0)
      star.body.angularVelocity.set((rand() - 0.5) * 6, (rand() - 0.5) * 6, (rand() - 0.5) * 6)
      phys.addBody(star.body)
      star.state = 'jar'
      releaseLid(700)
    })
  }

  /** A star that grows out of the scroll at the reading spot (folding a new one). */
  function spawnHeld(data) {
    const mesh = makeMesh(data.paper, (data.size ?? 50) % 3)
    mesh.position.copy(HOLD)
    mesh.scale.setScalar(0.01)
    world.add(mesh)
    const star = { data, mesh, body: null, state: 'flying', scaleBase: (0.9 + ((data.size ?? 50) / 100) * 0.25) * sizeFactor, factor: sizeFactor, baseMat: mesh.material, ownMat: null }
    stars.push(star)
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.25, -0.35, 0.15))
    const spin = new THREE.Quaternion()
    return tween(ms(700), (t) => {
      mesh.scale.setScalar(0.01 + (HELD_SCALE - 0.01) * t)
      mesh.quaternion.copy(q)
      spin.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI * 2 * (1 - t))
      mesh.quaternion.premultiply(spin)
      glow(star, 0.56)
    }, ease.out).then(() => {
      star.state = 'held'
      return star
    })
  }

  function shake() {
    for (const s of stars) if (s.body) {
      s.body.wakeUp()
      s.body.applyImpulse(new CANNON.Vec3((Math.random() - 0.5) * 3, 4 + Math.random() * 4, (Math.random() - 0.5) * 3))
    }
    if (!motion) return Promise.resolve()
    return tween(850, (t) => {
      jarGroup.rotation.z = Math.sin(t * 38) * 0.045 * (1 - t)
      jarGroup.position.x = Math.sin(t * 30) * 0.05 * (1 - t)
    }, (t) => t).then(() => {
      jarGroup.rotation.z = 0
      jarGroup.position.x = 0
    })
  }

  const ray = new THREE.Raycaster()
  const ndc = new THREE.Vector2()
  let hover = null
  function pick(clientX, clientY) {
    const r = canvas.getBoundingClientRect()
    if (clientX < r.left || clientX > r.right || clientY < r.top || clientY > r.bottom) return null
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1)
    ray.setFromCamera(ndc, camera)
    const hits = ray.intersectObjects(stars.filter((s) => s.state === 'jar').map((s) => s.mesh), false)
    return hits.length ? stars.find((s) => s.mesh === hits[0].object) : null
  }
  function setHover(star) {
    if (hover === star) return
    if (hover && hover.state === 'jar') glow(hover, BASE_GLOW)
    hover = star
    if (hover) glow(hover, 0.6)
  }

  // --- camera parallax + frame loop
  const look = { az: 0, el: 0, taz: 0, tel: 0 }
  const onLook = (e) => {
    look.taz = (e.clientX / innerWidth - 0.5) * 0.7
    look.tel = (e.clientY / innerHeight - 0.5) * -0.22
  }
  addEventListener('pointermove', onLook)
  function resize() {
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  resize()
  const center = new THREE.Vector3(0, 2.4, 0)
  let last = performance.now()
  let raf = 0
  let running = false
  let alive = true
  const quat = new THREE.Quaternion()
  function keepInside() {
    // keep tumbling stars inside the jar even on a slow frame
    for (const s of stars) {
      const b = s.body
      if (!b || s.state !== 'jar') continue
      const sp = b.velocity.length()
      if (sp > 14) b.velocity.scale(14 / sp, b.velocity)
      if (b.position.y < 6) {
        const d = Math.hypot(b.position.x, b.position.z)
        if (d > JAR_R - 0.34 * s.factor) {
          const k = (JAR_R - 0.34 * s.factor) / d
          b.position.x *= k
          b.position.z *= k
        }
        if (b.position.y < FLOOR + 0.2 * s.factor) b.position.y = FLOOR + 0.2 * s.factor
      }
    }
  }
  function syncMeshes(now, dt) {
    for (const s of stars) {
      if (s.state === 'jar' && s.body) {
        s.mesh.position.copy(s.body.position)
        quat.set(s.body.quaternion.x, s.body.quaternion.y, s.body.quaternion.z, s.body.quaternion.w)
        s.mesh.quaternion.copy(quat)
      } else if (s.state === 'held') {
        s.mesh.position.y = HOLD.y + Math.sin(now / 600) * 0.08
        s.mesh.rotation.y += dt * 0.5
      }
    }
  }
  function frame() {
    const now = performance.now()
    const dt = Math.min((now - last) / 1000, 0.05)
    last = now
    look.az += (look.taz - look.az) * 0.05
    look.el += (look.tel - look.el) * 0.05
    const dist = 14.8
    camera.position.set(center.x + Math.sin(look.az) * Math.cos(look.el) * dist, center.y + 1.1 + Math.sin(look.el) * dist, center.z + Math.cos(look.az) * Math.cos(look.el) * dist)
    camera.lookAt(center.x + 0.45, center.y - 0.1, 0)

    simClock += dt
    while (spawnQueue.length && spawnQueue[0].at <= simClock) spawnQueue.shift().spawn()
    if (fillHeld && spawnQueue.length === 0) {
      fillHeld = false
      releaseLid(1800)
    }
    lidAmount += ((lidUsers > 0 ? 1 : 0) - lidAmount) * Math.min(1, dt * 5)
    lidGroup.position.set(lidAmount * 1.35, lidAmount * 1.5, lidAmount * 0.8)
    lidGroup.rotation.z = -lidAmount * 0.8
    phys.step(1 / 60, dt, 3)
    keepInside()
    syncMeshes(now, dt)
    for (let i = tweens.length - 1; i >= 0; i--) {
      const tw = tweens[i]
      const t = Math.min(1, (now - tw.start) / tw.ms)
      tw.step(tw.easing(t))
      if (t >= 1) {
        tweens.splice(i, 1)
        tw.resolve()
      }
    }
    bow.rotation.z = Math.sin(now / 900) * 0.05
    for (let i = 0; i < DN; i++) {
      dPos[i * 3 + 1] += dt * 0.12
      dPos[i * 3] += Math.sin(now / 3000 + dSeed[i]) * dt * 0.1
      if (dPos[i * 3 + 1] > 7) dPos[i * 3 + 1] = 0
    }
    dGeo.attributes.position.needsUpdate = true
    inner.intensity = 11 + Math.sin(now / 700) * 1.4
    for (let i = 0; i < PN; i++) {
      pLife[i] += dt * 0.18
      if (pLife[i] > 1) {
        pLife[i] = 0
        pPos[i * 3] = (Math.random() - 0.5) * 1.8
        pPos[i * 3 + 2] = (Math.random() - 0.5) * 1.8
      }
      pPos[i * 3 + 1] = 5.4 + pLife[i] * 2.6
    }
    pGeo.attributes.position.needsUpdate = true
    renderer.render(scene, camera)
    raf = running ? requestAnimationFrame(frame) : 0
  }
  /** Runs the render loop only while the jar is on screen. */
  function setActive(on) {
    if (!alive || on === running) return
    running = on
    if (on) {
      last = performance.now()
      raf = requestAnimationFrame(frame)
    } else cancelAnimationFrame(raf)
  }
  setActive(true)

  function screenOf(star) {
    const r = canvas.getBoundingClientRect()
    const v = star.mesh.position.clone().project(camera)
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height }
  }

  /** Star size follows the crowd: fewer stars are drawn bigger so the jar never looks empty. */
  function setCrowd(count) {
    sizeFactor = Math.min(1.45, Math.max(0.65, Math.cbrt(115 / Math.max(1, count))))
    return sizeFactor
  }
  function setMotion(on) {
    motion = on
  }
  /** Drops every pending star at once and lets the pile settle without animating it. */
  function settle(steps = 260) {
    while (spawnQueue.length) spawnQueue.shift().spawn()
    if (fillHeld) {
      fillHeld = false
      lidUsers = Math.max(0, lidUsers - 1)
    }
    for (let i = 0; i < steps; i++) {
      phys.step(1 / 60)
      keepInside()
    }
    syncMeshes(performance.now(), 0)
  }
  /** Removes a star from the jar (or from the reading spot) with a short shrink. */
  function dismiss(star) {
    const index = stars.indexOf(star)
    if (index < 0) return Promise.resolve()
    star.state = 'gone'
    if (star.body) {
      phys.removeBody(star.body)
      star.body = null
    }
    if (hover === star) hover = null
    const s0 = star.mesh.scale.x
    return tween(ms(450), (t) => star.mesh.scale.setScalar(Math.max(0.001, s0 * (1 - t))), ease.inOut).then(() => {
      world.remove(star.mesh)
      star.ownMat?.dispose()
      const at = stars.indexOf(star)
      if (at >= 0) stars.splice(at, 1)
    })
  }
  function dispose() {
    alive = false
    running = false
    cancelAnimationFrame(raf)
    removeEventListener('pointermove', onLook)
    scene.traverse((object) => {
      if (object.geometry) object.geometry.dispose()
      const materials = object.material ? [].concat(object.material) : []
      for (const material of materials) {
        for (const key of ['map', 'bumpMap', 'envMap']) material[key]?.dispose?.()
        material.dispose()
      }
    })
    for (const material of shared.values()) material.dispose()
    scene.environment?.dispose()
    pmrem.dispose()
    renderer.dispose()
  }

  return { screenOf, stars, addStar, flyOut, returnToJar, spawnHeld, shake, pick, setHover, resize, setCrowd, setMotion, settle, dismiss, setActive, dispose }
}
