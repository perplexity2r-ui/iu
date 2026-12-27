import * as THREE from 'three'

/* Масляные текстуры: каждый материал мира рисуется на canvas
   густыми мазками и тут же служит bump-картой (рельеф краски). */

function mulberry(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function oilTexture({ size = 512, base, palette, strokes = 2400, seed = 7, dir = 'h' }) {
  const c = document.createElement('canvas'); c.width = c.height = size
  const x = c.getContext('2d'); const r = mulberry(seed)
  x.fillStyle = base; x.fillRect(0, 0, size, size)
  for (let i = 0; i < 46; i++) {
    x.globalAlpha = 0.10 + r() * 0.10
    x.fillStyle = palette[Math.floor(r() * palette.length)]
    x.beginPath()
    x.ellipse(r() * size, r() * size, 40 + r() * 150, 24 + r() * 80, r() * Math.PI, 0, Math.PI * 2)
    x.fill()
  }
  const baseAngle = dir === 'h' ? 0 : dir === 'v' ? Math.PI / 2 : dir === 'd' ? 0.7 : null
  for (let i = 0; i < strokes; i++) {
    const px = r() * size, py = r() * size
    const len = 14 + r() * 46, w = 2.5 + r() * 7
    const ang = baseAngle === null ? r() * Math.PI : baseAngle + (r() - 0.5) * 0.65
    x.globalAlpha = 0.22 + r() * 0.5
    x.strokeStyle = palette[Math.floor(r() * palette.length)]
    x.lineWidth = w; x.lineCap = 'round'
    x.beginPath(); x.moveTo(px, py)
    x.quadraticCurveTo(
      px + Math.cos(ang) * len * 0.5 + (r() - 0.5) * 8,
      py + Math.sin(ang) * len * 0.5 + (r() - 0.5) * 8,
      px + Math.cos(ang) * len, py + Math.sin(ang) * len)
    x.stroke()
    if (r() < 0.3) { // блик импасто поверх мазка
      x.globalAlpha = 0.14 + r() * 0.24; x.lineWidth = w * 0.35; x.strokeStyle = '#ffffff'
      x.beginPath(); x.moveTo(px - w * 0.3, py - w * 0.3)
      x.lineTo(px + Math.cos(ang) * len * 0.7, py + Math.sin(ang) * len * 0.7 - w * 0.3); x.stroke()
    }
  }
  for (let i = 0; i < 500; i++) {
    x.globalAlpha = 0.12 + r() * 0.3
    x.fillStyle = palette[Math.floor(r() * palette.length)]
    x.beginPath(); x.ellipse(r() * size, r() * size, 1 + r() * 3.5, 1 + r() * 2, r() * 3, 0, Math.PI * 2); x.fill()
  }
  x.globalAlpha = 1
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.anisotropy = 4
  return tex
}

export function oilMat(opts, { repeatX = 1, repeatY = 1, rough = 0.92, metal = 0, bump = 0.45 } = {}) {
  const tex = oilTexture(opts); tex.repeat.set(repeatX, repeatY)
  return new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: bump, roughness: rough, metalness: metal })
}

function skyTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512
  const x = c.getContext('2d'); const r = mulberry(99)
  const g = x.createLinearGradient(0, 0, 0, 512)
  g.addColorStop(0, '#0a1430'); g.addColorStop(0.45, '#16294e'); g.addColorStop(0.75, '#27436b'); g.addColorStop(1, '#3d5a80')
  x.fillStyle = g; x.fillRect(0, 0, 1024, 512)
  const cols = ['#1d3a66', '#2b4f82', '#12264a', '#3a6496', '#22406e', '#31598c']
  for (let i = 0; i < 900; i++) { // вихревые мазки Ван-Гогова неба
    const px = r() * 1024, py = r() * 512, len = 20 + r() * 70
    x.globalAlpha = 0.16 + r() * 0.4; x.strokeStyle = cols[Math.floor(r() * cols.length)]
    x.lineWidth = 3 + r() * 7; x.lineCap = 'round'
    x.beginPath(); x.moveTo(px, py)
    x.quadraticCurveTo(px + len * 0.5, py - 6 - r() * 12, px + len, py - r() * 8); x.stroke()
  }
  for (let i = 0; i < 260; i++) { // звёзды
    x.globalAlpha = 0.4 + r() * 0.6; x.fillStyle = r() < 0.15 ? '#ffe9b0' : '#ffffff'
    const px = r() * 1024, py = r() * 340, s = 0.8 + r() * 2.2
    x.beginPath(); x.arc(px, py, s, 0, Math.PI * 2); x.fill()
  }
  x.globalAlpha = 1
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export function moonTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256
  const x = c.getContext('2d'); const r = mulberry(55)
  const g = x.createRadialGradient(128, 128, 20, 128, 128, 118)
  g.addColorStop(0, '#fff6d8'); g.addColorStop(0.75, '#f3e2ae'); g.addColorStop(1, '#dcc084')
  x.fillStyle = g; x.beginPath(); x.arc(128, 128, 118, 0, Math.PI * 2); x.fill()
  for (let i = 0; i < 160; i++) {
    x.globalAlpha = 0.1 + r() * 0.25
    x.fillStyle = pickLocal(r, ['#e8d29a', '#ffffff', '#cdb274'])
    x.beginPath(); x.ellipse(r() * 256, r() * 256, 4 + r() * 16, 3 + r() * 9, r() * 3, 0, Math.PI * 2); x.fill()
  }
  x.globalAlpha = 1
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace
  return tex
}
function pickLocal(r, arr) { return arr[Math.floor(r() * arr.length)] }

export function radialTexture(inner = 'rgba(255,255,255,1)', edge = 'rgba(255,255,255,0)') {
  const c = document.createElement('canvas'); c.width = c.height = 128
  const x = c.getContext('2d')
  const g = x.createRadialGradient(64, 64, 2, 64, 64, 62)
  g.addColorStop(0, inner); g.addColorStop(1, edge)
  x.fillStyle = g; x.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}

export function stripesTexture(colors, w = 512, horizontal = false) {
  const c = document.createElement('canvas'); c.width = c.height = w
  const x = c.getContext('2d'); const r = mulberry(horizontal ? 77 : 78)
  const band = w / (colors.length * 2)
  for (let i = 0; i < colors.length * 2; i++) {
    x.fillStyle = colors[i % colors.length]
    if (horizontal) x.fillRect(0, i * band, w, band + 1); else x.fillRect(i * band, 0, band + 1, w)
  }
  for (let i = 0; i < 900; i++) { // масляные мазки поверх полос
    x.globalAlpha = 0.1 + r() * 0.3; x.lineWidth = 3 + r() * 6; x.lineCap = 'round'
    x.strokeStyle = pickLocal(r, [...colors, '#ffffff', '#8a6a4a'])
    const px = r() * w, py = r() * w
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + (horizontal ? 26 : 8) - r() * 16, py + (horizontal ? 8 : 26) - r() * 16); x.stroke()
  }
  x.globalAlpha = 1
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  return tex
}

export function noteTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256
  const x = c.getContext('2d')
  x.font = 'bold 190px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'
  const g = x.createLinearGradient(0, 30, 0, 226)
  g.addColorStop(0, '#ffe9a8'); g.addColorStop(0.55, '#f5bc3f'); g.addColorStop(1, '#c9821e')
  x.lineWidth = 10; x.strokeStyle = '#7a4a08'; x.strokeText('♪', 128, 138)
  x.fillStyle = g; x.fillText('♪', 128, 138)
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export function labelSprite(text, scaleW = 2.6) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128
  const x = c.getContext('2d')
  x.fillStyle = 'rgba(247,236,210,0.94)'
  x.strokeStyle = '#8a6a35'; x.lineWidth = 6
  if (x.roundRect) { x.beginPath(); x.roundRect(10, 18, 492, 92, 46); x.fill(); x.stroke() }
  else { x.fillRect(10, 18, 492, 92); x.strokeRect(10, 18, 492, 92) }
  x.font = '600 54px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'
  x.fillStyle = '#4a2f16'; x.fillText(text, 256, 66)
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false })
  const spr = new THREE.Sprite(mat)
  spr.scale.set(scaleW, scaleW * 0.25, 1)
  return spr
}

/* ---------- общие материалы мира ---------- */
const snowSeed = (seed) => ({ base: '#dbe7f8', palette: ['#ffffff', '#c9dcf5', '#aebfe6', '#e8f1ff', '#b9c8ec', '#f4eedd'], strokes: 3200, seed, dir: 'h' })

export const MAT = {
  snow: oilMat(snowSeed(11), { repeatX: 14, repeatY: 14, rough: 0.95 }),
  snowPile: oilMat(snowSeed(23), { repeatX: 2, repeatY: 2, rough: 0.9 }),
  snowRoof: oilMat(snowSeed(29), { repeatX: 3, repeatY: 2, rough: 0.92 }),
  path: oilMat({ base: '#b9bfce', palette: ['#d8c9a8', '#a8b2c8', '#cbbd9f', '#98a5c2', '#e3dcc4', '#8e9bb8'], strokes: 3000, seed: 31, dir: 'h' }, { repeatX: 5, repeatY: 5, rough: 1 }),
  pine: oilMat({ base: '#1d4632', palette: ['#2c6142', '#173a2a', '#356f4c', '#214e38', '#42805a', '#122e21'], strokes: 3400, seed: 41, dir: 'd' }, { repeatX: 3, repeatY: 2, rough: 0.95 }),
  pineDark: oilMat({ base: '#17392a', palette: ['#234e37', '#10291d', '#2c5f43', '#1a4230'], strokes: 3200, seed: 43, dir: 'd' }, { repeatX: 3, repeatY: 2, rough: 0.95 }),
  trunk: oilMat({ base: '#5a3d26', palette: ['#6e4c2f', '#452d1a', '#7d5a39', '#38241a', '#87643f'], strokes: 2600, seed: 53, dir: 'v' }, { repeatX: 2, repeatY: 2 }),
  woodDark: oilMat({ base: '#4c3421', palette: ['#5f422a', '#3a2817', '#715136', '#2f2012'], strokes: 2600, seed: 59, dir: 'h' }, { repeatX: 2, repeatY: 2 }),
  stone: oilMat({ base: '#7787a0', palette: ['#8b9bb4', '#626f88', '#9fadc2', '#55627c', '#aebfd6'], strokes: 3000, seed: 61, dir: 'h' }, { repeatX: 3, repeatY: 1 }),
  ice: oilMat({ base: '#a9cfe8', palette: ['#c4e2f4', '#8fbcd9', '#d9eefb', '#7fabcc'], strokes: 2400, seed: 67, dir: 'd' }, { rough: 0.28, bump: 0.2 }),
  metalDark: new THREE.MeshStandardMaterial({ color: 0x22303a, roughness: 0.55, metalness: 0.7 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xd99b2e, roughness: 0.3, metalness: 0.85, emissive: 0x6b3d05, emissiveIntensity: 0.35 }),
  coal: new THREE.MeshStandardMaterial({ color: 0x14161c, roughness: 0.6 }),
  windowLit: new THREE.MeshStandardMaterial({ color: 0xffc98a, emissive: 0xff9d2e, emissiveIntensity: 1.7, roughness: 0.4 }),
  frost: new THREE.MeshStandardMaterial({ color: 0xdcecfb, roughness: 0.35, transparent: true, opacity: 0.85 }),
  sky: null, // выставляется в main
}
MAT.sky = new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, fog: false })

export const housePalettes = [
  { base: '#8a5a34', palette: ['#9c6a3e', '#74481f', '#a97a4c', '#65401f', '#b98a58'] },
  { base: '#5d7d6a', palette: ['#6f927d', '#4c6a58', '#83a892', '#42604e'] },
  { base: '#9a6270', palette: ['#ad7484', '#84505f', '#bc8a97', '#754654'] },
  { base: '#4f6d8f', palette: ['#60819f', '#3f5977', '#7595b3', '#35506e'] },
  { base: '#a8834f', palette: ['#bb975f', '#8f6f3e', '#cbab77', '#7d6034'] },
  { base: '#6d5a84', palette: ['#7f6b99', '#594973', '#937fb0', '#4c3f63'] },
]

export function houseWallMat(p) {
  return oilMat({ base: p.base, palette: p.palette, strokes: 2800, seed: 100 + Math.floor(Math.random() * 900), dir: 'h' }, { repeatX: 2, repeatY: 1 })
}
export function clothMat(base, palette, seed = 300) {
  return oilMat({ base, palette, strokes: 2600, seed, dir: 'h' }, { repeatX: 2, repeatY: 2 })
}
