import { useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import type { Avatar } from './avatar'
import { isFamily, type WeaponFamily } from './weapons'
import { Toon } from './wearKit'
import { toonGradient } from './toon'

// 직업 옷 — 1차 전직하면 자동으로 입는다.
//  · 망토는 어떤 옷·코스튬을 입어도 항상 보인다.
//  · 나머지(옷 색·갑옷·벨트·모자 등)는 옷장에서 '직업 옷 벗기'(avatar.jobOff)를 고르면 학생이 산 옷이 보인다.
//  · 머리 모양·머리 색·모자는 학생이 고른 그대로 (마법사만 직업 모자를 쓴다).

type JobLook = {
  cape: string // 망토 색
  mark: 'cross' | 'star' | 'none' // 망토 등 무늬
  top: string
  shirt: string
  bottom: string
  pants: string
  shoes: string
}

const GOLD = '#e0b04a'
const SILVER = '#d7dde6'
const LEATHER = '#6b4529'
const DARK_LEATHER = '#5a3a20'
const FUR = '#efe0c0'

export const JOB_LOOK: Record<WeaponFamily, JobLook> = {
  sword: { cape: '#3b63b8', mark: 'cross', top: 'longsleeve', shirt: '#3b63b8', bottom: 'pants', pants: '#3b4a6b', shoes: LEATHER },
  bow: { cape: '#5d8f3e', mark: 'none', top: 'longsleeve', shirt: '#5d8f3e', bottom: 'pants', pants: '#5a4636', shoes: LEATHER },
  spear: { cape: '#b8323a', mark: 'cross', top: 'longsleeve', shirt: '#c9d1dc', bottom: 'pants', pants: '#c9d1dc', shoes: '#8a929e' },
  staff: { cape: '#6b4aa8', mark: 'star', top: 'longsleeve', shirt: '#6b4aa8', bottom: 'longskirt', pants: '#6b4aa8', shoes: LEATHER },
  axe: { cape: '#b8323a', mark: 'none', top: 'tank', shirt: '#8a5a32', bottom: 'pants', pants: '#5a4636', shoes: LEATHER },
  hammer: { cape: '#3f8a5a', mark: 'none', top: 'longsleeve', shirt: '#c9d1dc', bottom: 'pants', pants: '#9aa3b0', shoes: '#8a929e' },
}

export const jobFam = (a: Avatar): WeaponFamily | null => (isFamily(a.jb) ? a.jb : null)
// 직업 옷을 실제로 입고 있나 (코스튬을 입으면 코스튬이 먼저 — 망토만 남는다)
export const jobDressed = (a: Avatar) => !!jobFam(a) && !a.jobOff && !a.costume

// 직업 옷을 입은 모습으로 아바타 값을 바꿔 준다 (몸 그리기는 원래 코드를 그대로 쓴다)
export function dressForJob(a: Avatar): Avatar {
  const f = jobFam(a)
  if (!f) return a
  const noCape = a.acc === 'cape' ? { acc: null } : {} // 직업 망토가 있으니 액세서리 망토는 뺀다
  if (!jobDressed(a)) return { ...a, ...noCape }
  const L = JOB_LOOK[f]
  return {
    ...a,
    ...noCape,
    acc: a.acc === 'cape' || a.acc === 'backpack' ? null : a.acc,
    top: L.top,
    shirt: L.shirt,
    bottom: L.bottom,
    pants: L.pants,
    shoeStyle: 'boots',
    shoes: L.shoes,
    hat: f === 'staff' ? 'wizard' : a.hat,
  }
}

// ─────────── 모양 (모든 캐릭터가 함께 쓴다) ───────────

// 망토: 등 뒤 반쪽 원뿔대 (어깨에서 무릎까지)
const CAPE_H = 0.64
const CAPE_TOP = 0.3
const CAPE_BOT = 0.44
export const capeGeo = new THREE.CylinderGeometry(CAPE_TOP, CAPE_BOT, CAPE_H, 20, 1, true, Math.PI * 0.6, Math.PI * 0.8)
capeGeo.translate(0, -CAPE_H / 2, 0) // 위쪽 끝(어깨)을 기준점으로

function starShape(r1: number, r2: number) {
  const s = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? r2 : r1
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2
    if (i === 0) s.moveTo(Math.cos(a) * r, -Math.sin(a) * r)
    else s.lineTo(Math.cos(a) * r, -Math.sin(a) * r)
  }
  s.closePath()
  return s
}
const starGeo = new THREE.ExtrudeGeometry(starShape(0.07, 0.03), { depth: 0.015, bevelEnabled: false })

function kiteShape(w: number, h: number) {
  const s = new THREE.Shape()
  s.moveTo(-w, h * 0.45)
  s.lineTo(w, h * 0.45)
  s.lineTo(w, -h * 0.05)
  s.quadraticCurveTo(w * 0.9, -h * 0.4, 0, -h * 0.55)
  s.quadraticCurveTo(-w * 0.9, -h * 0.4, -w, -h * 0.05)
  s.closePath()
  return s
}
const shieldGeo = new THREE.ExtrudeGeometry(kiteShape(0.2, 0.52), { depth: 0.05, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1 })
const shieldMidGeo = new THREE.ExtrudeGeometry(kiteShape(0.16, 0.42), { depth: 0.02, bevelEnabled: false })
const shieldInGeo = new THREE.ExtrudeGeometry(kiteShape(0.1, 0.28), { depth: 0.02, bevelEnabled: false })

function Cloth({ color }: { color: string }) {
  return <meshToonMaterial gradientMap={toonGradient} color={color} side={THREE.DoubleSide} />
}

// ─────────── 망토 (몸통 그룹 안에 넣는다: 몸통 가운데가 원점) ───────────
export function JobCape({ f }: { f: WeaponFamily }) {
  const L = JOB_LOOK[f]
  const sway = useRef<THREE.Group>(null)
  const off = useRef(Math.random() * 6)
  useFrame((s) => {
    if (sway.current) sway.current.rotation.x = 0.12 + Math.sin(s.clock.elapsedTime * 2.2 + off.current) * 0.03
  })
  // 등 무늬 위치: 어깨에서 0.26 아래, 망토 표면 바로 바깥
  const my = -0.26
  const mz = -(CAPE_TOP + (CAPE_BOT - CAPE_TOP) * (-my / CAPE_H)) - 0.012
  return (
    <group position={[0, 0.22, 0]}>
      {/* 목 둘레 깃 */}
      <mesh position={[0, 0.02, -0.02]} rotation={[Math.PI / 2 + 0.15, 0, 0]}>
        <torusGeometry args={[0.22, 0.05, 8, 20]} />
        <Toon color={f === 'axe' ? FUR : L.cape} />
      </mesh>
      {f === 'bow' && (
        // 궁수: 등 뒤로 넘긴 두건
        <mesh position={[0, 0.08, -0.22]} scale={[1.1, 0.75, 0.8]}>
          <sphereGeometry args={[0.2, 14, 10]} />
          <Toon color={L.cape} />
        </mesh>
      )}
      <group ref={sway}>
        <mesh geometry={capeGeo}>
          <Cloth color={L.cape} />
        </mesh>
        {L.mark !== 'none' && (
          <group position={[0, my, mz]} rotation={[Math.atan2(CAPE_BOT - CAPE_TOP, CAPE_H), Math.PI, 0]}>
            {L.mark === 'cross' ? (
              <>
                <mesh>
                  <boxGeometry args={[0.04, 0.2, 0.015]} />
                  <Toon color={GOLD} />
                </mesh>
                <mesh position={[0, 0.03, 0]}>
                  <boxGeometry args={[0.14, 0.04, 0.015]} />
                  <Toon color={GOLD} />
                </mesh>
              </>
            ) : (
              <mesh geometry={starGeo}>
                <Toon color={GOLD} />
              </mesh>
            )}
          </group>
        )}
      </group>
    </group>
  )
}

// ─────────── 몸통 장식 (직업 옷을 입었을 때만) ───────────
function Belt({ buckle = GOLD, color = LEATHER }: { buckle?: string; color?: string }) {
  return (
    <>
      <mesh position={[0, -0.17, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.285, 0.035, 8, 24]} />
        <Toon color={color} />
      </mesh>
      <mesh position={[0, -0.17, 0.31]}>
        <boxGeometry args={[0.08, 0.07, 0.03]} />
        <Toon color={buckle} />
      </mesh>
    </>
  )
}

export function JobBodyWear({ f }: { f: WeaponFamily }) {
  switch (f) {
    case 'sword':
      return (
        <>
          <mesh position={[0, 0.03, 0.27]} rotation={[-0.12, 0, 0]}>
            <boxGeometry args={[0.13, 0.3, 0.04]} />
            <Toon color="#eef0f4" />
          </mesh>
          <Belt />
        </>
      )
    case 'bow':
      return (
        <>
          <mesh position={[0, 0.03, 0.27]} rotation={[0, 0, 0.62]}>
            <boxGeometry args={[0.05, 0.62, 0.035]} />
            <Toon color={LEATHER} />
          </mesh>
          <Belt />
          {/* 화살통 (망토 바깥 등에) */}
          <group position={[0.1, 0.08, -0.4]} rotation={[0.15, 0, -0.35]}>
            <mesh>
              <cylinderGeometry args={[0.075, 0.065, 0.42, 10]} />
              <Toon color="#8a5a32" />
            </mesh>
            {[-0.03, 0.02, 0.05].map((x, i) => (
              <group key={i} position={[x, 0.26 + i * 0.02, 0]}>
                <mesh>
                  <cylinderGeometry args={[0.008, 0.008, 0.14, 4]} />
                  <Toon color="#8a5a32" />
                </mesh>
                <mesh position={[0, 0.07, 0]}>
                  <coneGeometry args={[0.03, 0.08, 4]} />
                  <Toon color="#f2efe6" />
                </mesh>
              </group>
            ))}
          </group>
        </>
      )
    case 'spear':
      return (
        <>
          <mesh position={[0, 0.0, 0.28]} rotation={[-0.08, 0, 0]}>
            <boxGeometry args={[0.2, 0.42, 0.04]} />
            <Toon color="#b8323a" />
          </mesh>
          <mesh position={[0, 0.03, 0.305]}>
            <boxGeometry args={[0.03, 0.2, 0.01]} />
            <Toon color={GOLD} />
          </mesh>
          <Belt />
        </>
      )
    case 'staff':
      return (
        <>
          <mesh position={[0, -0.04, 0.27]} rotation={[-0.15, 0, 0]}>
            <boxGeometry args={[0.07, 0.5, 0.03]} />
            <Toon color={GOLD} />
          </mesh>
          <mesh position={[0, -0.17, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.285, 0.035, 8, 24]} />
            <Toon color="#4a3278" />
          </mesh>
        </>
      )
    case 'axe':
      return (
        <>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[0, 0.02, 0.27]} rotation={[0, 0, s * 0.62]}>
              <boxGeometry args={[0.05, 0.6, 0.035]} />
              <Toon color={DARK_LEATHER} />
            </mesh>
          ))}
          {/* 털 목도리 */}
          {Array.from({ length: 11 }, (_, i) => {
            const a = (i / 11) * Math.PI * 2
            return (
              <mesh key={i} position={[Math.sin(a) * 0.3, 0.2 - Math.cos(a) * 0.02, Math.cos(a) * 0.25]}>
                <sphereGeometry args={[0.11, 10, 8]} />
                <Toon color={FUR} />
              </mesh>
            )
          })}
          <Belt buckle={SILVER} color="#3a2418" />
        </>
      )
    case 'hammer':
      return (
        <>
          <mesh position={[0, 0.06, 0.28]} rotation={[-0.12, 0, 0]}>
            <boxGeometry args={[0.17, 0.15, 0.04]} />
            <Toon color="#3f8a5a" />
          </mesh>
          <mesh position={[0, 0.06, 0.305]} rotation={[-0.12, 0, Math.PI / 4]}>
            <boxGeometry args={[0.06, 0.06, 0.01]} />
            <Toon color={GOLD} />
          </mesh>
          <Belt />
          {/* 등에 멘 방패 (망토 바깥) */}
          <group position={[0, 0.0, -0.42]} rotation={[0.12, Math.PI, 0]}>
            <mesh geometry={shieldGeo} position={[0, 0, -0.03]}>
              <Toon color={SILVER} />
            </mesh>
            <mesh geometry={shieldMidGeo} position={[0, 0.01, 0.03]}>
              <Toon color="#2f6e48" />
            </mesh>
            <mesh geometry={shieldInGeo} position={[0, 0.02, 0.05]}>
              <Toon color={GOLD} />
            </mesh>
          </group>
        </>
      )
  }
}

// ─────────── 팔 장식 (팔 그룹 안: 어깨가 원점) ───────────
export function JobArmWear({ f }: { f: WeaponFamily }) {
  if (f === 'sword' || f === 'spear' || f === 'hammer') {
    const r = f === 'sword' ? 0.12 : 0.14
    return (
      <mesh position={[0, -0.03, 0]} scale={[1.05, 0.72, 1.05]}>
        <sphereGeometry args={[r, 14, 10]} />
        <Toon color={SILVER} />
      </mesh>
    )
  }
  if (f === 'bow' || f === 'axe') {
    return (
      <mesh position={[0, f === 'axe' ? -0.22 : -0.31, 0]}>
        <cylinderGeometry args={[0.097, 0.097, 0.09, 12]} />
        <Toon color={f === 'axe' ? DARK_LEATHER : '#8a5a32'} />
      </mesh>
    )
  }
  return null
}
