import { GiwaRoof, hk, flat } from './hanokKit'

// 마을 방(榜) — 숙제·급식을 붙여 두는 기와 지붕 게시판.
const NOTES: [number, number, string][] = [
  [-0.62, 1.72, '#fbf4df'],
  [0.45, 1.78, '#f6ecd2'],
  [-0.1, 1.18, '#fbf4df'],
  [0.68, 1.16, '#f3e6c8'],
]
export function BoardModel() {
  return (
    <group>
      {[-1.15, 1.15].map((x) => (
        <group key={x}>
          <mesh position={[x, 0.08, 0]} material={hk('plaster', '#c9c3b6')}>
            <cylinderGeometry args={[0.16, 0.2, 0.16, 8]} />
          </mesh>
          <mesh position={[x, 1.25, 0]} material={hk('wood', '#7c5230')}>
            <cylinderGeometry args={[0.09, 0.1, 2.3, 8]} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 1.45, 0]} material={hk('plank', '#6a4428')}>
        <boxGeometry args={[2.5, 1.55, 0.1]} />
      </mesh>
      <mesh position={[0, 2.28, 0]} material={hk('wood', '#2f8f6f')}>
        <boxGeometry args={[2.6, 0.14, 0.16]} />
      </mesh>
      {NOTES.map(([x, y, c], i) => (
        <group key={i} position={[x, y, 0.06]} rotation={[0, 0, (i - 1.5) * 0.05]}>
          <mesh material={flat(c)}>
            <planeGeometry args={[0.6, 0.48]} />
          </mesh>
          {[0.1, 0, -0.1].map((dy) => (
            <mesh key={dy} position={[-0.02, dy + 0.04, 0.005]} material={flat('#5a4a3a')}>
              <planeGeometry args={[0.38 - Math.abs(dy) * 1.2, 0.025]} />
            </mesh>
          ))}
          <mesh position={[0, 0.2, 0.006]} material={flat('#c23b3b')}>
            <circleGeometry args={[0.03, 8]} />
          </mesh>
        </group>
      ))}
      <GiwaRoof L={2.55} W={0.35} H={0.32} o={0.28} lift={0.16} sag={0.04} p={[0, 2.38, 0]} />
    </group>
  )
}
