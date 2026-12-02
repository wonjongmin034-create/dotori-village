import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Ball, Bx, Cone, Cyl } from './defModels'
import { Body, ChogaRoof, Chimney, DAN_BLUE, DAN_GREEN, DAN_RED, G, GiwaRoof, Jangdok, STONE, Stonewall, between, flat, hk, merge, useGeo } from './hanokKit'

// 신령섬 수호대 — 집(움막·초가·기와·한옥·누각) · 신령나무 · 요괴. 지붕·몸채·소품 부품은 hanokKit.tsx
export { Body, ChogaRoof, Chorong, DAN_BLUE, DAN_GREEN, DAN_RED, GiwaRoof, Jangdok, Jangseung, Jeongja, Lattice, PLASTER, Sonamu, Sotdae, STONE, Stonewall, WOOD, WOOD_D } from './hanokKit'
const PI = Math.PI

/* ====================== 집 ====================== */
// 1. 움막: 나뭇가지를 세워 엮고 볏짚을 덮은 고깔집
export function Umak() {
  const sticks = useGeo(
    () =>
      merge(
        Array.from({ length: 10 }, (_, i) => (i / 10) * PI * 2 + 0.15)
          .filter((a) => !(Math.sin(a) > 0.6 && Math.abs(Math.cos(a)) < 0.75)) // 입구 앞은 비운다
          .map((a) => {
          const b = new THREE.Vector3(Math.cos(a) * 1.1, 0.05, Math.sin(a) * 1.1)
          const t = new THREE.Vector3(Math.cos(a + 0.5) * 0.12, 2.45, Math.sin(a + 0.5) * 0.12)
          return G.cyl(0.035, b.distanceTo(t), between(b, t), 5, 0.025)
        }),
      ),
    [],
  )
  const logs = useGeo(() => merge([0, 1, 2].map((k) => G.cyl(0.08, 0.55, { p: [1.35, 0.09 + (k === 2 ? 0.14 : 0), 0.7 + (k === 2 ? 0 : k * 0.17 - 0.08)], r: [PI / 2, 0, 0] }, 7))), [])
  return (
    <group>
      <mesh position={[0, 0.03, 0]} material={hk('plaster', '#9c8a6a')}>
        <cylinderGeometry args={[1.35, 1.4, 0.06, 18]} />
      </mesh>
      <mesh position={[0, 1.05, 0]} material={hk('straw', '#b08a50')}>
        <coneGeometry args={[1.18, 2.1, 14]} />
      </mesh>
      <mesh position={[0, 1.78, 0]} material={hk('straw', '#c4a062')}>
        <coneGeometry args={[0.72, 1.15, 12]} />
      </mesh>
      <mesh position={[0, 1.3, 0]} rotation={[PI / 2, 0, 0]} material={flat('#6e5232')}>
        <torusGeometry args={[0.6, 0.03, 5, 22]} />
      </mesh>
      <mesh geometry={sticks} material={hk('wood', '#6a4a2c')} />
      {/* 입구 */}
      <mesh position={[0, 0.42, 0.9]} rotation={[-0.5, 0, 0]} material={flat('#2a1e14')}>
        <boxGeometry args={[0.55, 0.85, 0.05]} />
      </mesh>
      <mesh position={[0, 0.03, 1.45]} material={hk('plank', '#c9a25e')}>
        <boxGeometry args={[0.9, 0.04, 0.6]} />
      </mesh>
      <mesh geometry={logs} material={hk('bark', '#8a5a33')} />
    </group>
  )
}

// 2. 초가집: 흙벽 + 볏짚 지붕 + 흙 굴뚝 + 장작
export function Choga() {
  const logs = useGeo(() => merge([0, 1, 2, 3, 4].map((k) => G.cyl(0.07, 0.6, { p: [-1.55, 0.08 + (k > 2 ? 0.13 : 0), -0.3 + (k > 2 ? (k - 3.5) * 0.15 : (k - 1) * 0.15)], r: [PI / 2, 0, 0] }, 7))), [])
  return (
    <group>
      <Body L={2.4} W={1.6} h={1.0} wall="#dcc69c" col="#7a5232" base="#a39a88" />
      <ChogaRoof L={2.4} W={1.6} p={[0, 1.36, 0]} />
      <mesh position={[1.25, 0.55, -1.05]} material={hk('pebble', '#a8957a')}>
        <cylinderGeometry args={[0.16, 0.22, 1.1, 8]} />
      </mesh>
      <mesh geometry={logs} material={hk('bark', '#8a5a33')} />
    </group>
  )
}

// 3. 기와집: 한 채짜리 기와집 + 돌 굴뚝
export function Giwa() {
  return (
    <group>
      <Body L={2.8} W={1.7} h={1.15} />
      <GiwaRoof L={2.8} W={1.7} H={1.0} p={[0, 1.42, 0]} />
      <Chimney p={[1.05, 0, -1.4]} />
    </group>
  )
}

// 4. 한옥: ㄱ자 집 + 마당 + 기와 돌담 + 장독대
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
      <Chimney p={[-1.6, 0, -1.75]} />
      <mesh position={[-0.6, 0.02, 1.3]} material={hk('plaster', '#e3d6b4')}>
        <cylinderGeometry args={[1.1, 1.1, 0.04, 22]} />
      </mesh>
      <Jangdok p={[-1.85, 0, 1.65]} />
      <Stonewall from={[-2.7, 2.5]} to={[0.4, 2.5]} />
      <Stonewall from={[-2.7, 2.5]} to={[-2.7, -1.5]} />
    </group>
  )
}

// 5. 누각: 주춧돌 위 붉은 기둥 · 2층 마루 · 계자 난간 · 단청 · 겹처마
export function Nugak() {
  const xs = [-1.4, -0.47, 0.47, 1.4]
  const posts: [number, number][] = []
  for (const x of xs) for (const z of [-1.0, 1.0]) posts.push([x, z])
  const low = useGeo(() => merge(posts.map(([x, z]) => G.cyl(0.11, 1.5, { p: [x, 0.4 + 0.75, z] }, 10))), [])
  const up = useGeo(() => merge(posts.map(([x, z]) => G.cyl(0.085, 1.2, { p: [x, 2.02 + 0.6, z] }, 10))), [])
  const chu = useGeo(() => merge(posts.map(([x, z]) => G.cyl(0.16, 0.1, { p: [x, 0.45, z] }, 8, 0.13))), [])
  const rail = useGeo(() => {
    const list: THREE.BufferGeometry[] = []
    for (const sz of [-1, 1]) {
      list.push(G.box([3.4, 0.06, 0.06], { p: [0, 2.3, sz * 1.24] }), G.box([3.4, 0.05, 0.05], { p: [0, 2.1, sz * 1.24] }))
      for (let x = -1.6; x <= 1.61; x += 0.2) list.push(G.box([0.04, 0.24, 0.04], { p: [x, 2.18, sz * 1.24] }))
    }
    for (const sx of [-1, 1]) {
      list.push(G.box([0.06, 0.06, 2.4], { p: [sx * 1.72, 2.3, 0] }))
      for (let z = -1.1; z <= 1.11; z += 0.2) list.push(G.box([0.04, 0.24, 0.04], { p: [sx * 1.72, 2.18, z] }))
    }
    return merge(list)
  }, [])
  const dan = useGeo(
    () =>
      merge([
        G.box([3.2, 0.2, 0.1], { p: [0, 3.22, 1.02] }),
        G.box([3.2, 0.2, 0.1], { p: [0, 3.22, -1.02] }),
        G.box([0.1, 0.2, 2.1], { p: [1.45, 3.22, 0] }),
        G.box([0.1, 0.2, 2.1], { p: [-1.45, 3.22, 0] }),
      ]),
    [],
  )
  const stairs = useGeo(
    () =>
      merge([
        ...[0, 1, 2, 3, 4].map((k) => G.box([0.8, 0.07, 0.26], { p: [0, 0.48 + k * 0.32, 1.62 + (4 - k) * 0.2] })),
        ...[-1, 1].map((sx) => G.box([0.06, 0.12, 1.55], { p: [sx * 0.42, 1.15, 2.0], r: [0.9, 0, 0] })),
      ]),
    [],
  )
  return (
    <group>
      <mesh position={[0, 0.2, 0]} material={hk('stone', STONE)}>
        <boxGeometry args={[4.0, 0.4, 2.9]} />
      </mesh>
      <mesh geometry={chu} material={hk('plaster', '#c9c3b6')} />
      <mesh geometry={low} material={hk('wood', DAN_RED)} />
      <mesh position={[0, 1.95, 0]} material={hk('plank', '#a8743e')}>
        <boxGeometry args={[3.6, 0.14, 2.6]} />
      </mesh>
      <mesh geometry={rail} material={hk('wood', '#9a2f2a')} />
      <mesh geometry={up} material={hk('wood', DAN_RED)} />
      <mesh geometry={dan} material={hk('wood', DAN_GREEN)} />
      {[-1, 1].map((sz) => (
        <mesh key={sz} position={[0, 3.12, sz * 1.08]} material={flat(DAN_BLUE)}>
          <boxGeometry args={[3.1, 0.05, 0.02]} />
        </mesh>
      ))}
      {[-1.2, -0.6, 0, 0.6, 1.2].map((x) => (
        <Ball key={x} p={[x, 3.22, 1.08]} r={0.065} s={[1, 1, 0.4]} c="#f2c14e" />
      ))}
      <GiwaRoof L={3.3} W={2.1} H={1.2} o={0.7} lift={0.5} sag={0.18} p={[0, 3.35, 0]} rafter={DAN_GREEN} />
      <mesh geometry={stairs} material={hk('plank', '#9a6a38')} />
    </group>
  )
}

/* ====================== 소품 ====================== */
const LEAVES: [number, number, number, number, number][] = [
  [0, 3.4, 0, 1.7, 0],
  [-1.3, 3.0, 0.4, 1.05, 1],
  [1.35, 3.1, -0.2, 1.15, 1],
  [0.2, 4.25, 0.3, 0.95, 2],
  [-0.5, 3.9, -0.8, 0.9, 1],
  [0.8, 3.6, 0.9, 0.85, 2],
]
function leafGeo(k: number) {
  return merge(LEAVES.filter((l) => l[4] === k).map(([x, y, z, r]) => G.ico(r, { p: [x, y, z], s: [1.15, 0.85, 1.05] }, 1)))
}

// 신령나무: 마을 한가운데 큰 당산나무, 금줄과 오색천
export function SinryeongTree() {
  const ribbons = useRef<THREE.Group>(null)
  useFrame((s) => {
    ribbons.current?.children.forEach((c, i) => (c.rotation.x = Math.sin(s.clock.elapsedTime * 2 + i) * 0.25))
  })
  const RIB = ['#e04a3a', '#f2c14e', '#3b6fb6', '#2f8f6f', '#ffffff']
  const trunk = useGeo(
    () =>
      merge([
        G.cyl(0.62, 2.3, { p: [0, 1.15, 0] }, 12, 0.42),
        G.cyl(0.24, 1.4, between(new THREE.Vector3(0.2, 2.0, 0), new THREE.Vector3(1.1, 2.9, 0.2)), 8, 0.14),
        G.cyl(0.22, 1.3, between(new THREE.Vector3(-0.2, 2.0, 0), new THREE.Vector3(-1.0, 2.8, 0.3)), 8, 0.13),
        G.cyl(0.2, 1.2, between(new THREE.Vector3(0, 2.2, -0.1), new THREE.Vector3(0.1, 3.3, -0.6)), 8, 0.12),
        ...Array.from({ length: 5 }, (_, i) => {
          const a = (i / 5) * PI * 2 + 0.3
          return G.cone(0.24, 0.9, { p: [Math.cos(a) * 0.55, 0.15, Math.sin(a) * 0.55], r: [Math.sin(a) * 1.25, 0, -Math.cos(a) * 1.25] }, 6)
        }),
      ]),
    [],
  )
  const leaf0 = useGeo(() => leafGeo(0), [])
  const leaf1 = useGeo(() => leafGeo(1), [])
  const leaf2 = useGeo(() => leafGeo(2), [])
  return (
    <group>
      <mesh geometry={trunk} material={hk('bark', '#7a5232')} />
      <mesh geometry={leaf0} material={flat('#2f7a42')} />
      <mesh geometry={leaf1} material={flat('#3f8f4c')} />
      <mesh geometry={leaf2} material={flat('#58a85a')} />
      <mesh position={[0, 1.25, 0]} rotation={[PI / 2, 0, 0]} material={flat('#d9b468')}>
        <torusGeometry args={[0.56, 0.045, 5, 24]} />
      </mesh>
      <group ref={ribbons}>
        {Array.from({ length: 12 }, (_, i) => {
          const a = (i / 12) * PI * 2
          return (
            <group key={i} position={[Math.cos(a) * 0.59, 1.22, Math.sin(a) * 0.59]} rotation={[0, -a + PI / 2, 0]}>
              <Bx p={[0, -0.22, 0]} s={[0.09, 0.42, 0.01]} c={RIB[i % RIB.length]} />
            </group>
          )
        })}
      </group>
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * PI * 2
        return <Ball key={i} p={[Math.cos(a) * 1.35, 0.1, Math.sin(a) * 1.35]} r={0.18} s={[1, 0.65, 1]} c={i % 2 ? '#b9b4aa' : '#a49e93'} seg={7} />
      })}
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
