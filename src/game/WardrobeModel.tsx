import { useGeo, G, merge, hk, flat } from './hanokKit'

// 옷장 — 자개를 박은 붉은 나무 장롱(반닫이 모양). 캐릭터 꾸미기.
export function WardrobeModel() {
  const brass = useGeo(
    () =>
      merge([
        // 경첩 · 귀장식 · 앞바탕 장식
        ...[-0.32, 0.32].flatMap((x) => [0.5, 1.3].map((y) => G.box([0.16, 0.08, 0.02], { p: [x + (x < 0 ? -0.18 : 0.18), y, 0.395] }))),
        ...[-0.6, 0.6].flatMap((x) => [0.16, 1.62].map((y) => G.box([0.1, 0.1, 0.02], { p: [x, y, 0.385] }))),
        G.cyl(0.1, 0.02, { p: [0, 0.92, 0.4], r: [Math.PI / 2, 0, 0] }, 12),
        G.torus(0.06, 0.012, { p: [-0.06, 0.82, 0.41] }),
        G.torus(0.06, 0.012, { p: [0.06, 0.82, 0.41] }),
      ]),
    [],
  )
  const inlay = useGeo(
    () =>
      merge(
        [-0.32, 0.32].flatMap((x) => [
          G.ball(0.07, { p: [x, 1.12, 0.39], s: [1, 1, 0.2] }, 8),
          G.ball(0.045, { p: [x - 0.1, 1.02, 0.39], s: [1, 1, 0.2] }, 8),
          G.ball(0.045, { p: [x + 0.1, 1.22, 0.39], s: [1, 1, 0.2] }, 8),
          G.box([0.02, 0.36, 0.01], { p: [x - 0.04, 0.62, 0.392], r: [0, 0, 0.5] }),
          G.box([0.02, 0.3, 0.01], { p: [x + 0.06, 0.58, 0.392], r: [0, 0, -0.4] }),
        ]),
      ),
    [],
  )
  return (
    <group>
      <mesh position={[0, 0.09, 0]} material={hk('wood', '#4a2a1c')}>
        <boxGeometry args={[1.42, 0.18, 0.78]} />
      </mesh>
      <mesh position={[0, 0.92, 0]} material={hk('wood', '#7a2e22')}>
        <boxGeometry args={[1.34, 1.5, 0.74]} />
      </mesh>
      {[-0.32, 0.32].map((x) => (
        <mesh key={x} position={[x, 0.9, 0.375]} material={hk('wood', '#8f3a2a')}>
          <boxGeometry args={[0.58, 1.3, 0.03]} />
        </mesh>
      ))}
      <mesh position={[0, 1.72, 0]} material={hk('wood', '#4a2a1c')}>
        <boxGeometry args={[1.46, 0.1, 0.84]} />
      </mesh>
      <mesh geometry={brass} material={flat('#e0b450')} />
      <mesh geometry={inlay} material={flat('#e6f3f0', '#9fe3d6', 0.25)} />
    </group>
  )
}
