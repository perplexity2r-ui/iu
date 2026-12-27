import * as THREE from 'three'
import { MAT, housePalettes, houseWallMat, clothMat, stripesTexture, noteTexture, labelSprite, radialTexture, moonTexture } from './textures.js'
import { AudioEngine } from './audio.js'
import './style.css'

/* ============================================================
   ЗВЕЗДА НАД СНЕЖНОГОРСКОМ — новогодний 3D-квест.
   Главы: игрушки → снеговик Беляш → фонари → ноты карусели → Звезда.
   ============================================================ */
const canvas = document.querySelector('#scene')
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
renderer.setSize(innerWidth, innerHeight)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.22

const scene = new THREE.Scene()
scene.fog = new THREE.FogExp2(0x1b2b47, 0.0072)
const camera = new THREE.PerspectiveCamera(56, innerWidth / innerHeight, 0.1, 600)
camera.position.set(0, 6, 18)

const hemi = new THREE.HemisphereLight(0x9db8ff, 0x44557a, 0.85); scene.add(hemi)
const moonLight = new THREE.DirectionalLight(0xbdd2ff, 1.15)
moonLight.position.set(-34, 48, -28); moonLight.castShadow = true
moonLight.shadow.mapSize.set(2048, 2048)
moonLight.shadow.camera.left = -58; moonLight.shadow.camera.right = 58
moonLight.shadow.camera.top = 58; moonLight.shadow.camera.bottom = -58
moonLight.shadow.camera.far = 160; moonLight.shadow.bias = -0.0006
scene.add(moonLight, moonLight.target)
const warmAmb = new THREE.PointLight(0xffb45e, 18, 30, 1.8); warmAmb.position.set(0, 5, 6); scene.add(warmAmb)

const rand = (a, b) => a + Math.random() * (b - a)
const pick = (a) => a[Math.floor(Math.random() * a.length)]
const clamp = THREE.MathUtils.clamp
const V3 = (x, y, z) => new THREE.Vector3(x, y, z)
const easeOutCubic = (k) => 1 - Math.pow(1 - k, 3)
const easeInOut = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2)
const easeOutBack = (k) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2) }
function angleLerp(a, b, t) {
  let d = (b - a) % (Math.PI * 2)
  if (d > Math.PI) d -= Math.PI * 2
  if (d < -Math.PI) d += Math.PI * 2
  return a + d * t
}

/* ---------- коллизии, эффекты, твины ---------- */
const colliders = []
const addCollider = (x, z, r) => colliders.push({ x, z, r })

const tweens = []
function addTween(dur, update, { delay = 0, ease = easeOutCubic, done = null } = {}) {
  tweens.push({ t: -delay, dur, update, ease, done })
}
function updateTweens(dt) {
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i]; tw.t += dt
    if (tw.t < 0) continue
    const k = clamp(tw.t / tw.dur, 0, 1)
    tw.update(tw.ease(k))
    if (k >= 1) { tweens.splice(i, 1); tw.done && tw.done() }
  }
}
const glowTex = radialTexture()
const softTex = radialTexture('rgba(255,255,255,0.95)', 'rgba(255,255,255,0)')
function makeGlow(color, scale, opacity = 0.85) {
  const m = new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending })
  const s = new THREE.Sprite(m); s.scale.set(scale, scale, 1); return s
}
const bursts = []
function spawnBurst(pos, color = 0xffd977, n = 26, speed = 3.2, life = 0.95, size = 0.2, gravity = -2.2) {
  const geo = new THREE.BufferGeometry()
  const p = new Float32Array(n * 3); const vel = []
  for (let i = 0; i < n; i++) {
    p.set([pos.x, pos.y, pos.z], i * 3)
    const th = rand(0, Math.PI * 2), ph = Math.acos(rand(-1, 1)), sp = speed * rand(0.35, 1)
    vel.push(V3(Math.sin(ph) * Math.cos(th) * sp, Math.abs(Math.cos(ph)) * sp + speed * 0.25, Math.sin(ph) * Math.sin(th) * sp))
  }
  geo.setAttribute('position', new THREE.BufferAttribute(p, 3))
  const mat = new THREE.PointsMaterial({ color, size, map: softTex, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending })
  const pts = new THREE.Points(geo, mat); scene.add(pts)
  bursts.push({ pts, vel, t: 0, life, gravity })
}
function updateBursts(dt) {
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i]; b.t += dt
    const arr = b.pts.geometry.attributes.position.array
    for (let j = 0; j < b.vel.length; j++) {
      const v = b.vel[j]; v.y += b.gravity * dt; v.multiplyScalar(1 - dt * 0.55)
      arr[j * 3] += v.x * dt; arr[j * 3 + 1] += v.y * dt; arr[j * 3 + 2] += v.z * dt
    }
    b.pts.geometry.attributes.position.needsUpdate = true
    b.pts.material.opacity = Math.max(0, 1 - b.t / b.life)
    if (b.t >= b.life) { scene.remove(b.pts); b.pts.geometry.dispose(); b.pts.material.dispose(); bursts.splice(i, 1) }
  }
}
function popIn(obj, baseScale = 1) {
  obj.scale.setScalar(0.01)
  addTween(0.55, (k) => obj.scale.setScalar(Math.max(0.01, baseScale * k)), { ease: easeOutBack })
}

/* ---------- небо ---------- */
{
  const sky = new THREE.Mesh(new THREE.SphereGeometry(240, 32, 16), MAT.sky); scene.add(sky)
  const moon = new THREE.Mesh(new THREE.PlaneGeometry(30, 30),
    new THREE.MeshBasicMaterial({ map: moonTexture(), transparent: true, fog: false }))
  moon.position.set(-86, 84, -168); moon.lookAt(0, 12, 0); scene.add(moon)
  const mg = makeGlow(0xfff2c0, 78, 0.5); mg.position.copy(moon.position); scene.add(mg)
  // звёзды поверх купола
  const n = 650, pos = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    const th = rand(0, Math.PI * 2), ph = rand(0.08, 1.25), R = 225
    pos.set([Math.sin(ph) * Math.cos(th) * R, Math.cos(ph) * R, Math.sin(ph) * Math.sin(th) * R], i * 3)
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.7, sizeAttenuation: false, transparent: true, opacity: 0.85, fog: false })))
  // полярное сияние
  const aurTex = radialTexture('rgba(120,255,190,0.85)', 'rgba(120,255,190,0)')
  const aur = new THREE.Mesh(new THREE.PlaneGeometry(260, 46),
    new THREE.MeshBasicMaterial({ map: aurTex, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }))
  aur.position.set(20, 74, -190); aur.rotation.z = 0.1; scene.add(aur)
  window.__aur = aur
}

/* ---------- земля и дорожки ---------- */
{
  const ground = new THREE.Mesh(new THREE.CircleGeometry(78, 48), MAT.snow)
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground)
  const outer = new THREE.Mesh(new THREE.CircleGeometry(240, 32),
    new THREE.MeshStandardMaterial({ color: 0x2a3d63, roughness: 1 }))
  outer.rotation.x = -Math.PI / 2; outer.position.y = -0.08; scene.add(outer)
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(11.5, 40), MAT.path)
  plaza.rotation.x = -Math.PI / 2; plaza.position.y = 0.02; plaza.receiveShadow = true; scene.add(plaza)
  const pathGeo = new THREE.PlaneGeometry(4.6, 36)
  const mkPath = (x, z, ry) => {
    const p = new THREE.Mesh(pathGeo, MAT.path)
    p.rotation.x = -Math.PI / 2; p.rotation.z = ry; p.position.set(x, 0.015, z); p.receiveShadow = true; scene.add(p)
  }
  mkPath(0, 26, 0); mkPath(0, -26, 0); mkPath(26, 0, Math.PI / 2); mkPath(-26, 0, Math.PI / 2)
  // искры на снегу
  const n = 420, pos = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) { const a = rand(0, 6.28), r = rand(2, 56); pos.set([Math.cos(a) * r, 0.06, Math.sin(a) * r], i * 3) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const sparkles = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xfff3cf, size: 0.14, map: softTex, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }))
  scene.add(sparkles); window.__snowSparkle = sparkles
}

/* ---------- снегопад ---------- */
const SNOW_N = 1500
const snowPos = new Float32Array(SNOW_N * 3); const snowVel = new Float32Array(SNOW_N * 2)
for (let i = 0; i < SNOW_N; i++) {
  snowPos.set([rand(-65, 65), rand(0, 42), rand(-65, 65)], i * 3)
  snowVel.set([rand(1.2, 3.2), rand(0.7, 2.2)], i * 2)
}
const snowGeo = new THREE.BufferGeometry(); snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3))
const snowfall = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.32, map: softTex, transparent: true, opacity: 0.9, depthWrite: false }))
scene.add(snowfall)
function updateSnowfall(dt, t) {
  const arr = snowGeo.attributes.position.array
  for (let i = 0; i < SNOW_N; i++) {
    arr[i * 3 + 1] -= snowVel[i * 2 + 1] * dt
    arr[i * 3] += (snowVel[i * 2] + Math.sin(t * 0.8 + i) * 0.5) * dt
    if (arr[i * 3 + 1] < 0) arr[i * 3 + 1] = 42
    if (arr[i * 3] > 66) arr[i * 3] = -66
  }
  snowGeo.attributes.position.needsUpdate = true
}

/* ---------- помощники построек ---------- */
const smokeEmitters = []
const shutterMat = clothMat('#3d6b66', ['#4d837c', '#315852', '#5d968d'], 500)
function shadowify(group) {
  group.traverse((o) => { if (o.isMesh && !o.userData.noShadow) { o.castShadow = true; o.receiveShadow = true } })
}
function starShape(R = 1, r = 0.45) {
  const s = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? R : r, a = (i / 10) * Math.PI * 2 - Math.PI / 2
    const px = Math.cos(a) * rad, py = Math.sin(a) * rad
    i === 0 ? s.moveTo(px, py) : s.lineTo(px, py)
  }
  s.closePath(); return s
}
function makeStar(R, mat) {
  const geo = new THREE.ExtrudeGeometry(starShape(R, R * 0.48), { depth: R * 0.34, bevelEnabled: true, bevelThickness: R * 0.08, bevelSize: R * 0.08, bevelSegments: 1 })
  geo.center()
  return new THREE.Mesh(geo, mat)
}
function prismRoof(w, h, d) {
  const s = new THREE.Shape()
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath()
  const geo = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false })
  geo.translate(0, 0, -d / 2)
  return geo
}
function giftBox(size, colorHex) {
  const g = new THREE.Group()
  const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.5 })
  const box = new THREE.Mesh(new THREE.BoxGeometry(size, size * 0.78, size), mat); box.position.y = size * 0.39; g.add(box)
  const rib = new THREE.MeshStandardMaterial({ color: 0xf5d78a, roughness: 0.35, metalness: 0.5 })
  const r1 = new THREE.Mesh(new THREE.BoxGeometry(size * 1.02, size * 0.8, size * 0.18), rib); r1.position.y = size * 0.39; g.add(r1)
  const r2 = new THREE.Mesh(new THREE.BoxGeometry(size * 0.18, size * 0.8, size * 1.02), rib); r2.position.y = size * 0.39; g.add(r2)
  const bow = new THREE.Mesh(new THREE.TorusGeometry(size * 0.16, size * 0.055, 8, 16), rib); bow.rotation.x = Math.PI / 2.4; bow.position.y = size * 0.82; g.add(bow)
  return g
}

/* ---------- дома ---------- */
function makeHouse(palette, w = 7, h = 4.2, d = 5.6) {
  const g = new THREE.Group()
  const wall = houseWallMat(palette)
  const base = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wall); base.position.y = h / 2; g.add(base)
  // снежный цоколь
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.5, d + 0.3), MAT.snowPile); plinth.position.y = 0.22; g.add(plinth)
  const roofH = rand(2.2, 3.0)
  const roof = new THREE.Mesh(prismRoof(w + 1.2, roofH, d + 1.1), MAT.snowRoof); roof.position.y = h; g.add(roof)
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, d + 1.2), MAT.woodDark); ridge.position.y = h + roofH; g.add(ridge)
  // фронтон
  const tri = new THREE.Shape(); tri.moveTo(-w / 2, 0); tri.lineTo(w / 2, 0); tri.lineTo(0, roofH - 0.15); tri.closePath()
  const gable = new THREE.Mesh(new THREE.ShapeGeometry(tri), wall); gable.position.set(0, h, d / 2 + 0.01); g.add(gable)
  const attic = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), MAT.windowLit); attic.position.set(0, h + roofH * 0.42, d / 2 + 0.05); attic.userData.noShadow = true; g.add(attic)
  // дымовая труба
  const chim = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.7, 0.7), MAT.stone); chim.position.set(w * 0.27, h + roofH * 0.78, 0); g.add(chim)
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, 0.92), MAT.snowPile); cap.position.set(w * 0.27, h + roofH * 0.78 + 0.92, 0); g.add(cap)
  smokeEmitters.push({ parent: g, local: V3(w * 0.27, h + roofH * 0.78 + 1.1, 0) })
  // дверь + венок
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.25, 0.14), MAT.woodDark); door.position.set(-w * 0.24, 1.12, d / 2 + 0.05); g.add(door)
  const step = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.22, 0.7), MAT.snowPile); step.position.set(-w * 0.24, 0.11, d / 2 + 0.4); g.add(step)
  const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.1, 8, 18), MAT.pineDark); wreath.position.set(-w * 0.24, 1.55, d / 2 + 0.16); g.add(wreath)
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), MAT.gold); knob.position.set(-w * 0.24 + 0.38, 1.05, d / 2 + 0.16); g.add(knob)
  // окна с рамами и ставнями
  const win = (x, y, z, ry) => {
    const wg = new THREE.Group()
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.3, 0.1), MAT.woodDark); wg.add(frame)
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 1.08), MAT.windowLit); glass.position.z = 0.06; glass.userData.noShadow = true; wg.add(glass)
    const barV = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.08, 0.04), MAT.woodDark); barV.position.z = 0.08; wg.add(barV)
    const barH = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.07, 0.04), MAT.woodDark); barH.position.z = 0.08; wg.add(barH)
    const shL = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.25, 0.06), shutterMat); shL.position.set(-0.74, 0, 0.02); wg.add(shL)
    const sh2 = shL.clone(); sh2.position.x = 0.74; wg.add(sh2)
    const sill = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.14, 0.2), MAT.snowPile); sill.position.set(0, -0.72, 0.06); wg.add(sill)
    wg.position.set(x, y, z); wg.rotation.y = ry; g.add(wg)
  }
  win(w * 0.26, 1.7, d / 2 + 0.04, 0); win(w * 0.26, 3.15, d / 2 + 0.04, 0); win(-w * 0.3, 3.15, d / 2 + 0.04, 0)
  win(w / 2 + 0.04, 2.2, 0, Math.PI / 2); win(-w / 2 - 0.04, 2.2, 0, -Math.PI / 2)
  // сосульки
  for (let i = 0; i < 6; i++) {
    const ic = new THREE.Mesh(new THREE.ConeGeometry(0.05, rand(0.3, 0.7), 6), MAT.frost)
    ic.rotation.x = Math.PI; ic.position.set(-w / 2 + 0.5 + i * (w - 1) / 5, h - 0.2, d / 2 + 0.55); ic.userData.noShadow = true; g.add(ic)
  }
  shadowify(g)
  return g
}
{
  const spots = [
    [22, 42], [52, 44], [82, 40], [112, 44], [142, 41], [168, 42],
    [-24, 43], [-52, 41], [-80, 45], [-108, 42], [-138, 44], [-162, 41],
  ]
  spots.forEach(([deg, r], i) => {
    const a = THREE.MathUtils.degToRad(deg)
    const x = Math.sin(a) * r, z = Math.cos(a) * r
    const house = makeHouse(housePalettes[i % housePalettes.length], rand(6.4, 8.2), rand(3.9, 4.8), rand(5.2, 6.2))
    house.position.set(x, 0, z); house.lookAt(0, 0, 0); house.rotateY(rand(-0.06, 0.06))
    scene.add(house); addCollider(x, z, 5.2)
  })
}

/* ---------- часовая башня ---------- */
{
  const g = new THREE.Group()
  const wall = houseWallMat(housePalettes[3])
  const body = new THREE.Mesh(new THREE.BoxGeometry(7, 13, 7), wall); body.position.y = 6.5; g.add(body)
  const belt = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.6, 7.5), MAT.snowPile); belt.position.y = 9.4; g.add(belt)
  const belt2 = belt.clone(); belt2.position.y = 13.1; g.add(belt2)
  const top = new THREE.Mesh(new THREE.BoxGeometry(5.4, 3, 5.4), wall); top.position.y = 14.6; g.add(top)
  const spire = new THREE.Mesh(new THREE.ConeGeometry(4.2, 6.5, 4), MAT.pineDark); spire.rotation.y = Math.PI / 4; spire.position.y = 19.2; g.add(spire)
  const spireSnow = new THREE.Mesh(new THREE.ConeGeometry(4.35, 2.2, 4), MAT.snowRoof); spireSnow.rotation.y = Math.PI / 4; spireSnow.position.y = 17.6; g.add(spireSnow)
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 12), MAT.gold); finial.position.y = 22.7; g.add(finial)
  // часы смотрят на площадь
  const clockG = new THREE.Group()
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.18, 10, 32), MAT.gold); clockG.add(rim)
  const face = new THREE.Mesh(new THREE.CircleGeometry(1.7, 32), new THREE.MeshStandardMaterial({ color: 0xf7ecd2, emissive: 0xffe1a0, emissiveIntensity: 0.55 }))
  face.position.z = 0.02; face.userData.noShadow = true; clockG.add(face)
  const handMat = new THREE.MeshBasicMaterial({ color: 0x2b2118 })
  const h1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.05, 0.05), handMat); h1.position.set(0.35, 0.3, 0.08); h1.rotation.z = -0.9; clockG.add(h1)
  const h2 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.45, 0.05), handMat); h2.position.set(-0.1, 0.55, 0.08); h2.rotation.z = 0.12; clockG.add(h2)
  clockG.position.set(0, 14.6, 2.75); g.add(clockG)
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.7, 3.2, 0.16), MAT.woodDark); door.position.set(0, 1.6, 3.55); g.add(door)
  const lamp = makeGlow(0xffc266, 3.2, 0.55); lamp.position.set(0, 3.8, 3.9); g.add(lamp)
  g.position.set(-24, 0, -27); g.lookAt(0, 0, 0); shadowify(g); scene.add(g)
  addCollider(-24, -27, 5)
}

/* ---------- сосны ---------- */
function makePine(s = 1) {
  const g = new THREE.Group()
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * s, 0.26 * s, 1.4 * s, 8), MAT.trunk); trunk.position.y = 0.7 * s; g.add(trunk)
  const tiers = [[1.7, 2.6, 1.7], [1.3, 2.2, 3.0], [0.9, 1.9, 4.2], [0.5, 1.4, 5.3]]
  tiers.forEach(([r, h, y], i) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r * s, h * s, 10), i % 2 ? MAT.pineDark : MAT.pine)
    cone.position.y = y * s; g.add(cone)
    const snowRing = new THREE.Mesh(new THREE.ConeGeometry(r * 0.82 * s, h * 0.32 * s, 10), MAT.snowPile)
    snowRing.position.y = (y - h * 0.18) * s; snowRing.userData.noShadow = true; g.add(snowRing)
  })
  shadowify(g)
  return g
}
{
  let planted = 0, guard = 0
  const keepOut = [[0, 0, 15], [15, -9, 7], [-15, -11, 8], [12, 5, 6], [-12, 12, 6], [-9, -17, 6], [23, 9, 5], [-5, -25, 5], [13, 14, 4], [-13, 14, 4], [14, -15, 4], [-14, -16, 4]]
  while (planted < 30 && guard++ < 400) {
    const a = rand(0, Math.PI * 2), r = rand(20, 60)
    const x = Math.cos(a) * r, z = Math.sin(a) * r
    if (Math.abs(x) < 4.5 || Math.abs(z) < 4.5) continue
    if (keepOut.some(([kx, kz, kr]) => (x - kx) ** 2 + (z - kz) ** 2 < kr * kr)) continue
    const s = rand(0.8, 1.7)
    const pine = makePine(s); pine.position.set(x, 0, z); pine.rotation.y = rand(0, 6)
    scene.add(pine); addCollider(x, z, 0.8 * s); planted++
  }
  // пара нарядных сосен у площади
  [[-10.5, -6.5], [10.5, 7.5]].forEach(([x, z]) => {
    const p = makePine(1.25); p.position.set(x, 0, z); scene.add(p); addCollider(x, z, 1)
  })
}
/* ---------- главная ёлка ---------- */
const treeBulbs = []      // {mat, color, t}
const treeOrnaments = []  // материалы шаров
const STAR_POS = V3(0, 11.1, 0)
let starGroup, starLight, treeLight, starGlow
{
  const g = new THREE.Group()
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.85, 2.2, 10), MAT.trunk); trunk.position.y = 1.1; g.add(trunk)
  const tiers = [[4.4, 3.6, 3.1], [3.5, 3.2, 5.1], [2.6, 2.9, 7.0], [1.7, 2.6, 8.8], [0.9, 1.8, 10.2]]
  tiers.forEach(([r, h, y]) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 14), MAT.pine); cone.position.y = y; g.add(cone)
    const snowBand = new THREE.Mesh(new THREE.ConeGeometry(r * 0.8, h * 0.3, 14), MAT.snowPile)
    snowBand.position.y = y - h * 0.16; snowBand.userData.noShadow = true; g.add(snowBand)
  })
  // золотая мишура-кольца
  [[3.4, 3.4], [2.7, 5.2], [1.9, 7.1], [1.1, 9.0]].forEach(([r, y]) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.07, 8, 40), MAT.gold)
    ring.rotation.x = Math.PI / 2; ring.position.y = y; g.add(ring)
  })
  // спираль гирлянды (загорается в финале от макушки к низу)
  const bulbCols = [0xffb347, 0xff5a4e, 0x6fd3ff, 0xff8ac2, 0x9fe870, 0xffe066]
  for (let i = 0; i < 110; i++) {
    const t = i / 109
    const y = 1.7 + t * 8.6
    const r = 4.35 - 3.55 * ((y - 1.2) / 8.8) + 0.3
    const a = t * Math.PI * 2 * 5.2
    const col = new THREE.Color(pick(bulbCols))
    const mat = new THREE.MeshStandardMaterial({ color: col.clone().multiplyScalar(0.32), emissive: col, emissiveIntensity: 0.06, roughness: 0.4 })
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), mat)
    bulb.position.set(Math.cos(a) * r, y, Math.sin(a) * r); bulb.userData.noShadow = true
    g.add(bulb); treeBulbs.push({ mat, color: col, t })
  }
  // игрушки на ёлке
  const ornCols = [0xd63c2e, 0xe8b64c, 0x2e8fd6, 0x3fae6a, 0xb45fd0]
  for (let i = 0; i < 42; i++) {
    const t = Math.random(), y = 1.9 + t * 8.2
    const r = (4.35 - 3.55 * ((y - 1.2) / 8.8)) + 0.32
    const a = rand(0, Math.PI * 2)
    const col = pick(ornCols)
    const mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.22, metalness: 0.35, emissive: col, emissiveIntensity: 0.08 })
    const orn = new THREE.Mesh(new THREE.SphereGeometry(rand(0.15, 0.27), 14, 12), mat)
    orn.position.set(Math.cos(a) * r, y, Math.sin(a) * r); orn.userData.noShadow = true
    g.add(orn); treeOrnaments.push(mat)
  }
  // подарки под ёлкой (пара заранее, остальные — в финале)
  const giftCols = [0xc23b2e, 0x2e7fc2, 0x3f9e5f, 0xd6a02e, 0x8a4fb8]
  for (let i = 0; i < 5; i++) {
    const a = rand(0, Math.PI * 2), r = rand(3.4, 4.3)
    const gift = giftBox(rand(0.55, 0.85), pick(giftCols))
    gift.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); gift.rotation.y = rand(0, 3); g.add(gift)
  }
  // звезда (появляется в финале)
  starGroup = new THREE.Group()
  const starMesh = makeStar(1.15, new THREE.MeshStandardMaterial({ color: 0xffc63e, emissive: 0xffa812, emissiveIntensity: 1.6, roughness: 0.25, metalness: 0.6 }))
  starGroup.add(starMesh)
  starGlow = makeGlow(0xffd977, 7, 0.9); starGroup.add(starGlow)
  starGroup.position.copy(STAR_POS); starGroup.scale.setScalar(0.001); starGroup.visible = false
  g.add(starGroup)
  shadowify(g); scene.add(g)
  starLight = new THREE.PointLight(0xffc63e, 0, 52, 1.6); starLight.position.copy(STAR_POS).y += 0.4; scene.add(starLight)
  treeLight = new THREE.PointLight(0xffc98a, 14, 26, 1.7); treeLight.position.set(0, 4.5, 3.5); scene.add(treeLight)
  addCollider(0, 0, 2.4)
  window.__treeGroup = g
}
/* ограда вокруг ёлки с проходом с юго-востока */
{
  const R = 5.4, postGeo = new THREE.BoxGeometry(0.16, 1.15, 0.16)
  const posts = []
  for (let a = 0; a < Math.PI * 2; a += (Math.PI * 2) / 26) {
    let deg = a; if (deg > Math.PI) deg -= Math.PI * 2
    if (deg > 0.2 && deg < 1.35) continue // проход к Деду Морозу
    const x = Math.sin(a) * R, z = Math.cos(a) * R
    const post = new THREE.Mesh(postGeo, MAT.woodDark); post.position.set(x, 0.57, z); post.castShadow = true; scene.add(post)
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), MAT.snowPile); knob.position.set(x, 1.2, z); scene.add(knob)
    posts.push([x, z])
    addCollider(x, z, 0.42)
  }
  for (let i = 0; i < posts.length - 1; i++) {
    const [x1, z1] = posts[i], [x2, z2] = posts[i + 1]
    if (Math.hypot(x2 - x1, z2 - z1) > 2) continue
    [0.5, 0.92].forEach((y) => {
      const len = Math.hypot(x2 - x1, z2 - z1)
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, len), MAT.woodDark)
      rail.position.set((x1 + x2) / 2, y, (z1 + z2) / 2); rail.rotation.y = Math.atan2(x2 - x1, z2 - z1); scene.add(rail)
    })
  }
}

/* ---------- фонари ---------- */
const lanterns = [] // {group, glassMat, light, lit, pos}
function makeLamppost(quest = false) {
  const g = new THREE.Group()
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.42, 0.6, 10), MAT.metalDark); base.position.y = 0.3; g.add(base)
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 2.9, 8), MAT.metalDark); pole.position.y = 1.95; g.add(pole)
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.045, 8, 14), MAT.gold); collar.rotation.x = Math.PI / 2; collar.position.y = 2.5; g.add(collar)
  const glassMat = quest
    ? new THREE.MeshStandardMaterial({ color: 0x9fb6c9, emissive: 0x6f87a8, emissiveIntensity: 0.18, roughness: 0.3 })
    : new THREE.MeshStandardMaterial({ color: 0xffc98a, emissive: 0xff9d2e, emissiveIntensity: 1.9, roughness: 0.4 })
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.58, 0.44), glassMat); glass.position.y = 3.55; glass.userData.noShadow = true; g.add(glass)
  const frameT = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.56), MAT.metalDark); frameT.position.y = 3.88; g.add(frameT)
  const frameB = frameT.clone(); frameB.position.y = 3.22; g.add(frameB)
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.42, 4), MAT.metalDark); cap.rotation.y = Math.PI / 4; cap.position.y = 4.12; g.add(cap)
  const snowCap = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.24, 4), MAT.snowPile); snowCap.rotation.y = Math.PI / 4; snowCap.position.y = 4.24; snowCap.userData.noShadow = true; g.add(snowCap)
  const fin = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), MAT.gold); fin.position.y = 4.42; g.add(fin)
  const glow = makeGlow(quest ? 0xffc266 : 0xffb45e, quest ? 0.1 : 2.6, quest ? 0 : 0.5); glow.position.y = 3.55; g.add(glow)
  shadowify(g)
  let light = null
  if (quest) { light = new THREE.PointLight(0xffb45e, 0, 17, 1.7); light.position.y = 3.55; g.add(light) }
  return { group: g, glassMat, light, glow }
}
{
  const questSpots = [[13, 14], [-13, 14], [14, -15], [-14, -16]]
  questSpots.forEach(([x, z]) => {
    const L = makeLamppost(true); L.group.position.set(x, 0, z); scene.add(L.group)
    lanterns.push({ ...L, lit: false, pos: V3(x, 0, z) }); addCollider(x, z, 0.45)
  })
  const decorSpots = [[6.2, 6.2], [-6.2, 6.2], [0, -13.5], [-11, 0], [11, 0], [4, -20], [-4, 20], [20, 4], [-20, -4]]
  decorSpots.forEach(([x, z]) => {
    const L = makeLamppost(false); L.group.position.set(x, 0, z); scene.add(L.group); addCollider(x, z, 0.45)
  })
}

/* ---------- фонтан ---------- */
const FOUNTAIN_POS = V3(15, 0, -9)
{
  const g = new THREE.Group()
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.4, 1.0, 18), MAT.stone); basin.position.y = 0.5; g.add(basin)
  const rim = new THREE.Mesh(new THREE.TorusGeometry(3.05, 0.24, 10, 28), MAT.snowPile); rim.rotation.x = Math.PI / 2; rim.position.y = 1.02; g.add(rim)
  const iceDisc = new THREE.Mesh(new THREE.CircleGeometry(2.85, 24), MAT.ice); iceDisc.rotation.x = -Math.PI / 2; iceDisc.position.y = 0.92; g.add(iceDisc)
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.45, 1.9, 10), MAT.stone); pillar.position.y = 1.4; g.add(pillar)
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.5, 0.4, 14), MAT.stone); bowl.position.y = 2.45; g.add(bowl)
  const bowlIce = new THREE.Mesh(new THREE.CircleGeometry(1.02, 18), MAT.ice); bowlIce.rotation.x = -Math.PI / 2; bowlIce.position.y = 2.66; g.add(bowlIce)
  const spike = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.1, 8), MAT.ice); spike.position.y = 3.1; g.add(spike)
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2
    const ic = new THREE.Mesh(new THREE.ConeGeometry(0.07, rand(0.35, 0.7), 6), MAT.frost)
    ic.rotation.x = Math.PI; ic.position.set(Math.cos(a) * 2.9, 0.85, Math.sin(a) * 2.9); ic.userData.noShadow = true; g.add(ic)
  }
  g.position.copy(FOUNTAIN_POS); shadowify(g); scene.add(g); addCollider(FOUNTAIN_POS.x, FOUNTAIN_POS.z, 3.5)
}

/* ---------- карусель ---------- */
const CAROUSEL_POS = V3(-15, 0, -11)
let carouselTop, carouselBulbs = []
{
  const g = new THREE.Group()
  const platform = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.5, 0.4, 20), MAT.woodDark); platform.position.y = 0.2; g.add(platform)
  const platSnow = new THREE.Mesh(new THREE.TorusGeometry(3.3, 0.14, 8, 28), MAT.snowPile); platSnow.rotation.x = Math.PI / 2; platSnow.position.y = 0.42; g.add(platSnow)
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 3.6, 12), clothMat('#b03a2c', ['#c44a3a', '#9c3024', '#d45a44'], 400)); pole.position.y = 2.1; g.add(pole)
  carouselTop = new THREE.Group(); g.add(carouselTop)
  const canopyTex = stripesTexture(['#b03a2c', '#f3e3c0']); canopyTex.repeat.set(6, 1)
  const canopyMat = new THREE.MeshStandardMaterial({ map: canopyTex, roughness: 0.85, bumpMap: canopyTex, bumpScale: 0.3 })
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(3.9, 1.9, 20, 1, true), canopyMat); canopy.position.y = 4.35; carouselTop.add(canopy)
  const canopySnow = new THREE.Mesh(new THREE.ConeGeometry(2.2, 1.05, 20, 1, true), MAT.snowPile); canopySnow.position.y = 4.95; canopySnow.userData.noShadow = true; carouselTop.add(canopySnow)
  const valance = new THREE.Mesh(new THREE.CylinderGeometry(3.88, 3.88, 0.5, 20, 1, true), canopyMat); valance.position.y = 3.55; carouselTop.add(valance)
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2
    const mat = new THREE.MeshStandardMaterial({ color: 0xffc266, emissive: 0xff9d2e, emissiveIntensity: 1.4, roughness: 0.4 })
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), mat)
    b.position.set(Math.cos(a) * 3.88, 3.28, Math.sin(a) * 3.88); b.userData.noShadow = true
    carouselTop.add(b); carouselBulbs.push(mat)
  }
  const crown = makeStar(0.55, MAT.gold); crown.position.y = 5.55; carouselTop.add(crown)
  const horseCols = [0xd66a4e, 0x4e8fd6, 0x62b47a, 0xe0aa44, 0xb45fae, 0xe8e0cc]
  const horses = []
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    const hg = new THREE.Group()
    const hmat = new THREE.MeshStandardMaterial({ color: horseCols[i], roughness: 0.6 })
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.85, 4, 10), hmat); body.rotation.z = Math.PI / 2; body.rotation.y = Math.PI / 2; hg.add(body)
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.7, 8), hmat); neck.position.set(0, 0.32, 0.55); neck.rotation.x = 0.6; hg.add(neck)
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.3, 0.62), hmat); head.position.set(0, 0.55, 0.78); head.rotation.x = 0.5; hg.add(head)
    const mane = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.55, 0.3), MAT.woodDark); mane.position.set(0, 0.42, 0.42); mane.rotation.x = 0.6; hg.add(mane)
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.13, 0.6, 8), MAT.woodDark); tail.position.set(0, 0.05, -0.72); tail.rotation.x = -0.7; hg.add(tail)
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.45), clothMat('#8a4a2c', ['#9a5a36', '#75401f'], 700)); saddle.position.y = 0.34; hg.add(saddle)
    ;[[0.16, 0.38], [-0.16, 0.38], [0.16, -0.38], [-0.16, -0.38]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.62, 6), hmat); leg.position.set(lx, -0.45, lz); hg.add(leg)
    })
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.6, 8), MAT.gold); hg.add(rod); rod.position.y = 0.9
    hg.position.set(Math.cos(a) * 2.7, 1.55, Math.sin(a) * 2.7); hg.rotation.y = -a
    carouselTop.add(hg); horses.push(hg)
  }
  carouselTop.userData.horses = horses
  g.position.copy(CAROUSEL_POS); shadowify(g); scene.add(g); addCollider(CAROUSEL_POS.x, CAROUSEL_POS.z, 3.8)
}

/* ---------- торговые лавки ---------- */
function makeStall(canopyCols) {
  const g = new THREE.Group()
  const counter = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.05, 1.2), MAT.woodDark); counter.position.y = 0.55; g.add(counter)
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 1.35), MAT.trunk); counterTop.position.y = 1.12; g.add(counterTop)
  ;[[-1.4, -0.5], [1.4, -0.5], [-1.4, 0.55], [1.4, 0.55]].forEach(([x, z]) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.5, 8), MAT.trunk); post.position.set(x, 1.25, z); g.add(post)
  })
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.1, 2.1), new THREE.MeshStandardMaterial({ map: stripesTexture(canopyCols), roughness: 0.9 }))
  canopy.position.set(0, 2.55, 0); canopy.rotation.x = -0.22; g.add(canopy)
  const garland = []
  for (let i = 0; i < 9; i++) {
    const gm = new THREE.MeshStandardMaterial({ color: pick([0xffb347, 0xff5a4e, 0x6fd3ff]), emissive: 0xff9d2e, emissiveIntensity: 0.9, roughness: 0.4 })
    const gb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), gm)
    gb.position.set(-1.5 + i * 0.375, 2.32 - Math.abs(i - 4) * -0.02, 1.05); gb.userData.noShadow = true; g.add(gb); garland.push(gm)
  }
  g.userData.garland = garland
  // товар: подарки и сладости
  const goods = [giftBox(0.5, 0xc23b2e), giftBox(0.42, 0x2e7fc2), giftBox(0.36, 0x3f9e5f)]
  goods[0].position.set(-1.05, 1.18, 0.15); goods[1].position.set(-0.45, 1.18, -0.2); goods[2].position.set(1.15, 1.18, 0.2)
  goods.forEach((b) => g.add(b))
  for (let i = 0; i < 5; i++) {
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.34, 10),
      new THREE.MeshStandardMaterial({ color: pick([0xffb347, 0xff6a8a, 0x7fd6a8, 0x6fb7ff]), roughness: 0.3, emissive: 0x331a08 }))
    jar.position.set(0.15 + i * 0.3, 1.35, -0.25); g.add(jar)
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 10), MAT.gold); lid.position.set(jar.position.x, 1.55, -0.25); g.add(lid)
  }
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.55, 0.8), MAT.trunk); crate.position.set(1.85, 0.28, 0.3); g.add(crate)
  const crateSnow = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.12, 0.86), MAT.snowPile); crateSnow.position.set(1.85, 0.62, 0.3); g.add(crateSnow)
  shadowify(g)
  return g
}
const stallGarlands = []
{
  const s1 = makeStall(['#b03a2c', '#f3e3c0']); s1.position.set(12.5, 0, 5); s1.rotation.y = -Math.PI / 2; scene.add(s1); addCollider(12.5, 5, 2.1); stallGarlands.push(s1.userData.garland)
  const s2 = makeStall(['#2e6b5a', '#f3e3c0']); s2.position.set(-12, 0, 12); s2.rotation.y = Math.PI / 2.3; scene.add(s2); addCollider(-12, 12, 2.1); stallGarlands.push(s2.userData.garland)
  const s3 = makeStall(['#3a5a9c', '#f3e3c0']); s3.position.set(-9, 0, -17); s3.rotation.y = 0.25; scene.add(s3); addCollider(-9, -17, 2.1); stallGarlands.push(s3.userData.garland)
}

/* ---------- скамейки, сугробы ---------- */
function makeBench() {
  const g = new THREE.Group()
  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.6), MAT.trunk); seat.position.y = 0.55; g.add(seat)
  const snowSeat = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.1, 0.62), MAT.snowPile); snowSeat.position.y = 0.66; g.add(snowSeat)
  const back = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.5, 0.1), MAT.trunk); back.position.set(0, 1.0, -0.32); back.rotation.x = 0.15; g.add(back)
  ;[[-0.9, 0.18], [0.9, 0.18], [-0.9, -0.18], [0.9, -0.18]].forEach(([x, z]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.55, 0.12), MAT.metalDark); leg.position.set(x, 0.28, z); g.add(leg)
  })
  shadowify(g); return g
}
{
  const benchSpots = [[-8.5, 10.5, Math.PI / 2], [8, 13.5, -Math.PI / 2], [-7, -14, 0.4], [7.5, -8, -0.5]]
  benchSpots.forEach(([x, z, ry]) => {
    const b = makeBench(); b.position.set(x, 0, z); b.rotation.y = ry; scene.add(b); addCollider(x, z, 1.3)
  })
  for (let i = 0; i < 26; i++) {
    const a = rand(0, Math.PI * 2), r = rand(8, 38)
    const pile = new THREE.Mesh(new THREE.SphereGeometry(rand(0.7, 1.9), 12, 10), MAT.snowPile)
    pile.scale.y = rand(0.32, 0.5); pile.position.set(Math.cos(a) * r, 0.05, Math.sin(a) * r)
    pile.receiveShadow = true; scene.add(pile)
  }
}

/* ---------- дым из труб ---------- */
const smokePuffs = []
scene.updateMatrixWorld(true)
{
  smokeEmitters.forEach((em, ei) => {
    for (let i = 0; i < 3; i++) {
      const m = new THREE.SpriteMaterial({ map: softTex, color: 0xcdd8ea, transparent: true, opacity: 0.35, depthWrite: false })
      const spr = new THREE.Sprite(m); scene.add(spr)
      smokePuffs.push({ spr, em, off: (ei * 0.37 + i / 3) % 1 })
    }
  })
}
function updateSmoke(t) {
  const wp = new THREE.Vector3()
  smokePuffs.forEach((p) => {
    const k = (t * 0.14 + p.off) % 1
    p.em.parent.localToWorld(wp.copy(p.em.local))
    p.spr.position.set(wp.x + Math.sin(t * 0.7 + p.off * 9) * 0.3 * k + k * 1.2, wp.y + k * 3.4, wp.z + k * 0.6)
    const s = 0.7 + k * 2.2; p.spr.scale.set(s, s, 1)
    p.spr.material.opacity = 0.32 * (1 - k) * Math.min(1, k * 6 + 0.2)
  })
}
/* ============================================================
   ПЕРСОНАЖИ
   ============================================================ */
const skinMat = clothMat('#f0bd94', ['#f6cfa8', '#e2ab7e', '#f9dcc0'], 800)
const hairMat = clothMat('#6b4426', ['#7d5230', '#59371e', '#8d6338'], 801)
const redCoatMat = clothMat('#b03a2c', ['#c44a38', '#9c3024', '#d45a44', '#8e2b20'], 802)
const blueRobeMat = clothMat('#2c4f9e', ['#3a63b8', '#24407e', '#4a74cc', '#1e3568', '#c99a3a'], 803)
const whiteFurMat = clothMat('#f2ede2', ['#ffffff', '#e6dfd0', '#f8f3e6'], 804)

function limb(r, len, mat) {
  const pivot = new THREE.Group()
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r, len, 8), mat)
  mesh.position.y = -len / 2; pivot.add(mesh)
  const hand = new THREE.Mesh(new THREE.SphereGeometry(r * 1.15, 10, 10), skinMat)
  hand.position.y = -len; pivot.add(hand)
  return { pivot, hand }
}
function makeLabel(text, y, parent, w = 2.6) {
  const s = labelSprite(text, w); s.position.y = y; parent.add(s); return s
}

/* ---------- Мира (игрок) ---------- */
const mira = { group: new THREE.Group(), walkPhase: 0, brushTip: null, armL: null, armR: null, boots: [], scarfTail: null }
{
  const g = mira.group
  const bootMat = clothMat('#4a2c18', ['#5a3820', '#3a2210'], 810)
  ;[-0.17, 0.17].forEach((x) => {
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.24, 0.34), bootMat); boot.position.set(x, 0.14, 0.04); g.add(boot); mira.boots.push(boot)
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), whiteFurMat); pom.position.set(x, 0.28, 0.2); g.add(pom)
  })
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.64, 0.95, 14), redCoatMat); skirt.position.y = 0.82; g.add(skirt)
  const trim = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.07, 8, 20), whiteFurMat); trim.rotation.x = Math.PI / 2; trim.position.y = 0.38; g.add(trim)
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.5, 6, 14), redCoatMat); torso.position.y = 1.38; g.add(torso)
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.06, 8, 18), MAT.gold); belt.rotation.x = Math.PI / 2; belt.position.y = 1.12; g.add(belt)
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.1, 10, 18), clothMat('#2e7d74', ['#3a968b', '#25665e', '#d6a02e'], 811))
  scarf.rotation.x = Math.PI / 2; scarf.position.y = 1.66; g.add(scarf)
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.55, 0.07), scarf.material); tail.position.set(0.14, 1.38, 0.34); tail.rotation.x = 0.2; g.add(tail); mira.scarfTail = tail
  // руки
  const armL = limb(0.1, 0.55, redCoatMat); armL.pivot.position.set(-0.4, 1.56, 0); g.add(armL.pivot); mira.armL = armL.pivot
  const armR = limb(0.1, 0.55, redCoatMat); armR.pivot.position.set(0.4, 1.56, 0); g.add(armR.pivot); mira.armR = armR.pivot
  // волшебная кисть в правой руке
  const brush = new THREE.Group()
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.62, 8), MAT.trunk); brush.add(handle)
  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.14, 8), MAT.gold); ferrule.position.y = 0.36; brush.add(ferrule)
  const tipMat = new THREE.MeshStandardMaterial({ color: 0xffd977, emissive: 0xffa812, emissiveIntensity: 1.6, roughness: 0.4 })
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.24, 8), tipMat); tip.position.y = 0.53; brush.add(tip)
  const tipGlow = makeGlow(0xffd977, 0.7, 0.7); tipGlow.position.y = 0.6; brush.add(tipGlow)
  mira.brushTip = tip
  brush.position.set(0, -0.62, 0.06); brush.rotation.x = 1.15; brush.rotation.z = -0.2
  armR.pivot.add(brush)
  // голова
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.31, 18, 16), skinMat); head.position.y = 1.98; g.add(head)
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.34, 18, 16), hairMat); hair.scale.set(1, 0.85, 1); hair.position.set(0, 2.1, -0.09); g.add(hair)
  const bun = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 12), hairMat); bun.position.set(0, 2.32, -0.28); g.add(bun)
  const beret = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.13, 18), clothMat('#7a2e4f', ['#8d3a5e', '#66263f'], 812))
  beret.position.set(0.05, 2.3, -0.02); beret.rotation.z = 0.16; g.add(beret)
  const pompom = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), MAT.gold); pompom.position.set(0.3, 2.38, 0); g.add(pompom)
  ;[-0.11, 0.11].forEach((x) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), MAT.coal); eye.position.set(x, 2.02, 0.285); eye.userData.noShadow = true; g.add(eye)
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshStandardMaterial({ color: 0xf29a8a, roughness: 0.8 }))
    cheek.scale.z = 0.4; cheek.position.set(x * 1.5, 1.92, 0.26); cheek.userData.noShadow = true; g.add(cheek)
  })
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), skinMat); nose.position.set(0, 1.96, 0.31); g.add(nose)
  // папка с холстами за спиной
  const satchel = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.62, 0.16), MAT.woodDark); satchel.position.set(-0.16, 1.3, -0.4); satchel.rotation.x = 0.12; g.add(satchel)
  ;[-0.08, 0.1].forEach((dx) => {
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.75, 8), whiteFurMat); roll.position.set(-0.16 + dx, 1.78, -0.42); roll.rotation.z = 0.15; g.add(roll)
  })
  shadowify(g)
  g.position.set(0, 0, 9.5); g.rotation.y = Math.PI // смотрим на ёлку (на север)
  scene.add(g)
}

/* ---------- Дед Мороз ---------- */
const DM_POS = V3(2.9, 0, 3.3)
const dedMoroz = { group: new THREE.Group(), armR: null, staffGlow: null, beard: null }
{
  const g = dedMoroz.group
  const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.82, 1.75, 16), blueRobeMat); robe.position.y = 0.9; g.add(robe)
  const hem = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.09, 8, 22), MAT.gold); hem.rotation.x = Math.PI / 2; hem.position.y = 0.12; g.add(hem)
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.08, 8, 20), MAT.gold); belt.rotation.x = Math.PI / 2; belt.position.y = 1.05; g.add(belt)
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.13, 10, 18), whiteFurMat); collar.rotation.x = Math.PI / 2; collar.position.y = 1.82; g.add(collar)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 18, 16), skinMat); head.position.y = 2.12; g.add(head)
  const beard = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.0, 14), whiteFurMat); beard.position.set(0, 1.68, 0.14); beard.rotation.x = Math.PI + 0.18; g.add(beard); dedMoroz.beard = beard
  const bpunkt = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 12), whiteFurMat); bpunkt.scale.set(1.3, 0.55, 0.7); bpunkt.position.set(0, 2.02, 0.26); g.add(bpunkt)
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), new THREE.MeshStandardMaterial({ color: 0xe88a7a, roughness: 0.6 })); nose.position.set(0, 2.1, 0.34); g.add(nose)
  ;[-0.12, 0.12].forEach((x) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), MAT.coal); eye.position.set(x, 2.24, 0.3); eye.userData.noShadow = true; g.add(eye)
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), new THREE.MeshStandardMaterial({ color: 0xf0a090, roughness: 0.8 })); cheek.scale.z = 0.4; cheek.position.set(x * 1.6, 2.08, 0.27); g.add(cheek)
  })
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.37, 0.5, 14), blueRobeMat); hat.position.set(0.04, 2.5, 0); hat.rotation.z = -0.12; g.add(hat)
  const brim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.1, 10, 18), whiteFurMat); brim.rotation.x = Math.PI / 2; brim.position.y = 2.3; g.add(brim)
  const pompom = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), whiteFurMat); pompom.position.set(0.16, 2.74, 0); g.add(pompom)
  const armL = limb(0.13, 0.6, blueRobeMat); armL.pivot.position.set(-0.52, 1.62, 0); armL.pivot.rotation.z = 0.35; armL.hand.material = new THREE.MeshStandardMaterial({ color: 0xb03a2c, roughness: 0.7 }); g.add(armL.pivot)
  const armR = limb(0.13, 0.6, blueRobeMat); armR.pivot.position.set(0.52, 1.62, 0); armR.pivot.rotation.z = -0.3; armR.pivot.rotation.x = -0.4; armR.hand.material = armL.hand.material; g.add(armR.pivot); dedMoroz.armR = armR.pivot
  // посох
  const staff = new THREE.Group()
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 2.6, 10), MAT.gold); shaft.position.y = 1.3; staff.add(shaft)
  const sStar = makeStar(0.34, new THREE.MeshStandardMaterial({ color: 0xffc63e, emissive: 0xff9d1e, emissiveIntensity: 2.0, roughness: 0.3, metalness: 0.5 }))
  sStar.position.y = 2.85; staff.add(sStar)
  const sGlow = makeGlow(0xffd977, 1.7, 0.8); sGlow.position.y = 2.85; staff.add(sGlow); dedMoroz.staffGlow = sGlow
  staff.position.set(0.72, 0, 0.22); staff.rotation.z = -0.07; g.add(staff)
  shadowify(g)
  g.position.copy(DM_POS); g.rotation.y = Math.atan2(-2.9, 9.5 - 3.3) // лицом к месту старта Миры
  scene.add(g); addCollider(DM_POS.x, DM_POS.z, 1.0)
  makeLabel('Дед Мороз', 3.35, g)
}

/* ---------- Снеговик Беляш ---------- */
const SNOWMAN_POS = V3(-6.5, 0, 5.5)
const snowman = { group: new THREE.Group(), armL: null, armR: null, carrot: null, bucket: null, scarf: null, happy: false }
{
  const g = snowman.group
  const snowM = clothMat('#eef3fb', ['#ffffff', '#dbe7f5', '#f6f9ff', '#cddcf2'], 820)
  const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.98, 20, 16), snowM); b1.scale.y = 0.86; b1.position.y = 0.78; g.add(b1)
  const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.7, 18, 14), snowM); b2.position.y = 1.78; g.add(b2)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.5, 18, 16), snowM); head.position.y = 2.62; g.add(head)
  ;[-0.17, 0.17].forEach((x) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), MAT.coal); eye.position.set(x, 2.74, 0.44); g.add(eye)
  })
  for (let i = 0; i < 5; i++) { // улыбка угольками
    const a = -0.5 + i * 0.25
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), MAT.coal)
    dot.position.set(Math.sin(a) * 0.3, 2.5 - Math.cos(a) * 0.1 + 0.06, Math.cos(a) * 0.44); g.add(dot)
  }
  ;[2.0, 1.72, 1.44].forEach((y) => {
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), MAT.coal); btn.position.set(0, y, 0.66); g.add(btn)
  })
  const armBuilder = (side) => {
    const pivot = new THREE.Group(); pivot.position.set(0.62 * side, 2.05, 0)
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.25, 8), MAT.trunk); arm.position.y = 0.55; pivot.add(arm)
    for (let i = 0; i < 3; i++) {
      const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.035, 0.4, 6), MAT.trunk)
      twig.position.set(0.12 * side, 1.2, 0); twig.rotation.z = side * (0.7 + i * 0.35); pivot.add(twig)
    }
    pivot.rotation.z = -side * 2.25; g.add(pivot)
    return pivot
  }
  snowman.armL = armBuilder(-1); snowman.armR = armBuilder(1)
  // морковь (появляется после находки)
  const carrot = new THREE.Group()
  const carrotMesh = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.72, 12), clothMat('#e07b2a', ['#ec8c3a', '#c96a20', '#f09a4e'], 821))
  carrotMesh.rotation.x = Math.PI / 2; carrotMesh.position.z = 0.32; carrot.add(carrotMesh)
  for (let i = 0; i < 3; i++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.28, 6), MAT.pine)
    leaf.position.set((i - 1) * 0.07, 0.1, -0.04); leaf.rotation.x = -0.7; carrot.add(leaf)
  }
  carrot.position.set(0, 2.58, 0.45); carrot.visible = false; g.add(carrot); snowman.carrot = carrot
  // ведёрко-шляпа
  const bucket = new THREE.Group()
  const bucketMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.44, 0.55, 14, 1, true), clothMat('#7d8ea3', ['#8fa2b8', '#6b7c92', '#9db0c4'], 822))
  bucket.add(bucketMesh)
  const bucketTop = new THREE.Mesh(new THREE.CircleGeometry(0.34, 14), MAT.metalDark); bucketTop.rotation.x = -Math.PI / 2; bucketTop.position.y = 0.28; bucket.add(bucketTop)
  const bucketSnow = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), MAT.snowPile); bucketSnow.scale.y = 0.4; bucketSnow.position.y = 0.3; bucket.add(bucketSnow)
  bucket.position.set(0.05, 3.22, 0); bucket.rotation.z = 0.14; bucket.visible = false; g.add(bucket); snowman.bucket = bucket
  // шарф
  const scarf = new THREE.Group()
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.13, 10, 20), new THREE.MeshStandardMaterial({ map: stripesTexture(['#c23b2e', '#f3e3c0'], 256, true), roughness: 0.9 }))
  ring.rotation.x = Math.PI / 2; scarf.add(ring)
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.62, 0.07), ring.material); tail.position.set(0.3, -0.32, 0.38); tail.rotation.x = 0.15; scarf.add(tail)
  for (let i = 0; i < 4; i++) {
    const fr = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.03), ring.material); fr.position.set(0.21 + i * 0.065, -0.68, 0.42); scarf.add(fr)
  }
  scarf.position.set(0, 2.16, 0); scarf.visible = false; g.add(scarf); snowman.scarf = scarf
  shadowify(g)
  g.position.copy(SNOWMAN_POS); g.rotation.y = 0.85
  scene.add(g); addCollider(SNOWMAN_POS.x, SNOWMAN_POS.z, 1.2)
  makeLabel('Беляш', 3.85, g, 2.1)
}

/* ---------- Кот Мурзик ---------- */
const CAT_POS = V3(11.2, 0, -5.6)
const cat = { group: new THREE.Group(), tail: null, head: null }
{
  const g = cat.group
  const orange = clothMat('#dd8a3e', ['#e89a4e', '#c9742c', '#f2ac62', '#b86424'], 830)
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.44, 16, 14), orange); body.scale.set(1, 0.78, 1.25); body.position.y = 0.42; g.add(body)
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 12), whiteFurMat); chest.scale.set(0.8, 0.9, 0.6); chest.position.set(0, 0.4, 0.42); g.add(chest)
  const headG = new THREE.Group(); headG.position.set(0, 0.82, 0.34); g.add(headG); cat.head = headG
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 14), orange); headG.add(head)
  ;[-0.19, 0.19].forEach((x) => {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.28, 8), orange); ear.position.set(x, 0.3, 0); ear.rotation.z = -x * 0.7; headG.add(ear)
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 8), new THREE.MeshStandardMaterial({ color: 0xf2a0a0, roughness: 0.8 })); inner.position.set(x, 0.28, 0.06); headG.add(inner)
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), new THREE.MeshStandardMaterial({ color: 0x3f9e5f, roughness: 0.3, emissive: 0x0d3d1e, emissiveIntensity: 0.6 })); eye.position.set(x * 0.62, 0.06, 0.3); headG.add(eye)
  })
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), whiteFurMat); muzzle.scale.set(1.2, 0.7, 0.6); muzzle.position.set(0, -0.1, 0.26); headG.add(muzzle)
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.05, 8), new THREE.MeshStandardMaterial({ color: 0xe86a7a, roughness: 0.6 })); nose.rotation.x = Math.PI / 2; nose.position.set(0, -0.02, 0.38); headG.add(nose)
  for (let s = -1; s <= 1; s += 2) for (let i = 0; i < 3; i++) {
    const whisker = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.42, 4), whiteFurMat)
    whisker.position.set(s * 0.3, -0.08 + i * 0.05, 0.3); whisker.rotation.z = Math.PI / 2 + s * (0.15 - i * 0.14); whisker.rotation.y = -s * 0.25; headG.add(whisker)
  }
  ;[[-0.2, 0.3], [0.2, 0.3], [-0.22, -0.35], [0.22, -0.35]].forEach(([x, z]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.4, 8), orange); leg.position.set(x, 0.2, z); g.add(leg)
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), whiteFurMat); paw.scale.set(1, 0.6, 1.2); paw.position.set(x, 0.06, z + 0.05); g.add(paw)
  })
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.055, 8, 16), clothMat('#c23b2e', ['#d44a3a'], 831)); collar.rotation.x = Math.PI / 2 - 0.3; collar.position.set(0, 0.62, 0.3); g.add(collar)
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), MAT.gold); bell.position.set(0, 0.42, 0.52); g.add(bell)
  const tailPivot = new THREE.Group(); tailPivot.position.set(0, 0.62, -0.48); g.add(tailPivot); cat.tail = tailPivot
  const tail1 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.62, 8), orange); tail1.position.set(0, 0.26, -0.1); tail1.rotation.x = 0.5; tailPivot.add(tail1)
  const tail2 = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, 0.5, 8), orange); tail2.position.set(0, 0.62, -0.3); tail2.rotation.x = 1.15; tailPivot.add(tail2)
  const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), whiteFurMat); tailTip.position.set(0, 0.78, -0.48); tailPivot.add(tailTip)
  shadowify(g)
  g.position.copy(CAT_POS); g.rotation.y = -2.2
  scene.add(g); addCollider(CAT_POS.x, CAT_POS.z, 0.9)
  makeLabel('Мурзик', 1.75, g, 1.9)
}

/* ---------- горожане: баба Клава и Витя ---------- */
function makeVillager({ coat, scale = 1, hair, hat = null }) {
  const g = new THREE.Group()
  const coatMat = clothMat(coat.base, coat.palette, coat.seed)
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.6, 1.05, 14), coatMat); skirt.position.y = 0.62; g.add(skirt)
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.33, 0.45, 6, 14), coatMat); torso.position.y = 1.35; g.add(torso)
  const aL = limb(0.09, 0.5, coatMat); aL.pivot.position.set(-0.37, 1.5, 0); aL.pivot.rotation.z = 0.25; aL.hand.material = new THREE.MeshStandardMaterial({ color: 0x8a5a3a, roughness: 0.7 }); g.add(aL.pivot)
  const aR = limb(0.09, 0.5, coatMat); aR.pivot.position.set(0.37, 1.5, 0); aR.pivot.rotation.z = -0.25; aR.hand.material = aL.hand.material; g.add(aR.pivot)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 14), skinMat); head.position.y = 1.92; g.add(head)
  const hairMesh = new THREE.Mesh(new THREE.SphereGeometry(0.325, 16, 14), hairMat); hairMesh.scale.set(1, 0.8, 1); hairMesh.position.set(0, 2.05, -0.07); g.add(hairMesh)
  if (hair === 'bun') { const b = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 10), clothMat('#cbb9a0', ['#d8c8ae', '#b3a184'], 845)); b.position.set(0, 2.24, -0.22); g.add(b) }
  ;[-0.1, 0.1].forEach((x) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), MAT.coal); eye.position.set(x, 1.97, 0.275); eye.userData.noShadow = true; g.add(eye)
  })
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), skinMat); nose.position.set(0, 1.9, 0.3); g.add(nose)
  if (hat) {
    const hatMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 0.42, 12), clothMat(hat.base, hat.palette, hat.seed)); hatMesh.position.y = 2.3; hatMesh.rotation.z = 0.1; g.add(hatMesh)
    const hp = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), whiteFurMat); hp.position.set(0.1, 2.52, 0); g.add(hp)
  }
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.09, 10, 16), clothMat('#d6a02e', ['#e5b03a', '#bd8a24'], 846)); scarf.rotation.x = Math.PI / 2; scarf.position.y = 1.66; g.add(scarf)
  shadowify(g); g.scale.setScalar(scale)
  return { group: g, armL: aL.pivot, armR: aR.pivot }
}
const klava = makeVillager({ coat: { base: '#6e3a6b', palette: ['#7f487c', '#5c2f59', '#92558f'], seed: 840 }, hair: 'bun' })
klava.group.position.set(11.1, 0, 7.6); klava.group.rotation.y = -2.2; scene.add(klava.group); addCollider(11.1, 7.6, 0.9)
makeLabel('баба Клава', 2.75, klava.group, 2.3)
const vitya = makeVillager({ coat: { base: '#2e7d74', palette: ['#389187', '#25665e', '#44a294'], seed: 842 }, scale: 0.72, hat: { base: '#c23b2e', palette: ['#d44a3a', '#a82f22'], seed: 843 } })
vitya.group.position.set(-11.4, 0, -7.4); vitya.group.rotation.y = 2.4; scene.add(vitya.group); addCollider(-11.4, -7.4, 0.8)
makeLabel('Витя', 2.1, vitya.group, 1.6)

/* ---------- Дядюшка Стужа (дух метели, финал) ---------- */
const SPIRIT_POS = V3(4.6, 0, 1.2)
const spirit = { group: new THREE.Group(), mats: [], rings: [] }
{
  const g = spirit.group
  const iceMat = new THREE.MeshStandardMaterial({ color: 0xa8d4f0, emissive: 0x4a90c9, emissiveIntensity: 0.5, transparent: true, opacity: 0.62, roughness: 0.25, depthWrite: false })
  spirit.mats.push(iceMat)
  const body = new THREE.Mesh(new THREE.ConeGeometry(1.15, 3.1, 14), iceMat); body.position.y = 1.9; g.add(body)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.62, 18, 14), iceMat); head.position.y = 3.55; g.add(head)
  ;[-0.22, 0.22].forEach((x) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), new THREE.MeshBasicMaterial({ color: 0xbdf3ff }))
    eye.position.set(x, 3.62, 0.54); g.add(eye)
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.07, 0.06), MAT.frost); brow.position.set(x, 3.8, 0.52); brow.rotation.z = x * 1.4; g.add(brow)
  })
  for (let i = 0; i < 6; i++) { // ледяная борода
    const a = -0.7 + i * 0.28
    const ic = new THREE.Mesh(new THREE.ConeGeometry(0.09, rand(0.4, 0.75), 6), MAT.frost)
    ic.rotation.x = Math.PI; ic.position.set(Math.sin(a) * 0.42, 3.1, Math.cos(a) * 0.42); g.add(ic)
  }
  ;[-1, 1].forEach((s) => {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 1.9, 8), iceMat)
    arm.position.set(s * 1.15, 2.5, 0); arm.rotation.z = s * 0.9; g.add(arm)
    for (let i = 0; i < 3; i++) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.4, 6), MAT.frost)
      claw.position.set(s * 1.95, 2.0 + (i - 1) * 0.16, (i - 1) * 0.14); claw.rotation.z = s * 1.9; g.add(claw)
    }
  })
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.9 + i * 0.3, 0.05, 8, 28), iceMat)
    ring.rotation.x = Math.PI / 2 + rand(-0.25, 0.25); ring.position.y = 1.1 + i * 0.75; g.add(ring); spirit.rings.push(ring)
  }
  const glow = makeGlow(0x9fd8ff, 4.5, 0.4); glow.position.y = 2.2; g.add(glow)
  g.position.copy(SPIRIT_POS); g.visible = false
  g.traverse((o) => { o.userData.noShadow = true })
  scene.add(g)
  makeLabel('Дядюшка Стужа', 4.9, g, 3.0)
}

/* ============================================================
   СОБИРАЕМОЕ: шары, вещи Беляша, ноты
   ============================================================ */
function floatingGroup(baseY) {
  const g = new THREE.Group(); g.userData.baseY = baseY; g.visible = false; scene.add(g); return g
}
const baubles = []
{
  const spots = [[-9, -5], [9, 11], [19, -1], [-18, 1], [5, -17]]
  const cols = [0xd63c2e, 0xe8b64c, 0x2e8fd6, 0x3fae6a, 0xb45fd0]
  spots.forEach(([x, z], i) => {
    const g = floatingGroup(1.05); g.position.set(x, 1.05, z)
    const mound = new THREE.Mesh(new THREE.SphereGeometry(0.75, 12, 10), MAT.snowPile); mound.scale.y = 0.4; mound.position.set(x, 0.05, z); scene.add(mound)
    const mat = new THREE.MeshStandardMaterial({ color: cols[i], roughness: 0.18, metalness: 0.4, emissive: cols[i], emissiveIntensity: 0.45 })
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.3, 18, 16), mat); g.add(ball)
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.14, 10), MAT.gold); cap.position.y = 0.34; g.add(cap)
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 8, 24), MAT.gold); stripe.rotation.x = Math.PI / 2.3; g.add(stripe)
    const glow = makeGlow(cols[i], 1.6, 0.55); g.add(glow)
    shadowify(g)
    baubles.push({ group: g, active: false, collected: false, pos: V3(x, 1, z), phase: rand(0, 6) })
  })
}
const snowmanItems = []
{
  // морковь — на ящике у восточной лавки
  const cg = floatingGroup(1.45); cg.position.set(10.6, 1.45, 7.2)
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.6, 0.9), MAT.trunk); crate.position.set(10.6, 0.3, 7.2); crate.castShadow = true; scene.add(crate)
  const cm = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.85, 12), clothMat('#e07b2a', ['#ec8c3a', '#c96a20'], 850)); cm.rotation.z = Math.PI / 2.3; cg.add(cm)
  for (let i = 0; i < 3; i++) { const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.3, 6), MAT.pine); leaf.position.set(-0.45, 0.08 + i * 0.03, (i - 1) * 0.08); leaf.rotation.z = 1.1; cg.add(leaf) }
  const glow1 = makeGlow(0xff9d2e, 1.5, 0.5); cg.add(glow1); shadowify(cg)
  snowmanItems.push({ group: cg, kind: 'carrot', active: false, collected: false, pos: V3(10.6, 1.2, 7.2), phase: 0 })
  cg.userData.spin = false
  // ведёрко — на кромке фонтана
  const bg = floatingGroup(1.65); bg.position.set(11.9, 1.65, -8.1)
  const bm = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.46, 0.58, 14, 1, true), clothMat('#7d8ea3', ['#8fa2b8', '#6b7c92'], 851)); bg.add(bm)
  bg.rotation.z = 0.35
  const glow2 = makeGlow(0x9fd8ff, 1.5, 0.5); bg.add(glow2); shadowify(bg)
  snowmanItems.push({ group: bg, kind: 'bucket', active: false, collected: false, pos: V3(11.9, 1.5, -8.1), phase: 2 })
  // шарф — на скамейке
  const sg = floatingGroup(1.1); sg.position.set(-7.7, 1.1, 10.5)
  const sm = new THREE.MeshStandardMaterial({ map: stripesTexture(['#c23b2e', '#f3e3c0'], 256, true), roughness: 0.9 })
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.13, 10, 20), sm); ring.rotation.x = Math.PI / 2.4; sg.add(ring)
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.6, 0.07), sm); tail.position.set(0.34, -0.28, 0.15); tail.rotation.x = 0.4; sg.add(tail)
  const glow3 = makeGlow(0xff6a5e, 1.5, 0.5); sg.add(glow3); shadowify(sg)
  snowmanItems.push({ group: sg, kind: 'scarf', active: false, collected: false, pos: V3(-7.7, 1.05, 10.5), phase: 4 })
}
const notes = []
{
  const spots = [[12.9, 1.9, -7.1], [23, 1.7, 9], [-5, 1.7, -25]]
  const tex = noteTexture()
  spots.forEach(([x, y, z], i) => {
    const holder = floatingGroup(y); holder.position.set(x, y, z)
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }))
    spr.scale.set(1.25, 1.25, 1); holder.add(spr)
    const glow = makeGlow(0xffd977, 2.2, 0.55); holder.add(glow)
    notes.push({ group: holder, active: false, collected: false, pos: V3(x, y, z), phase: i * 2.1 })
  })
}
/* ============================================================
   ИНТЕРФЕЙС: HUD, диалоги, квесты
   ============================================================ */
const $ = (s) => document.querySelector(s)
const SPEAKERS = {
  'Дед Мороз': '🎅', 'Мира': '🎨', 'Беляш': '⛄', 'Мурзик': '🐱',
  'Дядюшка Стужа': '🌨️', 'Сказка': '✦', 'баба Клава': '🧣', 'Витя': '🧢',
}
let chapterTimer = null, toastTimer = null
function showChapter(kicker, title, sub = '', dur = 3800) {
  $('#chapter-kicker').textContent = kicker
  $('#chapter-title').textContent = title
  $('#chapter-sub').textContent = sub
  const el = $('#chapter-card'); el.classList.remove('hidden'); void el.offsetWidth; el.classList.add('show')
  clearTimeout(chapterTimer)
  chapterTimer = setTimeout(() => el.classList.remove('show'), dur)
}
function toast(text, dur = 3600) {
  const el = $('#toast'); el.textContent = text; el.classList.remove('hidden'); el.classList.add('show')
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), dur)
}
function setQuest(chapter, title, objective, count = '', frac = 0) {
  $('#quest-chapter').textContent = chapter
  $('#quest-title').textContent = title
  $('#quest-objective').textContent = objective
  $('#quest-count').textContent = count
  $('#quest-bar').style.width = `${Math.round(frac * 100)}%`
}

/* ---------- диалоги ---------- */
let dialogueActive = false
const dlg = { lines: [], idx: 0, onDone: null, shown: 0, typing: false, full: '' }
function startDialogue(lines, onDone = null) {
  dlg.lines = lines; dlg.idx = 0; dlg.onDone = onDone
  dialogueActive = true
  $('#dialogue').classList.remove('hidden')
  showDlgLine()
}
function showDlgLine() {
  const line = dlg.lines[dlg.idx]
  $('#dialogue-speaker').textContent = line.who
  $('#dialogue-avatar').textContent = SPEAKERS[line.who] || '✦'
  dlg.full = line.text; dlg.shown = 0; dlg.typing = true
  $('#dialogue-text').textContent = ''
  AudioEngine.talk()
}
function advanceDialogue() {
  if (!dialogueActive) return
  if (dlg.typing) { dlg.shown = dlg.full.length; dlg.typing = false; $('#dialogue-text').textContent = dlg.full; return }
  dlg.idx++
  if (dlg.idx >= dlg.lines.length) {
    dialogueActive = false
    $('#dialogue').classList.add('hidden')
    const cb = dlg.onDone; dlg.onDone = null; cb && cb()
  } else showDlgLine()
}
function updateDialogue(dt) {
  if (!dialogueActive || !dlg.typing) return
  dlg.shown = Math.min(dlg.full.length, dlg.shown + dt * 46)
  $('#dialogue-text').textContent = dlg.full.slice(0, Math.floor(dlg.shown))
  if (dlg.shown >= dlg.full.length) dlg.typing = false
}
$('#dialogue').addEventListener('click', advanceDialogue)

/* ---------- состояние игры ---------- */
let started = false, step = 0, cinematic = false, helpOpen = false, victoryOpen = false
let celebrate = false, miraPainting = false, armRaiseT = 0, spiritDissolving = false
let baublesGot = 0, itemsGot = 0, lanternsLit = 0, notesGot = 0, startTime = 0
let klavaTalk = 0, vityaTalk = 0, snowmanTalk = 0
const L = (who, text) => ({ who, text })

function activateAll(list) {
  list.forEach((it, i) => {
    it.active = true; it.group.visible = true; popIn(it.group)
    setTimeout(() => spawnBurst(it.group.position.clone().setY(it.group.userData.baseY + 0.4), 0xffd977, 22, 2.4), i * 140)
  })
}
function onBauble(b) {
  if (b.collected) return
  b.collected = true; b.active = false; b.group.visible = false; baublesGot++
  spawnBurst(b.pos.clone().setY(1.2), 0xffd977, 30, 3.4); AudioEngine.collect()
  if (baublesGot >= 5) {
    step = 2; AudioEngine.questDone()
    setQuest('Глава I · готова', 'Рассыпанные игрушки', 'Вернитесь к Деду Морозу у ёлки ✦', 'Шаров собрано: 5 из 5', 1)
    toast('Все пять шаров найдены! К Деду Морозу ✦')
  } else {
    setQuest('Глава I', 'Рассыпанные игрушки', 'Соберите ёлочные шары по площади', `Шаров собрано: ${baublesGot} из 5`, baublesGot / 5)
    toast(`Ёлочный шар ${baublesGot} из 5 ✦`)
  }
}
function onSnowmanItem(it) {
  if (it.collected) return
  it.collected = true; it.active = false; it.group.visible = false; itemsGot++
  const names = { carrot: 'морковь', bucket: 'ведёрко', scarf: 'шарф' }
  const part = snowman[it.kind]; part.visible = true; popIn(part)
  snowman.happy = itemsGot >= 3
  spawnBurst(SNOWMAN_POS.clone().setY(2.6), 0xffb347, 34, 3.6); AudioEngine.collect()
  if (itemsGot >= 3) {
    step = 5; AudioEngine.questDone()
    setQuest('Глава II · почти', 'Снеговик Беляш', 'Вернитесь к Беляшу — он снова нарядный!', 'Вещей найдено: 3 из 3', 1)
    toast('Беляш снова нарядный! Поговорите с ним ⛄')
  } else {
    setQuest('Глава II', 'Снеговик Беляша', 'Найдите морковь, ведёрко и шарф Беляша', `Найдено: ${itemsGot} из 3`, itemsGot / 3)
    toast(`У Беляша теперь есть: ${names[it.kind]}! (${itemsGot} из 3)`)
  }
}
function onNote(n) {
  if (n.collected) return
  n.collected = true; n.active = false; n.group.visible = false; notesGot++
  spawnBurst(n.pos.clone(), 0xffd977, 34, 3.4); AudioEngine.chime()
  if (notesGot >= 3) {
    step = 9; AudioEngine.questDone()
    setQuest('Глава IV · почти', 'Потерянные ноты', 'Мурзик ждёт у фонтана ✦', 'Нот собрано: 3 из 3', 1)
    toast('Карусель снова поёт! К Мурзику 🐱')
  } else {
    setQuest('Глава IV', 'Потерянные ноты', 'Соберите ноты карусели по городу', `Нот собрано: ${notesGot} из 3`, notesGot / 3)
    toast(`Нота ${notesGot} из 3 — карусель уже подпевает...`)
  }
}
function onLantern(lan) {
  if (lan.lit) return
  lan.lit = true; lanternsLit++; armRaiseT = 1.4
  lan.glassMat.color.set(0xffc98a); lan.glassMat.emissive.set(0xff9d2e); lan.glassMat.emissiveIntensity = 2.4
  lan.glow.material.opacity = 0.65; lan.glow.scale.set(3.4, 3.4, 1)
  const startI = lan.light.intensity
  addTween(0.9, (k) => { lan.light.intensity = startI + (27 - startI) * k })
  spawnBurst(lan.pos.clone().setY(3.55), 0xffb45e, 42, 3.2); AudioEngine.chime()
  if (lanternsLit >= 4) {
    step = 7; AudioEngine.questDone()
    setQuest('Глава III · готова', 'Замороженные фонари', 'У фонтана мурлычет кот Мурзик... 🐱', 'Фонарей зажжено: 4 из 4', 1)
    toast('Площадь светится! Теперь — к коту Мурзику ✦')
  } else {
    setQuest('Глава III', 'Замороженные фонари', 'Зажгите фонари кистью (подойдите и нажмите E)', `Фонарей зажжено: ${lanternsLit} из 4`, lanternsLit / 4)
    toast(`Фонарь зажжён! Осталось: ${4 - lanternsLit}`)
  }
}

/* ---------- реплики и переходы глав ---------- */
function dedMorozUse() {
  const p = mira.group.position
  mira.group.rotation.y = Math.atan2(DM_POS.x - p.x, DM_POS.z - p.z)
  if (step === 0) {
    startDialogue([
      L('Сказка', 'В ночь под Новый год над Снежногорском погасла главная Звезда...'),
      L('Дед Мороз', 'Мира! Как вовремя ты прибежала. Дядюшка Стужа, старый дух метели, в гневе рассёк новогоднюю Звезду на осколки.'),
      L('Мира', 'И ёлка погасла... Дедушка, не грусти. Моя кисть рисует маслом — а масло помнит тепло рук. Я всё соберу и нарисую свет заново.'),
      L('Дед Мороз', 'Вот и умница. Начни с площади: от мороза с ёлки рассыпались пять ёлочных шаров. Собери их — а я пока подержу небо, чтобы оно совсем не заплакало снегом.'),
    ], () => {
      step = 1; activateAll(baubles)
      setQuest('Глава I', 'Рассыпанные игрушки', 'Соберите 5 ёлочных шаров по площади ✦', 'Шаров собрано: 0 из 5', 0)
      showChapter('Глава I', 'Рассыпанные игрушки', 'Пять шаров рассыпались по площади — ищите золотую метку ✦')
      AudioEngine.questDone()
    })
  } else if (step === 2) {
    startDialogue([
      L('Дед Мороз', 'Вот они, родимые! Целы и светятся. Погляди теперь на Беляша у ёлки: Стужа унёс его морковь, ведёрко и шарф. Ходит снеговик грустный, как картина без рамы.'),
      L('Мира', 'Тогда я — к Беляшу! А ты держи небо, дедушка. Оно, кажется, и правда вот-вот заплачет.'),
    ], () => {
      step = 3
      setQuest('Глава II', 'Снеговик Беляш', 'Поговорите со снеговиком у ёлки ⛄', '', 0)
      showChapter('Глава II', 'Снеговик Беляш', 'У Беляша Стужа унёс морковь, ведёрко и шарф')
    })
  } else if (step === 10) {
    cinematic = true
    startDialogue([
      L('Дед Мороз', 'Фонари горят, карусель поёт... А Звезда, Мира, вот она — на вершине ёлки. Стужа запер её в холодный камень, когда рассёк.'),
      L('Мира', 'Не нужен ему камень. Нужен свет — и приглашение. Смотри, дедушка: я нарисую Звезду такой, какой её помнит город.'),
      L('Дед Мороз', 'Кистью по небу, художница. А город... город подыграет.'),
    ], () => startFinaleVisuals())
  } else if (step === 12) {
    startDialogue([
      L('Дед Мороз', 'С Новым годом, Снежногорск! Гуляй, Мира, праздник только начинается.'),
      L('Мира', 'С Новым годом, дедушка! И... спасибо, что позволил рисовать небо.'),
    ])
  } else {
    const hints = {
      1: [L('Дед Мороз', 'Шары ждут тебя по всей площади, Мира. Следуй за золотой меткой ✦')],
      3: [L('Дед Мороз', 'Беляш у ёлки совсем загрустил. Поговори с ним, внучка.')],
      4: [L('Дед Мороз', 'Вещи Беляша разбросаны по городу: у лавки, у фонтана, на скамейке...')],
      5: [L('Дед Мороз', 'Ступай к Беляшу — ему не терпится рассказать новости про фонари.')],
      6: [L('Дед Мороз', 'Фонари по углам площади замёрзли. Зажги их своей кистью — подойди и нажми E.')],
      7: [L('Дед Мороз', 'Мурзик у фонтана что-то мурлычет себе под нос. Или под ухо.')],
      8: [L('Дед Мороз', 'Ноты карусели улетели в разные концы города. Метка ✦ подскажет путь.')],
      9: [L('Дед Мороз', 'Кот Мурзик доволен, но ждёт тебя у фонтана. Он что-то хочет сказать.')],
    }
    startDialogue(hints[step] || [L('Дед Мороз', 'Всё идёт как по маслу, Мира!')])
  }
}
function snowmanUse() {
  const p = mira.group.position
  mira.group.rotation.y = Math.atan2(SNOWMAN_POS.x - p.x, SNOWMAN_POS.z - p.z)
  if (step < 3) {
    startDialogue([
      L('Беляш', 'Ох... я был самым нарядным снеговиком площади, а теперь я — просто три грустных шара.'),
      L('Мира', 'Беляш! Сначала Дед Мороз у ёлки — у него беда поважнее. Погоди, я всё исправлю!'),
      L('Беляш', 'Иду... то есть стою. Я же снеговик. Погоди, Мира.'),
    ])
  } else if (step === 3) {
    startDialogue([
      L('Беляш', 'Ох... я был самым нарядным снеговиком площади, а теперь я — просто три грустных шара.'),
      L('Мира', 'Не печалься, Беляш! Твои морковь, ведёрко и шарф где-то здесь. Масло всё помнит — я найду их по городу.'),
      L('Беляш', 'Правда? Морковь Стужа спрятал у восточной лавки. Ведёрко — у фонтана. А шарф... на скамейке. Ой, я сам рассказал все секреты!'),
    ], () => {
      step = 4; activateAll(snowmanItems)
      setQuest('Глава II', 'Снеговик Беляша', 'Найдите морковь, ведёрко и шарф Беляша ✦', 'Найдено: 0 из 3', 0)
      toast('Ищите вещи Беляша: у лавки, у фонтана и на скамейке')
    })
  } else if (step === 4) {
    const missing = snowmanItems.filter((i) => !i.collected).map((i) => ({ carrot: 'морковь у лавки', bucket: 'ведёрко у фонтана', scarf: 'шарф на скамейке' }[i.kind]))
    startDialogue([L('Беляш', `Осталось совсем чуть-чуть: ${missing.join(', ')}. Золотая метка подскажет!`)])
  } else if (step === 5) {
    startDialogue([
      L('Беляш', 'Снова я — Беляш Прекрасный! Шарф, ведёрко, морковь — как сто лет назад!'),
      L('Мира', 'Рада за тебя! А Стужа, пряча вещи, наморозил ещё и фонари площади. Их свет покажет, где он спрятал ноты карусели... и осколки Звезды.'),
      L('Беляш', 'Фонари по углам площади — четыре штуки! Зажги их кистью, Мира. А я буду махать. То есть смотреть.'),
    ], () => {
      step = 6
      setQuest('Глава III', 'Замороженные фонари', 'Зажгите 4 фонаря по углам площади (E) ✦', 'Фонарей зажжено: 0 из 4', 0)
      showChapter('Глава III', 'Замороженные фонари', 'Свет фонарей растопит чары Стужи')
    })
  } else {
    snowmanTalk++
    const lines = [
      [L('Беляш', 'Посмотри на меня! Нарядный, как на картине!')],
      [L('Беляш', 'Когда ёлку зажгут, я буду махать Стуже первым. Он же тоже... ну, почти свой.')],
      [L('Беляш', 'Мрр... то есть — хрум-хрум. Это я так смеюсь. Снежно.')],
    ]
    startDialogue(lines[snowmanTalk % lines.length])
  }
}
function catUse() {
  const p = mira.group.position
  mira.group.rotation.y = Math.atan2(CAT_POS.x - p.x, CAT_POS.z - p.z)
  if (step < 7) {
    startDialogue(step <= 5
      ? [L('Мурзик', 'Мяу. Темно тут без фонарей. Сначала зажги их, художница...'), L('Мира', 'Поняла, Мурзик. Фонари — потом ноты.')]
      : [L('Мурзик', 'Это ты, художница? Стужа съел мои ноты... но сначала фонари, там темно. Мяу.')])
  } else if (step === 7) {
    startDialogue([
      L('Мурзик', 'Мяу... Просыпайся, карусель. Карусель молчит.'),
      L('Мира', 'Мурзик? Что случилось?'),
      L('Мурзик', 'Стужа съел все ноты её песенки — три нотки разлетелись по городу. Без них карусель ни туда ни сюда. Мяу.'),
      L('Мира', 'Не мурлычь так грустно. Я слышу эту мелодию — морозную и добрую. Найду ноты!'),
    ], () => {
      step = 8; activateAll(notes)
      setQuest('Глава IV', 'Потерянные ноты', 'Соберите 3 ноты карусели по городу ✦', 'Нот собрано: 0 из 3', 0)
      showChapter('Глава IV', 'Потерянные ноты', 'Карусель молчит без своей песенки... сварим ей мелодию?')
    })
  } else if (step === 8) {
    startDialogue([L('Мурзик', `Нот осталось: ${3 - notesGot}. Слышу, как они звенят по городу... мрр.`)])
  } else if (step === 9) {
    startDialogue([
      L('Мурзик', 'Слышишь? Она снова поёт! Мррр... Иди к Деду Морозу, Мира. Звезда ждёт. А я буду смотреть с фонтана. Тёплое место.'),
      L('Мира', 'Спасибо, Мурзик. Теперь — к ёлке!'),
    ], () => {
      step = 10
      setQuest('Глава V', 'Звезда над городом', 'К Деду Морозу — зажигать Звезду! ✦', '', 0.85)
      showChapter('Глава V', 'Звезда над городом', 'Всё готово. Город ждёт чуда')
      AudioEngine.questDone(); toast('К Деду Морозу! Зажжём Звезду над Снежногорском ✦')
    })
  } else {
    startDialogue([L('Мурзик', 'Мрррм... Лучший Новый год. Тёплый фонтан, звонкая карусель... и ты, художница.')])
  }
}
function klavaUse() {
  const p = mira.group.position
  mira.group.rotation.y = Math.atan2(klava.group.position.x - p.x, klava.group.position.z - p.z)
  const variants = [
    [L('баба Клава', 'Ой, Мира! Чаю горячего? С мёдом, с малиной...'), L('Мира', 'Спасибо, баба Клава! Сначала ёлку спасу — потом чай.')],
    [L('баба Клава', 'В нашем Снежногорске сто лет ёлку зажигают, а нынче тьфу — Стужа проказничал!')],
    [L('баба Клава', 'Я Беляшу шарф вязала в позапрошлом году. А теперь он без шарфа грустит, бедняга...')],
    [L('баба Клава', 'Ты кисть-то не потеряй. С ней, говорят, и Звезду можно нарисовать, ежели что.')],
  ]
  startDialogue(variants[klavaTalk++ % variants.length])
}
function vityaUse() {
  const p = mira.group.position
  mira.group.rotation.y = Math.atan2(vitya.group.position.x - p.x, vitya.group.position.z - p.z)
  const variants = [
    [L('Витя', 'Я видел: шары сами светятся! Это Стужа их заколдовал?'), L('Мира', 'Расколдую, Витя. Обещаю.')],
    [L('Витя', 'Когда ёлку зажгут, я загадаю... ну... много всего!')],
    [L('Витя', 'Мурзик сказал, карусель без нот молчит. А я песни знаю — все-все!')],
    [L('Витя', 'Снеговик Беляш без моркови — как Новый год без ёлки! Правда?')],
  ]
  startDialogue(variants[vityaTalk++ % variants.length])
}

/* ---------- интерактивы ---------- */
const interactables = []
function addInteract(pos, radius, label, onUse, enabled = () => true) {
  interactables.push({ pos, radius, label, onUse, enabled })
}
addInteract(DM_POS, 3.0, () => step === 10 ? 'Зажечь Звезду с Дедом Морозом' : 'Поговорить с Дедом Морозом', dedMorozUse)
addInteract(SNOWMAN_POS, 3.0, () => 'Поговорить с Беляшем', snowmanUse)
addInteract(CAT_POS, 2.6, () => 'Мурзик 🐱', catUse)
addInteract(klava.group.position, 2.6, () => 'баба Клава', klavaUse)
addInteract(vitya.group.position, 2.6, () => 'Витя', vityaUse)
lanterns.forEach((lan) => addInteract(lan.pos, 2.7, () => 'Зажечь фонарь кистью ✦', () => onLantern(lan), () => !lan.lit && step >= 6))

function nearestOf(list) {
  const p = mira.group.position; let best = null, bd = 1e9
  list.forEach((it) => {
    const d = it.pos.distanceToSquared(p)
    if (d < bd) { bd = d; best = it }
  })
  return best ? best.pos : null
}
function getObjectiveTarget() {
  const p = mira.group.position
  switch (step) {
    case 0: case 2: case 10: return DM_POS
    case 1: return nearestOf(baubles.filter((b) => b.active)) || DM_POS
    case 3: case 5: return SNOWMAN_POS
    case 4: return nearestOf(snowmanItems.filter((i) => i.active)) || SNOWMAN_POS
    case 6: return nearestOf(lanterns.filter((l) => !l.lit)) || CAT_POS
    case 7: case 9: return CAT_POS
    case 8: return nearestOf(notes.filter((n) => n.active)) || CAT_POS
    default: return null
  }
}
const objectiveBeam = new THREE.Mesh(
  new THREE.CylinderGeometry(0.4, 0.65, 34, 14, 1, true),
  new THREE.MeshBasicMaterial({ color: 0xffcf6e, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }))
objectiveBeam.position.y = 17; scene.add(objectiveBeam)
const objectiveRing = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.45, 36),
  new THREE.MeshBasicMaterial({ color: 0xffcf6e, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }))
objectiveRing.rotation.x = -Math.PI / 2; objectiveRing.position.y = 0.12; scene.add(objectiveRing)
const objectiveGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.34),
  new THREE.MeshStandardMaterial({ color: 0xffc63e, emissive: 0xff9d1e, emissiveIntensity: 1.8, roughness: 0.3 }))
scene.add(objectiveGem)

/* ---------- ФИНАЛ ---------- */
function startFinaleVisuals() {
  step = 11; cinematic = true; miraPainting = true
  cineAngle = Math.atan2(camera.position.x, camera.position.z)
  const treeV = V3(0, 0, 0)
  mira.group.rotation.y = Math.atan2(treeV.x - mira.group.position.x, treeV.z - mira.group.position.z)
  dedMoroz.group.rotation.y = Math.atan2(treeV.x - DM_POS.x, treeV.z - DM_POS.z)
  toast('Мира рисует Звезду по небу... ✨', 4200)
  // осколки летят из кисти Миры к макушке ёлки
  const from = mira.group.position.clone().setY(2.1)
  const shardMat = new THREE.MeshStandardMaterial({ color: 0xffc63e, emissive: 0xff9d1e, emissiveIntensity: 2.2, roughness: 0.25, metalness: 0.5 })
  for (let i = 0; i < 7; i++) {
    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(rand(0.16, 0.26)), shardMat)
    shard.position.copy(from); shard.visible = false; scene.add(shard)
    const mid = from.clone().lerp(STAR_POS, 0.5); mid.y += rand(1.2, 2.4); mid.x += rand(-1.5, 1.5); mid.z += rand(-1.5, 1.5)
    addTween(1.8, (k) => {
      shard.visible = true
      const a = from.clone().lerp(mid, k), b = mid.clone().lerp(STAR_POS, k)
      shard.position.copy(a.lerp(b, k)); shard.rotation.x += 0.25; shard.rotation.y += 0.3
    }, { delay: 0.25 + i * 0.2, ease: easeInOut, done: () => { shard.visible = false; scene.remove(shard) } })
  }
  // звезда вспыхивает
  addTween(0.9, (k) => {
    starGroup.visible = true; starGroup.scale.setScalar(Math.max(0.001, k))
  }, {
    delay: 2.65, ease: easeOutBack,
    done: () => {
      spawnBurst(STAR_POS.clone(), 0xffd977, 90, 5.5, 1.5, 0.28)
      spawnBurst(STAR_POS.clone(), 0xfff3cf, 50, 3.2, 1.2, 0.22)
      AudioEngine.bell(); AudioEngine.questDone()
    }
  })
  addTween(1.1, (k) => { starLight.intensity = k * 95 }, { delay: 2.65 })
  addTween(2.2, (k) => { treeLight.intensity = 14 + k * 42 }, { delay: 1.0 })
  // гирлянда загорается спиралью снизу вверх
  treeBulbs.forEach((b) => {
    const dim = b.color.clone().multiplyScalar(0.32), bright = b.color.clone()
    addTween(0.4, (k) => {
      b.mat.emissiveIntensity = 0.06 + k * 2.5
      b.mat.color.copy(dim).lerp(bright, k)
    }, { delay: 0.9 + b.t * 2.5 })
  })
  treeOrnaments.forEach((m, i) => addTween(0.5, (k) => { m.emissiveIntensity = 0.08 + k * 0.75 }, { delay: 1.2 + (i % 14) * 0.16 }))
  setTimeout(() => { AudioEngine.chime() }, 1400)
  setTimeout(spiritAppears, 4300)
}
function spiritAppears() {
  miraPainting = false
  spirit.group.visible = true
  spirit.group.rotation.y = Math.atan2(mira.group.position.x - SPIRIT_POS.x, mira.group.position.z - SPIRIT_POS.z)
  popIn(spirit.group)
  spawnBurst(SPIRIT_POS.clone().setY(2.6), 0x9fd8ff, 70, 4.2, 1.4, 0.24)
  spawnBurst(SPIRIT_POS.clone().setY(1.2), 0xffffff, 40, 2.6, 1.2, 0.2)
  setTimeout(() => {
    startDialogue([
      L('Дядюшка Стужа', 'Я слышу... тепло. Тёплый свет. Двести лет я только выл над крышами — а меня никто не звал на праздник.'),
      L('Мира', 'Дядюшка Стужа, на празднике хватит места всем! Бери горячее какао — и гирлянду заодно!'),
      L('Дед Мороз', 'Верно, Мира! В Снежногорске чудо — это каждый. И даже старый дух метели.'),
      L('Дядюшка Стужа', 'Тогда я... тогда я буду дуть только снежинки. Красивые. Для танцев.'),
      L('Сказка', 'И Звезда загорелась над городом — тёплая, масляная, настоящая...'),
    ], finaleCelebration)
  }, 900)
}
function finaleCelebration() {
  step = 12; cinematic = false; celebrate = true; spiritDissolving = true
  camYaw = cineAngle; camDist = 11; camPitch = 0.38
  // отделяем ледяные детали духа от общих материалов, чтобы растворить только его
  const fadeMats = []
  spirit.group.traverse((o) => {
    if (o.isMesh && o.material && o.material.transparent) fadeMats.push(o.material)
    if (o.isMesh && o.material === MAT.frost) { o.material = MAT.frost.clone(); fadeMats.push(o.material) }
    if (o.isSprite) fadeMats.push(o.material)
  })
  addTween(1.0, (k) => { spirit.group.rotation.x = k * 0.5 }, { done: () => {
    spawnBurst(SPIRIT_POS.clone().setY(2.2), 0xbfe8ff, 80, 3.6, 1.8, 0.26)
    addTween(1.8, (k) => {
      fadeMats.forEach((m) => { m.opacity = (m === spirit.mats[0] ? 0.62 : 0.85) * (1 - k) })
      spirit.group.position.y = k * 1.6
    }, { done: () => { spirit.group.visible = false } })
  } })
  // фейерверки и новые подарки
  const fwCols = [0xffd977, 0xff6a5e, 0x6fd3ff, 0x9fe870, 0xff8ac2]
  for (let i = 0; i < 10; i++) {
    setTimeout(() => {
      const c = pick(fwCols)
      spawnBurst(V3(rand(-10, 10), rand(12, 19), rand(-10, 10)), c, 130, 6.2, 1.7, 0.27, -3.1)
      AudioEngine.pop()
    }, 300 + i * 480)
  }
  const giftCols = [0xc23b2e, 0x2e7fc2, 0x3f9e5f, 0xd6a02e, 0x8a4fb8, 0xe07ba0]
  for (let i = 0; i < 9; i++) {
    setTimeout(() => {
      const a = (i / 9) * Math.PI * 2 + rand(-0.2, 0.2)
      const gift = giftBox(rand(0.55, 0.95), pick(giftCols))
      gift.position.set(Math.cos(a) * rand(4.6, 5.4), 0, Math.sin(a) * rand(4.6, 5.4))
      gift.rotation.y = rand(0, 3); scene.add(gift); popIn(gift)
      spawnBurst(gift.position.clone().setY(0.8), 0xffd977, 16, 2.2, 0.8, 0.16)
    }, 600 + i * 260)
  }
  setQuest('Финал', 'Новый год начался!', 'Гуляйте по Снежногорску и любуйтесь ёлкой 🎄', 'Город светится ✦', 1)
  const secs = Math.round((performance.now() - startTime) / 1000)
  const mm = String(Math.floor(secs / 60)).padStart(2, '0'), ss = String(secs % 60).padStart(2, '0')
  $('#victory-stats').textContent = `Время сказки: ${mm}:${ss} · собрано: шаров ${baublesGot}/5, вещей Беляша ${itemsGot}/3, фонарей ${lanternsLit}/4, нот ${notesGot}/3`
  setTimeout(() => { victoryOpen = true; $('#victory').classList.remove('hidden') }, 5400)
}
/* ============================================================
   УПРАВЛЕНИЕ, КАМЕРА, ГЛАВНЫЙ ЦИКЛ
   ============================================================ */
const keys = new Set()
let camYaw = 0, camPitch = 0.36, camDist = 9.5
let cineAngle = 0.7
const cineTarget = V3(0, 5.2, 0)
const camPos = camera.position.clone()
const joyVec = { x: 0, y: 0 }
let jumpY = 0, vy = 0, grounded = true, lastStepIdx = 0
let currentInteract = null

function canControl() { return started && !dialogueActive && !cinematic && !helpOpen && !victoryOpen }

addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault()
  keys.add(e.code)
  if (e.repeat) return
  if (dialogueActive && (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter')) { advanceDialogue(); return }
  if (e.code === 'KeyM') { toggleSound(); return }
  if (e.code === 'KeyH') { helpOpen ? closeHelp() : openHelp(); return }
  if (e.code === 'Escape' && helpOpen) closeHelp()
  if (e.code === 'KeyE' && canControl() && currentInteract) currentInteract.onUse()
})
addEventListener('keyup', (e) => keys.delete(e.code))

let dragging = false, lastPX = 0, lastPY = 0
canvas.addEventListener('pointerdown', (e) => {
  if (e.target !== canvas) return
  dragging = true; lastPX = e.clientX; lastPY = e.clientY
  canvas.setPointerCapture(e.pointerId)
})
canvas.addEventListener('pointermove', (e) => {
  if (!dragging) return
  camYaw -= (e.clientX - lastPX) * 0.0052
  camPitch = clamp(camPitch + (e.clientY - lastPY) * 0.004, 0.04, 1.15)
  lastPX = e.clientX; lastPY = e.clientY
})
const endDrag = () => { dragging = false }
canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag)
canvas.addEventListener('wheel', (e) => { e.preventDefault(); camDist = clamp(camDist + e.deltaY * 0.01, 4.5, 16) }, { passive: false })
canvas.addEventListener('contextmenu', (e) => e.preventDefault())

/* сенсорный джойстик */
const joyEl = $('#joystick'), joyKnob = $('#joystick-knob')
let joyId = null
function joyHandle(e) {
  const r = joyEl.getBoundingClientRect()
  let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2)
  const len = Math.hypot(dx, dy), max = 42
  if (len > max) { dx *= max / len; dy *= max / len }
  joyVec.x = dx / max; joyVec.y = dy / max
  joyKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`
  joyEl.setPointerCapture(e.pointerId)
}
joyEl.addEventListener('pointerdown', (e) => { joyId = e.pointerId; joyHandle(e) })
joyEl.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) joyHandle(e) })
const joyReset = (e) => {
  if (e.pointerId !== joyId) return
  joyId = null; joyVec.x = joyVec.y = 0; joyKnob.style.transform = 'translate(-50%,-50%)'
}
joyEl.addEventListener('pointerup', joyReset); joyEl.addEventListener('pointercancel', joyReset)
$('#btn-touch-interact').addEventListener('pointerdown', (e) => {
  e.preventDefault()
  if (dialogueActive) advanceDialogue()
  else if (canControl() && currentInteract) currentInteract.onUse()
})

function toggleSound() {
  AudioEngine.init()
  const m = AudioEngine.toggle()
  $('#btn-sound').textContent = m ? '🔇' : '🔔'
}
$('#btn-sound').addEventListener('click', toggleSound)
function openHelp() { helpOpen = true; $('#help-modal').classList.remove('hidden') }
function closeHelp() { helpOpen = false; $('#help-modal').classList.add('hidden') }
$('#btn-help').addEventListener('click', openHelp)
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeHelp))
$('#help-modal').addEventListener('click', (e) => { if (e.target === e.currentTarget) closeHelp() })
$('#btn-continue').addEventListener('click', () => { victoryOpen = false; $('#victory').classList.add('hidden') })
$('#btn-restart').addEventListener('click', () => location.reload())

$('#btn-start').addEventListener('click', () => {
  AudioEngine.init()
  started = true; startTime = performance.now()
  const ss = $('#start-screen')
  ss.style.transition = 'opacity 0.9s ease'; ss.style.opacity = '0'; ss.style.pointerEvents = 'none'
  setTimeout(() => ss.classList.add('hidden'), 950)
  $('#hud').classList.remove('hidden')
  setQuest('Пролог', 'Звезда над Снежногорском', 'Поговорите с Дедом Морозом у ёлки ✦', '', 0)
  showChapter('Пролог', 'Звезда над Снежногорском', 'Дед Мороз ждёт у главной ёлки...', 3600)
  cineAngle = Math.atan2(camera.position.x, camera.position.z)
})

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix()
  renderer.setSize(innerWidth, innerHeight)
})

/* ---------- обновление игрока ---------- */
const tmpV = new THREE.Vector3()
function updatePlayer(dt, t) {
  const p = mira.group.position
  let fwdIn = 0, rightIn = 0
  const can = canControl()
  if (can) {
    if (keys.has('KeyW') || keys.has('ArrowUp')) fwdIn += 1
    if (keys.has('KeyS') || keys.has('ArrowDown')) fwdIn -= 1
    if (keys.has('KeyD') || keys.has('ArrowRight')) rightIn += 1
    if (keys.has('KeyA') || keys.has('ArrowLeft')) rightIn -= 1
    fwdIn += -joyVec.y; rightIn += joyVec.x
  }
  const len = Math.hypot(fwdIn, rightIn)
  const mag = Math.min(1, len)
  let mx = 0, mz = 0, speedActual = 0
  if (len > 0.02) {
    const inv = mag / len
    fwdIn *= inv; rightIn *= inv
    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw)
    const rx = Math.cos(camYaw), rz = -Math.sin(camYaw)
    mx = fx * fwdIn + rx * rightIn; mz = fz * fwdIn + rz * rightIn
    const run = keys.has('ShiftLeft') || keys.has('ShiftRight')
    const sp = (run ? 9.4 : 5.7) * mag
    speedActual = sp
    p.x += mx * sp * dt; p.z += mz * sp * dt
    mira.group.rotation.y = angleLerp(mira.group.rotation.y, Math.atan2(mx, mz), 1 - Math.exp(-11 * dt))
  }
  // мир и коллизии
  const rr = Math.hypot(p.x, p.z)
  if (rr > 62) { p.x *= 62 / rr; p.z *= 62 / rr }
  for (const c of colliders) {
    const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), min = c.r + 0.45
    if (d > 0.001 && d < min) { p.x = c.x + (dx / d) * min; p.z = c.z + (dz / d) * min }
  }
  // прыжок
  if (can && keys.has('Space') && grounded) { vy = 5.8; grounded = false }
  if (!grounded) {
    vy -= 15 * dt; jumpY += vy * dt
    if (jumpY <= 0) {
      jumpY = 0; grounded = true
      spawnBurst(p.clone().setY(0.25), 0xffffff, 10, 1.3, 0.5, 0.16, -1.2)
      AudioEngine.crunch()
    }
  }
  // анимация ходьбы
  const moving = speedActual > 0.4
  if (moving && grounded) mira.walkPhase += dt * speedActual * 1.55
  const ph = mira.walkPhase, sf = clamp(speedActual / 6, 0, 1)
  const bob = moving && grounded ? Math.abs(Math.sin(ph)) * 0.075 : Math.sin(t * 1.8) * 0.018
  p.y = jumpY + bob
  mira.boots[0].position.y = 0.14 + (moving && grounded ? Math.max(0, Math.sin(ph)) * 0.11 : 0)
  mira.boots[1].position.y = 0.14 + (moving && grounded ? Math.max(0, Math.sin(ph + Math.PI)) * 0.11 : 0)
  mira.boots[0].position.z = 0.04 + (moving ? Math.sin(ph) * 0.07 : 0)
  mira.boots[1].position.z = 0.04 + (moving ? Math.sin(ph + Math.PI) * 0.07 : 0)
  if (miraPainting) {
    mira.armR.rotation.x = THREE.MathUtils.damp(mira.armR.rotation.x, -2.35 + Math.sin(t * 2.1) * 0.16, 8, dt)
    mira.armR.rotation.z = THREE.MathUtils.damp(mira.armR.rotation.z, Math.sin(t * 1.6) * 0.18, 8, dt)
    mira.armL.rotation.x = THREE.MathUtils.damp(mira.armL.rotation.x, -0.5, 8, dt)
    if (Math.random() < dt * 9) {
      mira.brushTip.getWorldPosition(tmpV)
      spawnBurst(tmpV.clone(), 0xffd977, 3, 0.7, 0.55, 0.17, -0.6)
    }
  } else if (armRaiseT > 0) {
    armRaiseT -= dt
    mira.armR.rotation.x = THREE.MathUtils.damp(mira.armR.rotation.x, -2.3, 10, dt)
    mira.armL.rotation.x = Math.sin(ph) * 0.7 * sf
  } else {
    mira.armR.rotation.z = THREE.MathUtils.damp(mira.armR.rotation.z, 0, 8, dt)
    mira.armR.rotation.x = -Math.sin(ph) * 0.7 * sf + (moving ? -0.08 : Math.sin(t * 1.8) * 0.04)
    mira.armL.rotation.x = Math.sin(ph) * 0.7 * sf + (moving ? -0.08 : -Math.sin(t * 1.8) * 0.04)
  }
  mira.scarfTail.rotation.x = 0.2 + Math.sin(t * 2.2 + ph) * 0.1 + sf * 0.35
  // хруст снега под ногами
  const stepIdx = Math.floor(ph / Math.PI)
  if (stepIdx !== lastStepIdx) {
    lastStepIdx = stepIdx
    if (moving && grounded) AudioEngine.crunch()
  }
  // подбор предметов при касании
  if (started && !cinematic) {
    const tryCollect = (list, fn) => list.forEach((it) => {
      if (!it.active || it.collected) return
      const d = Math.hypot(p.x - it.pos.x, p.z - it.pos.z)
      if (d < 1.55 && Math.abs(p.y - it.pos.y) < 2.1) fn(it)
    })
    tryCollect(baubles, onBauble)
    tryCollect(snowmanItems, onSnowmanItem)
    tryCollect(notes, onNote)
  }
}

/* ---------- камера ---------- */
function updateCamera(dt, t) {
  const p = mira.group.position
  if (cinematic) {
    cineAngle += dt * 0.065
    const R = 14.5
    tmpV.set(Math.sin(cineAngle) * R, 5.6 + Math.sin(t * 0.3) * 0.7, Math.cos(cineAngle) * R)
    camera.position.lerp(tmpV, 1 - Math.exp(-2.2 * dt))
    cineTarget.lerp(V3(0, 5.4, 0), 1 - Math.exp(-2.5 * dt))
    camera.lookAt(cineTarget)
    return
  }
  cineTarget.copy(p).setY(p.y + 1.7)
  tmpV.set(
    p.x + Math.sin(camYaw) * Math.cos(camPitch) * camDist,
    p.y + 1.7 + Math.sin(camPitch) * camDist,
    p.z + Math.cos(camYaw) * Math.cos(camPitch) * camDist)
  if (tmpV.y < 0.6) tmpV.y = 0.6
  camera.position.lerp(tmpV, 1 - Math.exp(-9 * dt))
  camera.lookAt(cineTarget.x, cineTarget.y + 0.35, cineTarget.z)
}

/* ---------- метка цели на экране ---------- */
const markerEl = $('#objective-marker'), markerDistEl = $('#marker-dist')
function updateMarker(t) {
  const target = (started && step < 11 && !victoryOpen) ? getObjectiveTarget() : null
  const p = mira.group.position
  if (!target) {
    objectiveBeam.visible = objectiveRing.visible = objectiveGem.visible = false
    markerEl.style.opacity = '0'; return
  }
  objectiveBeam.visible = objectiveRing.visible = objectiveGem.visible = true
  objectiveBeam.position.x = target.x; objectiveBeam.position.z = target.z
  objectiveRing.position.x = target.x; objectiveRing.position.z = target.z
  const rs = 1 + Math.sin(t * 3) * 0.12; objectiveRing.scale.set(rs, rs, 1)
  objectiveRing.material.opacity = 0.55 + Math.sin(t * 3) * 0.2
  objectiveGem.position.set(target.x, Math.min(target.y + 1.9, 3.1) + Math.sin(t * 2.2) * 0.22, target.z)
  objectiveGem.rotation.y += 0.04; objectiveGem.rotation.x += 0.017
  const dist = Math.hypot(p.x - target.x, p.z - target.z)
  tmpV.copy(target); tmpV.y += 3.4; tmpV.project(camera)
  let x = (tmpV.x * 0.5 + 0.5) * innerWidth, y = (-tmpV.y * 0.5 + 0.5) * innerHeight
  if (tmpV.z > 1) { x = innerWidth - x; y = innerHeight * 0.8 }
  x = clamp(x, 64, innerWidth - 64); y = clamp(y, 84, innerHeight - 110)
  markerEl.style.left = `${x}px`; markerEl.style.top = `${y}px`
  markerEl.style.opacity = dialogueActive ? '0' : (dist < 3 ? '0.35' : '1')
  markerDistEl.textContent = `${Math.round(dist)} м`
}

/* ---------- подсказка взаимодействия ---------- */
function updateInteractPrompt() {
  currentInteract = null
  if (canControl()) {
    const p = mira.group.position; let bd = 1e9
    for (const it of interactables) {
      if (!it.enabled()) continue
      const d = Math.hypot(p.x - it.pos.x, p.z - it.pos.z)
      if (d < it.radius && d < bd) { bd = d; currentInteract = it }
    }
  }
  const el = $('#interact-prompt')
  if (currentInteract) {
    el.classList.remove('hidden')
    $('#interact-label').textContent = currentInteract.label()
  } else el.classList.add('hidden')
  $('#btn-touch-interact').style.opacity = currentInteract ? '1' : '0.45'
}

/* ---------- анимации мира ---------- */
function updateWorldAnims(dt, t) {
  // карусель
  carouselTop.rotation.y += dt * (celebrate ? 0.95 : 0.32)
  carouselTop.userData.horses.forEach((h, i) => { h.position.y = 1.55 + Math.sin(t * 2.1 + i * 1.05) * (celebrate ? 0.22 : 0.14) })
  carouselBulbs.forEach((m, i) => {
    m.emissiveIntensity = celebrate
      ? (Math.sin(t * 9 - i * 0.85) > 0 ? 2.6 : 0.7)
      : 1.35 + Math.sin(t * 2 + i * 0.7) * 0.3
  })
  stallGarlands.forEach((arr, gi) => arr.forEach((m, i) => { m.emissiveIntensity = 0.85 + Math.sin(t * 2.4 + i + gi * 2) * 0.35 }))
  // Дед Мороз
  dedMoroz.group.position.y = Math.sin(t * 1.4) * 0.03
  dedMoroz.armR.rotation.x = -0.4 + Math.sin(t * 1.1) * 0.07
  dedMoroz.beard.rotation.x = Math.PI + 0.18 + Math.sin(t * 1.3) * 0.035
  if (dedMoroz.staffGlow) { const s = 1.65 + Math.sin(t * 2.6) * 0.3; dedMoroz.staffGlow.scale.set(s, s, 1) }
  // Беляш
  snowman.group.position.y = Math.sin(t * 1.2) * 0.02
  if (snowman.happy) {
    snowman.armL.rotation.z = 0.95 + Math.sin(t * 3.2) * 0.3
    snowman.armR.rotation.z = -0.95 + Math.sin(t * 3.2 + 1) * 0.22
  } else {
    snowman.armL.rotation.z = 2.0 + Math.sin(t * 1.1) * 0.05
    snowman.armR.rotation.z = -2.0 + Math.sin(t * 1.1 + 2) * 0.05
  }
  // Мурзик
  cat.tail.rotation.z = Math.sin(t * 2.3) * 0.32
  cat.tail.rotation.x = Math.sin(t * 1.6) * 0.1
  cat.head.rotation.z = Math.sin(t * 0.9) * 0.13
  cat.head.rotation.y = Math.sin(t * 0.55) * 0.3
  // горожане
  klava.group.rotation.y = -2.2 + Math.sin(t * 0.7) * 0.06
  klava.armR.rotation.x = -0.35 + Math.sin(t * 1.8) * 0.12
  const hopK = (t * 0.42) % 1
  vitya.group.position.y = hopK < 0.16 ? Math.sin((hopK / 0.16) * Math.PI) * 0.17 : 0
  vitya.armL.rotation.x = Math.sin(t * 2.5) * 0.35
  vitya.armR.rotation.x = -Math.sin(t * 2.5) * 0.35
  // собираемое парит и крутится
  const floaters = [...baubles, ...snowmanItems, ...notes]
  floaters.forEach((it) => {
    if (!it.active || it.collected) return
    it.group.position.y = it.group.userData.baseY + Math.sin(t * 2 + it.phase) * 0.13
    it.group.rotation.y += dt * 1.4
  })
  // звезда и дерево после финала
  if (starGroup.visible) {
    starGroup.rotation.y += dt * 0.45
    const s = 6.6 + Math.sin(t * 3) * 0.9
    starGlow.scale.set(s, s, 1)
    if (step === 12) treeBulbs.forEach((b) => { b.mat.emissiveIntensity = 2.35 + Math.sin(t * 3.1 + b.t * 22) * 0.55 })
  }
  // дух Стужи парит и кружит кольца
  if (spirit.group.visible && !spiritDissolving) {
    spirit.group.position.y = Math.sin(t * 1.25) * 0.17
    spirit.rings.forEach((r, i) => { r.rotation.z += dt * (0.6 + i * 0.35) * (i % 2 ? -1 : 1) })
  }
  // сияние и искры снега
  if (window.__snowSparkle) window.__snowSparkle.material.opacity = 0.55 + Math.sin(t * 2.3) * 0.25
  if (window.__aur) window.__aur.material.opacity = 0.13 + Math.sin(t * 0.35) * 0.05
}

/* ---------- главный цикл ---------- */
const clock = new THREE.Clock()
function loop() {
  requestAnimationFrame(loop)
  const dt = Math.min(clock.getDelta(), 0.05)
  const t = clock.elapsedTime
  updateTweens(dt)
  updateBursts(dt)
  updateDialogue(dt)
  updatePlayer(dt, t)
  updateCamera(dt, t)
  updateInteractPrompt()
  updateMarker(t)
  updateWorldAnims(dt, t)
  updateSnowfall(dt, t)
  updateSmoke(t)
  renderer.render(scene, camera)
}
loop()




