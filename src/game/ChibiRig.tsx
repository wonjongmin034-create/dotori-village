import * as THREE from 'three'
import type { RefObject } from 'react'
import { toonGradient } from './toon'
import type { WeaponFamily } from './weapons'

// 꼬마 모험가 몸 (2.3등신) — 받은 디자인 코드(createCharacter)의 도형·위치·색을 그대로 옮겼다.
// 좌표는 원본 코드 그대로 (발 = 0, 머리 가운데 = 1.75). 캐릭터 전체를 K 배로 줄여서 게임에 넣는다.
// 도형과 재료는 모든 캐릭터가 함께 쓴다 (학생이 많이 모여도 가볍게).

export const K = 0.82 // 원본 크기 → 게임 크기
export const HEAD_Y = 1.75 // 머리 가운데 (원본 좌표)
export const BODY_Y = 0.94 // 몸통 가운데 (원본 좌표) — 몸통 그룹의 기준점
export const ARM_X = 0.31
export const ARM_Y = 1.19
export const ARM_SPLAY = 0.17 // 팔을 살짝 벌린 각도
export const LEG_X = 0.145
export const LEG_Y = 0.67
export const FOOT = -0.065 // 신발 바닥이 땅에 닿게 내린다
// 앉을 때(자전거·말·의자) 엉덩이가 예전 몸보다 얼마나 높은지 (게임 크기)
export const HIP_DROP = (LEG_Y + FOOT) * K - 0.3

export const C = {
  eye: '#382820',
  boot: '#573a2c',
  leather: '#775032',
  shirt: '#ead9bd',
  pants: '#604936',
  steel: '#bcc6d1',
  darkSteel: '#657381',
  gold: '#e9b95a',
  fur: '#eee0bd',
}

type JobSpec = { color: string; accent: string; armor: boolean; cape: string; trim: string }
export const RJOB: Record<WeaponFamily, JobSpec> = {
  sword: { color: '#315fae', accent: '#e6b45c', armor: true, cape: '#315fae', trim: '#e6b45c' },
  bow: { color: '#638f38', accent: '#9f783d', armor: false, cape: '#638f38', trim: '#97b85a' },
  staff: { color: '#6942a4', accent: '#e6b45c', armor: false, cape: '#6942a4', trim: '#e6b45c' },
  spear: { color: '#b63d37', accent: '#e6b45c', armor: true, cape: '#b63d37', trim: '#e6b45c' },
  axe: { color: '#824b30', accent: '#c58b53', armor: false, cape: '#a03b31', trim: '#c58b53' },
  // 수호자 — 원본에 없는 직업이라 같은 방식(갑옷 + 초록 망토 + 등 방패)으로 만들었다
  hammer: { color: '#3f8a5a', accent: '#e6b45c', armor: true, cape: '#3f8a5a', trim: '#e6b45c' },
}

// 2차 전직 — 계약한 수호 신수 빛깔의 망토·옷 (금빛 테두리, 금 어깨 갑옷)
type Job2Spec = { color: string; cape: string; trim: string; mark: string }
export const RJOB2: Record<WeaponFamily, Job2Spec> = {
  sword: { color: '#24488c', cape: '#eef1f6', trim: '#e9b95a', mark: '#2b2f3a' }, // 백호: 흰 망토 + 검은 줄무늬
  axe: { color: '#5e3a22', cape: '#1e4a46', trim: '#e9b95a', mark: '#3f8a5a' }, // 현무: 검푸른 망토 + 거북 등껍질
  spear: { color: '#8c1d2a', cape: '#8c1d2a', trim: '#e9b95a', mark: '#f4f1e6' }, // 해치: 진홍 망토 + 금 뿔
  bow: { color: '#a8401f', cape: '#e2582c', trim: '#ffd23c', mark: '#ffd23c' }, // 주작: 불꽃 망토 + 깃털
  staff: { color: '#2f6fa8', cape: '#1f7f8c', trim: '#e9b95a', mark: '#7fe0d0' }, // 청룡: 청록 망토 + 여의주
  hammer: { color: '#3a3f47', cape: '#7a2e1c', trim: '#ff8a3c', mark: '#ff8a3c' }, // 불가사리: 쇳빛 옷 + 불꽃 망토
}

// ─────────── 함께 쓰는 도형 ───────────
const G = {
  sphere: new THREE.SphereGeometry(1, 14, 10),
  fine: new THREE.SphereGeometry(1, 24, 18),
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 12),
  cone: new THREE.ConeGeometry(1, 1, 12),
  ring: new THREE.TorusGeometry(1, 0.095, 6, 18),
}
type GeoKey = keyof typeof G

// 별 (원본: 가운데 + 뾰족 8개, 판 모양) — 반지름 1
const starGeo = (() => {
  const v = [0, 0, 0]
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    const r = i % 2 ? 0.32 : 1
    v.push(Math.sin(a) * r, Math.cos(a) * r, 0)
  }
  const idx: number[] = []
  for (let i = 0; i < 8; i++) idx.push(0, 1 + i, 1 + ((i + 1) % 8))
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
})()

// 짧은 망토 (원본 좌표에서 몸통 가운데를 뺀 값)
const CAPE_V: [number, number, number][] = [
  [-0.27, 1.23, -0.22],
  [0, 1.25, -0.24],
  [0.27, 1.23, -0.22],
  [-0.43, 0.5, -0.34],
  [0, 0.46, -0.42],
  [0.43, 0.5, -0.34],
]
const capeGeoR = (() => {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(CAPE_V.flatMap(([x, y, z]) => [x, y - BODY_Y, z]), 3))
  g.setIndex([0, 3, 1, 1, 3, 4, 1, 4, 2, 2, 4, 5])
  g.computeVertexNormals()
  return g
})()

// 수호자 등 방패 (연 모양)
function kite(w: number, h: number) {
  const s = new THREE.Shape()
  s.moveTo(-w, h * 0.45)
  s.lineTo(w, h * 0.45)
  s.lineTo(w, -h * 0.05)
  s.quadraticCurveTo(w * 0.9, -h * 0.4, 0, -h * 0.55)
  s.quadraticCurveTo(-w * 0.9, -h * 0.4, -w, -h * 0.05)
  s.closePath()
  return s
}
const shieldGeo = new THREE.ExtrudeGeometry(kite(0.2, 0.5), { depth: 0.05, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1 })
const shieldMidGeo = new THREE.ExtrudeGeometry(kite(0.15, 0.4), { depth: 0.02, bevelEnabled: false })

// ─────────── 함께 쓰는 재료 (색마다 하나) ───────────
const mats = new Map<string, THREE.Material>()
export function tm(color: string, double = false) {
  const key = color + (double ? ':2' : '')
  let m = mats.get(key)
  if (!m) {
    m = new THREE.MeshToonMaterial({ color, gradientMap: toonGradient, side: double ? THREE.DoubleSide : THREE.FrontSide })
    mats.set(key, m)
  }
  return m
}
export function lighter(color: string, l = 0.08) {
  return '#' + new THREE.Color(color).offsetHSL(0, 0, l).getHexString()
}

type V3 = [number, number, number]
const FLAT = { noOutline: true, noShadow: true }

// 도형 하나 (원본의 ball/box/cyl/cone 과 같다: 반지름 1짜리 도형을 s 만큼 늘린다)
function Pt({ g = 'sphere', c, p, s, r, flat, double }: { g?: GeoKey; c: string; p: V3; s: V3; r?: V3; flat?: boolean; double?: boolean }) {
  return <mesh geometry={G[g]} material={tm(c, double)} position={p} scale={s} rotation={r} userData={flat ? FLAT : undefined} />
}
const Ball = (p: { c: string; p: V3; s: V3; r?: V3; fine?: boolean; flat?: boolean }) => <Pt g={p.fine ? 'fine' : 'sphere'} {...p} />

// 두 점을 잇는 막대 (원본 bar)
const UP = new THREE.Vector3(0, 1, 0)
function Bar({ a, b, r = 0.035, c }: { a: V3; b: V3; r?: number; c: string }) {
  const va = new THREE.Vector3(...a)
  const vb = new THREE.Vector3(...b)
  const d = vb.clone().sub(va)
  const len = d.length()
  const q = new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())
  const mid = va.add(vb).multiplyScalar(0.5)
  return <mesh geometry={G.cyl} material={tm(c)} position={mid} quaternion={q} scale={[r, len, r]} />
}

function Star({ c, p, r }: { c: string; p: V3; r: number }) {
  return <mesh geometry={starGeo} material={tm(c, true)} position={p} scale={[r, r, r]} />
}

// 몸통 그룹 좌표로 바꾸기 (원본 y − 몸통 가운데)
const b = (x: number, y: number, z: number): V3 => [x, y - BODY_Y, z]

// ─────────── 머리 ───────────

// 원본 얼굴: 입체 눈 + 반짝이, 눈썹, 볼, 귀, 코, 입. 눈은 그룹째 세로로 줄여서 깜박인다.
export function ChibiFace({ skin, hair, eyeL, eyeR }: { skin: string; hair: string; eyeL: RefObject<THREE.Group | null>; eyeR: RefObject<THREE.Group | null> }) {
  return (
    <>
      <Ball c={skin} p={[0, 0, 0.015]} s={[0.49, 0.49, 0.435]} fine />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Ball c={skin} p={[s * 0.46, -0.05, 0.005]} s={[0.084, 0.105, 0.09]} />
          <Ball c="#e7aa87" p={[s * 0.48, -0.05, 0.055]} s={[0.042, 0.057, 0.025]} flat />
          <group ref={s > 0 ? eyeL : eyeR} position={[s * 0.166, -0.025, 0.405]}>
            <Ball c={C.eye} p={[0, 0, 0]} s={[0.067, 0.093, 0.035]} r={[0, s * 0.12, 0]} fine flat />
            <Ball c="#ffffff" p={[-0.018, 0.037, 0.032]} s={[0.023, 0.028, 0.009]} flat />
          </group>
          <Ball c="#f2b397" p={[s * 0.275, -0.13, 0.356]} s={[0.055, 0.023, 0.012]} r={[0, s * 0.5, 0]} flat />
          <Ball c={hair} p={[s * 0.165, 0.1, 0.397]} s={[0.064, 0.016, 0.014]} r={[0, 0, -s * 0.12]} flat />
        </group>
      ))}
      <Ball c="#c47b65" p={[0, -0.15, 0.418]} s={[0.028, 0.012, 0.012]} flat />
      <Ball c="#f3b98e" p={[0, -0.095, 0.435]} s={[0.025, 0.025, 0.018]} flat />
    </>
  )
}

// 원본 머리카락: 뒤통수·정수리 덩어리 + 옆머리 + 옆으로 쓸어 넘긴 앞머리.
// 모자를 쓰면 정수리 덩어리를 빼고 뒤통수를 낮춘다 (모자 속으로).
const BANGS: [number, number, number, number, number, number, number][] = [
  [-0.32, 0.2, 0.31, 0.17, 0.23, 0.16, -0.4],
  [-0.15, 0.235, 0.37, 0.18, 0.25, 0.14, -0.42],
  [0.04, 0.25, 0.38, 0.17, 0.24, 0.13, -0.48],
  [0.23, 0.22, 0.34, 0.17, 0.21, 0.15, 0.39],
  [0.38, 0.14, 0.23, 0.12, 0.2, 0.17, 0.34],
]
export function ChibiHair({ color, hat }: { color: string; hat: boolean }) {
  const light = lighter(color)
  return (
    <>
      {hat ? (
        <Ball c={color} p={[0, 0.08, -0.13]} s={[0.51, 0.41, 0.43]} fine />
      ) : (
        <>
          <Ball c={color} p={[0, 0.17, -0.13]} s={[0.51, 0.43, 0.43]} fine />
          <Ball c={color} p={[0, 0.3, 0.015]} s={[0.49, 0.26, 0.4]} fine />
          <Ball c={light} p={[-0.14, 0.46, -0.01]} s={[0.17, 0.1, 0.14]} r={[0, 0, 0.35]} />
        </>
      )}
      {[-1, 1].map((s) => (
        <Ball key={s} c={color} p={[s * 0.408, 0.075, 0.12]} s={[0.115, 0.23, 0.19]} r={[0, 0, -s * 0.12]} />
      ))}
      {BANGS.map(([x, y, z, sx, sy, sz, rot], i) => (
        <Ball key={i} c={light} p={[x, y, z]} s={[sx, sy, sz]} r={[0, 0, rot]} />
      ))}
    </>
  )
}

// 마법사 모자 (머리 그룹 안)
export function MageHat({ j2 }: { j2?: boolean }) {
  const j = j2 ? { ...RJOB.staff, color: RJOB2.staff.color } : RJOB.staff
  return (
    <group position={[0, 0.37, 0]}>
      <Pt g="cyl" c={j2 ? "#1f4f7c" : "#4d327e"} p={[0, 0, 0]} s={[0.65, 0.07, 0.51]} />
      <Pt g="cyl" c={j.color} p={[0, 0.048, 0]} s={[0.58, 0.065, 0.46]} />
      <Pt g="cone" c={j.color} p={[0, 0.3, -0.025]} s={[0.38, 0.58, 0.34]} r={[0, 0, -0.15]} />
      <Pt g="cyl" c={j.accent} p={[0, 0.116, 0]} s={[0.365, 0.08, 0.33]} />
      <Star c={j.accent} p={[0.03, 0.19, 0.3]} r={0.065} />
      <Ball c="#e4b052" p={[0.1, 0.57, -0.025]} s={[0.055, 0.055, 0.055]} />
    </group>
  )
}

// ─────────── 몸통 (몸통 그룹 안: 원점 = 몸통 가운데) ───────────

// 기본 몸통: 목 + 윗몸 + 엉덩이. belt=true 면 원본 일반인처럼 허리띠와 목 끈.
export function TorsoBase({ skin, top, hips, belt }: { skin: string; top: string; hips: string; belt: boolean }) {
  return (
    <>
      <Ball c={skin} p={b(0, 1.32, 0)} s={[0.12, 0.12, 0.12]} />
      <Ball c={top} p={b(0, 1.02, 0)} s={[0.31, 0.36, 0.235]} fine />
      <Ball c={hips} p={b(0, 0.7, 0)} s={[0.27, 0.2, 0.19]} />
      {belt && <Belt />}
      {belt && [-1, 1].map((s) => <Bar key={s} c={C.leather} a={b(0, 1.11, 0.227)} b={b(s * 0.08, 1.21, 0.21)} r={0.012} />)}
    </>
  )
}

function Belt() {
  return (
    <>
      <Pt g="box" c={C.leather} p={b(0, 0.79, 0.016)} s={[0.56, 0.102, 0.42]} />
      <Pt g="box" c={C.gold} p={b(0, 0.79, 0.239)} s={[0.13, 0.106, 0.035]} />
      <Pt g="box" c={C.leather} p={b(0, 0.79, 0.26)} s={[0.073, 0.053, 0.018]} />
    </>
  )
}

// 직업 옷 몸통 (원본 그대로)
export function JobTorso({ f, skin, j2 }: { f: WeaponFamily; skin: string; j2?: boolean }) {
  const j = j2 ? { ...RJOB[f], color: RJOB2[f].color, accent: C.gold } : RJOB[f]
  return (
    <>
      <Ball c={skin} p={b(0, 1.32, 0)} s={[0.12, 0.12, 0.12]} />
      <Ball c={j.color} p={b(0, 1.02, 0)} s={[0.31, 0.36, 0.235]} fine />
      <Ball c={j.color} p={b(0, 0.7, 0)} s={[0.27, 0.2, 0.19]} />
      <Belt />
      {j.armor && (
        <>
          <Ball c={C.steel} p={b(0, 1.07, 0.18)} s={[0.245, 0.23, 0.085]} />
          <Bar c={j.accent} a={b(-0.17, 1.15, 0.26)} b={b(0, 1.03, 0.275)} r={0.022} />
          <Bar c={j.accent} a={b(0, 1.03, 0.275)} b={b(0.17, 1.15, 0.26)} r={0.022} />
        </>
      )}
      {f === 'bow' && (
        <>
          <Ball c={j.color} p={b(0, 1.25, -0.015)} s={[0.37, 0.13, 0.28]} />
          <Bar c={C.leather} a={b(-0.21, 1.2, 0.17)} b={b(0.21, 0.83, 0.235)} r={0.044} />
          <group position={b(0.23, 0.99, -0.3)} rotation={[0, 0, -0.37]}>
            <Pt g="cyl" c={C.leather} p={[0, 0, 0]} s={[0.12, 0.52, 0.12]} />
            <Pt g="cyl" c="#a4784a" p={[0, 0.24, 0]} s={[0.13, 0.06, 0.13]} />
            {[-1, 0, 1].map((i) => (
              <group key={i}>
                <Pt g="cyl" c="#c6a376" p={[i * 0.065, 0.33, 0]} s={[0.014, 0.28, 0.014]} />
                <Pt g="box" c={C.fur} p={[i * 0.065, 0.46, 0]} s={[0.04, 0.1, 0.055]} />
              </group>
            ))}
          </group>
        </>
      )}
      {f === 'staff' && (
        <>
          <Pt g="cone" c={j.color} p={b(0, 0.7, 0)} s={[0.35, 0.55, 0.29]} r={[0, 0, Math.PI]} />
          <Star c={j.accent} p={b(0, 1.09, 0.244)} r={0.085} />
        </>
      )}
      {f === 'axe' && (
        <>
          {Array.from({ length: 9 }, (_, i) => {
            const a = (i * Math.PI) / 4
            return <Ball key={i} c={C.fur} p={b(Math.cos(a) * 0.29, 1.25, Math.sin(a) * 0.22)} s={[0.14, 0.1, 0.13]} />
          })}
          {[-1, 1].map((s) => (
            <Ball key={s} c={C.fur} p={b(s * 0.32, 1.23, 0)} s={[0.18, 0.12, 0.17]} />
          ))}
          <Bar c={C.leather} a={b(-0.21, 1.16, 0.19)} b={b(0.21, 0.86, 0.24)} r={0.055} />
          <Pt g="box" c={C.gold} p={b(0, 1.02, 0.28)} s={[0.09, 0.09, 0.04]} />
        </>
      )}
    </>
  )
}

// 망토 — 직업이 있으면 어떤 옷·코스튬을 입어도 보인다
export function JobCapeR({ f, j2 }: { f: WeaponFamily; j2?: boolean }) {
  const j = j2 ? { ...RJOB[f], cape: RJOB2[f].cape, trim: RJOB2[f].trim } : RJOB[f]
  const t = j.trim
  return (
    <>
      <mesh geometry={capeGeoR} material={tm(j.cape, true)} />
      {j2 && <Cape2Mark f={f} />}
      <Bar c={t} a={b(-0.27, 1.23, -0.23)} b={b(-0.43, 0.5, -0.35)} r={0.018} />
      <Bar c={t} a={b(-0.43, 0.5, -0.35)} b={b(0, 0.46, -0.43)} r={0.018} />
      <Bar c={t} a={b(0, 0.46, -0.43)} b={b(0.43, 0.5, -0.35)} r={0.018} />
      <Bar c={t} a={b(0.43, 0.5, -0.35)} b={b(0.27, 1.23, -0.23)} r={0.018} />
      {f === 'hammer' ? (
        <group position={b(0, 0.9, -0.43)} rotation={[0.2, Math.PI, 0]}>
          <mesh geometry={shieldGeo} material={tm(C.steel)} position={[0, 0, -0.03]} />
          <mesh geometry={shieldMidGeo} material={tm(j.color)} position={[0, 0.01, 0.03]} />
          <Star c={C.gold} p={[0, 0.03, 0.06]} r={0.08} />
        </group>
      ) : j2 ? null : (
        <Star c={t} p={b(0, 0.8, -0.355)} r={0.085} />
      )}
    </>
  )
}

// 2차 전직 망토 무늬 — 신수마다 다르게 (망토 판은 어깨 (y 1.24, z -0.23) → 아랫단 (y 0.48, z -0.4) 으로 기운다)
const capeZ = (y: number) => -0.23 - ((1.24 - y) / 0.76) * 0.17 - 0.02
function Cape2Mark({ f }: { f: WeaponFamily }) {
  const m = RJOB2[f].mark
  const tilt: V3 = [Math.atan2(0.17, 0.76), 0, 0]
  switch (f) {
    case 'sword': // 백호 줄무늬
      return (
        <>
          {[0.98, 0.8, 0.62].map((y, i) => (
            <group key={i}>
              <Pt g="cone" c={m} p={b(-0.17 - i * 0.03, y, capeZ(y))} s={[0.055, 0.24, 0.012]} r={[tilt[0], 0, 1.25]} />
              <Pt g="cone" c={m} p={b(0.17 + i * 0.03, y, capeZ(y))} s={[0.055, 0.24, 0.012]} r={[tilt[0], 0, -1.25]} />
            </group>
          ))}
        </>
      )
    case 'axe': // 현무 등껍질 (육각형)
      return (
        <group position={b(0, 0.82, capeZ(0.82))} rotation={[tilt[0] - Math.PI / 2, 0, 0]}>
          <Pt g="cyl" c={RJOB2.axe.trim} p={[0, 0, 0]} s={[0.17, 0.012, 0.17]} />
          <mesh geometry={hexGeo} material={tm(m)} position={[0, -0.008, 0]} scale={[0.14, 0.012, 0.14]} />
        </group>
      )
    case 'spear': // 해치 뿔
      return <Pt g="cone" c={RJOB2.spear.trim} p={b(0, 0.86, capeZ(0.86))} s={[0.06, 0.2, 0.02]} r={tilt} />
    case 'bow': // 주작 깃털 (아랫단)
      return (
        <>
          {[-0.3, -0.15, 0, 0.15, 0.3].map((x, i) => (
            <Pt key={i} g="cone" c={i % 2 ? RJOB2.bow.trim : '#ff7a3c'} p={[x, 0.42 - BODY_Y - Math.abs(x) * 0.12, -0.41 + Math.abs(x) * 0.12]} s={[0.06, 0.16, 0.025]} r={[Math.PI, 0, x * 0.8]} />
          ))}
        </>
      )
    case 'staff': // 청룡 여의주
      return (
        <>
          <Ball c={m} p={b(0, 0.82, capeZ(0.82) - 0.02)} s={[0.07, 0.07, 0.07]} />
          <mesh geometry={G.ring} material={tm(RJOB2.staff.trim)} position={b(0, 0.82, capeZ(0.82))} scale={[0.11, 0.11, 0.11]} rotation={tilt} />
        </>
      )
    default: // 불가사리 불꽃 (아랫단)
      return (
        <>
          {[-0.28, -0.1, 0.1, 0.28].map((x, i) => (
            <Pt key={i} g="cone" c={i % 2 ? '#ffd23c' : m} p={[x, 0.36 - BODY_Y, -0.4 + Math.abs(x) * 0.1]} s={[0.07, 0.18, 0.03]} />
          ))}
        </>
      )
  }
}
const hexGeo = new THREE.CylinderGeometry(1, 1, 1, 6)

// ─────────── 팔 (팔 그룹 안: 원점 = 어깨) ───────────
// 원본: 소매 공 + 손(아래팔) 공. 직업이면 장갑·팔찌, 갑옷 직업은 어깨 갑옷.
export function ArmR({ sleeve, hand, job, j2 }: { sleeve: string; hand: string; job?: WeaponFamily | null; j2?: boolean }) {
  const j = job ? (j2 ? { ...RJOB[job], color: RJOB2[job].color } : RJOB[job]) : null
  return (
    <>
      <Ball c={j ? j.color : sleeve} p={[0, -0.12, 0]} s={[0.12, 0.2, 0.125]} />
      <Ball c={j ? C.leather : hand} p={[0, -0.3, 0.017]} s={[0.102, 0.125, 0.106]} />
      {j && <Pt g="cyl" c={j.armor ? C.steel : C.leather} p={[0, -0.23, 0]} s={[0.112, 0.105, 0.11]} />}
      {j?.armor && (
        <>
          <Ball c={C.darkSteel} p={[0, 0.015, 0]} s={[0.18, 0.13, 0.17]} />
          <Ball c={C.steel} p={[0, 0.05, 0.015]} s={[0.165, 0.12, 0.155]} />
          <Ball c={C.gold} p={[0, -0.045, 0.11]} s={[0.14, 0.025, 0.055]} />
        </>
      )}
      {/* 2차 전직: 금 어깨 갑옷 (모든 직업) */}
      {j && j2 && (
        <>
          <Ball c={C.gold} p={[0, 0.03, 0]} s={[0.19, 0.12, 0.18]} />
          <Ball c={RJOB2[job!].trim === C.gold ? '#f6d98a' : RJOB2[job!].trim} p={[0, 0.07, 0.01]} s={[0.12, 0.07, 0.12]} />
        </>
      )}
    </>
  )
}

// ─────────── 다리 (다리 그룹 안: 원점 = 엉덩이 관절) ───────────
// thigh: 허벅지 색 (null 이면 안 그림), shin: 정강이 색 (부츠가 아닐 때), boot: 부츠 색 (null 이면 부츠 대신 다른 신발)
export function LegR({ thigh, shin, boot, armor }: { thigh: string | null; shin: string | null; boot: string | null; armor?: boolean }) {
  return (
    <>
      {thigh && <Ball c={thigh} p={[0, -0.17, 0]} s={[0.12, 0.22, 0.14]} />}
      {shin && !boot && <Ball c={shin} p={[0, -0.36, 0.01]} s={[0.1, 0.16, 0.11]} />}
      {boot && (
        <>
          <Ball c={boot} p={[0, -0.4, 0.044]} s={[0.135, 0.2, 0.195]} />
          <Pt g="box" c={boot === C.boot ? C.leather : boot} p={[0, -0.53, 0.045]} s={[0.25, 0.07, 0.33]} />
        </>
      )}
      {armor && <Ball c={C.steel} p={[0, -0.25, 0.103]} s={[0.105, 0.14, 0.055]} />}
    </>
  )
}

// 멀리 있는 친구용 망토 (판 하나만)
export function SimpleCape({ f, j2 }: { f: WeaponFamily; j2?: boolean }) {
  return <mesh geometry={capeGeoR} material={tm(j2 ? RJOB2[f].cape : RJOB[f].cape, true)} />
}
