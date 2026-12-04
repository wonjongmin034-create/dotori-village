import * as THREE from 'three'
import type { RefObject } from 'react'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { toonGradient } from './toon'

// 얼굴 — 눈·눈썹·입·볼을 그림(캔버스)으로 그려 머리 표면에 붙인다. 모든 캐릭터가 같은 그림을 함께 쓴다.
// 눈은 그룹의 scale.y 로 깜박인다 (Player·RemotePlayers 등이 eyeL/eyeR 을 움직인다).

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

// 큰 점 눈 — 까만 타원에 반짝이 두 개 (두 눈 모두 같은 쪽에 빛이 맺힌다)
function drawEye(g: CanvasRenderingContext2D) {
  g.fillStyle = '#1d130e'
  g.beginPath()
  g.ellipse(32, 48, 28, 44, 0, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#ffffff'
  g.beginPath()
  g.arc(43, 28, 12, 0, Math.PI * 2)
  g.fill()
  g.beginPath()
  g.arc(23, 66, 5.5, 0, Math.PI * 2)
  g.fill()
}

// 굵고 짧은 눈썹
function drawBrow(g: CanvasRenderingContext2D) {
  g.strokeStyle = '#3a2416'
  g.lineCap = 'round'
  g.lineWidth = 17
  g.beginPath()
  g.moveTo(12, 30)
  g.quadraticCurveTo(48, 8, 84, 24)
  g.stroke()
}

// ω 모양 작은 입
function drawMouth(g: CanvasRenderingContext2D) {
  g.strokeStyle = '#7a3b2e'
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.lineWidth = 7
  g.beginPath()
  g.moveTo(8, 10)
  g.quadraticCurveTo(24, 38, 40, 12)
  g.quadraticCurveTo(56, 38, 72, 10)
  g.stroke()
}

function drawBlush(g: CanvasRenderingContext2D) {
  const gr = g.createRadialGradient(64, 40, 4, 64, 40, 60)
  gr.addColorStop(0, 'rgba(255,128,128,0.85)')
  gr.addColorStop(0.6, 'rgba(255,140,140,0.45)')
  gr.addColorStop(1, 'rgba(255,140,140,0)')
  g.fillStyle = gr
  g.save()
  g.scale(1, 0.62)
  g.beginPath()
  g.arc(64, 64, 62, 0, Math.PI * 2)
  g.fill()
  g.restore()
}

let mats: { eyeL: THREE.Material; eyeR: THREE.Material; brow: THREE.Material; mouth: THREE.Material; blush: THREE.Material } | null = null
function faceMats() {
  if (mats) return mats
  const cut = (t: THREE.Texture) => new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.4 })
  mats = {
    eyeL: cut(canvasTex(64, 96, drawEye)),
    eyeR: cut(canvasTex(64, 96, drawEye)),
    brow: cut(canvasTex(96, 40, drawBrow)),
    mouth: cut(canvasTex(80, 40, drawMouth)),
    blush: new THREE.MeshBasicMaterial({ map: canvasTex(128, 80, drawBlush), transparent: true, depthWrite: false }),
  }
  return mats
}

const plane = new THREE.PlaneGeometry(1, 1)

// 머리(반지름 0.5, scale [1,0.94,0.96]) 표면 위 한 점에 붙이는 판
function onHead(x: number, y: number, lift = 0.012) {
  const yy = y / 0.94
  const z = Math.sqrt(Math.max(0, 0.25 - x * x - yy * yy)) * 0.96
  const ry = Math.atan2(x, z)
  const rx = -Math.atan2(y, z) * 0.8
  const n = new THREE.Vector3(x, y, z).normalize()
  return { pos: [x + n.x * lift, y + n.y * lift, z + n.z * lift] as [number, number, number], rot: [rx, ry, 0] as [number, number, number] }
}

// 눈은 얼굴 가운데보다 조금 아래, 서로 가깝게 (치비 비율)
export const EYE_Y = -0.075
const L = onHead(0.165, EYE_Y)
const R = onHead(-0.165, EYE_Y)
const BL = onHead(0.165, 0.105)
const BR = onHead(-0.165, 0.105)
const M = onHead(0, -0.215)
const CL = onHead(0.29, -0.19, 0.006)
const CR = onHead(-0.29, -0.19, 0.006)
const FLAT = { noOutline: true, noShadow: true }

export function Face({ eyeL, eyeR }: { eyeL: RefObject<THREE.Group | null>; eyeR: RefObject<THREE.Group | null> }) {
  const m = faceMats()
  return (
    <>
      <group ref={eyeL} position={L.pos} rotation={L.rot}>
        <mesh geometry={plane} material={m.eyeL} scale={[0.14, 0.19, 1]} userData={FLAT} />
      </group>
      <group ref={eyeR} position={R.pos} rotation={R.rot}>
        <mesh geometry={plane} material={m.eyeR} scale={[0.14, 0.19, 1]} userData={FLAT} />
      </group>
      <mesh geometry={plane} material={m.brow} position={BL.pos} rotation={[BL.rot[0], BL.rot[1], -0.08]} scale={[0.12, 0.06, 1]} userData={FLAT} />
      <mesh geometry={plane} material={m.brow} position={BR.pos} rotation={[BR.rot[0], BR.rot[1], 0.08]} scale={[-0.12, 0.06, 1]} userData={FLAT} />
      <mesh geometry={plane} material={m.mouth} position={M.pos} rotation={M.rot} scale={[0.1, 0.05, 1]} userData={FLAT} />
      <mesh geometry={plane} material={m.blush} position={CL.pos} rotation={CL.rot} scale={[0.19, 0.11, 1]} userData={FLAT} />
      <mesh geometry={plane} material={m.blush} position={CR.pos} rotation={CR.rot} scale={[0.19, 0.11, 1]} userData={FLAT} />
    </>
  )
}

// ─────────── 몽글몽글 머리 (기본 · 곱슬 · 뽀글) ───────────
// 작은 공을 머리에 빙 둘러 붙인 뒤 한 모양으로 합친다 — 캐릭터 하나에 그리기 한 번이라 학생이 많이 모여도 가볍다.
// 공마다 밝기를 조금씩 달리해서 (정점 색) 덩어리 사이가 입체적으로 보인다.

const P = (deg: number) => (deg * Math.PI) / 180
// 머리(타원체) 표면 위 점: 앞(+z) 기준 가로 각 a, 높이 각 e (0=눈높이, 90=정수리), k = 표면에서 얼마나 부풀릴지
function ell(a: number, e: number, k: number): THREE.Vector3 {
  return new THREE.Vector3(Math.sin(P(a)) * Math.cos(P(e)) * 0.5 * k, Math.sin(P(e)) * 0.47 * k, Math.cos(P(a)) * Math.cos(P(e)) * 0.48 * k)
}

type Part = { g: THREE.BufferGeometry; m: THREE.Matrix4; shade: number }
function merge(parts: Part[]) {
  const gs = parts.map(({ g, m, shade }) => {
    const c = (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(m)
    c.deleteAttribute('uv')
    const n = c.getAttribute('position').count
    c.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(shade), 3))
    return c
  })
  const out = mergeGeometries(gs)!
  out.computeBoundingSphere()
  return out
}

export type CurlKind = 'short' | 'curly' | 'afro'
// 종류별 부피: k = 머리에서 떨어진 정도, r = 덩어리 크기, top = 정수리를 더 올리기
const VOL: Record<CurlKind, { k: number; r: number; top: number }> = {
  short: { k: 0.2, r: 0.7, top: 0 }, // 기본 — 머리에 붙은 단정한 결
  curly: { k: 0.65, r: 0.92, top: 0.02 }, // 곱슬 — 풍성한 구름
  afro: { k: 1.6, r: 1.25, top: 0.08 }, // 뽀글 — 크고 둥글게
}

const curlCache = new Map<string, THREE.BufferGeometry>()
function curlGeo(kind: CurlKind, hat: boolean) {
  const key = kind + (hat ? ':hat' : '')
  const hit = curlCache.get(key)
  if (hit) return hit
  const v = VOL[kind]
  const parts: Part[] = []
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const ball = (a: number, e: number, k: number, r: number, sy = 1) => {
    if (hat && e > 34) return // 모자를 쓰면 윗부분은 모자 속으로
    const p = ell(a, e, 1 + (k - 1) * v.k)
    p.y += v.top * Math.max(0, Math.sin(P(e)))
    const shade = 0.86 + rnd() * 0.26
    parts.push({ g: new THREE.SphereGeometry(r * v.r, 12, 9), m: new THREE.Matrix4().compose(p, new THREE.Quaternion(), new THREE.Vector3(1, sy, 1)), shade })
  }
  // 바탕 — 정수리 + 옆·뒤 (얼굴 쪽은 비운다). 덩어리 사이 틈으로 보이므로 조금 어둡게
  if (!hat) {
    parts.push({ g: new THREE.SphereGeometry(0.5, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.33), m: new THREE.Matrix4().makeScale(1.07, 1.03, 1.05), shade: 0.8 })
  }
  parts.push({
    g: new THREE.SphereGeometry(0.5, 24, 14, Math.PI * 0.8, Math.PI * 1.4, hat ? Math.PI * 0.25 : 0, hat ? Math.PI * 0.35 : Math.PI * 0.6),
    m: new THREE.Matrix4().makeScale(1.06, 1.0, 1.05),
    shade: 0.8,
  })
  // 몽글몽글 덩어리
  ball(0, 90, 1.0, 0.2)
  for (let i = 0; i < 6; i++) ball(i * 60 + 15, 74, 1.02, 0.18)
  for (let i = 0; i < 10; i++) ball(i * 36, 52, 1.07, 0.17)
  for (let i = 0; i < 12; i++) {
    const a = i * 30 - 165
    if (Math.abs(a) < 60) continue
    ball(a, 28, 1.1, 0.17)
  }
  for (let a = 75; a <= 285; a += 26) ball(a, 2, 1.1, 0.16)
  for (let a = 105; a <= 255; a += 30) ball(a, -22, 1.05, 0.14)
  // 앞머리 — 눈썹 위까지 내려오는 작은 덩어리
  for (const a of [-48, -30, -12, 6, 24, 42]) ball(a, 40, 1.06, 0.14, 0.9)
  for (const a of [-38, -20, -2, 16, 34]) ball(a, hat ? 30 : 27, hat ? 1.08 : 1.02, 0.11, 0.85)
  for (const s of [-1, 1]) {
    ball(s * 62, 16, 1.08, 0.14)
    ball(s * 66, -4, 1.06, 0.12)
  }
  const g = merge(parts)
  curlCache.set(key, g)
  return g
}

export function CurlyHair({ color, kind = 'short', hat = false }: { color: string; kind?: CurlKind; hat?: boolean }) {
  return (
    <mesh geometry={curlGeo(kind, hat)}>
      <meshToonMaterial gradientMap={toonGradient} color={color} vertexColors />
    </mesh>
  )
}
