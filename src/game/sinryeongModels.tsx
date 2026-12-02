import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Ball, Bx, Cone, Cyl } from './defModels'
import { Toon } from './wearKit'

// 신령섬 수호대 (시안) — 한옥 · 초가 · 누각 · 장승 · 솟대 · 돌담 · 소나무 · 정자 · 신령나무 · 요괴
const PI = Math.PI
type V = [number, number, number]

/* ====================== 한국 지붕 ======================
   우진각 지붕: 처마 끝(모서리)이 살짝 들리고, 지붕면은 가운데가 오목하게 휜다. */
function hipRoofGeometry(L: number, W: number, H: number, o: number, lift: number, sag: number) {
  const ex = L / 2 + o
  const ez = W / 2 + o
  const rl = Math.max(0, (L - W) / 2) // 용마루 반 길이
  const pos: number[] = []
  const idx: number[] = []
  const NU = 14
  const NV = 7
  const liftAt = (s: number) => lift * Math.pow(Math.abs(s), 2.4)
  // 한 면: 처마 선 eave(s) → 용마루 ridge(s), s ∈ [-1, 1]
  const face = (eave: (s: number) => V, ridge: (s: number) => V) => {
    const base = pos.length / 3
    for (let j = 0; j <= NV; j++) {
      const t = j / NV
      for (let i = 0; i <= NU; i++) {
        const s = (i / NU) * 2 - 1
        const a = eave(s)
        const b = ridge(s)
        const y = a[1] + (b[1] - a[1]) * t - sag * Math.sin(PI * t) * (1 - Math.abs(s) * 0.3)
        pos.push(a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t)
      }
    }
    for (let j = 0; j < NV; j++)
      for (let i = 0; i < NU; i++) {
        const a = base + j * (NU + 1) + i
        const b = a + 1
        const c = a + NU + 1
        const d = c + 1
        idx.push(a, b, c, b, d, c)
      }
  }
  // 앞 · 뒤
  face((s) => [s * ex, liftAt(s), ez], (s) => [s * rl, H, 0])
  face((s) => [-s * ex, liftAt(s), -ez], (s) => [-s * rl, H, 0])
  // 양옆 (용마루 끝 한 점으로 모인다)
  face((s) => [ex, liftAt(s), -s * ez], () => [rl, H, 0])
  face((s) => [-ex, liftAt(s), s * ez], () => [-rl, H, 0])
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

// 기와 지붕 + 흰 용마루 · 내림마루
export function GiwaRoof({ L, W, H, o = 0.5, lift = 0.35, sag = 0.12, color = '#5d6573', p = [0, 0, 0] }: { L: number; W: number; H: number; o?: number; lift?: number; sag?: number; color?: string; p?: V }) {
  const geo = useMemo(() => hipRoofGeometry(L, W, H, o, lift, sag), [L, W, H, o, lift, sag])
  const rl = Math.max(0, (L - W) / 2)
  const ex = L / 2 + o
  const ez = W / 2 + o
  return (
    <group position={p}>
      <mesh geometry={geo}>
        <Toon color={color} />
      </mesh>
      <mesh geometry={geo} position={[0, -0.06, 0]} scale={[1.001, 1, 1.001]}>
        <meshBasicMaterial color="#2c3036" side={THREE.BackSide} />
      </mesh>
      {/* 용마루 */}
      <Bx p={[0, H + 0.05, 0]} s={[rl * 2 + 0.3, 0.14, 0.2]} c="#e9e4da" />
      {[-1, 1].map((sx) => (
        <Cone key={sx} p={[sx * (rl + 0.2), H + 0.14, 0]} r={0.08} h={0.22} c="#e9e4da" seg={5} rot={[0, 0, sx * -0.6]} />
      ))}
      {/* 내림마루: 용마루 끝 → 네 모서리 */}
      {[
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ].map(([sx, sz], i) => {
        const a = new THREE.Vector3(sx * rl, H, 0)
        const b = new THREE.Vector3(sx * ex, lift, sz * ez)
        const mid = a.clone().add(b).multiplyScalar(0.5)
        mid.y -= sag * 0.6
        const len = a.distanceTo(b)
        const dir = b.clone().sub(a).normalize()
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)
        return (
          <mesh key={i} position={mid} quaternion={q}>
            <cylinderGeometry args={[0.055, 0.055, len, 6]} />
            <Toon color="#e9e4da" />
          </mesh>
        )
      })}
    </group>
  )
}

// 초가 지붕: 둥근 볏짚 + 새끼줄
export function ChogaRoof({ L, W, p = [0, 0, 0] }: { L: number; W: number; p?: V }) {
  return (
    <group position={p}>
      <Ball p={[0, 0, 0]} r={1} s={[L / 2 + 0.45, 1.0, W / 2 + 0.45]} c="#d8b468" />
      <Ball p={[0, 0.12, 0]} r={1} s={[L / 2 + 0.2, 0.95, W / 2 + 0.2]} c="#e2c27a" />
      <Bx p={[0, 0.98, 0]} s={[L * 0.7, 0.12, 0.3]} c="#c9a35a" />
      {[-0.5, 0, 0.5].map((x) => (
        <mesh key={x} position={[x * L * 0.5, 0.1, 0]} rotation={[0, PI / 2, 0]} scale={[W / 2 + 0.25, 0.82, 1]}>
          <torusGeometry args={[1, 0.03, 4, 20, PI]} />
          <Toon color="#8a6a3a" />
        </mesh>
      ))}
    </group>
  )
}

/* ====================== 몸채 부품 ====================== */
export const WOOD = '#8a5a34'
export const WOOD_D = '#6a4226'
export const PLASTER = '#f3ede0'
export const STONE = '#b9b4aa'

// 창살 문 (격자)
export function Lattice({ p, w, h, rot = 0 }: { p: V; w: number; h: number; rot?: number }) {
  return (
    <group position={p} rotation={[0, rot, 0]}>
      <Bx p={[0, 0, 0]} s={[w, h, 0.04]} c="#f7f1e2" />
      {[-1, 0, 1].map((k) => (
        <Bx key={'v' + k} p={[(k * w) / 4, 0, 0.025]} s={[0.025, h, 0.02]} c={WOOD_D} />
      ))}
      {[-1, 0, 1].map((k) => (
        <Bx key={'h' + k} p={[0, (k * h) / 4, 0.025]} s={[w, 0.025, 0.02]} c={WOOD_D} />
      ))}
      <Bx p={[0, 0, 0.02]} s={[w + 0.06, h + 0.06, 0.02]} c={WOOD} />
    </group>
  )
}

// 기단 · 기둥 · 벽 · 툇마루 (한 칸짜리 몸채)
export function Body({ L, W, h, col = WOOD, wall = PLASTER, porch = true }: { L: number; W: number; h: number; col?: string; wall?: string; porch?: boolean }) {
  const posts: [number, number][] = []
  for (const x of [-L / 2, 0, L / 2]) for (const z of [-W / 2, W / 2]) posts.push([x, z])
  return (
    <group>
      <Bx p={[0, 0.12, 0]} s={[L + 0.7, 0.24, W + 0.7]} c={STONE} />
      <Bx p={[0, 0.25, 0]} s={[L + 0.5, 0.04, W + 0.5]} c="#cfc9bd" />
      <Bx p={[0, 0.27 + h / 2, -0.05]} s={[L - 0.05, h, W - 0.15]} c={wall} />
      {porch && <Bx p={[0, 0.36, W / 2 + 0.12]} s={[L + 0.2, 0.08, 0.5]} c="#b5834e" />}
      {posts.map(([x, z], i) => (
        <Cyl key={i} p={[x, 0.27 + h / 2, z]} r={0.08} h={h} c={col} seg={8} />
      ))}
      <Bx p={[0, 0.27 + h, W / 2]} s={[L + 0.2, 0.12, 0.12]} c={col} />
      <Bx p={[0, 0.27 + h, -W / 2]} s={[L + 0.2, 0.12, 0.12]} c={col} />
      <Lattice p={[-L / 4, 0.27 + h * 0.48, W / 2 - 0.12]} w={L / 2 - 0.25} h={h * 0.72} />
      <Lattice p={[L / 4, 0.27 + h * 0.48, W / 2 - 0.12]} w={L / 2 - 0.25} h={h * 0.72} />
    </group>
  )
}

/* ====================== 집 5단계 ====================== */
// 1. 움막: 나뭇가지를 세워 엮은 고깔집
export function Umak() {
  return (
    <group>
      <Cyl p={[0, 0.05, 0]} r={1.2} h={0.1} c="#9c8a6a" seg={14} />
      <Cone p={[0, 1.05, 0]} r={1.05} h={2.0} c="#9b7a4a" seg={9} />
      <Cone p={[0, 1.3, 0]} r={0.85} h={1.5} c="#b9965c" seg={9} />
      {Array.from({ length: 7 }, (_, i) => {
        const a = (i / 7) * PI * 2
        return <Cyl key={i} p={[Math.cos(a) * 0.15, 2.05, Math.sin(a) * 0.15]} r={0.03} h={0.5} c={WOOD_D} seg={5} rot={[Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4]} />
      })}
      <Bx p={[0, 0.45, 0.9]} s={[0.55, 0.8, 0.06]} c="#3a2a1a" rot={[-0.45, 0, 0]} />
    </group>
  )
}

// 2. 초가집: 흙벽 + 둥근 볏짚 지붕
export function Choga() {
  return (
    <group>
      <Body L={2.4} W={1.6} h={1.0} wall="#e6d4b0" col="#7a5232" />
      <ChogaRoof L={2.4} W={1.6} p={[0, 1.4, 0]} />
      <Cyl p={[0.8, 1.9, -0.3]} r={0.09} h={0.5} c="#8a6a4a" seg={6} />
    </group>
  )
}

// 3. 기와집: 한 채짜리 기와집
export function Giwa() {
  return (
    <group>
      <Body L={2.8} W={1.7} h={1.15} />
      <GiwaRoof L={2.8} W={1.7} H={1.0} p={[0, 1.42, 0]} />
    </group>
  )
}

// 4. 한옥: ㄱ자 집 + 마당 + 낮은 담장 + 장독대
export function Hanok() {
  return (
    <group>
      <group position={[-0.3, 0, -0.6]}>
        <Body L={3.4} W={1.7} h={1.2} />
        <GiwaRoof L={3.4} W={1.7} H={1.05} p={[0, 1.47, 0]} />
      </group>
      <group position={[1.65, 0, 1.0]} rotation={[0, -PI / 2, 0]}>
        <Body L={1.8} W={1.5} h={1.1} porch={false} />
        <GiwaRoof L={1.8} W={1.5} H={0.9} p={[0, 1.37, 0]} />
      </group>
      {/* 마당 · 장독대 */}
      <Cyl p={[-0.6, 0.02, 1.3]} r={1.1} h={0.04} c="#e3d6b4" seg={18} />
      {[
        [-1.7, 1.6, 0.26],
        [-1.4, 1.95, 0.2],
        [-2.0, 1.95, 0.18],
      ].map(([x, z, r], i) => (
        <group key={i}>
          <Ball p={[x, r * 1.05, z]} r={r} s={[1, 1.15, 1]} c="#6a3f2a" />
          <Cyl p={[x, r * 2.15, z]} r={r * 0.65} h={0.06} c="#4a2c1c" seg={10} />
        </group>
      ))}
      <Stonewall from={[-2.6, 2.4]} to={[0.6, 2.4]} />
      <Stonewall from={[-2.6, 2.4]} to={[-2.6, -1.6]} />
    </group>
  )
}

// 5. 누각: 붉은 기둥 위로 올린 2층 정자 + 단청
export const DAN_RED = '#b8332e'
export const DAN_GREEN = '#2f8f6f'
export const DAN_BLUE = '#3b6fb6'
export function Nugak() {
  const posts: [number, number][] = []
  for (const x of [-1.4, -0.47, 0.47, 1.4]) for (const z of [-1.0, 1.0]) posts.push([x, z])
  return (
    <group>
      <Bx p={[0, 0.2, 0]} s={[4.0, 0.4, 2.9]} c={STONE} />
      {/* 아래층 기둥 */}
      {posts.map(([x, z], i) => (
        <Cyl key={i} p={[x, 0.4 + 0.75, z]} r={0.1} h={1.5} c={DAN_RED} seg={10} />
      ))}
      {/* 마루 + 난간 */}
      <Bx p={[0, 1.95, 0]} s={[3.5, 0.14, 2.5]} c="#a8743e" />
      {[-1, 1].map((sz) => (
        <group key={sz}>
          <Bx p={[0, 2.25, sz * 1.22]} s={[3.4, 0.06, 0.06]} c={DAN_RED} />
          {[-1.5, -1, -0.5, 0, 0.5, 1, 1.5].map((x) => (
            <Bx key={x} p={[x, 2.1, sz * 1.22]} s={[0.05, 0.3, 0.05]} c={DAN_RED} />
          ))}
        </group>
      ))}
      {/* 위층 */}
      {posts.map(([x, z], i) => (
        <Cyl key={'u' + i} p={[x, 2.02 + 0.6, z]} r={0.085} h={1.2} c={DAN_RED} seg={10} />
      ))}
      {/* 단청 띠 (초록 · 파랑) */}
      <Bx p={[0, 3.25, 1.02]} s={[3.2, 0.18, 0.1]} c={DAN_GREEN} />
      <Bx p={[0, 3.25, -1.02]} s={[3.2, 0.18, 0.1]} c={DAN_GREEN} />
      <Bx p={[0, 3.12, 1.04]} s={[3.2, 0.06, 0.08]} c={DAN_BLUE} />
      <Bx p={[0, 3.12, -1.04]} s={[3.2, 0.06, 0.08]} c={DAN_BLUE} />
      {[-1.2, -0.6, 0, 0.6, 1.2].map((x) => (
        <Ball key={x} p={[x, 3.25, 1.08]} r={0.06} s={[1, 1, 0.4]} c="#f2c14e" />
      ))}
      <GiwaRoof L={3.3} W={2.1} H={1.2} o={0.7} lift={0.5} sag={0.18} p={[0, 3.35, 0]} />
      {/* 계단 */}
      {[0, 1, 2, 3].map((k) => (
        <Bx key={k} p={[0, 0.45 + k * 0.38, 1.55 + (3 - k) * 0.22]} s={[0.8, 0.1, 0.28]} c="#a8743e" />
      ))}
    </group>
  )
}

/* ====================== 소품 ====================== */
export function Stonewall({ from, to }: { from: [number, number]; to: [number, number] }) {
  const n = Math.max(2, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / 0.32))
  const cols = ['#a9a297', '#bdb6aa', '#968f84', '#c6c0b4']
  return (
    <group>
      {Array.from({ length: n }, (_, i) => {
        const t = i / (n - 1)
        const x = from[0] + (to[0] - from[0]) * t
        const z = from[1] + (to[1] - from[1]) * t
        return (
          <group key={i}>
            <Ball p={[x, 0.16, z]} r={0.19} s={[1, 0.8, 1]} c={cols[i % 4]} seg={7} />
            <Ball p={[x + 0.08, 0.42, z]} r={0.16} s={[1, 0.8, 1]} c={cols[(i + 2) % 4]} seg={7} />
            {i % 2 === 0 && <Bx p={[x, 0.6, z]} s={[0.36, 0.08, 0.34]} c="#6a6a62" />}
          </group>
        )
      })}
    </group>
  )
}

// 장승 한 쌍 (얼굴 · 모자) — 마을 입구
export function Jangseung({ female = false }: { female?: boolean }) {
  const face = female ? '#d9b48a' : '#c99a6a'
  return (
    <group>
      <Cyl p={[0, 0.9, 0]} r={0.2} r2={0.22} h={1.8} c="#a77a4c" seg={8} />
      <Ball p={[0, 1.95, 0]} r={0.27} s={[1, 1.15, 1]} c={face} />
      {female ? <Cone p={[0, 2.3, 0]} r={0.26} h={0.25} c="#2f6f4a" seg={8} /> : <Cyl p={[0, 2.32, 0]} r={0.3} r2={0.16} h={0.25} c="#2a2a2a" seg={10} />}
      {[-1, 1].map((sx) => (
        <group key={sx}>
          <Ball p={[sx * 0.1, 2.0, 0.22]} r={0.06} c="#ffffff" />
          <Ball p={[sx * 0.1, 2.0, 0.27]} r={0.03} c="#1a1a1a" />
          <Bx p={[sx * 0.1, 2.1, 0.24]} s={[0.12, 0.03, 0.02]} c="#1a1a1a" rot={[0, 0, sx * -0.3]} />
        </group>
      ))}
      <Ball p={[0, 1.9, 0.27]} r={0.06} s={[1, 1.2, 0.8]} c={face} />
      <Bx p={[0, 1.78, 0.25]} s={[0.22, 0.05, 0.02]} c="#7a2a1a" />
      {/* 가슴의 글씨 자리 (붉은 띠) */}
      <Bx p={[0, 1.1, 0.2]} s={[0.12, 0.9, 0.03]} c={female ? '#2f6f8a' : '#a8382e'} />
    </group>
  )
}

// 솟대: 장대 위 나무 새
export function Sotdae() {
  return (
    <group>
      <Cyl p={[0, 1.4, 0]} r={0.04} h={2.8} c="#8a6a44" seg={6} />
      <group position={[0, 2.85, 0]}>
        <Ball p={[0, 0, 0]} r={0.1} s={[0.8, 0.8, 1.6]} c="#c9a070" />
        <Ball p={[0, 0.06, 0.15]} r={0.07} c="#c9a070" />
        <Cone p={[0, 0.06, 0.24]} r={0.025} h={0.08} c="#8a5a34" rot={[PI / 2, 0, 0]} seg={4} />
      </group>
    </group>
  )
}

// 우산 모양 소나무 (굽은 줄기)
export function Sonamu({ s = 1 }: { s?: number }) {
  return (
    <group scale={s}>
      <Cyl p={[0.05, 0.6, 0]} r={0.14} r2={0.18} h={1.2} c="#8a4a2e" seg={7} rot={[0, 0, -0.12]} />
      <Cyl p={[0.22, 1.55, 0]} r={0.1} r2={0.13} h={0.9} c="#8a4a2e" seg={7} rot={[0, 0, -0.45]} />
      <Ball p={[0.5, 2.05, 0]} r={0.9} s={[1.15, 0.38, 1]} c="#2f6b3f" />
      <Ball p={[-0.25, 1.75, 0.2]} r={0.65} s={[1.1, 0.35, 0.9]} c="#3a7d48" />
      <Ball p={[0.7, 2.4, -0.1]} r={0.55} s={[1.1, 0.35, 0.9]} c="#3a7d48" />
    </group>
  )
}

// 정자: 네 기둥 + 기와 지붕
export function Jeongja() {
  return (
    <group>
      <Bx p={[0, 0.2, 0]} s={[2.1, 0.4, 2.1]} c={STONE} />
      <Bx p={[0, 0.48, 0]} s={[1.8, 0.1, 1.8]} c="#a8743e" />
      {[
        [-0.8, -0.8],
        [0.8, -0.8],
        [-0.8, 0.8],
        [0.8, 0.8],
      ].map(([x, z], i) => (
        <Cyl key={i} p={[x, 1.2, z]} r={0.08} h={1.45} c={DAN_RED} seg={8} />
      ))}
      <Bx p={[0, 1.95, 0.8]} s={[1.7, 0.12, 0.08]} c={DAN_GREEN} />
      <Bx p={[0, 1.95, -0.8]} s={[1.7, 0.12, 0.08]} c={DAN_GREEN} />
      <GiwaRoof L={1.7} W={1.7} H={0.85} o={0.55} lift={0.32} p={[0, 2.0, 0]} />
    </group>
  )
}

// 신령나무: 마을 한가운데 큰 당산나무, 금줄과 오색천
export function SinryeongTree() {
  const ribbons = useRef<THREE.Group>(null)
  useFrame((s) => {
    ribbons.current?.children.forEach((c, i) => (c.rotation.x = Math.sin(s.clock.elapsedTime * 2 + i) * 0.25))
  })
  const RIB = ['#e04a3a', '#f2c14e', '#3b6fb6', '#2f8f6f', '#ffffff']
  return (
    <group>
      <Cyl p={[0, 1.1, 0]} r={0.42} r2={0.6} h={2.2} c="#6e4a30" seg={10} />
      {[-1, 1].map((sx) => (
        <Cyl key={sx} p={[sx * 0.55, 2.3, 0.1]} r={0.15} r2={0.22} h={1.3} c="#6e4a30" seg={7} rot={[0, 0, sx * -0.7]} />
      ))}
      <Ball p={[0, 3.3, 0]} r={1.7} s={[1.3, 0.85, 1.2]} c="#3f8a4a" />
      <Ball p={[-1.2, 2.9, 0.4]} r={1.0} s={[1, 0.8, 1]} c="#4f9c55" />
      <Ball p={[1.3, 3.0, -0.2]} r={1.1} s={[1, 0.8, 1]} c="#4f9c55" />
      <Ball p={[0.2, 4.1, 0.3]} r={0.9} s={[1.2, 0.7, 1]} c="#5aa85e" />
      {/* 금줄 */}
      <mesh position={[0, 1.25, 0]} rotation={[PI / 2, 0, 0]}>
        <torusGeometry args={[0.52, 0.04, 5, 24]} />
        <Toon color="#d9b468" />
      </mesh>
      <group ref={ribbons}>
        {Array.from({ length: 10 }, (_, i) => {
          const a = (i / 10) * PI * 2
          return (
            <group key={i} position={[Math.cos(a) * 0.55, 1.22, Math.sin(a) * 0.55]} rotation={[0, -a, 0]}>
              <Bx p={[0, -0.22, 0]} s={[0.09, 0.42, 0.01]} c={RIB[i % RIB.length]} />
            </group>
          )
        })}
      </group>
      {/* 둘레 돌 */}
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * PI * 2
        return <Ball key={i} p={[Math.cos(a) * 1.3, 0.1, Math.sin(a) * 1.3]} r={0.17} s={[1, 0.65, 1]} c={i % 2 ? '#b9b4aa' : '#a49e93'} seg={7} />
      })}
    </group>
  )
}

// 청사초롱 (저녁에 빛난다)
export function Chorong({ glow = 1, light = true }: { glow?: number; light?: boolean }) {
  return (
    <group>
      <Cyl p={[0, 0.8, 0]} r={0.035} h={1.6} c="#3a2a1a" seg={6} />
      <Bx p={[0.18, 1.6, 0]} s={[0.4, 0.04, 0.04]} c="#3a2a1a" />
      <group position={[0.34, 1.32, 0]}>
        <Cyl p={[0, 0.1, 0]} r={0.13} h={0.18} c="#2f5fb0" seg={10} e="#5f8fff" ei={0.5 * glow} />
        <Cyl p={[0, -0.08, 0]} r={0.13} h={0.18} c="#d9382e" seg={10} e="#ff6a3a" ei={1.0 * glow} />
        <Cyl p={[0, 0.21, 0]} r={0.08} h={0.04} c="#f2c14e" seg={8} />
        <Cyl p={[0, -0.2, 0]} r={0.08} h={0.04} c="#f2c14e" seg={8} />
        {light && glow > 0 && <pointLight position={[0, 0, 0]} intensity={3 * glow} distance={4.5} color="#ffb070" />}
      </group>
    </group>
  )
}

/* ====================== 요괴 ====================== */
// 도깨비: 푸른 피부 · 외뿔 · 큰 웃음 · 방망이
export function Dokkaebi() {
  const club = useRef<THREE.Group>(null)
  useFrame((s) => {
    if (club.current) club.current.rotation.z = -0.6 + Math.sin(s.clock.elapsedTime * 2.2) * 0.35
  })
  const SKIN = '#4f8fc4'
  return (
    <group>
      {[-1, 1].map((sx) => (
        <group key={sx}>
          <Cyl p={[sx * 0.28, 0.35, 0]} r={0.15} h={0.7} c={SKIN} seg={8} />
          <Ball p={[sx * 0.28, 0.06, 0.06]} r={0.17} s={[1, 0.5, 1.3]} c="#3f78a8" />
        </group>
      ))}
      {/* 호랑이 무늬 바지 */}
      <Ball p={[0, 0.82, 0]} r={0.48} s={[1, 0.6, 0.85]} c="#f2b23c" />
      {[-0.25, 0, 0.25].map((x) => (
        <Bx key={x} p={[x, 0.82, 0.38]} s={[0.06, 0.22, 0.04]} c="#2a2a2a" />
      ))}
      <Ball p={[0, 1.3, 0]} r={0.5} s={[1, 1.05, 0.85]} c={SKIN} />
      <Ball p={[0, 1.18, 0.3]} r={0.3} s={[1.1, 0.8, 0.5]} c="#7ab3dd" />
      {/* 머리 */}
      <group position={[0, 1.95, 0.05]}>
        <Ball p={[0, 0, 0]} r={0.42} s={[1.1, 1, 1]} c={SKIN} />
        {[-1, 1].map((sx) => (
          <group key={sx}>
            <Ball p={[sx * 0.15, 0.08, 0.34]} r={0.1} c="#ffffff" />
            <Ball p={[sx * 0.15, 0.08, 0.43]} r={0.05} c="#1a1a1a" />
            <Bx p={[sx * 0.16, 0.22, 0.36]} s={[0.18, 0.05, 0.04]} c="#1e3a5a" rot={[0, 0, sx * 0.35]} />
            <Ball p={[sx * 0.4, 0.05, 0]} r={0.09} s={[0.6, 1, 1]} c={SKIN} />
          </group>
        ))}
        <Ball p={[0, -0.06, 0.42]} r={0.08} s={[1.2, 0.9, 0.8]} c="#3f78a8" />
        {/* 큰 웃음 + 송곳니 */}
        <Bx p={[0, -0.2, 0.38]} s={[0.36, 0.1, 0.04]} c="#7a1f2b" />
        {[-1, 1].map((sx) => (
          <Cone key={sx} p={[sx * 0.12, -0.13, 0.4]} r={0.035} h={0.09} c="#ffffff" rot={[PI, 0, 0]} seg={4} />
        ))}
        {/* 외뿔 · 곱슬머리 */}
        <Cone p={[0, 0.5, 0]} r={0.09} h={0.3} c="#f2e6c4" seg={6} />
        {Array.from({ length: 7 }, (_, i) => {
          const a = (i / 7) * PI - PI
          return <Ball key={i} p={[Math.cos(a) * 0.3, 0.3 + Math.sin(-a) * 0.06, -0.12 + Math.sin(a) * 0.05]} r={0.12} c="#2a2440" />
        })}
      </group>
      {/* 팔 + 방망이 */}
      <Cyl p={[-0.55, 1.35, 0]} r={0.11} h={0.6} c={SKIN} seg={8} rot={[0, 0, 0.5]} />
      <group ref={club} position={[0.55, 1.45, 0.1]}>
        <Cyl p={[0.15, 0, 0]} r={0.11} h={0.5} c={SKIN} seg={8} rot={[0, 0, -1.2]} />
        <group position={[0.38, 0.12, 0]}>
          <Cyl p={[0, 0.45, 0]} r={0.08} r2={0.17} h={0.9} c="#8a5a34" seg={8} />
          {[0.3, 0.55, 0.8].map((y, i) => (
            <Cone key={i} p={[0.16, y, 0]} r={0.04} h={0.1} c="#d9d2c2" rot={[0, 0, -PI / 2]} seg={4} />
          ))}
        </group>
      </group>
    </group>
  )
}

// 구미호: 흰 여우 · 아홉 꼬리 · 붉은 눈매
export function Gumiho() {
  const tails = useRef<THREE.Group>(null)
  useFrame((s) => {
    tails.current?.children.forEach((c, i) => (c.rotation.z = Math.sin(s.clock.elapsedTime * 1.8 + i * 0.5) * 0.15 + ((i - 4) / 4) * 0.9))
  })
  return (
    <group>
      <Ball p={[0, 0.65, 0]} r={0.4} s={[0.85, 0.85, 1.3]} c="#f7f3ec" />
      {(
        [
          [-0.18, 0.35],
          [0.18, 0.35],
          [-0.18, -0.35],
          [0.18, -0.35],
        ] as [number, number][]
      ).map(([x, z], i) => (
        <group key={i}>
          <Cyl p={[x, 0.25, z]} r={0.07} h={0.5} c="#f7f3ec" seg={6} />
          <Ball p={[x, 0.04, z + 0.03]} r={0.08} s={[1, 0.6, 1.3]} c="#e6dccf" />
        </group>
      ))}
      <group position={[0, 1.05, 0.5]}>
        <Ball p={[0, 0, 0]} r={0.27} s={[1, 0.95, 1.05]} c="#f7f3ec" />
        <Cone p={[0, -0.05, 0.28]} r={0.12} h={0.28} c="#f7f3ec" rot={[PI / 2, 0, 0]} seg={7} />
        <Ball p={[0, -0.04, 0.43]} r={0.035} c="#2a1a1a" />
        {[-1, 1].map((sx) => (
          <group key={sx}>
            <Cone p={[sx * 0.15, 0.28, -0.02]} r={0.09} h={0.24} c="#f7f3ec" seg={5} rot={[0, 0, sx * -0.25]} />
            <Cone p={[sx * 0.15, 0.27, 0.01]} r={0.05} h={0.15} c="#e8a0aa" seg={5} rot={[0, 0, sx * -0.25]} />
            <Bx p={[sx * 0.1, 0.05, 0.24]} s={[0.12, 0.03, 0.02]} c="#1a1a1a" rot={[0, sx * 0.3, sx * 0.25]} />
            <Bx p={[sx * 0.11, 0.02, 0.245]} s={[0.1, 0.02, 0.015]} c="#d9382e" rot={[0, sx * 0.3, sx * 0.25]} />
          </group>
        ))}
        <Ball p={[0, 0.14, 0.25]} r={0.025} c="#d9382e" e="#ff3a3a" ei={0.6} />
      </group>
      {/* 아홉 꼬리 (끝이 푸른 여우불) */}
      <group ref={tails} position={[0, 0.8, -0.5]}>
        {Array.from({ length: 9 }, (_, i) => (
          <group key={i} rotation={[0.9, 0, 0]}>
            <Ball p={[0, 0.45, -0.1]} r={0.13} s={[0.8, 3.2, 0.8]} c="#f7f3ec" />
            <Ball p={[0, 0.85, -0.18]} r={0.1} c="#9fd3ff" e="#6cc8ff" ei={0.8} />
          </group>
        ))}
      </group>
    </group>
  )
}

// 반딧불이 (저녁)
export function Fireflies({ n = 24, r = 8 }: { n?: number; r?: number }) {
  const g = useRef<THREE.Group>(null)
  const seeds = useMemo(() => Array.from({ length: n }, (_, i) => ({ x: Math.sin(i * 12.9) * r, z: Math.cos(i * 7.7) * r, ph: i * 1.7 })), [n, r])
  useFrame((s) => {
    const t = s.clock.elapsedTime
    g.current?.children.forEach((c, i) => {
      const p = seeds[i]
      c.position.set(p.x + Math.sin(t * 0.5 + p.ph) * 0.8, 0.8 + Math.sin(t * 0.9 + p.ph) * 0.5, p.z + Math.cos(t * 0.4 + p.ph) * 0.8)
      ;((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.5 + Math.sin(t * 3 + p.ph) * 0.5
    })
  })
  return (
    <group ref={g}>
      {seeds.map((_, i) => (
        <mesh key={i}>
          <sphereGeometry args={[0.075, 6, 5]} />
          <meshBasicMaterial color="#fff6a0" transparent />
        </mesh>
      ))}
    </group>
  )
}
