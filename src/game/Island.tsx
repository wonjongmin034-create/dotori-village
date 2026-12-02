import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { RoundedBox } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useVillage, landHalf, viewItems } from './store'
import { toonGradient } from './toon'
import { useGfx, type GfxLevel } from './gfx'
import { Water } from './Water'
import { skyLive } from './SkyDome'
import { Fireflies } from './sinryeongModels'

/* ---------- 바람 ---------- */
// 풀·꽃·야자잎이 같은 시계로 살랑인다. 위치(instanceMatrix)마다 위상이 달라서 물결처럼 번진다.
const wind = { value: 0 }

function windToon(mode: 'blade' | 'head' | 'frond', amp: number) {
  const m = new THREE.MeshToonMaterial({ gradientMap: toonGradient })
  const weight =
    mode === 'blade'
      ? 'clamp((position.y + 0.16) / 0.32, 0.0, 1.0)'
      : mode === 'frond'
        ? 'clamp((position.y + 0.7) / 1.4, 0.0, 1.0)'
        : '1.0'
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = wind
    sh.vertexShader =
      'uniform float uWind;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float ph = uWind * 1.7 + instanceMatrix[3].x * 0.8 + instanceMatrix[3].z * 0.6;
        float wgt = ${weight};
        transformed.x += sin(ph) * ${amp.toFixed(3)} * wgt;
        transformed.z += cos(ph * 0.8) * ${(amp * 0.6).toFixed(3)} * wgt;`,
      )
  }
  m.customProgramCacheKey = () => `wind-${mode}-${amp}`
  return m
}

/* ---------- 인스턴스 묶음 ---------- */
type Spot = { x: number; y: number; z: number; r?: number; s?: number; sy?: number; c?: string; m?: THREE.Matrix4 }

function Mass({ spots, children, limit }: { spots: Spot[]; children: ReactNode; limit: number }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const im = ref.current
    if (!im) return
    const o = new THREE.Object3D()
    const col = new THREE.Color()
    spots.forEach((p, i) => {
      if (p.m) im.setMatrixAt(i, p.m)
      else {
        o.position.set(p.x, p.y, p.z)
        o.rotation.set(0, p.r ?? 0, 0)
        const s = p.s ?? 1
        o.scale.set(s, p.sy ?? s, s)
        o.updateMatrix()
        im.setMatrixAt(i, o.matrix)
      }
      if (p.c) im.setColorAt(i, col.set(p.c))
    })
    im.count = spots.length
    im.instanceMatrix.needsUpdate = true
    if (im.instanceColor) im.instanceColor.needsUpdate = true
  }, [spots])
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, limit]} frustumCulled={false}>
      {children}
    </instancedMesh>
  )
}

function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const GRASS_COLORS = ['#69bd58', '#7bcb67', '#5aa84f', '#86d179', '#9bdc7a']
const FLOWER_COLORS = ['#f2c14e', '#e8618c', '#8fb3f0', '#d38ee8', '#f7f2ff', '#ff9a6b']
const BUSH_COLORS = ['#4f9d4b', '#5aa84f', '#478f45']

// 단계별 장식 양: [풀 한계, 풀 밀도, 꽃 한계, 덤불 수, 야자수]
const DENSITY: Record<GfxLevel, { tuft: number; dens: number; flower: number; bush: number; palm: number }> = {
  high: { tuft: 520, dens: 2.4, flower: 70, bush: 14, palm: 8 },
  medium: { tuft: 260, dens: 1.3, flower: 40, bush: 8, palm: 5 },
  low: { tuft: 100, dens: 0.6, flower: 14, bush: 3, palm: 2 },
}

// 높이 → 바닷가 해송(곰솔) 솔잎/줄기용 행렬
const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _v = new THREE.Vector3()
const _s = new THREE.Vector3()

function palmMatrices(half: number, n: number) {
  const rng = mulberry32(Math.round(half * 100) + 31)
  const ringIn = half + 0.15
  const ringOut = half + 1.15
  const trunks: Spot[] = []
  const fronds: Spot[] = []
  // 모래 둘레를 따라 고르게 흩뿌린다 (모서리 쪽을 먼저)
  const corners: [number, number][] = [
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ]
  for (let i = 0; i < n; i++) {
    let x: number
    let z: number
    if (i < 4) {
      const [cx, cz] = corners[i]
      x = cx * (ringOut - 0.2 - rng() * 0.2)
      z = cz * (ringOut - 0.2 - rng() * 0.2)
    } else {
      const side = (rng() * 4) | 0
      const t = (rng() * 2 - 1) * (half - 1)
      const r = ringIn + 0.35 + rng() * 0.5
      x = side < 2 ? t : side === 2 ? r : -r
      z = side < 2 ? (side === 0 ? r : -r) : t
    }
    const yaw = rng() * Math.PI * 2
    const lean = 0.18 + rng() * 0.2
    const sc = 0.85 + rng() * 0.45
    const base = -0.2
    // 줄기: 휘어지는 네 마디
    let px = 0
    let py = 0
    for (let k = 0; k < 4; k++) {
      const tilt = lean * (0.5 + k * 0.28)
      _e.set(0, yaw, -tilt, 'YXZ')
      _q.setFromEuler(_e)
      // 마디 중심: 누적 기울기를 따라 위로
      const seg = 0.5 * sc
      const ox = Math.sin(tilt) * seg * 0.5
      const oy = Math.cos(tilt) * seg * 0.5
      const lx = px + ox
      const ly = py + oy
      const wx = Math.cos(yaw) * lx
      const wz = -Math.sin(yaw) * lx
      _v.set(x + wx, base + ly, z + wz)
      _s.set(sc * (1 - k * 0.1), sc, sc * (1 - k * 0.1))
      _m.compose(_v, _q, _s)
      trunks.push({ x: 0, y: 0, z: 0, m: _m.clone() })
      px += Math.sin(tilt) * seg
      py += Math.cos(tilt) * seg
    }
    const topX = x + Math.cos(yaw) * px
    const topZ = z - Math.sin(yaw) * px
    const topY = base + py
    // 솔잎: 우산처럼 납작한 덩어리 세 개 (꼭대기 하나 + 옆으로 뻗은 둘)
    const pads: [number, number, number, number][] = [
      [0, 0.12, 0, 1],
      [0.55, -0.32, 0.9 + rng() * 0.6, 0.72],
      [0.5, -0.5, -0.9 - rng() * 0.6, 0.62],
    ]
    for (const [off, dy, ang, k] of pads) {
      const a = yaw + ang
      _e.set(0, a, 0, 'YXZ')
      _q.setFromEuler(_e)
      _v.set(topX + Math.cos(a) * off * sc, topY + dy * sc, topZ - Math.sin(a) * off * sc)
      _s.set(1.15 * k * sc, 0.38 * k * sc, 0.95 * k * sc)
      _m.compose(_v, _q, _s)
      fronds.push({ x: 0, y: 0, z: 0, m: _m.clone() })
    }
  }
  return { trunks, fronds }
}

/* ---------- 섬 위 장식 ---------- */
function Detail({ half }: { half: number }) {
  const level = useGfx((s) => s.level)
  const D = DENSITY[level]

  useFrame((s) => {
    wind.value = s.clock.elapsedTime
  })

  const bladeMat = useMemo(() => windToon('blade', 0.07), [])
  const headMat = useMemo(() => windToon('head', 0.05), [])
  const frondMat = useMemo(() => {
    const m = windToon('frond', 0.04)
    m.color.set('#2f6b3f')
    return m
  }, [])

  const { tufts, flowers, stems, pebbles, bushes, palms } = useMemo(() => {
    const rng = mulberry32(Math.round(half * 100) + 7)
    const b = half - 0.7
    const spot = () => [(rng() * 2 - 1) * b, (rng() * 2 - 1) * b] as [number, number]
    const tufts: Spot[] = Array.from({ length: Math.min(D.tuft, Math.round(half * half * D.dens)) }, () => {
      const [x, z] = spot()
      return { x, y: 0.13, z, r: rng() * Math.PI, s: 0.6 + rng() * 0.8, c: GRASS_COLORS[(rng() * GRASS_COLORS.length) | 0] }
    })
    const fl = Array.from({ length: Math.min(D.flower, Math.round(half * 3)) }, () => {
      const [x, z] = spot()
      return { x, z, c: FLOWER_COLORS[(rng() * FLOWER_COLORS.length) | 0], h: 0.22 + rng() * 0.1 }
    })
    const flowers: Spot[] = fl.map((f) => ({ x: f.x, y: f.h + 0.02, z: f.z, s: 1, c: f.c }))
    const stems: Spot[] = fl.map((f) => ({ x: f.x, y: f.h / 2, z: f.z, sy: f.h / 0.26, s: 1 }))
    const pebbles: Spot[] = Array.from({ length: Math.min(18, half + 4) }, () => {
      const [x, z] = spot()
      const s = 0.5 + rng() * 0.5
      return { x, y: 0.05, z, r: rng() * Math.PI, s, sy: s * 0.55 }
    })
    // 덤불: 섬 가장자리 안쪽에 둥글둥글
    const bushes: Spot[] = Array.from({ length: D.bush }, () => {
      const side = (rng() * 4) | 0
      const t = (rng() * 2 - 1) * (half - 0.8)
      const e = half - 0.45
      const x = side < 2 ? t : side === 2 ? e : -e
      const z = side < 2 ? (side === 0 ? e : -e) : t
      const s = 0.55 + rng() * 0.5
      return { x, y: 0.2 * s, z, r: rng() * 3, s, sy: s * 0.85, c: BUSH_COLORS[(rng() * BUSH_COLORS.length) | 0] }
    })
    const palms = palmMatrices(half, D.palm)
    return { tufts, flowers, stems, pebbles, bushes, palms }
  }, [half, D])

  return (
    <group>
      <Mass spots={tufts} limit={DENSITY.high.tuft}>
        <coneGeometry args={[0.085, 0.32, 4]} />
        <primitive object={bladeMat} attach="material" />
      </Mass>

      <Mass spots={stems} limit={DENSITY.high.flower}>
        <cylinderGeometry args={[0.015, 0.015, 0.26, 4]} />
        <meshToonMaterial gradientMap={toonGradient} color="#4c8a44" />
      </Mass>
      <Mass spots={flowers} limit={DENSITY.high.flower}>
        <icosahedronGeometry args={[0.075, 0]} />
        <primitive object={headMat} attach="material" />
      </Mass>

      <Mass spots={bushes} limit={DENSITY.high.bush}>
        <icosahedronGeometry args={[0.5, 1]} />
        <meshToonMaterial gradientMap={toonGradient} />
      </Mass>

      <Mass spots={pebbles} limit={24}>
        <dodecahedronGeometry args={[0.16, 0]} />
        <meshToonMaterial gradientMap={toonGradient} color="#b3b8bd" />
      </Mass>

      {/* 모래 위 해송 */}
      <Mass spots={palms.trunks} limit={DENSITY.high.palm * 4}>
        <cylinderGeometry args={[0.1, 0.14, 0.5, 6]} />
        <meshToonMaterial gradientMap={toonGradient} color="#8a4a2e" />
      </Mass>
      <Mass spots={palms.fronds} limit={DENSITY.high.palm * 7}>
        <icosahedronGeometry args={[0.7, 1]} />
        <primitive object={frondMat} attach="material" />
      </Mass>
    </group>
  )
}

/* ---------- 잔디 윗면: 자연스러운 얼룩 · 클로버 점 · 가장자리 그늘 (셰이더라 아주 가볍다) ---------- */
export const GRASS_GLSL = /* glsl */ `
float gHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(gHash(i), gHash(i + vec2(1.0, 0.0)), u.x), mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
vec3 grassColor(vec2 p, float edge, vec3 dark, vec3 mid, vec3 light) {
  float n = gNoise(p * 0.21) * 0.6 + gNoise(p * 0.8 + 7.3) * 0.4;
  vec3 col = mix(dark, mid, smoothstep(0.22, 0.46, n));
  col = mix(col, light, smoothstep(0.56, 0.74, n));
  // 클로버 · 작은 꽃잎 같은 밝은 점
  vec2 cell = floor(p * 5.0);
  float sp = gHash(cell);
  float d = length(fract(p * 5.0) - 0.5);
  col = mix(col, light * 1.08, step(0.975, sp) * (1.0 - smoothstep(0.18, 0.3, d)));
  // 섬 가장자리로 갈수록 살짝 어둡고 따뜻하게
  col *= mix(0.86, 1.0, smoothstep(0.0, 1.1, edge));
  return col;
}`

export function grassMaterial(half: number, colors: [string, string, string] = ['#549f42', '#76c254', '#9cd774']) {
  const m = new THREE.MeshToonMaterial({ gradientMap: toonGradient, color: '#ffffff', polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
  const [dark, mid, light] = colors.map((c) => new THREE.Color(c))
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHalf = { value: half }
    sh.uniforms.uDark = { value: dark }
    sh.uniforms.uMid = { value: mid }
    sh.uniforms.uLight = { value: light }
    sh.vertexShader = 'varying vec3 vGw;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vGw = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    sh.fragmentShader =
      'varying vec3 vGw;\nuniform float uHalf; uniform vec3 uDark; uniform vec3 uMid; uniform vec3 uLight;\n' +
      GRASS_GLSL +
      '\n' +
      sh.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float gEdge = uHalf - max(abs(vGw.x), abs(vGw.z));
        diffuseColor.rgb = grassColor(vGw.xz, gEdge, uDark, uMid, uLight);`,
      )
  }
  m.customProgramCacheKey = () => `grass-${half}-${colors.join()}`
  return m
}

function GrassTop({ half }: { half: number }) {
  const mat = useMemo(() => grassMaterial(half), [half])
  useEffect(() => () => mat.dispose(), [mat])
  return (
    <mesh position={[0, 0.016, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mat} receiveShadow userData={{ noOutline: true }}>
      <planeGeometry args={[half * 2 - 0.34, half * 2 - 0.34]} />
    </mesh>
  )
}

/* ---------- 나비: 섬 위를 팔랑팔랑 (보통·높음) ---------- */
const BUTTERFLY_COLORS = ['#ffe066', '#ffffff', '#ffb3d1', '#9fd3ff', '#ffb066']
function Butterflies({ half }: { half: number }) {
  const level = useGfx((s) => s.level)
  const n = level === 'high' ? 7 : 4
  const list = useMemo(() => {
    const rng = mulberry32(Math.round(half * 10) + 77)
    return Array.from({ length: n }, (_, k) => ({
      cx: (rng() * 2 - 1) * (half - 1.5),
      cz: (rng() * 2 - 1) * (half - 1.5),
      r: 1.2 + rng() * 2.2,
      sp: 0.25 + rng() * 0.3,
      ph: rng() * 10,
      c: BUTTERFLY_COLORS[k % BUTTERFLY_COLORS.length],
    }))
  }, [half, n])
  const refs = useRef<(THREE.Group | null)[]>([])
  useFrame((s) => {
    const t = s.clock.elapsedTime
    list.forEach((b, k) => {
      const g = refs.current[k]
      if (!g) return
      const a = t * b.sp + b.ph
      const x = b.cx + Math.sin(a) * b.r
      const z = b.cz + Math.sin(a * 1.7) * b.r * 0.6
      g.position.set(x, 0.75 + Math.sin(t * 2.3 + b.ph) * 0.25, z)
      g.rotation.y = Math.atan2(Math.cos(a) * b.r, Math.cos(a * 1.7) * 1.7 * b.r * 0.6)
      const flap = Math.sin(t * 16 + b.ph) * 0.9
      const [l, r] = g.children as THREE.Object3D[]
      if (l) l.rotation.z = 0.3 + flap
      if (r) r.rotation.z = -0.3 - flap
    })
  })
  return (
    <group>
      {list.map((b, k) => (
        <group key={k} ref={(el) => void (refs.current[k] = el)} scale={0.6}>
          {[1, -1].map((sx) => (
            <group key={sx}>
              <mesh position={[sx * 0.11, 0, 0.02]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1.25, 1]}>
                <circleGeometry args={[0.11, 10]} />
                <meshBasicMaterial color={b.c} side={THREE.DoubleSide} />
              </mesh>
              <mesh position={[sx * 0.08, 0, -0.1]} rotation={[-Math.PI / 2, 0, 0]}>
                <circleGeometry args={[0.07, 8]} />
                <meshBasicMaterial color={b.c} side={THREE.DoubleSide} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
    </group>
  )
}

// 낮에는 나비, 해가 지면 반딧불이
function IslandLife({ half }: { half: number }) {
  const lite = useGfx((s) => s.level === 'low')
  const day = useRef<THREE.Group>(null)
  const night = useRef<THREE.Group>(null)
  useFrame(() => {
    if (day.current) day.current.visible = skyLive.night < 0.5
    if (night.current) night.current.visible = skyLive.night >= 0.5
  })
  if (lite) return null
  return (
    <>
      <group ref={day}>
        <Butterflies half={half} />
      </group>
      <group ref={night} visible={false}>
        <Fireflies n={Math.round(Math.min(30, 8 + half))} r={Math.max(3, half - 1.5)} />
      </group>
    </>
  )
}

/* ---------- 섬 ---------- */
export function Island() {
  const half = useVillage((s) => landHalf(viewItems(s)))
  const w = half * 2
  const sandHalf = half + 1.3

  return (
    <group>
      <Water half={sandHalf} rounded={0.45} />

      {/* 바다 밑으로 이어지는 흙 단면 */}
      <mesh position={[0, -0.7, 0]} userData={{ noShadow: true }}>
        <boxGeometry args={[w + 2.2, 0.5, w + 2.2]} />
        <meshToonMaterial gradientMap={toonGradient} color="#b9946a" />
      </mesh>

      {/* 모래 테두리 */}
      <RoundedBox args={[w + 2.6, 0.45, w + 2.6]} radius={0.22} smoothness={3} position={[0, -0.42, 0]} receiveShadow>
        <meshToonMaterial gradientMap={toonGradient} color="#ecdcac" />
      </RoundedBox>

      {/* 잔디 (윗면 y=0) — 둥근 테두리는 가장자리 색, 윗면은 얼룩진 잔디 */}
      <RoundedBox args={[w, 0.55, w]} radius={0.18} smoothness={3} position={[0, -0.26, 0]} receiveShadow>
        <meshToonMaterial gradientMap={toonGradient} color="#62ab49" />
      </RoundedBox>
      <GrassTop half={half} />

      <Detail half={half} />
      <IslandLife half={half} />
    </group>
  )
}
