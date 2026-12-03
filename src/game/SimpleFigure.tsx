import { COSTUME_COLORS } from './Character'
import { Toon } from './wearKit'
import { rideOf } from './rides'
import { CurlyHair } from './CharFace'
import * as THREE from 'three'
import { capeGeo, dressForJob, jobFam, JOB_LOOK } from './JobWear'
import type { Avatar } from './avatar'

// 멀리 있는 친구를 그리는 단순한 모습 — 도형 몇 개만 써서 여러 명이 있어도 가볍다.
// (몸 색·머리 색·피부색만 살려서 누구인지 대충 알아볼 수 있게. 머리카락은 한 덩어리라 가볍다)
export function SimpleFigure({ avatar: raw }: { avatar: Avatar }) {
  const avatar = dressForJob(raw)
  const job = jobFam(avatar)
  const cos = avatar.costume ? COSTUME_COLORS[avatar.costume] : null
  const body = cos ? cos.body : avatar.shirt
  const legs = cos ? (cos.limb ?? cos.body) : avatar.pants
  const head = cos ? cos.body : avatar.skin
  const ride = rideOf(avatar.ride)
  const lift = ride ? ride.seat : 0
  return (
    <group position={[0, lift, 0]}>
      {ride && (
        <mesh position={[0, 0.1 - lift, 0]}>
          <boxGeometry args={[0.5, 0.12, 1.0]} />
          <Toon color="#7a86a0" />
        </mesh>
      )}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.14, 0.16, 0]}>
          <capsuleGeometry args={[0.09, 0.12, 2, 6]} />
          <Toon color={legs} />
        </mesh>
      ))}
      <mesh position={[0, 0.58, 0]}>
        <capsuleGeometry args={[0.29, 0.16, 3, 8]} />
        <Toon color={body} />
      </mesh>
      {job && (
        <mesh geometry={capeGeo} position={[0, 0.8, 0]} rotation={[0.12, 0, 0]}>
          <meshToonMaterial color={JOB_LOOK[job].cape} side={THREE.DoubleSide} />
        </mesh>
      )}
      <mesh position={[0, 1.12, 0]} scale={[1, 0.94, 0.96]}>
        <sphereGeometry args={[0.5, 12, 10]} />
        <Toon color={head} />
      </mesh>
      {!cos && avatar.hair !== 'none' && (
        <group position={[0, 1.12, 0]}>
          <CurlyHair color={avatar.hairColor} kind={avatar.hair === 'curly' || avatar.hair === 'afro' ? avatar.hair : 'short'} />
        </group>
      )}
      {[-1, 1].map((s) => (
        <mesh key={`e${s}`} position={[s * 0.185, 1.1, 0.45]} scale={[0.75, 1, 0.5]}>
          <sphereGeometry args={[0.055, 6, 6]} />
          <meshBasicMaterial color="#2b2b2b" />
        </mesh>
      ))}
    </group>
  )
}
