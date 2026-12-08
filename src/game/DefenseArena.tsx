import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { Toon } from './wearKit'
import { toonGradient } from './toon'
import { Baked } from './Baked'
import { Water } from './Water'
import { DefEffects, pushBoom, pushHeal, pushShot } from './defFx'
import { DESCEND_TIER, HEAL_R, JOB_TIER, LEGEND_TIER, SHIELD_R, TREE_HP, distToLanes, lanePos, mapOf, rangeOf, type DefMap, type Lane, type MonKind, type TowerKind } from './defData'
import { claimBox, useDef, type MonRow, type TowerRow } from './defState'
import { BeastAltar, DescendAura, BeastMount } from './beastModels'
import { AcornTree, BuildPad, HealAura, MeetMark, Mist, MonModel, SkyCloud, MoleMound, MonsterDen, SealTag, ShieldAura, SpecMark, TowerModel, KIND_COLOR, type MonAnim, type TowerAnim } from './defModels'

// 수비대 3D 장면 — 바다 위의 섬 · 돌길 · 빈 터 · 큰 신령나무 · 몬스터 굴 · 탑 · 몬스터 · 공격 연출
export const PLAYER_COLORS = ['#e8524a', '#3a8fe0', '#3cb85a', '#f0b429']
export const colorOf = (members: string[], n: string) => PLAYER_COLORS[Math.max(0, members.indexOf(n)) % 4]

const PI = Math.PI
// 섬 크기 (가운데가 x=-0.5)
const CX = -0.5
const HX = 16.5
const HZ = 11.6
// 지금 보여 줄 맵: 싸우는 중이면 그 단계, 아니면 방장이 고른 단계
export const useDefMap = () => useDef((s) => mapOf(s.snap?.stage ?? s.lobbyStage))
const laneOf = (map: DefMap, l: number | undefined): Lane => map.lanes[l ?? 0] ?? map.lanes[0]

/* ---------- 장면 상태 (리렌더 없이 매 프레임 읽는 값) ---------- */
const monTrack = new Map<number, { d0: number; d1: number; t0: number; hp: number; l: number }>()
const monAnim = new Map<number, MonAnim>()
const towerAnim = new Map<number, TowerAnim>()
const towerHp = new Map<number, number>() // 대장간 수리 연출용: 지난 장면의 탑 체력
const treeHit = { v: 0 }

const SHOT_H: Record<TowerKind, number> = { sword: 1.6, hammer: 1.0, bow: 2.3, staff: 2.6, axe: 1.6, spear: 0.9 }
const MON_H: Record<MonKind, number> = { slime: 0.35, blob: 0.5, bat: 1.5, turtle: 0.4, fox: 0.5, goblin: 0.7, bomb: 0.4, king: 1.2, golem: 0.8, shaman: 0.6, drake: 1.6, ghost: 0.9, knight: 0.7, thief: 0.7, mole: 0.4, charm: 0.9, gumiho: 0.6, gseundae: 1.6, imugi: 0.7 }

function useSnapTracking() {
  const snap = useDef((s) => s.snap)
  const lastTree = useRef(TREE_HP)
  useEffect(() => {
    if (!snap) return
    const now = performance.now()
    const map = mapOf(snap.stage)
    if (snap.tree < lastTree.current) treeHit.v = now
    lastTree.current = snap.tree
    const seen = new Set<number>()
    for (const m of snap.mons) {
      seen.add(m[0])
      const tr = monTrack.get(m[0])
      if (!tr || tr.l !== m[5]) monTrack.set(m[0], { d0: m[2], d1: m[2], t0: now, hp: m[3], l: m[5] })
      else {
        const cur = tr.d0 + (tr.d1 - tr.d0) * Math.min(1, (now - tr.t0) / 260)
        if (m[3] < tr.hp) {
          const a = monAnim.get(m[0])
          if (a) a.hitAt = now
        }
        monTrack.set(m[0], { d0: cur, d1: m[2], t0: now, hp: m[3], l: m[5] })
      }
    }
    for (const id of [...monTrack.keys()])
      if (!seen.has(id)) {
        monTrack.delete(id)
        monAnim.delete(id)
      }
    const towers = new Map(snap.towers.map((t) => [t[0], t]))
    for (const [tid, mid] of snap.shots) {
      const t = towers.get(tid)
      if (!t) continue
      const [, spot, kind, , br] = t
      const m = snap.mons.find((x) => x[0] === mid)
      const [sx, sz] = map.spots[spot]
      const [mx, mz] = m ? lanePos(laneOf(map, m[5]), m[2]) : [sx, sz]
      const mh = m ? (m[4] & 256 ? 3.4 : MON_H[m[1]] * (m[6] ?? 1)) : 0.4
      const an = towerAnim.get(tid)
      if (an) {
        an.fireAt = now
        an.aim = Math.atan2(mx - sx, mz - sz)
      }
      const from = new THREE.Vector3(sx, SHOT_H[kind], sz)
      const to = new THREE.Vector3(mx, mh, mz)
      const spec = t[7] === 1 && t[3] >= 3 ? 1.3 : 1
      const splash = kind === 'staff' ? 1.4 * spec : kind === 'axe' ? 0.7 * (br === 1 ? 2.4 : 1) : 0
      pushShot(kind, br, from, to, splash)
    }
    for (const [x, z, r] of snap.booms) pushBoom(x, z, r)
    // 대장간이 고친 탑: 체력이 늘었으면 초록 ＋
    const hasForge = snap.towers.some((t) => t[2] === 'hammer')
    for (const t of snap.towers) {
      const prev = towerHp.get(t[0])
      if (hasForge && prev != null && t[6] > prev) pushHeal(map.spots[t[1]][0], map.spots[t[1]][1])
      towerHp.set(t[0], t[6])
    }
    for (const id of [...towerHp.keys()]) if (!towers.has(id)) towerHp.delete(id)
  }, [snap])
}

/* ---------- 땅: 섬 · 모래 · 바다 · 돌길 ---------- */
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const inWater = (map: DefMap, x: number, z: number, pad = 0) =>
  !!map.water?.some(([x0, z0, x1, z1]) => x > x0 - pad && x < x1 + pad && z > z0 - pad && z < z1 + pad)
const freeAt = (map: DefMap, x: number, z: number, pathGap: number, spotGap: number) =>
  !inWater(map, x, z, 0.6) &&
  distToLanes(map.lanes, x, z) > pathGap &&
  map.spots.every(([sx, sz]) => Math.hypot(sx - x, sz - z) > spotGap) &&
  Math.hypot(x - map.tree[0], z - map.tree[1]) > 2.8 &&
  map.dens.every((dn) => Math.hypot(x - dn.p[0], z - dn.p[1]) > 3.2)

// 같은 모양 여러 개를 한 번에 (풀·꽃·자갈)
function Instances({ geo, items, flat = false }: { geo: THREE.BufferGeometry; items: { p: [number, number, number]; s: [number, number, number]; r: number; c: string }[]; flat?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const mat = useMemo(() => (flat ? new THREE.MeshBasicMaterial() : new THREE.MeshToonMaterial({ gradientMap: toonGradient })), [flat])
  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    const o = new THREE.Object3D()
    const c = new THREE.Color()
    items.forEach((it, i) => {
      o.position.set(...it.p)
      o.rotation.set(0, it.r, 0)
      o.scale.set(...it.s)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
      m.setColorAt(i, c.set(it.c))
    })
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [items])
  return <instancedMesh ref={ref} args={[geo, mat, items.length]} userData={{ noBake: true }} />
}

// 여러 갈래 길을 따라 일정 간격으로 점을 찍는다 (앞의 길과 겹치는 곳은 건너뛴다)
function walkLanes(map: DefMap, start: number, step: number, fn: (x: number, z: number, nx: number, nz: number) => void) {
  map.lanes.forEach((L, li) => {
    const before = map.lanes.slice(0, li)
    for (let d = start; d < L.len; d += step) {
      const [x, z] = lanePos(L, d)
      if (before.length && distToLanes(before, x, z) < 0.3) continue
      const [x2, z2] = lanePos(L, d + 0.1)
      const nl = Math.hypot(z2 - z, x2 - x) || 1
      fn(x, z, -(z2 - z) / nl, (x2 - x) / nl)
    }
  })
}

function Ground({ map }: { map: DefMap }) {
  const clear = () => useDef.getState().sel && useDef.setState({ sel: null })
  const segs = useMemo(() => {
    const seen = new Set<string>()
    const out: { x: number; z: number; len: number; rot: number }[] = []
    for (const L of map.lanes)
      for (const { a, b, len } of L.segs) {
        const k = [a, b].map((p) => p.join(',')).sort().join('|')
        if (seen.has(k)) continue
        seen.add(k)
        out.push({ x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, len, rot: Math.atan2(b[0] - a[0], b[1] - a[1]) })
      }
    return out
  }, [map])
  const corners = useMemo(() => {
    const seen = new Set<string>()
    return map.lanes.flatMap((L) => L.pts).filter((p) => (seen.has(p.join(',')) ? false : (seen.add(p.join(',')), true)))
  }, [map])
  // 돌길의 자갈과 가장자리 돌
  const cobbles = useMemo(() => {
    const r = rng(7)
    const out: { p: [number, number, number]; s: [number, number, number]; r: number; c: string }[] = []
    const cols = ['#c9b48e', '#bba680', '#d4c19a', '#b09a74']
    walkLanes(map, 0.3, 0.34, (x, z, nx, nz) => {
      if (inWater(map, x, z, 0.2)) return
      for (let k = 0; k < 2; k++) {
        const off = (r() - 0.5) * 1.3
        out.push({ p: [x + nx * off, 0.035, z + nz * off], s: [0.2 + r() * 0.12, 0.05, 0.16 + r() * 0.1], r: r() * PI, c: cols[Math.floor(r() * cols.length)] })
      }
    })
    return out
  }, [map])
  const edges = useMemo(() => {
    const r = rng(11)
    const out: { p: [number, number, number]; s: [number, number, number]; r: number; c: string }[] = []
    walkLanes(map, 0.2, 0.62, (x, z, nx, nz) => {
      for (const side of [-1, 1]) {
        const px = x + nx * 1.02 * side
        const pz = z + nz * 1.02 * side
        if (distToLanes(map.lanes, px, pz) < 0.95 || inWater(map, px, pz, 0.2)) continue
        const sc = 0.14 + r() * 0.1
        out.push({ p: [px, 0.06, pz], s: [sc * 1.3, sc * 0.8, sc], r: r() * PI, c: r() < 0.5 ? '#a8a094' : '#968e82' })
      }
    })
    return out
  }, [map])
  // 길이 강을 건너는 곳 = 다리
  const bridges = useMemo(() => {
    const out: { x: number; z: number; len: number; rot: number }[] = []
    for (const [x0, z0, x1, z1] of map.water ?? [])
      for (const L of map.lanes)
        for (const { a, b } of L.segs) {
          if (a[1] === b[1] && a[1] > z0 && a[1] < z1 && Math.min(a[0], b[0]) < x0 && Math.max(a[0], b[0]) > x1)
            out.push({ x: (x0 + x1) / 2, z: a[1], len: x1 - x0 + 1.4, rot: PI / 2 })
          if (a[0] === b[0] && a[0] > x0 && a[0] < x1 && Math.min(a[1], b[1]) < z0 && Math.max(a[1], b[1]) > z1)
            out.push({ x: a[0], z: (z0 + z1) / 2, len: z1 - z0 + 1.4, rot: 0 })
        }
    return out
  }, [map])
  const sphere = useMemo(() => new THREE.SphereGeometry(1, 8, 6), [])
  return (
    <group>
      <Water half={HX + 1.4} halfZ={HZ + 1.4} rounded={0.7} />
      {(map.water ?? []).map(([x0, z0, x1, z1], i) => (
        <group key={'w' + i}>
          {/* 강바닥 · 물 · 강둑 */}
          <mesh position={[(x0 + x1) / 2, 0.04, (z0 + z1) / 2]} rotation={[-PI / 2, 0, 0]}>
            <planeGeometry args={[x1 - x0 + 0.5, z1 - z0]} />
            <meshToonMaterial gradientMap={toonGradient} color="#c9a46a" />
          </mesh>
          <mesh position={[(x0 + x1) / 2, 0.07, (z0 + z1) / 2]} rotation={[-PI / 2, 0, 0]}>
            <planeGeometry args={[x1 - x0, z1 - z0]} />
            <meshToonMaterial gradientMap={toonGradient} color="#5aa9d6" transparent opacity={0.92} />
          </mesh>
        </group>
      ))}
      {bridges.map((b, i) => (
        <group key={'b' + i} position={[b.x, 0, b.z]} rotation={[0, b.rot, 0]}>
          {Array.from({ length: Math.round(b.len / 0.42) }, (_, k) => (
            <mesh key={k} position={[0, 0.16, -b.len / 2 + 0.21 + k * 0.42]}>
              <boxGeometry args={[2.3, 0.1, 0.36]} />
              <meshToonMaterial gradientMap={toonGradient} color={k % 2 ? '#9c6b3f' : '#8a5a35'} />
            </mesh>
          ))}
          {[-1, 1].map((s) => (
            <group key={s}>
              <mesh position={[s * 1.2, 0.5, 0]}>
                <boxGeometry args={[0.1, 0.08, b.len]} />
                <meshToonMaterial gradientMap={toonGradient} color="#7a5030" />
              </mesh>
              {[-1, 0, 1].map((k) => (
                <mesh key={k} position={[s * 1.2, 0.3, k * (b.len / 2 - 0.2)]}>
                  <boxGeometry args={[0.12, 0.5, 0.12]} />
                  <meshToonMaterial gradientMap={toonGradient} color="#7a5030" />
                </mesh>
              ))}
            </group>
          ))}
        </group>
      ))}
      <group position={[CX, 0, 0]}>
        <mesh position={[0, -0.7, 0]} userData={{ noShadow: true }}>
          <boxGeometry args={[HX * 2 + 2.2, 0.5, HZ * 2 + 2.2]} />
          <meshToonMaterial gradientMap={toonGradient} color="#b9946a" />
        </mesh>
        <RoundedBox args={[HX * 2 + 2.6, 0.45, HZ * 2 + 2.6]} radius={0.3} smoothness={3} position={[0, -0.42, 0]} receiveShadow>
          <meshToonMaterial gradientMap={toonGradient} color="#ecdcac" />
        </RoundedBox>
        <RoundedBox args={[HX * 2, 0.55, HZ * 2]} radius={0.22} smoothness={3} position={[0, -0.26, 0]} receiveShadow onClick={clear}>
          <meshToonMaterial gradientMap={toonGradient} color="#79c556" />
        </RoundedBox>
      </group>
      <Baked>
        {/* 잔디 얼룩 */}
        {(
          [
            [-9, 6.5, 3.2, '#86cf63'],
            [2, -3, 2.6, '#86cf63'],
            [-2, 7.5, 2.4, '#6db84f'],
            [12, -1, 3, '#6db84f'],
            [-11, -9, 2.8, '#86cf63'],
            [6, 9.5, 2.2, '#86cf63'],
            [4, 2.6, 1.8, '#6db84f'],
          ] as [number, number, number, string][]
        ).map(([x, z, r, c], i) => (
          <mesh key={i} position={[x, 0.012, z]} rotation={[-PI / 2, 0, 0]} scale={[1, 0.7, 1]}>
            <circleGeometry args={[r, 20]} />
            <meshToonMaterial gradientMap={toonGradient} color={c} />
          </mesh>
        ))}
        {/* 흙길 */}
        {segs.map((s, i) => (
          <group key={i}>
            <mesh position={[s.x, 0.012, s.z]} rotation={[0, s.rot, 0]}>
              <boxGeometry args={[2.0, 0.025, s.len]} />
              <meshToonMaterial gradientMap={toonGradient} color="#b8935a" />
            </mesh>
            <mesh position={[s.x, 0.022, s.z]} rotation={[0, s.rot, 0]}>
              <boxGeometry args={[1.7, 0.025, s.len]} />
              <meshToonMaterial gradientMap={toonGradient} color="#dcc08a" />
            </mesh>
          </group>
        ))}
        {corners.map(([x, z], i) => (
          <group key={i}>
            <mesh position={[x, 0.012, z]}>
              <cylinderGeometry args={[1.0, 1.0, 0.025, 20]} />
              <meshToonMaterial gradientMap={toonGradient} color="#b8935a" />
            </mesh>
            <mesh position={[x, 0.022, z]}>
              <cylinderGeometry args={[0.85, 0.85, 0.025, 20]} />
              <meshToonMaterial gradientMap={toonGradient} color="#dcc08a" />
            </mesh>
          </group>
        ))}
      </Baked>
      <Instances geo={sphere} items={cobbles} />
      <Instances geo={sphere} items={edges} />
    </group>
  )
}

/* ---------- 장식: 나무 · 덤불 · 바위 · 꽃 · 풀 ---------- */
function Decor({ map }: { map: DefMap }) {
  const d = useMemo(() => {
    const r = rng(42)
    const trees: [number, number, number, number][] = []
    const bushes: [number, number, number][] = []
    const rocks: [number, number, number][] = []
    const flowers: { p: [number, number, number]; s: [number, number, number]; r: number; c: string }[] = []
    const tufts: { p: [number, number, number]; s: [number, number, number]; r: number; c: string }[] = []
    const pick = (gapPath: number, gapSpot: number, edge = false) => {
      for (let k = 0; k < 40; k++) {
        const x = CX + (r() * 2 - 1) * (HX - 0.6)
        const z = (r() * 2 - 1) * (HZ - 0.6)
        if (edge && !(z < -HZ + 2.8 || (Math.abs(x - CX) > HX - 3.0 && z < 5))) continue
        if (freeAt(map, x, z, gapPath, gapSpot)) return [x, z] as [number, number]
      }
      return null
    }
    for (let i = 0; i < 30; i++) {
      const p = pick(2.4, 2.0, true)
      if (p) trees.push([p[0], p[1], 0.8 + r() * 0.5, Math.floor(r() * 3)])
    }

    for (let i = 0; i < 34; i++) {
      const p = pick(1.7, 1.5)
      if (p) bushes.push([p[0], p[1], 0.35 + r() * 0.3])
    }
    for (let i = 0; i < 22; i++) {
      const p = pick(1.6, 1.4)
      if (p) rocks.push([p[0], p[1], 0.2 + r() * 0.35])
    }
    const fc = ['#f2c14e', '#e8618c', '#8fb3f0', '#d38ee8', '#ffffff', '#ff9a6b']
    for (let i = 0; i < 220; i++) {
      const p = pick(1.35, 1.2)
      if (p) flowers.push({ p: [p[0], 0.14, p[1]], s: [0.09, 0.06, 0.09], r: 0, c: fc[Math.floor(r() * fc.length)] })
    }
    const gc = ['#69bd58', '#7bcb67', '#5aa84f', '#86d179']
    for (let i = 0; i < 380; i++) {
      const p = pick(1.25, 1.1)
      if (p) tufts.push({ p: [p[0], 0.1, p[1]], s: [0.08, 0.22 + r() * 0.12, 0.08], r: r() * PI, c: gc[Math.floor(r() * gc.length)] })
    }
    return { trees, bushes, rocks, flowers, tufts }
  }, [map])
  const flowerGeo = useMemo(() => new THREE.SphereGeometry(1, 6, 4), [])
  const tuftGeo = useMemo(() => new THREE.ConeGeometry(1, 1, 4), [])
  const LEAF = ['#4fa24a', '#5bb257', '#3f8f45']
  return (
    <group>
      <Baked>
        {d.trees.map(([x, z, s, k], i) => (
          <group key={i} position={[x, 0, z]} scale={s}>
            <mesh position={[0, 0.7, 0]}>
              <cylinderGeometry args={[0.16, 0.24, 1.4, 8]} />
              <meshToonMaterial gradientMap={toonGradient} color="#7a5232" />
            </mesh>
            {k === 2 ? (
              // 뾰족한 침엽수
              <>
                <mesh position={[0, 1.6, 0]}>
                  <coneGeometry args={[0.95, 1.4, 8]} />
                  <meshToonMaterial gradientMap={toonGradient} color="#3f8f55" />
                </mesh>
                <mesh position={[0, 2.35, 0]}>
                  <coneGeometry args={[0.7, 1.1, 8]} />
                  <meshToonMaterial gradientMap={toonGradient} color="#4fa262" />
                </mesh>
              </>
            ) : (
              <>
                <mesh position={[0, 1.85, 0]}>
                  <sphereGeometry args={[0.95, 12, 9]} />
                  <meshToonMaterial gradientMap={toonGradient} color={LEAF[k]} />
                </mesh>
                <mesh position={[0.5, 1.55, 0.2]}>
                  <sphereGeometry args={[0.6, 10, 8]} />
                  <meshToonMaterial gradientMap={toonGradient} color={LEAF[(k + 1) % 3]} />
                </mesh>
                <mesh position={[-0.45, 1.6, -0.15]}>
                  <sphereGeometry args={[0.62, 10, 8]} />
                  <meshToonMaterial gradientMap={toonGradient} color={LEAF[(k + 2) % 3]} />
                </mesh>
                {k === 1 &&
                  [
                    [0.5, 1.9, 0.7],
                    [-0.6, 2.0, 0.45],
                  ].map((p, j) => (
                    <mesh key={j} position={p as [number, number, number]}>
                      <sphereGeometry args={[0.1, 8, 6]} />
                      <meshToonMaterial gradientMap={toonGradient} color="#e8524a" />
                    </mesh>
                  ))}
              </>
            )}
          </group>
        ))}
        {d.bushes.map(([x, z, s], i) => (
          <group key={i} position={[x, 0, z]} scale={s}>
            <mesh position={[0, 0.45, 0]}>
              <sphereGeometry args={[0.7, 10, 8]} />
              <meshToonMaterial gradientMap={toonGradient} color={LEAF[i % 3]} />
            </mesh>
            <mesh position={[0.5, 0.3, 0.1]}>
              <sphereGeometry args={[0.5, 10, 8]} />
              <meshToonMaterial gradientMap={toonGradient} color={LEAF[(i + 1) % 3]} />
            </mesh>
            <mesh position={[-0.45, 0.32, 0]}>
              <sphereGeometry args={[0.48, 10, 8]} />
              <meshToonMaterial gradientMap={toonGradient} color={LEAF[(i + 2) % 3]} />
            </mesh>
          </group>
        ))}
        {d.rocks.map(([x, z, s], i) => (
          <mesh key={i} position={[x, s * 0.35, z]} rotation={[i, i * 1.3, 0]} scale={[s * 1.3, s, s * 1.1]}>
            <dodecahedronGeometry args={[1, 0]} />
            <meshToonMaterial gradientMap={toonGradient} color={i % 2 ? '#a8a094' : '#b8b0a4'} />
          </mesh>
        ))}
      </Baked>
      <Instances geo={flowerGeo} items={d.flowers} flat />
      <Instances geo={tuftGeo} items={d.tufts} />
    </group>
  )
}

/* ---------- 빈 터 ---------- */
function Spots({ map }: { map: DefMap }) {
  const snap = useDef((s) => s.snap)
  const sel = useDef((s) => s.sel)
  const used = new Set(snap?.towers.map((t) => t[1]) ?? [])
  const busy = new Map(snap?.busy ?? [])
  const locked = new Set(snap?.lock ?? [])
  const pick = (i: number) => (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    const s = useDef.getState()
    if (!s.snap || s.myQ) return
    useDef.setState({ sel: { t: 'spot', i } })
  }
  return (
    <group>
      {map.spots.map(([x, z], i) => {
        if (used.has(i)) return null
        const b = busy.get(i)
        return (
          <group key={i} position={[x, 0, z]} onClick={pick(i)}>
            <BuildPad on={sel?.t === 'spot' && sel.i === i} busy={!!b || locked.has(i)} color={b ? colorOf(snap?.members ?? [], b) : locked.has(i) ? '#7a7f88' : '#fff'} />
          </group>
        )
      })}
    </group>
  )
}

/* ---------- 탑 ---------- */
function Bar({ pct, y, w = 1.0, color }: { pct: number; y: number; w?: number; color: string }) {
  return (
    <group position={[0, y, 0]} rotation={[-0.95, 0, 0]}>
      <mesh>
        <planeGeometry args={[w + 0.08, 0.17]} />
        <meshBasicMaterial color="#1e2420" transparent opacity={0.7} depthWrite={false} />
      </mesh>
      <mesh position={[(-w * (1 - pct / 100)) / 2, 0, 0.002]}>
        <planeGeometry args={[(w * pct) / 100, 0.11]} />
        <meshBasicMaterial color={color} depthWrite={false} />
      </mesh>
    </group>
  )
}

/* ---------- 고른 탑의 공격 범위 ---------- */
function RangeCircle({ r, color }: { r: number; color: string }) {
  const wave = useRef<THREE.Mesh>(null)
  const born = useRef(performance.now())
  useEffect(() => {
    born.current = performance.now()
  }, [r])
  useFrame(() => {
    const m = wave.current
    if (!m) return
    const t = performance.now() - born.current
    // 처음엔 범위가 쫙 펼쳐지고, 그 뒤로는 안에서 밖으로 물결이 퍼진다
    const k = ((t % 1600) / 1600)
    m.scale.setScalar(Math.max(0.05, k) * r)
    ;(m.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - k)
  })
  const open = useRef<THREE.Group>(null)
  useFrame(() => {
    const g = open.current
    if (!g) return
    const a = Math.min(1, (performance.now() - born.current) / 260)
    g.scale.setScalar(0.3 + 0.7 * (1 - (1 - a) * (1 - a)))
  })
  return (
    <group position={[0, 0.1, 0]} rotation={[-PI / 2, 0, 0]}>
      <group ref={open}>
        <mesh renderOrder={2}>
          <circleGeometry args={[r, 48]} />
          <meshBasicMaterial color={color} transparent opacity={0.26} depthWrite={false} />
        </mesh>
        <mesh renderOrder={3}>
          <ringGeometry args={[r - 0.12, r, 64]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.95} depthWrite={false} />
        </mesh>
        <mesh renderOrder={3}>
          <ringGeometry args={[r - 0.3, r - 0.12, 64]} />
          <meshBasicMaterial color={color} transparent opacity={0.8} depthWrite={false} />
        </mesh>
      </group>
      <mesh ref={wave} renderOrder={3}>
        <ringGeometry args={[0.94, 1, 48]} />
        <meshBasicMaterial color={color} transparent opacity={0.4} depthWrite={false} />
      </mesh>
    </group>
  )
}

function Tower({ row, members, selected, map }: { row: TowerRow; members: string[]; selected: boolean; map: DefMap }) {
  const [id, spot, kind, tier, br, owner, hp, spec, perfect, sealed] = row
  const g = useRef<THREE.Group>(null)
  const born = useRef(performance.now())
  const [x, z] = map.spots[spot] ?? [0, 0]
  let anim = towerAnim.get(id)
  if (!anim) {
    anim = { aim: Math.atan2(-x, -z), fireAt: 0 }
    towerAnim.set(id, anim)
  }
  useEffect(() => {
    born.current = performance.now()
  }, [tier, br])
  useEffect(() => () => void towerAnim.delete(id), [id])
  useFrame(() => {
    if (!g.current) return
    const a = Math.min(1, (performance.now() - born.current) / 450)
    const pop = a < 1 ? 1 + Math.sin(a * PI) * 0.25 : 1
    g.current.scale.setScalar((1.12 + tier * 0.06) * pop * (0.4 + 0.6 * Math.min(1, a * 1.5)))
  })
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (useDef.getState().myQ) return
    useDef.setState({ sel: { t: 'tower', id } })
  }
  const color = colorOf(members, owner)
  return (
    <group position={[x, 0, z]}>
      <group ref={g}>
        {tier >= LEGEND_TIER ? (
          <>
            {/* 6단계 전설: 탑 대신 제단 위의 수호 신수 · 7단계 신수 강림: 더 크게 + 금빛 빛기둥 */}
            <BeastAltar color={KIND_COLOR[kind]} />
            <BeastMount kind={kind} age={2} anim={anim} position={[0, 0.42, 0]} scale={tier >= DESCEND_TIER ? 1.3 : 1.05} />
            {tier >= DESCEND_TIER && <DescendAura color={KIND_COLOR[kind]} />}
          </>
        ) : (
          <TowerModel kind={kind} tier={tier} br={br} anim={anim} />
        )}
        {/* 4단계 새끼 신수 · 5단계(각성) 자란 신수가 탑 곁에 */}
        {tier >= JOB_TIER && tier < LEGEND_TIER && <BeastMount kind={kind} age={tier >= 5 ? 1 : 0} anim={anim} position={[0.92, 0, 0.7]} scale={tier >= 5 ? 0.5 : 0.31} />}
      </group>
      {/* 누르기 쉽게: 보이지 않는 큰 기둥 */}
      <mesh position={[0, 1.2, 0]} onClick={onClick}>
        <cylinderGeometry args={[0.95, 0.95, 2.6, 10]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {/* 주인 깃발 */}
      <group position={[-0.78, 0, 0.45]}>
        <mesh position={[0, 0.75, 0]}>
          <cylinderGeometry args={[0.025, 0.025, 1.5, 6]} />
          <meshToonMaterial gradientMap={toonGradient} color="#6b5a46" />
        </mesh>
        <mesh position={[0.17, 1.35, 0]}>
          <boxGeometry args={[0.32, 0.22, 0.02]} />
          <meshBasicMaterial color={color} />
        </mesh>
        {spec ? (
          <mesh position={[0.17, 1.35, 0.015]}>
            <circleGeometry args={[0.06, 10]} />
            <meshBasicMaterial color="#ffd23c" />
          </mesh>
        ) : null}
      </group>
      {/* 고른 탑 · 전문가 표시 고리 */}
      <mesh position={[0, 0.04, 0]} rotation={[-PI / 2, 0, 0]}>
        <ringGeometry args={[0.98, selected ? 1.18 : 1.06, 32]} />
        <meshBasicMaterial color={selected ? '#ffd23c' : spec ? KIND_COLOR[kind] : color} transparent opacity={selected ? 1 : 0.55} depthWrite={false} />
      </mesh>
      {spec && tier < LEGEND_TIER ? <SpecMark color={KIND_COLOR[kind]} top={(kind === 'staff' ? 3.0 : kind === 'bow' ? 2.9 : 2.3) * (1.12 + tier * 0.06)} /> : null}
      {selected && <RangeCircle r={rangeOf(kind, tier, br)} color={KIND_COLOR[kind]} />}
      {perfect ? (
        <mesh position={[0.72, 0.3, 0.6]}>
          <octahedronGeometry args={[0.11]} />
          <meshBasicMaterial color="#ffd23c" />
        </mesh>
      ) : null}
      {/* 단계 별 */}
      {[...Array(tier)].map((_, i) => (
        <mesh key={i} position={[-0.36 + i * 0.18, 0.06, 1.0]} rotation={[-PI / 2, 0, 0]}>
          <circleGeometry args={[0.07, 5]} />
          <meshBasicMaterial color={i >= 5 ? '#ff9a1f' : i >= 4 ? '#ff6fae' : i >= 2 ? '#ffd23c' : '#fff3c4'} />
        </mesh>
      ))}
      {hp < 100 && <Bar pct={hp} y={kind === 'staff' ? 3.4 : kind === 'bow' ? 3.2 : 2.7} color={hp > 50 ? '#4cd964' : hp > 25 ? '#ffcc00' : '#ff3b30'} />}
      {/* 부적에 묶여 잠깐 멈춘 탑 */}
      {sealed ? (
        <>
          <SealTag y={1.5} />
          <mesh position={[0, 0.05, 0]} rotation={[-PI / 2, 0, 0]}>
            <circleGeometry args={[1.0, 28]} />
            <meshBasicMaterial color="#f5d76e" transparent opacity={0.35} depthWrite={false} />
          </mesh>
        </>
      ) : null}
    </group>
  )
}

/* ---------- 몬스터 ---------- */
const SPEED_ANIM: Record<MonKind, number> = { slime: 9, blob: 7, bat: 10, turtle: 5, fox: 16, goblin: 10, bomb: 13, king: 5, golem: 5, shaman: 9, drake: 8, ghost: 6, knight: 7, thief: 17, mole: 8, charm: 6, gumiho: 15, gseundae: 5, imugi: 6 }
function Monster({ row, map }: { row: MonRow; map: DefMap }) {
  const [id, kind, , hp, fx, , size = 1] = row
  const g = useRef<THREE.Group>(null)
  const body = useRef<THREE.Group>(null)
  let anim = monAnim.get(id)
  if (!anim) {
    anim = { phase: Math.random() * 6, hitAt: 0 }
    monAnim.set(id, anim)
  }
  const a = anim
  useFrame((_, dt) => {
    const tr = monTrack.get(id)
    if (!tr || !g.current) return
    const now = performance.now()
    const d = tr.d0 + (tr.d1 - tr.d0) * Math.min(1, (now - tr.t0) / 260)
    const L = laneOf(map, tr.l)
    const [x, z] = lanePos(L, d)
    const [x2, z2] = lanePos(L, d + 0.3)
    const moving = Math.abs(tr.d1 - tr.d0) > 0.01 && !(fx & (2 | 16 | 32))
    if (moving) a.phase += dt * SPEED_ANIM[kind]
    g.current.position.set(x, 0, z)
    g.current.rotation.y = Math.atan2(x2 - x, z2 - z)
    if (body.current) {
      const hit = Math.max(0, 1 - (now - a.hitAt) / 180)
      const hop = kind === 'slime' || kind === 'blob' ? Math.abs(Math.sin(a.phase * 0.5)) * 0.18 : moving ? Math.abs(Math.sin(a.phase)) * 0.05 : 0
      body.current.position.y = hop + (fx & 256 ? 2.4 + Math.sin(now / 400) * 0.15 : 0)
      const sq = kind === 'slime' || kind === 'blob' ? 1 - Math.abs(Math.sin(a.phase * 0.5)) * 0.12 : 1
      const k = (fx & 128 ? 1.1 : 1.45) * size
      body.current.scale.set(k * (1 + hit * 0.18), k * sq * (1 - hit * 0.15), k * (1 + hit * 0.18))
      body.current.rotation.z = fx & 16 ? Math.sin(now / 80) * 0.15 : 0
    }
  })
  const under = !!(fx & 64)
  const clone = !!(fx & 128)
  const top = fx & 256 ? 4.2 : kind === 'gseundae' ? 2.9 * size : kind === 'imugi' ? 1.9 : under ? 0.9 : kind === 'king' ? 3.0 : kind === 'bat' ? 2.8 : kind === 'drake' ? 3.1 : kind === 'golem' ? 2.4 : kind === 'shaman' ? 2.0 : kind === 'knight' ? 2.1 : kind === 'ghost' ? 1.9 : kind === 'blob' ? 1.7 : kind === 'goblin' || kind === 'thief' ? 1.9 : kind === 'charm' ? 2.1 : kind === 'gumiho' ? 1.7 : 1.5
  return (
    <group ref={g}>
      <mesh position={[0, 0.03, 0]} rotation={[-PI / 2, 0, 0]}>
        <circleGeometry args={[kind === 'king' || kind === 'imugi' ? 1.2 : kind === 'gseundae' ? 0.6 * size : kind === 'golem' ? 0.85 : kind === 'knight' ? 0.7 : kind === 'blob' || kind === 'drake' ? 0.75 : 0.52, 14]} />
        <meshBasicMaterial color="#000" transparent opacity={0.18} depthWrite={false} />
      </mesh>
      <group ref={body} visible={!under}>
        <MonModel kind={kind} anim={a} />
        {fx & 256 ? <SkyCloud /> : null}
      </group>
      {under && <MoleMound />}
      {clone && (
        <mesh position={[0, 0.05, 0]} rotation={[-PI / 2, 0, 0]}>
          <ringGeometry args={[0.4, 0.55, 20]} />
          <meshBasicMaterial color="#b98cff" transparent opacity={0.6} depthWrite={false} />
        </mesh>
      )}
      {kind === 'shaman' && <HealAura r={HEAL_R} />}
      {kind === 'knight' && <ShieldAura r={SHIELD_R} />}
      {fx & 16 ? (
        <group position={[0, top + 0.15, 0]}>
          {[0, 1, 2].map((i) => (
            <mesh key={i} position={[Math.cos(i * 2.1) * 0.3, 0, Math.sin(i * 2.1) * 0.3]}>
              <octahedronGeometry args={[0.08]} />
              <meshBasicMaterial color="#ffef5a" />
            </mesh>
          ))}
        </group>
      ) : null}
      {fx & 1 ? (
        <mesh position={[0, 0.05, 0]} rotation={[-PI / 2, 0, 0]}>
          <ringGeometry args={[0.35, 0.6, 16]} />
          <meshBasicMaterial color="#8fdcff" transparent opacity={0.7} depthWrite={false} />
        </mesh>
      ) : null}
      {fx & 2 ? (
        <group>
          {[0, 1, 2, 3].map((i) => (
            <mesh key={i} position={[Math.cos(i * 1.57) * 0.45, 0.35, Math.sin(i * 1.57) * 0.45]} rotation={[Math.sin(i * 1.57) * 0.5, 0, -Math.cos(i * 1.57) * 0.5]}>
              <coneGeometry args={[0.05, 0.6, 4]} />
              <meshBasicMaterial color="#e0e4ea" />
            </mesh>
          ))}
        </group>
      ) : null}
      {fx & 4 ? (
        <mesh position={[0, top - 0.3, 0]}>
          <coneGeometry args={[0.14, 0.4, 6]} />
          <meshBasicMaterial color="#ff6a1a" />
        </mesh>
      ) : null}
      {fx & 8 ? (
        <mesh position={[0.2, top - 0.25, 0]}>
          <sphereGeometry args={[0.09, 8, 6]} />
          <meshBasicMaterial color="#9bea5a" />
        </mesh>
      ) : null}
      {hp < 100 && <Bar pct={hp} y={top} w={kind === 'king' || kind === 'imugi' ? 2.0 : 0.85} color={fx & 8 ? '#9b59d6' : '#ff4d4d'} />}
    </group>
  )
}

/* ---------- 보급 상자 ---------- */
function SupplyBox({ map }: { map: DefMap }) {
  const box = useDef((s) => s.snap?.box ?? -1)
  const g = useRef<THREE.Group>(null)
  useFrame((s) => {
    if (g.current) {
      g.current.position.y = 0.55 + Math.sin(s.clock.elapsedTime * 3) * 0.12
      g.current.rotation.y += 0.02
    }
  })
  if (box < 0) return null
  const [x, z] = lanePos(map.lanes[0], box)
  return (
    <group
      position={[x, 0, z]}
      onClick={(e) => {
        e.stopPropagation()
        claimBox()
      }}
    >
      <group ref={g}>
        <mesh>
          <boxGeometry args={[0.8, 0.65, 0.8]} />
          <Toon color="#e8524a" emissive="#ff6a3a" ei={0.3} />
        </mesh>
        <mesh>
          <boxGeometry args={[0.18, 0.67, 0.82]} />
          <Toon color="#ffd23c" />
        </mesh>
        <mesh>
          <boxGeometry args={[0.82, 0.67, 0.18]} />
          <Toon color="#ffd23c" />
        </mesh>
        <mesh position={[0, 0.42, 0]}>
          <torusGeometry args={[0.15, 0.06, 6, 12]} />
          <Toon color="#ffd23c" />
        </mesh>
      </group>
      <mesh position={[0, 0.05, 0]} rotation={[-PI / 2, 0, 0]}>
        <ringGeometry args={[0.65, 0.9, 24]} />
        <meshBasicMaterial color="#ffd23c" transparent opacity={0.8} depthWrite={false} />
      </mesh>
      <mesh position={[0, 1.2, 0]} scale={[1.6, 2.4, 1.6]}>
        <cylinderGeometry args={[0.3, 0.45, 1, 12, 1, true]} />
        <meshBasicMaterial color="#fff3a8" transparent opacity={0.18} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

function Tree({ map }: { map: DefMap }) {
  const tree = useDef((s) => s.snap?.tree ?? TREE_HP)
  return (
    <group position={[map.tree[0], 0, map.tree[1] + 0.3]}>
      <AcornTree hp={tree / TREE_HP} hitAt={treeHit} />
    </group>
  )
}

// 몬스터 굴 옆 표지판
function DenSign() {
  return (
    <group position={[3, 0, -2.1]} rotation={[0, 0.3, 0]}>
      <mesh position={[0, 0.5, 0]}>
        <boxGeometry args={[0.1, 1.0, 0.1]} />
        <meshToonMaterial gradientMap={toonGradient} color="#7a5232" />
      </mesh>
      <mesh position={[0, 0.95, 0.04]}>
        <boxGeometry args={[0.8, 0.4, 0.06]} />
        <meshToonMaterial gradientMap={toonGradient} color="#c9a46a" />
      </mesh>
      <mesh position={[0, 0.95, 0.08]}>
        <boxGeometry args={[0.5, 0.08, 0.02]} />
        <meshToonMaterial gradientMap={toonGradient} color="#c0433f" />
      </mesh>
    </group>
  )
}

// 안개 덩어리 [x, z, 크기]
const MIST: [number, number, number][] = [
  [-10, -7.5, 2.6], [8, -7.5, 2.4], [-4, -3, 2.2], [4, -3, 2.4], [-8, 3.5, 2.6], [5, 3, 2.2], [-3, 7, 2.4], [11, 4, 2.8], [-12, 8, 2.6], [1, -9.5, 2.2],
]

export function DefenseArena() {
  useSnapTracking()
  const snap = useDef((s) => s.snap)
  const sel = useDef((s) => s.sel)
  const members = snap?.members ?? []
  const map = useDefMap()
  return (
    <group>
      <Ground key={'g' + map.id} map={map} />
      <Decor key={'d' + map.id} map={map} />
      {map.dens.map((dn, i) => (
        <group key={map.id * 10 + i} position={[dn.p[0], 0, dn.p[1]]} rotation={[0, dn.rot, 0]} scale={dn.p[1] > 8 ? 0.6 : 1 /* 카메라 쪽(아래) 굴은 작게 — 맵을 가리지 않게 */}>
          <MonsterDen />
          {i === 0 && <DenSign />}
        </group>
      ))}
      <Tree map={map} />
      {map.meet && (
        <group position={[map.meet[0], 0, map.meet[1]]}>
          <MeetMark />
        </group>
      )}
      {map.fog && <Mist key={'m' + map.id} items={MIST} />}
      <Spots map={map} />
      {snap?.towers.map((t) => <Tower key={t[0]} row={t} members={members} map={map} selected={sel?.t === 'tower' && sel.id === t[0]} />)}
      {snap?.mons.map((m) => <Monster key={m[0]} row={m} map={map} />)}
      <DefEffects />
      <SupplyBox map={map} />
    </group>
  )
}

