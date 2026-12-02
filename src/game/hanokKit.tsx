import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { toonGradient } from './toon'
import { skyLive } from './SkyDome'

// 한옥 꾸러미 — 기와 · 초가 · 돌 · 나무 · 한지 무늬를 셰이더로 그리고, 자잘한 부품은 한 덩어리로 합쳐 그리기 호출을 줄인다.
const PI = Math.PI
export type V = [number, number, number]

/* ====================== 무늬 재질 ======================
   hkP: 모양 자체의 좌표(물건을 돌려도 무늬가 따라 돈다), hkN: 그 좌표의 법선, hkUv: uv */
const GLSL_LIB = /* glsl */ `
varying vec3 hkP;
varying vec3 hkN;
varying vec2 hkUv;
float hk_h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float hk_n(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hk_h(i), hk_h(i + vec2(1.0, 0.0)), u.x), mix(hk_h(i + vec2(0.0, 1.0)), hk_h(i + vec2(1.0, 1.0)), u.x), u.y);
}
// 정수 위치마다 선 (t: 굵기 0~1)
float hk_ln(float x, float t) {
  float f = abs(fract(x) - 0.5) * 2.0;
  float w = fwidth(x) * 1.5;
  return smoothstep(1.0 - t - w, 1.0 - t + w * 0.5, f);
}
vec2 hk_surf() {
  vec3 n = abs(hkN);
  if (n.y > 0.6) return hkP.xz;
  return vec2(n.x > n.z ? hkP.z : hkP.x, hkP.y);
}
`

export type Kind = 'tile' | 'tileX' | 'straw' | 'stone' | 'rubble' | 'pebble' | 'wood' | 'plank' | 'plaster' | 'hanji' | 'silk' | 'bark' | 'onggi'

const BODY: Record<Kind, string> = {
  // 기와 지붕: uv.x = 처마 방향 거리, uv.y = 처마에서 용마루 쪽으로 올라간 거리 (음수 = 처마 끝 막새)
  tile: `
    float tw = 0.17;
    float r = fract(hkUv.x / tw);
    float conv = 0.6 + 0.4 * sqrt(max(0.0, sin(3.14159 * r)));
    float far = smoothstep(0.35, 0.8, fwidth(hkUv.x / tw));
    conv = mix(conv, 0.86, far);
    float course = mix(0.82, 1.0, smoothstep(0.0, 0.16, fract(hkUv.y / 0.24)));
    course = mix(course, 0.95, far);
    float k = conv * course;
    if (hkUv.y < 0.0) {
      vec2 d = vec2((r - 0.5) * tw, hkUv.y + 0.048);
      k = mix(length(d) < 0.043 ? 1.12 : 0.5, 0.8, far);
    }
    k *= 0.94 + 0.12 * hk_n(hkUv * 2.5);
    diffuseColor.rgb *= k;`,
  // 담장 위 기와: 길이 방향(x)으로 골이 반복
  tileX: `
    float r = fract(hkP.x / 0.15);
    float k = 0.62 + 0.38 * sqrt(max(0.0, sin(3.14159 * r)));
    k = mix(k, 0.86, smoothstep(0.35, 0.8, fwidth(hkP.x / 0.15)));
    diffuseColor.rgb *= k;`,
  // 볏짚: 위에서 아래로 흘러내린 결 + 켜켜이 덮은 층
  straw: `
    float a = atan(hkP.z, hkP.x);
    float n = hk_n(vec2(a * 26.0, hkP.y * 2.2)) * 0.6 + hk_n(vec2(a * 80.0, hkP.y * 5.0)) * 0.4;
    float layer = fract(hkP.y * 4.0 + n * 0.25);
    diffuseColor.rgb *= (0.78 + 0.34 * n) * mix(0.8, 1.04, smoothstep(0.0, 0.3, layer));`,
  // 다듬은 돌(장대석): 엇갈려 쌓은 긴 돌 + 줄눈
  stone: `
    vec2 s = hk_surf() / vec2(0.62, 0.2);
    s.x += mod(floor(s.y), 2.0) * 0.5;
    vec2 f = fract(s); vec2 id = floor(s); vec2 fw = fwidth(s) * 1.5;
    float m = smoothstep(0.0, fw.x + 0.03, f.x) * smoothstep(0.0, fw.x + 0.03, 1.0 - f.x) * smoothstep(0.0, fw.y + 0.06, f.y) * smoothstep(0.0, fw.y + 0.06, 1.0 - f.y);
    float v = 0.9 + 0.16 * hk_h(id);
    diffuseColor.rgb *= mix(0.7, v, m) * (0.95 + 0.08 * hk_n(hk_surf() * 7.0));`,
  // 막돌 벽(화방벽·성벽): 크기가 다른 돌
  rubble: `
    vec2 q = hk_surf() / vec2(0.34, 0.2);
    float row = floor(q.y);
    q.x += hk_h(vec2(row, 3.1)) * 2.0;
    q.x *= 0.8 + 0.4 * hk_h(vec2(row, 7.7));
    vec2 f = fract(q); vec2 id = vec2(floor(q.x), row); vec2 fw = fwidth(q) * 1.5;
    float m = smoothstep(0.0, fw.x + 0.07, f.x) * smoothstep(0.0, fw.x + 0.07, 1.0 - f.x) * smoothstep(0.0, fw.y + 0.1, f.y) * smoothstep(0.0, fw.y + 0.1, 1.0 - f.y);
    float v = 0.84 + 0.26 * hk_h(id);
    diffuseColor.rgb *= mix(0.62, v, m) * (0.94 + 0.1 * hk_n(hk_surf() * 8.0));`,
  // 둥근 돌무더기(돌담): 덩어리마다 색이 조금씩 다르다
  pebble: `
    float v = 0.8 + 0.32 * hk_h(floor(hkP.xz * 3.2 + vec2(hkP.y * 2.1)));
    diffuseColor.rgb *= v * (0.92 + 0.12 * hk_n(hkP.xy * 9.0 + hkP.z * 4.0));`,
  // 나뭇결
  wood: `
    float g = hk_n(vec2((hkP.x + hkP.z) * 10.0, hkP.y * 1.3)) * 0.7 + hk_n(vec2((hkP.x - hkP.z) * 30.0, hkP.y * 3.0)) * 0.3;
    diffuseColor.rgb *= 0.86 + 0.2 * g;`,
  // 마루 널: 판자 줄 + 결
  plank: `
    vec2 s = hk_surf();
    float ln = hk_ln(s.y / 0.16, 0.12);
    float g = hk_n(vec2(s.x * 2.0, s.y * 14.0));
    diffuseColor.rgb *= mix(0.88 + 0.18 * g, 0.6, ln);`,
  // 회벽: 은은한 얼룩
  plaster: `
    diffuseColor.rgb *= 0.95 + 0.07 * hk_n(hk_surf() * 3.0);`,
  // 띠살문: 한지 + 세로 살 + 위·가운데·아래 가로 살 묶음 + 문틀
  hanji: `
    vec2 u = hkUv;
    float l = hk_ln(u.x * 7.0, 0.16);
    float band = step(0.1, u.y) * step(u.y, 0.2) + step(0.46, u.y) * step(u.y, 0.54) + step(0.8, u.y) * step(u.y, 0.9);
    l = max(l, band * hk_ln(u.y * 50.0, 0.4));
    float fr = 1.0 - step(0.05, u.x) * step(u.x, 0.95) * step(0.04, u.y) * step(u.y, 0.96);
    l = max(l, fr);
    l = mix(l, 0.35, smoothstep(0.3, 0.7, fwidth(u.x * 7.0)));
    diffuseColor.rgb *= mix(vec3(0.97, 0.94, 0.85), vec3(0.42, 0.27, 0.16), l);`,
  // 초롱 비단: 세로 갈비 줄
  silk: `
    float a = atan(hkP.z, hkP.x) / 6.2832 * 10.0;
    diffuseColor.rgb *= mix(1.0, 0.55, hk_ln(a, 0.2));`,
  // 소나무 껍질: 거북등 같은 조각
  bark: `
    vec2 q = vec2(atan(hkP.z, hkP.x) * 1.6, hkP.y * 3.2);
    q.x += mod(floor(q.y), 2.0) * 0.5;
    vec2 f = fract(q);
    float m = smoothstep(0.0, 0.18, f.x) * smoothstep(0.0, 0.18, 1.0 - f.x) * smoothstep(0.0, 0.14, f.y) * smoothstep(0.0, 0.14, 1.0 - f.y);
    diffuseColor.rgb *= mix(0.6, 0.95 + 0.15 * hk_h(floor(q)), m);`,
  // 옹기: 위쪽 어깨가 반짝이고 가로 띠
  onggi: `
    float sh = smoothstep(0.35, 0.75, hkP.y) * smoothstep(1.0, 0.7, hkP.y) * max(0.0, dot(normalize(hkN), normalize(vec3(-0.4, 0.6, 0.7))));
    float band = hk_ln(hkP.y * 3.0, 0.08);
    diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - band * 0.3), vec3(1.0), smoothstep(0.55, 0.9, sh) * 0.3);`,
}

const MATS = new Map<string, THREE.MeshToonMaterial>()
export function hk(kind: Kind, color = '#ffffff', emissive?: string, ei = 0.5): THREE.MeshToonMaterial {
  const key = `${kind}|${color}|${emissive ?? ''}|${ei}`
  let m = MATS.get(key)
  if (m) return m
  m = new THREE.MeshToonMaterial({ gradientMap: toonGradient, color })
  if (emissive) {
    m.emissive.set(emissive)
    m.emissiveIntensity = ei
  }
  m.onBeforeCompile = (sh) => {
    sh.vertexShader =
      'varying vec3 hkP;\nvarying vec3 hkN;\nvarying vec2 hkUv;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nhkP = position; hkN = normal; hkUv = uv;')
    sh.fragmentShader = GLSL_LIB + '\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + BODY[kind])
  }
  m.customProgramCacheKey = () => 'hk-' + kind
  MATS.set(key, m)
  return m
}

// 단색 툰 재질 (공유)
const FLAT = new Map<string, THREE.MeshToonMaterial>()
export function flat(color: string, emissive?: string, ei = 0.5) {
  const key = `${color}|${emissive ?? ''}|${ei}`
  let m = FLAT.get(key)
  if (!m) {
    m = new THREE.MeshToonMaterial({ gradientMap: toonGradient, color })
    if (emissive) {
      m.emissive.set(emissive)
      m.emissiveIntensity = ei
    }
    FLAT.set(key, m)
  }
  return m
}

/* ====================== 부품 합치기 ====================== */
type Xf = { p?: V; r?: V; s?: V; q?: THREE.Quaternion }
const _m4 = new THREE.Matrix4()
function put(g: THREE.BufferGeometry, x: Xf): THREE.BufferGeometry {
  _m4.compose(
    new THREE.Vector3(...(x.p ?? [0, 0, 0])),
    x.q ?? new THREE.Quaternion().setFromEuler(new THREE.Euler(...(x.r ?? [0, 0, 0]))),
    new THREE.Vector3(...(x.s ?? [1, 1, 1])),
  )
  g.applyMatrix4(_m4)
  return g
}
export const G = {
  box: (s: V, x: Xf = {}) => put(new THREE.BoxGeometry(...s), x),
  // r: 아래 반지름, r2: 위 반지름 (defModels 의 Cyl 과 같은 순서)
  cyl: (r: number, h: number, x: Xf = {}, seg = 10, r2 = r) => put(new THREE.CylinderGeometry(r2, r, h, seg), x),
  ball: (r: number, x: Xf = {}, seg = 12) => put(new THREE.SphereGeometry(r, seg, Math.max(6, Math.round(seg * 0.7))), x),
  cone: (r: number, h: number, x: Xf = {}, seg = 8) => put(new THREE.ConeGeometry(r, h, seg), x),
  ico: (r: number, x: Xf = {}, d = 1) => put(new THREE.IcosahedronGeometry(r, d), x),
  torus: (r: number, t: number, x: Xf = {}, arc = PI * 2) => put(new THREE.TorusGeometry(r, t, 5, 20, arc), x),
}
// 두 점 사이를 잇는 원기둥 놓기
export function between(a: THREE.Vector3, b: THREE.Vector3): Xf {
  const d = b.clone().sub(a)
  return { p: a.clone().add(b).multiplyScalar(0.5).toArray() as V, q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()) }
}
export function merge(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const flatList = list.map((g) => {
    const n = g.index ? g.toNonIndexed() : g
    if (n !== g) g.dispose()
    return n
  })
  const m = mergeGeometries(flatList, false) ?? new THREE.BufferGeometry()
  flatList.forEach((g) => g.dispose())
  return m
}
// 합친 모양을 만들고, 바뀌거나 사라질 때 버린다
export function useGeo(make: () => THREE.BufferGeometry, deps: unknown[]) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const g = useMemo(make, deps)
  useEffect(() => () => g.dispose(), [g])
  return g
}

/* ====================== 기와 지붕 ======================
   우진각 지붕: 처마 모서리가 들리고 지붕면이 오목하게 휜다. 처마 끝 두께(막새) · 서까래 · 겹친 용마루 · 내림마루. */
function hipRoofGeometry(L: number, W: number, H: number, o: number, lift: number, sag: number, skirt: number) {
  const ex = L / 2 + o
  const ez = W / 2 + o
  const rl = Math.max(0, (L - W) / 2)
  const pos: number[] = []
  const uvs: number[] = []
  const idx: number[] = []
  const NU = 16
  const NV = 7
  const liftAt = (s: number) => lift * Math.pow(Math.abs(s), 2.4)
  const face = (eave: (s: number) => V, ridge: (s: number) => V, along: 0 | 2) => {
    const base = pos.length / 3
    for (let j = 0; j <= NV; j++) {
      const t = j / NV
      for (let i = 0; i <= NU; i++) {
        const s = (i / NU) * 2 - 1
        const a = eave(s)
        const b = ridge(s)
        const y = a[1] + (b[1] - a[1]) * t - sag * Math.sin(PI * t) * (1 - Math.abs(s) * 0.3)
        const x = a[0] + (b[0] - a[0]) * t
        const z = a[2] + (b[2] - a[2]) * t
        pos.push(x, y, z)
        uvs.push(along === 0 ? x : z, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * t)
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
    // 처마 끝 두께 (막새 줄)
    const sb = pos.length / 3
    for (let i = 0; i <= NU; i++) {
      const s = (i / NU) * 2 - 1
      const a = eave(s)
      const u = along === 0 ? a[0] : a[2]
      pos.push(a[0], a[1], a[2], a[0], a[1] - skirt, a[2])
      uvs.push(u, 0, u, -skirt)
    }
    for (let i = 0; i < NU; i++) {
      const k = sb + i * 2
      idx.push(k + 1, k + 3, k + 2, k + 1, k + 2, k)
    }
  }
  face((s) => [s * ex, liftAt(s), ez], (s) => [s * rl, H, 0], 0)
  face((s) => [-s * ex, liftAt(s), -ez], (s) => [-s * rl, H, 0], 0)
  face((s) => [ex, liftAt(s), -s * ez], () => [rl, H, 0], 2)
  face((s) => [-ex, liftAt(s), s * ez], () => [-rl, H, 0], 2)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return { g, ex, ez, rl, liftAt }
}

const UNDER = new THREE.MeshToonMaterial({ gradientMap: toonGradient, color: '#4a3b2e', side: THREE.BackSide })

export function GiwaRoof({
  L,
  W,
  H,
  o = 0.5,
  lift = 0.35,
  sag = 0.12,
  color = '#5a616d',
  p = [0, 0, 0],
  rafter = '#8a5a34',
}: {
  L: number
  W: number
  H: number
  o?: number
  lift?: number
  sag?: number
  color?: string
  p?: V
  rafter?: string
}) {
  const skirt = 0.09
  const roof = useMemo(() => hipRoofGeometry(L, W, H, o, lift, sag, skirt), [L, W, H, o, lift, sag])
  useEffect(() => () => roof.g.dispose(), [roof])
  const { ex, ez, rl, liftAt } = roof
  // 서까래: 네 처마 밑으로 줄지어 나온 둥근 나무 끝
  const rafters = useGeo(() => {
    const list: THREE.BufferGeometry[] = []
    const sides: [(s: number) => THREE.Vector3, number][] = [
      [(s) => new THREE.Vector3(s * ex, liftAt(s), ez), ex],
      [(s) => new THREE.Vector3(-s * ex, liftAt(s), -ez), ex],
      [(s) => new THREE.Vector3(ex, liftAt(s), -s * ez), ez],
      [(s) => new THREE.Vector3(-ex, liftAt(s), s * ez), ez],
    ]
    for (const [eave, half] of sides) {
      const n = Math.max(3, Math.floor((half * 1.5) / 0.2))
      for (let i = 0; i <= n; i++) {
        const s = -0.75 + (1.5 * i) / n
        const a = eave(s)
        const inward = new THREE.Vector3(-a.x, 0, -a.z)
        if (Math.abs(a.z) >= ez - 1e-4 && Math.abs(a.x) < ex - 1e-4) inward.set(0, 0, -Math.sign(a.z))
        else inward.set(-Math.sign(a.x), 0, 0)
        const end = a.clone().add(new THREE.Vector3(0, -skirt - 0.045, 0)).addScaledVector(inward, 0.03)
        const dir = inward.clone().multiplyScalar(1).add(new THREE.Vector3(0, H / Math.max(0.6, ez), 0)).normalize()
        const far = end.clone().addScaledVector(dir, 0.38)
        list.push(G.cyl(0.036, 0.38, between(end, far), 6))
      }
    }
    return merge(list)
  }, [ex, ez, H, lift])
  // 용마루(겹친 기와) · 망와 · 내림마루
  const ridgeDark = useGeo(() => {
    const len = rl * 2 + 0.35
    const list = [G.box([len, 0.12, 0.28], { p: [0, H + 0.03, 0] }), G.box([len - 0.1, 0.1, 0.2], { p: [0, H + 0.15, 0] })]
    for (const sx of [-1, 1]) list.push(G.box([0.08, 0.2, 0.22], { p: [sx * (rl + 0.18), H + 0.2, 0], r: [0, 0, sx * -0.3] }))
    for (const [sx, sz] of [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ]) {
      const a = new THREE.Vector3(sx * (rl + 0.05), H + 0.02, 0)
      const b = new THREE.Vector3(sx * ex * 0.97, liftAt(1) + 0.02, sz * ez * 0.97)
      list.push(G.cyl(0.075, a.distanceTo(b), between(a, b), 6))
      list.push(G.box([0.09, 0.16, 0.09], { p: [b.x, b.y + 0.06, b.z] }))
    }
    return merge(list)
  }, [rl, H, ex, ez, lift])
  const ridgeWhite = useGeo(() => {
    const len = rl * 2 + 0.3
    const list = [G.box([len, 0.04, 0.3], { p: [0, H + 0.095, 0] }), G.box([len - 0.12, 0.035, 0.22], { p: [0, H + 0.215, 0] })]
    for (const [sx, sz] of [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ]) {
      const a = new THREE.Vector3(sx * (rl + 0.05), H + 0.09, 0)
      const b = new THREE.Vector3(sx * ex * 0.97, liftAt(1) + 0.08, sz * ez * 0.97)
      list.push(G.cyl(0.03, a.distanceTo(b), between(a, b), 5))
    }
    return merge(list)
  }, [rl, H, ex, ez, lift])
  return (
    <group position={p}>
      <mesh geometry={roof.g} material={hk('tile', color)} />
      <mesh geometry={roof.g} position={[0, -skirt, 0]} scale={[0.999, 1, 0.999]} material={UNDER} />
      <mesh geometry={rafters} material={hk('wood', rafter)} />
      <mesh geometry={ridgeDark} material={hk('wood', '#41464f')} />
      <mesh geometry={ridgeWhite} material={flat('#ece7dd')} />
    </group>
  )
}

// 초가 지붕: 볏짚 결이 보이는 둥근 지붕 + 새끼줄 그물 + 용마름
export function ChogaRoof({ L, W, p = [0, 0, 0] }: { L: number; W: number; p?: V }) {
  const RX = L / 2 + 0.52
  const RZ = W / 2 + 0.52
  const ropes = useGeo(() => {
    const list: THREE.BufferGeometry[] = []
    const n = Math.max(3, Math.round(L / 0.45))
    for (let i = 0; i < n; i++) {
      const x = -L / 2 + 0.15 + ((L - 0.3) * i) / (n - 1)
      const k = Math.sqrt(Math.max(0.05, 1 - Math.pow(x / RX, 2)))
      list.push(G.torus(1, 0.022, { p: [x, -0.04, 0], r: [0, PI / 2, 0], s: [RZ * k + 0.015, 1.0 * k + 0.015, 1] }, PI))
    }
    for (const t of [0.4, 0.75]) {
      const k = Math.sqrt(1 - t * t)
      list.push(G.torus(1, 0.022, { p: [0, -0.04 + t, 0], r: [PI / 2, 0, 0], s: [RX * k + 0.015, RZ * k + 0.015, 1] }))
    }
    return merge(list)
  }, [L, W, RX, RZ])
  return (
    <group position={p}>
      <mesh scale={[RX, 1.0, RZ]} position={[0, -0.04, 0]} material={hk('straw', '#c9a35e')}>
        <sphereGeometry args={[1, 24, 14, 0, PI * 2, 0, PI / 2]} />
      </mesh>
      <mesh scale={[L / 2 + 0.5, 0.1, W / 2 + 0.5]} position={[0, -0.04, 0]} material={hk('straw', '#9c7a40')}>
        <cylinderGeometry args={[1, 1, 1, 24, 1, true]} />
      </mesh>
      <mesh geometry={ropes} material={flat('#7a5a32')} />
      {/* 용마름 (꼬아 덮은 등성이) */}
      <mesh position={[0, 0.93, 0]} rotation={[0, 0, PI / 2]} scale={[1, 1, 0.7]} material={hk('straw', '#a8854a')}>
        <cylinderGeometry args={[0.085, 0.085, L * 0.55, 8]} />
      </mesh>
    </group>
  )
}

/* ====================== 몸채 ====================== */
export const WOOD = '#8a5a34'
export const WOOD_D = '#6a4226'
export const PLASTER = '#f3ede0'
export const STONE = '#b9b4aa'

// 띠살문 한 짝 (한지)
export function Lattice({ p, w, h, rot = 0 }: { p: V; w: number; h: number; rot?: number }) {
  return (
    <mesh position={p} rotation={[0, rot, 0]} material={hk('hanji')}>
      <boxGeometry args={[w, h, 0.04]} />
    </mesh>
  )
}

// 기단 · 주춧돌 · 기둥 · 회벽 · 창방 · 화방벽 · 띠살문 · 툇마루 · 댓돌
export function Body({
  L,
  W,
  h,
  col = WOOD,
  wall = PLASTER,
  porch = true,
  base = STONE,
}: {
  L: number
  W: number
  h: number
  col?: string
  wall?: string
  porch?: boolean
  base?: string
}) {
  const bays = L >= 3.6 ? 3 : 2
  const xs = Array.from({ length: bays + 1 }, (_, k) => -L / 2 + (k * L) / bays)
  const bw = L / bays
  const top = 0.27
  const stoneG = useGeo(
    () =>
      merge([
        G.box([L + 0.7, 0.24, W + 0.7], { p: [0, 0.12, 0] }),
        ...(porch ? [G.box([0.8, 0.16, 0.34], { p: [0, 0.08, W / 2 + 0.55] })] : []),
      ]),
    [L, W, porch],
  )
  const capG = useGeo(() => G.box([L + 0.52, 0.04, W + 0.52], { p: [0, 0.26, 0] }), [L, W])
  const chuG = useGeo(() => merge(xs.flatMap((x) => [-W / 2, W / 2].map((z) => G.cyl(0.13, 0.08, { p: [x, top + 0.03, z] }, 8, 0.11)))), [L, W])
  const postG = useGeo(() => merge(xs.flatMap((x) => [-W / 2, W / 2].map((z) => G.cyl(0.08, h, { p: [x, top + h / 2, z] }, 8)))), [L, W, h])
  const beamG = useGeo(
    () =>
      merge([
        G.box([L + 0.24, 0.15, 0.15], { p: [0, top + h, W / 2] }),
        G.box([L + 0.24, 0.15, 0.15], { p: [0, top + h, -W / 2] }),
        G.box([0.15, 0.15, W + 0.1], { p: [L / 2, top + h, 0] }),
        G.box([0.15, 0.15, W + 0.1], { p: [-L / 2, top + h, 0] }),
        G.box([L, 0.07, 0.1], { p: [0, top + 0.04, W / 2 - 0.08] }),
        G.box([0.07, 0.08, W - 0.1], { p: [L / 2 - 0.01, top + h * 0.5, 0] }),
        G.box([0.07, 0.08, W - 0.1], { p: [-L / 2 + 0.01, top + h * 0.5, 0] }),
        ...xs.slice(1, -1).map((x) => G.box([0.08, h, 0.08], { p: [x, top + h / 2, -W / 2 + 0.01] })),
      ]),
    [L, W, h],
  )
  const doorG = useGeo(
    () =>
      merge([
        ...xs.slice(0, -1).map((x) => G.box([bw - 0.22, h * 0.74, 0.04], { p: [x + bw / 2, top + h * 0.45, W / 2 - 0.1] })),
        G.box([0.04, h * 0.34, Math.min(0.6, W * 0.35)], { p: [L / 2 - 0.0, top + h * 0.62, 0] }),
        G.box([0.04, h * 0.34, Math.min(0.6, W * 0.35)], { p: [-L / 2 + 0.0, top + h * 0.62, 0] }),
      ]),
    [L, W, h],
  )
  return (
    <group>
      <mesh geometry={stoneG} material={hk('stone', base)} />
      <mesh geometry={capG} material={hk('plaster', '#d4cec2')} />
      <mesh geometry={chuG} material={hk('plaster', '#c9c3b6')} />
      <mesh position={[0, top + h / 2, -0.05]} material={hk('plaster', wall)}>
        <boxGeometry args={[L - 0.05, h, W - 0.15]} />
      </mesh>
      {/* 뒷벽 아래 화방벽 */}
      <mesh position={[0, top + h * 0.22, -W / 2 + 0.01]} material={hk('rubble', '#b3aa9c')}>
        <boxGeometry args={[L - 0.05, h * 0.44, 0.06]} />
      </mesh>
      <mesh geometry={postG} material={hk('wood', col)} />
      <mesh geometry={beamG} material={hk('wood', col === WOOD ? WOOD_D : col)} />
      <mesh geometry={doorG} material={hk('hanji')} />
      {porch && (
        <mesh position={[0, 0.36, W / 2 + 0.12]} material={hk('plank', '#b5834e')}>
          <boxGeometry args={[L + 0.2, 0.08, 0.5]} />
        </mesh>
      )}
    </group>
  )
}

// 굴뚝: 돌 + 기와 모자
export function Chimney({ p }: { p: V }) {
  return (
    <group position={p}>
      <mesh position={[0, 0.5, 0]} material={hk('rubble', '#a9a093')}>
        <boxGeometry args={[0.36, 1.0, 0.36]} />
      </mesh>
      <mesh position={[0, 1.06, 0]} material={hk('wood', '#41464f')}>
        <boxGeometry args={[0.46, 0.1, 0.46]} />
      </mesh>
      <mesh position={[0, 1.14, 0]} material={flat('#ece7dd')}>
        <boxGeometry args={[0.3, 0.06, 0.3]} />
      </mesh>
    </group>
  )
}

// 장독대: 돌 단 위 반들반들한 옹기 항아리
export function Jangdok({ p = [0, 0, 0] }: { p?: V }) {
  const jars: [number, number, number][] = [
    [0, -0.12, 0.3],
    [0.42, -0.05, 0.24],
    [-0.4, -0.02, 0.22],
    [0.2, 0.32, 0.18],
    [-0.18, 0.34, 0.16],
  ]
  const body = useGeo(() => merge(jars.map(([x, z, r]) => G.ball(r, { p: [x, 0.16 + r * 1.05, z], s: [1, 1.15, 1] }, 14))), [])
  const lids = useGeo(
    () => merge(jars.flatMap(([x, z, r]) => [G.cyl(r * 0.72, 0.07, { p: [x, 0.16 + r * 2.2, z] }, 12, r * 0.62), G.ball(r * 0.18, { p: [x, 0.16 + r * 2.28, z] }, 8)])),
    [],
  )
  const base = useGeo(() => merge([G.box([1.4, 0.16, 1.05], { p: [0, 0.08, 0.1] })]), [])
  return (
    <group position={p}>
      <mesh geometry={base} material={hk('stone', '#bdb6a9')} />
      <mesh geometry={body} material={hk('onggi', '#5e3424')} />
      <mesh geometry={lids} material={flat('#43241a')} />
    </group>
  )
}

/* ====================== 소품 ====================== */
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

// 돌담 (기와 얹은 담): from → to
export function Stonewall({ from, to, cap = true }: { from: [number, number]; to: [number, number]; cap?: boolean }) {
  const dx = to[0] - from[0]
  const dz = to[1] - from[1]
  const len = Math.hypot(dx, dz)
  const stones = useGeo(() => {
    const r = rng(Math.round(len * 100) + 7)
    const list: THREE.BufferGeometry[] = [G.box([len, 0.5, 0.36], { p: [0, 0.27, 0] })]
    for (const [y, sz] of [
      [0.14, 0.2],
      [0.38, 0.17],
      [0.6, 0.14],
    ] as [number, number][]) {
      const n = Math.max(2, Math.round(len / (sz * 1.7)))
      for (let i = 0; i < n; i++) {
        const x = -len / 2 + ((i + 0.5 + (r() - 0.5) * 0.3) * len) / n
        list.push(G.ico(sz * (0.85 + r() * 0.3), { p: [x, y, (r() - 0.5) * 0.05], s: [1.1, 0.75, 1.05] }, 1))
      }
    }
    return merge(list)
  }, [len])
  const capG = useGeo(() => merge([G.box([len + 0.12, 0.05, 0.3], { p: [0, 0.8, 0.12], r: [0.45, 0, 0] }), G.box([len + 0.12, 0.05, 0.3], { p: [0, 0.8, -0.12], r: [-0.45, 0, 0] })]), [len])
  return (
    <group position={[(from[0] + to[0]) / 2, 0, (from[1] + to[1]) / 2]} rotation={[0, -Math.atan2(dz, dx), 0]}>
      <mesh geometry={stones} material={hk('pebble', '#b4ad9f')} />
      {cap && (
        <>
          <mesh geometry={capG} material={hk('tileX', '#5a616d')} />
          <mesh position={[0, 0.88, 0]} material={flat('#ece7dd')}>
            <boxGeometry args={[len + 0.14, 0.05, 0.08]} />
          </mesh>
        </>
      )}
    </group>
  )
}

// 장승: 큰 눈 · 주먹코 · 이 드러낸 웃음 · 관모(남) / 족두리(여) · 몸통 글씨
const TEXT_TEX = new Map<string, THREE.CanvasTexture>()
function textTex(text: string) {
  let t = TEXT_TEX.get(text)
  if (t) return t
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 64 * text.length
  const g = c.getContext('2d')!
  g.clearRect(0, 0, c.width, c.height)
  g.fillStyle = '#1e140c'
  g.font = 'bold 52px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  ;[...text].forEach((ch, i) => g.fillText(ch, 32, 32 + i * 64))
  t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  TEXT_TEX.set(text, t)
  return t
}
export function Jangseung({ female = false }: { female?: boolean }) {
  const face = female ? '#d9a878' : '#c68e5c'
  const textMat = useMemo(() => new THREE.MeshBasicMaterial({ map: textTex(female ? '지하여장군' : '천하대장군'), transparent: true, depthWrite: false }), [female])
  const feat = useGeo(
    () =>
      merge([
        // 눈썹 · 주먹코 · 입
        G.box([0.2, 0.06, 0.06], { p: [-0.12, 2.17, 0.27], r: [0, 0, -0.35] }),
        G.box([0.2, 0.06, 0.06], { p: [0.12, 2.17, 0.27], r: [0, 0, 0.35] }),
        G.ball(0.09, { p: [0, 1.98, 0.32], s: [1, 1.25, 0.9] }, 10),
        G.ball(0.05, { p: [-0.07, 1.94, 0.3] }, 8),
        G.ball(0.05, { p: [0.07, 1.94, 0.3] }, 8),
      ]),
    [],
  )
  return (
    <group>
      <mesh position={[0, 0.06, 0]} material={hk('stone', '#a9a297')}>
        <cylinderGeometry args={[0.34, 0.38, 0.12, 10]} />
      </mesh>
      <mesh position={[0, 0.95, 0]} material={hk('wood', '#9b6e43')}>
        <cylinderGeometry args={[0.22, 0.25, 1.8, 10]} />
      </mesh>
      <mesh position={[0, 1.0, 0.232]} material={textMat}>
        <planeGeometry args={[0.2, 1.0]} />
      </mesh>
      {/* 머리 */}
      <mesh position={[0, 2.02, 0]} scale={[1, 1.15, 1]} material={hk('wood', face)}>
        <sphereGeometry args={[0.3, 16, 12]} />
      </mesh>
      <mesh geometry={feat} material={hk('wood', face)} />
      {[-1, 1].map((sx) => (
        <group key={sx}>
          <mesh position={[sx * 0.11, 2.07, 0.24]} material={flat('#fbf6ea')}>
            <sphereGeometry args={[0.075, 12, 9]} />
          </mesh>
          <mesh position={[sx * 0.11, 2.07, 0.31]} material={flat('#1a1410')}>
            <sphereGeometry args={[0.035, 8, 6]} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 1.83, 0.24]} material={flat('#6a1e16')}>
        <boxGeometry args={[0.26, 0.08, 0.06]} />
      </mesh>
      <mesh position={[0, 1.855, 0.265]} material={flat('#f7f1e2')}>
        <boxGeometry args={[0.2, 0.03, 0.03]} />
      </mesh>
      {female ? (
        <group position={[0, 2.33, 0]}>
          <mesh material={flat('#2f6f4a')}>
            <cylinderGeometry args={[0.2, 0.28, 0.16, 8]} />
          </mesh>
          <mesh position={[0, 0.12, 0]} material={flat('#d9382e')}>
            <sphereGeometry args={[0.06, 8, 6]} />
          </mesh>
        </group>
      ) : (
        <group position={[0, 2.34, 0]}>
          <mesh material={flat('#26231f')}>
            <cylinderGeometry args={[0.36, 0.36, 0.04, 14]} />
          </mesh>
          <mesh position={[0, 0.14, 0]} material={flat('#26231f')}>
            <cylinderGeometry args={[0.16, 0.2, 0.26, 12]} />
          </mesh>
        </group>
      )}
      {/* 몸통 붉은 · 푸른 띠 */}
      <mesh position={[0, 1.62, 0]} material={flat(female ? '#2f5f8a' : '#a8382e')}>
        <cylinderGeometry args={[0.235, 0.235, 0.06, 12]} />
      </mesh>
    </group>
  )
}

// 솟대: 돌 받침 위 장대 셋 + 나무 오리
export function Sotdae() {
  const poles: [number, number, number][] = [
    [0, 0, 2.9],
    [0.22, 0.12, 2.4],
    [-0.18, 0.15, 2.1],
  ]
  const woodG = useGeo(() => merge(poles.map(([x, z, h]) => G.cyl(0.04, h, { p: [x, h / 2, z], r: [0, 0, (x || 0.05) * 0.12] }, 6, 0.03))), [])
  const birdG = useGeo(
    () =>
      merge(
        poles.flatMap(([x, z, h], i) => {
          const a = i * 1.3
          const fx = Math.sin(a) * 0.12
          const fz = Math.cos(a) * 0.12
          return [
            G.ball(0.09, { p: [x, h + 0.04, z], s: [0.8, 0.75, 1.7], r: [0, a, 0] }, 10),
            G.ball(0.06, { p: [x + fx, h + 0.12, z + fz] }, 8),
            G.cone(0.025, 0.1, { p: [x + fx * 1.6, h + 0.12, z + fz * 1.6], r: [PI / 2, a, 0], q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(fx, 0, fz).normalize()) }, 5),
            G.box([0.03, 0.05, 0.16], { p: [x - fx * 0.9, h + 0.07, z - fz * 0.9], r: [0.4, a, 0] }),
          ]
        }),
      ),
    [],
  )
  return (
    <group>
      <mesh position={[0, 0.1, 0.08]} material={hk('pebble', '#aaa294')}>
        <icosahedronGeometry args={[0.36, 1]} />
      </mesh>
      <mesh geometry={woodG} material={hk('wood', '#8a6a44')} />
      <mesh geometry={birdG} material={hk('wood', '#c9a070')} />
    </group>
  )
}

// 우산 모양 소나무: 거북등 껍질 · 굽은 줄기 · 층층이 납작한 솔잎 덩어리(위는 밝고 아래는 짙게)
export function Sonamu({ s = 1 }: { s?: number }) {
  const trunk = useGeo(() => {
    const pts = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.12, 0.7, 0),
      new THREE.Vector3(0.0, 1.35, 0.05),
      new THREE.Vector3(0.35, 1.9, 0),
      new THREE.Vector3(0.65, 2.25, -0.05),
    ]
    const list: THREE.BufferGeometry[] = []
    for (let i = 0; i < pts.length - 1; i++) {
      const r0 = 0.18 - i * 0.035
      list.push(G.cyl(r0, pts[i].distanceTo(pts[i + 1]) + 0.08, between(pts[i], pts[i + 1]), 8, r0 - 0.03))
    }
    // 곁가지
    list.push(G.cyl(0.07, 0.8, between(new THREE.Vector3(0.05, 1.4, 0.05), new THREE.Vector3(-0.55, 1.75, 0.25)), 6, 0.05))
    list.push(G.cyl(0.06, 0.6, between(new THREE.Vector3(0.3, 1.85, 0), new THREE.Vector3(0.7, 2.0, 0.45)), 6, 0.04))
    return merge(list)
  }, [])
  const pads: [number, number, number, number][] = [
    [0.7, 2.45, -0.05, 0.95],
    [-0.6, 1.92, 0.28, 0.7],
    [0.78, 2.12, 0.5, 0.6],
    [0.2, 2.75, 0.1, 0.62],
    [1.25, 2.3, -0.3, 0.5],
  ]
  const top = useGeo(() => merge(pads.map(([x, y, z, r]) => G.ico(r, { p: [x, y + r * 0.08, z], s: [1.2, 0.32, 1.0] }, 1))), [])
  const under = useGeo(() => merge(pads.map(([x, y, z, r]) => G.ico(r * 0.96, { p: [x, y - r * 0.08, z], s: [1.15, 0.28, 0.95] }, 1))), [])
  return (
    <group scale={s}>
      <mesh geometry={trunk} material={hk('bark', '#9a5236')} />
      <mesh geometry={under} material={flat('#24533a')} />
      <mesh geometry={top} material={flat('#3f7f4a')} />
    </group>
  )
}

// 단청 색
export const DAN_RED = '#b8332e'
export const DAN_GREEN = '#2f8f6f'
export const DAN_BLUE = '#3b6fb6'

// 정자: 주춧돌 · 붉은 기둥 · 마루 · 계자 난간 · 단청 · 기와 지붕
export function Jeongja() {
  const P = 0.8
  const posts: [number, number][] = [
    [-P, -P],
    [P, -P],
    [-P, P],
    [P, P],
  ]
  const rail = useGeo(() => {
    const list: THREE.BufferGeometry[] = []
    const sides: [number, number, number][] = [
      [0, -P - 0.02, 0],
      [-P - 0.02, 0, PI / 2],
      [P + 0.02, 0, PI / 2],
    ]
    for (const [x, z, r] of sides) {
      list.push(G.box([1.6, 0.05, 0.06], { p: [x, 1.0, z], r: [0, r, 0] }))
      list.push(G.box([1.6, 0.04, 0.05], { p: [x, 0.76, z], r: [0, r, 0] }))
      for (let k = -3; k <= 3; k++) {
        const o = k * 0.22
        list.push(G.box([0.04, 0.26, 0.04], { p: [x + (r ? 0 : o), 0.86, z + (r ? o : 0)] }))
      }
    }
    // 앞쪽 양 끝만 난간
    for (const sx of [-1, 1]) list.push(G.box([0.45, 0.05, 0.06], { p: [sx * 0.6, 1.0, P + 0.02] }))
    return merge(list)
  }, [])
  const chu = useGeo(() => merge(posts.map(([x, z]) => G.cyl(0.14, 0.4, { p: [x, 0.2, z] }, 8, 0.11))), [])
  const pillars = useGeo(() => merge(posts.map(([x, z]) => G.cyl(0.08, 1.6, { p: [x, 1.2, z] }, 10))), [])
  const beams = useGeo(
    () =>
      merge([
        G.box([1.84, 0.16, 0.12], { p: [0, 2.0, P] }),
        G.box([1.84, 0.16, 0.12], { p: [0, 2.0, -P] }),
        G.box([0.12, 0.16, 1.84], { p: [P, 2.0, 0] }),
        G.box([0.12, 0.16, 1.84], { p: [-P, 2.0, 0] }),
      ]),
    [],
  )
  return (
    <group>
      <mesh position={[0, 0.06, 0]} material={hk('stone', STONE)}>
        <boxGeometry args={[2.3, 0.12, 2.3]} />
      </mesh>
      <mesh geometry={chu} material={hk('plaster', '#c9c3b6')} />
      <mesh position={[0, 0.48, 0]} material={hk('plank', '#b07a42')}>
        <boxGeometry args={[1.86, 0.1, 1.86]} />
      </mesh>
      <mesh geometry={pillars} material={hk('wood', DAN_RED)} />
      <mesh geometry={rail} material={hk('wood', '#9a2f2a')} />
      <mesh geometry={beams} material={hk('wood', DAN_GREEN)} />
      {[-1, 1].map((sz) => (
        <mesh key={sz} position={[0, 1.9, sz * (P + 0.065)]} material={flat(DAN_BLUE)}>
          <boxGeometry args={[1.7, 0.05, 0.01]} />
        </mesh>
      ))}
      {[0, 1].map((k) => (
        <mesh key={k} position={[0, 0.13 + k * 0.14, P + 0.35 - k * 0.18]} material={hk('stone', '#bdb7aa')}>
          <boxGeometry args={[0.6, 0.12, 0.22]} />
        </mesh>
      ))}
      <GiwaRoof L={1.84} W={1.84} H={0.9} o={0.6} lift={0.36} p={[0, 2.12, 0]} rafter={DAN_GREEN} />
    </group>
  )
}

// 청사초롱: 나무 걸이 + 붉은·푸른 비단 초롱 + 금빛 테 + 술
export function Chorong({ glow = 1, light = true }: { glow?: number; light?: boolean }) {
  const lamp = useRef<THREE.Group>(null)
  const blue = hk('silk', '#2f5fb0', '#5f8fff', 0.55 * glow)
  const red = hk('silk', '#d9382e', '#ff6a3a', 0.9 * glow)
  useFrame((s) => {
    if (lamp.current) lamp.current.rotation.z = Math.sin(s.clock.elapsedTime * 1.3) * 0.04
    // 마을에 놓은 초롱(불빛 없는 것)은 해가 지면 저절로 밝아진다
    if (!light) {
      const k = 0.35 + skyLive.night * 1.9
      blue.emissiveIntensity = 0.55 * glow * k
      red.emissiveIntensity = 0.9 * glow * k
    }
  })
  const stand = useGeo(
    () =>
      merge([
        G.cyl(0.04, 1.75, { p: [0, 0.875, 0] }, 6),
        G.box([0.5, 0.05, 0.05], { p: [0.2, 1.72, 0] }),
        G.box([0.05, 0.26, 0.05], { p: [0.05, 1.58, 0], r: [0, 0, -0.7] }),
        G.box([0.3, 0.06, 0.3], { p: [0, 0.03, 0] }),
      ]),
    [],
  )
  return (
    <group>
      <mesh geometry={stand} material={hk('wood', '#4a3424')} />
      <group ref={lamp} position={[0.4, 1.7, 0]}>
        <mesh position={[0, -0.08, 0]} material={flat('#3a2a1a')}>
          <cylinderGeometry args={[0.008, 0.008, 0.16, 4]} />
        </mesh>
        <group position={[0, -0.36, 0]}>
          <mesh position={[0, 0.09, 0]} material={blue}>
            <cylinderGeometry args={[0.14, 0.17, 0.18, 12]} />
          </mesh>
          <mesh position={[0, -0.08, 0]} material={red}>
            <cylinderGeometry args={[0.17, 0.14, 0.18, 12]} />
          </mesh>
          <mesh position={[0, 0.2, 0]} material={flat('#e7b84a')}>
            <cylinderGeometry args={[0.09, 0.12, 0.05, 10]} />
          </mesh>
          <mesh position={[0, -0.19, 0]} material={flat('#e7b84a')}>
            <cylinderGeometry args={[0.12, 0.09, 0.05, 10]} />
          </mesh>
          <mesh position={[0, -0.3, 0]} material={flat('#d9382e')}>
            <coneGeometry args={[0.04, 0.18, 6]} />
          </mesh>
          {light && glow > 0 && <pointLight intensity={3 * glow} distance={4.5} color="#ffb070" />}
        </group>
      </group>
    </group>
  )
}
