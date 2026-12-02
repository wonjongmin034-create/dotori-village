import { useMemo, useRef } from 'react'
import { toonGradient } from './toon'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useVillage } from './store'

/* ---------- 레벨별 여의주 겉모습 (낮을 땐 흰 구슬 → 푸른 → 금빛) ---------- */
function acornStyle(lv: number) {
  const t = Math.min(1, lv / 10)
  const shell =
    lv >= 8 ? '#fff1b8' : lv >= 5 ? '#f6cf5e' : lv >= 3 ? '#bfe4ff' : '#dfe7ee'
  const cap = lv >= 8 ? '#ff9a3a' : lv >= 5 ? '#ffb43a' : lv >= 3 ? '#7fc4ff' : '#b9d4ea' // 여의주를 감싼 불꽃 색
  const emissive =
    lv >= 8 ? '#ffcf6a' : lv >= 5 ? '#ffb43a' : lv >= 3 ? '#4a8fd0' : '#000000'
  const emissiveIntensity = lv >= 3 ? Math.min(1.3, (lv - 2) * 0.22) : 0
  const scale = 1 + t * 0.6
  const sparks = lv >= 4 ? Math.min(10, lv - 2) : 0
  return { shell, cap, emissive, emissiveIntensity, scale, sparks, aura: lv >= 7, crown: lv >= 9 }
}

function Acorn({
  level,
  shakeRef,
  popRef,
}: {
  level: number
  shakeRef: React.MutableRefObject<number>
  popRef: React.MutableRefObject<number>
}) {
  const g = useRef<THREE.Group>(null)
  const s = useMemo(() => acornStyle(level), [level])
  const sparkRefs = useRef<THREE.Mesh[]>([])

  useFrame((state, dt) => {
    const time = state.clock.elapsedTime
    const shake = shakeRef.current
    popRef.current = Math.max(0, popRef.current - dt * 3)
    if (g.current) {
      g.current.rotation.y = time * 0.6 + (shake > 0 ? Math.sin(time * 60) * shake * 0.5 : 0)
      g.current.position.y =
        1.85 + Math.sin(time * 1.6) * 0.06 + (shake > 0 ? Math.sin(time * 70) * shake * 0.12 : 0)
      g.current.scale.setScalar(s.scale * (1 + popRef.current * 0.45))
    }
    if (shakeRef.current > 0) shakeRef.current = Math.max(0, shakeRef.current - dt * 1.5)
    // 궤도 반짝이
    sparkRefs.current.forEach((m, i) => {
      if (!m) return
      const a = time * 2 + (i / Math.max(1, s.sparks)) * Math.PI * 2
      const r = 0.55 + Math.sin(time * 3 + i) * 0.05
      m.position.set(Math.cos(a) * r, Math.sin(time * 2.5 + i) * 0.15, Math.sin(a) * r)
    })
  })

  return (
    <group ref={g} position={[0, 1.85, 0]}>
      {/* 여의주 (구슬) */}
      <mesh>
        <sphereGeometry args={[0.34, 20, 16]} />
        <meshStandardMaterial
          color={s.shell}
          emissive={s.emissive}
          emissiveIntensity={s.emissiveIntensity}
          roughness={level >= 5 ? 0.25 : 0.7}
          metalness={level >= 5 ? 0.5 : 0}
        />
      </mesh>
      {/* 구슬을 감싸고 타오르는 불꽃 세 갈래 */}
      {[0, 1, 2].map((k) => (
        <mesh key={k} position={[Math.cos((k / 3) * Math.PI * 2) * 0.2, 0.3, Math.sin((k / 3) * Math.PI * 2) * 0.2]} rotation={[Math.sin((k / 3) * Math.PI * 2) * 0.5, 0, -Math.cos((k / 3) * Math.PI * 2) * 0.5]}>
          <coneGeometry args={[0.09, 0.32, 6]} />
          <meshToonMaterial gradientMap={toonGradient} color={s.cap} emissive={s.cap} emissiveIntensity={0.5} />
        </mesh>
      ))}
      <mesh position={[0, 0.42, 0]}>
        <coneGeometry args={[0.1, 0.38, 6]} />
        <meshToonMaterial gradientMap={toonGradient} color={s.cap} emissive={s.cap} emissiveIntensity={0.5} />
      </mesh>

      {/* 아우라 링 */}
      {s.aura && (
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.5, 0.62, 28]} />
          <meshBasicMaterial color="#ffdf7a" transparent opacity={0.5} side={THREE.DoubleSide} />
        </mesh>
      )}
      {/* 왕관 별 */}
      {s.crown && (
        <mesh position={[0, 0.62, 0]} rotation={[0, 0, Math.PI / 5]}>
          <torusGeometry args={[0.1, 0.03, 6, 5]} />
          <meshToonMaterial gradientMap={toonGradient} color="#fff0b0" emissive="#ffd24a" emissiveIntensity={1} />
        </mesh>
      )}

      {/* 반짝이 */}
      {Array.from({ length: s.sparks }).map((_, i) => (
        <mesh key={i} ref={(m) => { if (m) sparkRefs.current[i] = m }}>
          <sphereGeometry args={[0.035, 6, 6]} />
          <meshBasicMaterial color="#fff2b0" />
        </mesh>
      ))}
    </group>
  )
}

/* ---------- 성공/실패 임팩트 ---------- */
function Burst({
  shakeRef,
  popRef,
}: {
  shakeRef: React.MutableRefObject<number>
  popRef: React.MutableRefObject<number>
}) {
  const fxN = useVillage((s) => s.enhanceFx?.n ?? 0)
  const fxOk = useVillage((s) => s.enhanceFx?.ok ?? true)

  const ring = useRef<THREE.Mesh>(null)
  const particles = useRef<THREE.Group>(null)
  const anim = useRef({ t: 999, ok: true })
  const seenN = useRef(0)

  const parts = useMemo(
    () =>
      Array.from({ length: 16 }, () => ({
        dir: new THREE.Vector3(
          (Math.random() - 0.5) * 2,
          Math.random() * 1.4 + 0.4,
          (Math.random() - 0.5) * 2,
        ).normalize(),
        speed: 2 + Math.random() * 2,
      })),
    [],
  )

  useFrame((_, dt) => {
    if (fxN !== seenN.current) {
      seenN.current = fxN
      anim.current = { t: 0, ok: fxOk }
      shakeRef.current = fxOk ? 0.35 : 0.85
      if (fxOk) popRef.current = 1
    }
    const a = anim.current
    if (a.t > 1.2) {
      if (ring.current) ring.current.visible = false
      if (particles.current) particles.current.visible = false
      return
    }
    a.t += dt
    const p = a.t / 1.1 // 0..1

    if (ring.current) {
      ring.current.visible = true
      const sc = 0.3 + p * (a.ok ? 3.5 : 2)
      ring.current.scale.setScalar(sc)
      const mat = ring.current.material as THREE.MeshBasicMaterial
      mat.opacity = Math.max(0, 0.8 * (1 - p))
      mat.color.set(a.ok ? '#ffe27a' : '#9aa0a6')
    }
    if (particles.current) {
      particles.current.visible = true
      particles.current.children.forEach((c, i) => {
        const pt = parts[i]
        const d = a.ok ? 1 : -0.4
        c.position.set(
          pt.dir.x * pt.speed * p * 1.4,
          1.85 + pt.dir.y * pt.speed * p * d * 1.2 - p * p * 2,
          pt.dir.z * pt.speed * p * 1.4,
        )
        const m = (c as THREE.Mesh).material as THREE.MeshBasicMaterial
        m.opacity = Math.max(0, 1 - p)
        m.color.set(a.ok ? '#ffd85a' : '#8b8f94')
        c.scale.setScalar(Math.max(0.001, 1 - p))
      })
    }
  })

  return (
    <group>
      <mesh ref={ring} position={[0, 1.85, 0]} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.35, 0.5, 32]} />
        <meshBasicMaterial color="#ffe27a" transparent opacity={0} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <group ref={particles} visible={false}>
        {parts.map((_, i) => (
          <mesh key={i}>
            <sphereGeometry args={[0.07, 6, 6]} />
            <meshBasicMaterial color="#ffd85a" transparent opacity={0} depthWrite={false} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

export function ArcadeModel({ level }: { level: number }) {
  const shakeRef = useRef(0)
  const popRef = useRef(0)
  return (
    <group>
      {/* 그루터기 받침 */}
      <mesh position={[0, 0.35, 0]}>
        <cylinderGeometry args={[0.6, 0.7, 0.7, 12]} />
        <meshToonMaterial gradientMap={toonGradient} color="#6f4a2c" />
      </mesh>
      <mesh position={[0, 0.71, 0]}>
        <cylinderGeometry args={[0.62, 0.62, 0.06, 12]} />
        <meshToonMaterial gradientMap={toonGradient} color="#8a5f39" />
      </mesh>
      {/* 모루 */}
      <mesh position={[0, 0.92, 0]}>
        <boxGeometry args={[0.9, 0.22, 0.5]} />
        <meshToonMaterial gradientMap={toonGradient} color="#3a3d42" />
      </mesh>
      <mesh position={[0, 0.78, 0]}>
        <boxGeometry args={[0.4, 0.16, 0.34]} />
        <meshToonMaterial gradientMap={toonGradient} color="#2c2f33" />
      </mesh>
      <mesh position={[0.5, 0.95, 0]} rotation={[0, 0, 0.15]}>
        <coneGeometry args={[0.14, 0.36, 4]} />
        <meshToonMaterial gradientMap={toonGradient} color="#3a3d42" />
      </mesh>

      <Acorn level={level} shakeRef={shakeRef} popRef={popRef} />
      <Burst shakeRef={shakeRef} popRef={popRef} />
    </group>
  )
}
