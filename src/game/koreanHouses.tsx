import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Ball, Bx, Cyl } from './defModels'
import { Toon } from './wearKit'
import { Body, Choga, DAN_BLUE, DAN_GREEN, DAN_RED, GiwaRoof, Giwa, Hanok, Jangdok, Lattice, Nugak, PLASTER, Sonamu, STONE, Umak, WOOD, WOOD_D } from './sinryeongModels'
import { flat, G, hk, merge, useGeo } from './hanokKit'

// 우리 집 8단계 — 움막 → 초가집 → 기와집 → 한옥 → 솟을대문 한옥 → 누각 한옥 → 산성 → 신령 궁궐
const PI = Math.PI
type V = [number, number, number]

// 솟을대문: 가운데가 솟은 대문 + 양옆 행랑
function SosulGate({ p = [0, 0, 0] }: { p?: V }) {
  return (
    <group position={p}>
      {[-0.55, 0.55].map((x) => (
        <Cyl key={x} p={[x, 0.85, 0]} r={0.08} h={1.7} c={WOOD} seg={8} />
      ))}
      <Bx p={[-0.27, 0.75, 0.02]} s={[0.5, 1.4, 0.05]} c={WOOD_D} />
      <Bx p={[0.27, 0.75, 0.02]} s={[0.5, 1.4, 0.05]} c={WOOD_D} />
      <Ball p={[-0.08, 0.8, 0.07]} r={0.035} c="#e7c35a" seg={6} />
      <Ball p={[0.08, 0.8, 0.07]} r={0.035} c="#e7c35a" seg={6} />
      <GiwaRoof L={1.3} W={0.7} H={0.55} o={0.35} lift={0.22} sag={0.08} p={[0, 1.72, 0]} />
      {[-1, 1].map((sx) => (
        <group key={sx} position={[sx * 1.45, 0, 0]}>
          <mesh position={[0, 0.12, 0]} material={hk('stone', STONE)}>
            <boxGeometry args={[1.75, 0.24, 0.85]} />
          </mesh>
          <mesh position={[0, 0.72, 0]} material={hk('plaster', PLASTER)}>
            <boxGeometry args={[1.6, 1.0, 0.7]} />
          </mesh>
          <Lattice p={[0, 0.75, 0.37]} w={0.6} h={0.5} />
          <GiwaRoof L={1.6} W={0.7} H={0.45} o={0.3} lift={0.18} sag={0.06} p={[0, 1.22, 0]} />
        </group>
      ))}
    </group>
  )
}

// 연못 + 연잎 · 연꽃
function Pond({ p, r = 0.9 }: { p: V; r?: number }) {
  return (
    <group position={p}>
      <Cyl p={[0, 0.04, 0]} r={r + 0.18} h={0.08} c={STONE} seg={16} />
      <Cyl p={[0, 0.07, 0]} r={r} h={0.04} c="#6fc3d8" seg={16} />
      {[
        [0.3, 0.2],
        [-0.35, -0.1],
        [0.05, -0.4],
      ].map(([x, z], i) => (
        <group key={i}>
          <Cyl p={[x * r, 0.1, z * r]} r={0.16} h={0.02} c="#4f9c55" seg={10} />
          {i === 0 && <Ball p={[x * r, 0.17, z * r]} r={0.07} s={[1, 0.8, 1]} c="#ff9ac0" seg={8} />}
        </group>
      ))}
    </group>
  )
}

// 5. 솟을대문 한옥: 큰 안채 + 마당 + 연못 + 솟을대문
export function SosulHanok() {
  return (
    <group>
      <group position={[0, 0, -0.9]}>
        <Body L={4.2} W={1.9} h={1.3} />
        <GiwaRoof L={4.2} W={1.9} H={1.15} o={0.55} p={[0, 1.57, 0]} />
      </group>
      <Cyl p={[0, 0.02, 1.0]} r={1.5} h={0.04} c="#e3d6b4" seg={20} />
      <Pond p={[1.9, 0, 1.0]} r={0.6} />
      <Jangdok p={[-2.0, 0, 0.9]} />
      <SosulGate p={[0, 0, 2.6]} />
    </group>
  )
}

// 6. 누각 한옥: 안채 옆에 2층 누각이 붙은 집
export function NugakHanok() {
  return (
    <group>
      <group position={[-1.2, 0, -0.7]}>
        <Body L={3.8} W={1.9} h={1.3} />
        <GiwaRoof L={3.8} W={1.9} H={1.15} o={0.55} p={[0, 1.57, 0]} />
      </group>
      <group position={[2.4, 0, 0.3]} rotation={[0, -PI / 2, 0]} scale={0.78}>
        <Nugak />
      </group>
      <Pond p={[-1.3, 0, 1.6]} r={0.7} />
      <group position={[-3.4, 0, 1.6]}>
        <Sonamu s={0.75} />
      </group>
      <Jangdok p={[0.4, 0, 1.4]} />
    </group>
  )
}

// 깃발 (오방색) — 바람에 흔들린다
function Gi({ p, c }: { p: V; c: string }) {
  const f = useRef<THREE.Mesh>(null)
  useFrame((s) => {
    if (f.current) f.current.rotation.y = Math.sin(s.clock.elapsedTime * 2.4 + p[0]) * 0.25
  })
  return (
    <group position={p}>
      <Cyl p={[0, 0.6, 0]} r={0.025} h={1.2} c={WOOD_D} seg={5} />
      <mesh ref={f} position={[0, 1.0, 0.25]}>
        <boxGeometry args={[0.02, 0.36, 0.5]} />
        <Toon color={c} />
      </mesh>
    </group>
  )
}

// 성벽 한 칸 (막돌 무늬 · 여장)
function SeongWall({ from, to, h = 1.3 }: { from: [number, number]; to: [number, number]; h?: number }) {
  const dx = to[0] - from[0]
  const dz = to[1] - from[1]
  const len = Math.hypot(dx, dz)
  const n = Math.max(2, Math.floor(len / 0.5))
  const crenel = useGeo(
    () => merge([G.box([len + 0.1, 0.08, 0.78], { p: [0, h + 0.02, 0] }), ...Array.from({ length: n }, (_, i) => G.box([len / n - 0.12, 0.36, 0.24], { p: [-len / 2 + (i + 0.5) * (len / n), h + 0.22, 0.24] }))]),
    [len, h],
  )
  return (
    <group position={[(from[0] + to[0]) / 2, 0, (from[1] + to[1]) / 2]} rotation={[0, -Math.atan2(dz, dx), 0]}>
      <mesh position={[0, h / 2, 0]} material={hk('rubble', '#c2bcb0')}>
        <boxGeometry args={[len, h, 0.7]} />
      </mesh>
      <mesh geometry={crenel} material={hk('stone', '#d3cdc1')} />
    </group>
  )
}

// 7. 산성: 성벽과 문루(성문 위 누각) + 안쪽 기와집
export function Sanseong() {
  return (
    <group>
      <group position={[0, 0, -1.3]}>
        <Body L={4.0} W={1.9} h={1.3} />
        <GiwaRoof L={4.0} W={1.9} H={1.15} o={0.55} p={[0, 1.57, 0]} />
      </group>
      <SeongWall from={[-4.2, 1.6]} to={[-1.15, 1.6]} />
      <SeongWall from={[1.15, 1.6]} to={[4.2, 1.6]} />
      <SeongWall from={[-4.2, 1.6]} to={[-4.2, -2.8]} />
      <SeongWall from={[4.2, -2.8]} to={[4.2, 1.6]} />
      {/* 성문 (홍예문) + 문루 */}
      <group position={[0, 0, 1.6]}>
        <mesh position={[0, 0.85, 0]} material={hk('stone', '#bdb7aa')}>
          <boxGeometry args={[2.3, 1.7, 1.0]} />
        </mesh>
        <Bx p={[0, 0.5, 0.45]} s={[0.9, 1.0, 0.14]} c="#3a2a1a" />
        <mesh position={[0, 1.0, 0.45]} rotation={[PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.45, 0.45, 0.14, 14, 1, false, -PI / 2, PI]} />
          <Toon color="#3a2a1a" />
        </mesh>
        <Bx p={[-0.22, 0.55, 0.53]} s={[0.4, 0.95, 0.04]} c={DAN_RED} />
        <Bx p={[0.22, 0.55, 0.53]} s={[0.4, 0.95, 0.04]} c={DAN_RED} />
        <Bx p={[0, 1.75, 0]} s={[2.1, 0.1, 0.9]} c="#a8743e" />
        {[-0.85, 0, 0.85].map((x) =>
          [-0.35, 0.35].map((z) => <Cyl key={x + ':' + z} p={[x, 2.2, z]} r={0.07} h={0.85} c={DAN_RED} seg={8} />),
        )}
        <Bx p={[0, 2.62, 0.37]} s={[1.9, 0.12, 0.06]} c={DAN_GREEN} />
        <GiwaRoof L={1.9} W={0.8} H={0.7} o={0.5} lift={0.3} sag={0.12} p={[0, 2.68, 0]} rafter={DAN_GREEN} />
      </group>
      <Gi p={[-4.2, 1.5, 1.6]} c="#d9382e" />
      <Gi p={[4.2, 1.5, 1.6]} c="#3b6fb6" />
      <Gi p={[-4.2, 1.5, -2.8]} c="#f2c14e" />
      <Gi p={[4.2, 1.5, -2.8]} c="#2f8f6f" />
    </group>
  )
}

// 해치 석상: 앉은 몸 · 갈기 · 외뿔
function HaechiStatue({ p, flip = 1 }: { p: V; flip?: number }) {
  const geo = useGeo(() => {
    const list = [
      G.ball(0.26, { p: [0, 0.72, -0.08], s: [1, 1.1, 1.15] }, 12),
      G.ball(0.1, { p: [-0.14, 0.5, 0.14], s: [1, 1.4, 1] }, 8),
      G.ball(0.1, { p: [0.14, 0.5, 0.14], s: [1, 1.4, 1] }, 8),
      G.ball(0.22, { p: [0, 1.06, 0.12] }, 12),
      G.ball(0.12, { p: [0, 1.0, 0.3], s: [1.2, 0.85, 1] }, 10),
      G.cone(0.04, 0.16, { p: [0, 1.32, 0.1] }, 6),
    ]
    for (let k = 0; k < 9; k++) {
      const a = (k / 8) * PI - PI / 2
      list.push(G.ball(0.08, { p: [Math.sin(a) * 0.22, 1.06 + Math.cos(a) * 0.2, 0.02] }, 7))
    }
    return merge(list)
  }, [])
  return (
    <group position={p} rotation={[0, flip * 0.3, 0]}>
      <mesh position={[0, 0.22, 0]} material={hk('stone', '#a9a297')}>
        <boxGeometry args={[0.6, 0.44, 0.72]} />
      </mesh>
      <mesh geometry={geo} material={hk('pebble', '#cfc9bd')} />
      {[-1, 1].map((sx) => (
        <mesh key={sx} position={[sx * 0.08, 1.1, 0.3]} material={flat('#3a3a3a')}>
          <sphereGeometry args={[0.03, 6, 5]} />
        </mesh>
      ))}
    </group>
  )
}

// 8. 신령 궁궐: 두 단 월대 위의 2층 지붕 정전 + 양쪽 행각 + 해치
export function Gunggwol() {
  const posts = [-2.1, -1.05, 0, 1.05, 2.1]
  return (
    <group>
      {/* 월대 두 단 */}
      <mesh position={[0, 0.2, 0]} material={hk('stone', '#c6c0b4')}>
        <boxGeometry args={[7.4, 0.4, 4.8]} />
      </mesh>
      <mesh position={[0, 0.55, -0.4]} material={hk('stone', '#d2ccc0')}>
        <boxGeometry args={[6.0, 0.3, 3.6]} />
      </mesh>
      {[-1, 1].map((sx) => (
        <Bx key={sx} p={[sx * 2.2, 0.48, 2.36]} s={[2.8, 0.12, 0.08]} c="#e6e1d6" />
      ))}
      {/* 정전 */}
      <group position={[0, 0.7, -0.5]}>
        <mesh position={[0, 0.85, -0.05]} material={hk('plaster', PLASTER)}>
          <boxGeometry args={[4.3, 1.7, 2.3]} />
        </mesh>
        {posts.map((x) =>
          [-1.25, 1.25].map((z) => <Cyl key={x + ':' + z} p={[x, 0.85, z]} r={0.11} h={1.7} c={DAN_RED} seg={10} />),
        )}
        {[-1.57, -0.52, 0.52, 1.57].map((x) => (
          <Lattice key={x} p={[x, 0.8, 1.12]} w={0.85} h={1.3} />
        ))}
        <Bx p={[0, 1.78, 1.28]} s={[4.6, 0.2, 0.1]} c={DAN_GREEN} />
        <Bx p={[0, 1.66, 1.3]} s={[4.6, 0.06, 0.08]} c={DAN_BLUE} />
        {[-1.8, -0.9, 0, 0.9, 1.8].map((x) => (
          <Ball key={x} p={[x, 1.78, 1.35]} r={0.07} s={[1, 1, 0.4]} c="#f2c14e" />
        ))}
        {/* 아래 지붕 */}
        <GiwaRoof L={4.6} W={2.6} H={0.55} o={0.75} lift={0.45} sag={0.1} p={[0, 1.88, 0]} rafter={DAN_GREEN} />
        {/* 위층 + 위 지붕 */}
        <mesh position={[0, 2.65, 0]} material={hk('plaster', PLASTER)}>
          <boxGeometry args={[3.1, 0.9, 1.5]} />
        </mesh>
        {[-1.55, -0.52, 0.52, 1.55].map((x) =>
          [-0.75, 0.75].map((z) => <Cyl key={x + ':' + z} p={[x, 2.65, z]} r={0.08} h={0.9} c={DAN_RED} seg={8} />),
        )}
        {[-1.03, 0, 1.03].map((x) => (
          <Lattice key={x} p={[x, 2.62, 0.77]} w={0.85} h={0.6} />
        ))}
        <Bx p={[0, 3.05, 0.82]} s={[3.3, 0.16, 0.08]} c={DAN_GREEN} />
        <Bx p={[0, 3.05, -0.82]} s={[3.3, 0.16, 0.08]} c={DAN_GREEN} />
        <GiwaRoof L={3.3} W={1.7} H={1.3} o={0.85} lift={0.55} sag={0.2} p={[0, 3.12, 0]} rafter={DAN_GREEN} />
        {[-1, 1].map((sx) => (
          <Ball key={sx} p={[sx * 0.95, 4.55, 0]} r={0.14} c="#e7c35a" e="#ffcf6a" ei={0.3} />
        ))}
      </group>
      {/* 계단 */}
      {[0, 1, 2, 3].map((k) => (
        <Bx key={k} p={[0, 0.06 + k * 0.17, 2.85 - k * 0.24]} s={[1.6, 0.14, 0.26]} c="#bdb7aa" />
      ))}
      {/* 양쪽 행각 */}
      {[-1, 1].map((sx) => (
        <group key={sx} position={[sx * 4.6, 0, 0.2]} rotation={[0, sx * -PI / 2, 0]}>
          <Body L={3.4} W={1.1} h={0.95} porch={false} col={DAN_RED} />
          <GiwaRoof L={3.4} W={1.1} H={0.6} o={0.35} lift={0.2} sag={0.07} p={[0, 1.22, 0]} />
        </group>
      ))}
      <HaechiStatue p={[-1.4, 0, 3.4]} flip={1} />
      <HaechiStatue p={[1.4, 0, 3.4]} flip={-1} />
      <Gi p={[-3.4, 0.4, 2.0]} c="#d9382e" />
      <Gi p={[3.4, 0.4, 2.0]} c="#3b6fb6" />
    </group>
  )
}

const HOUSES = [Umak, Choga, Giwa, Hanok, SosulHanok, NugakHanok, Sanseong, Gunggwol]
export function KoreanHouse({ level }: { level: number }) {
  const H = HOUSES[Math.max(1, Math.min(HOUSES.length, level)) - 1]
  return <H />
}
