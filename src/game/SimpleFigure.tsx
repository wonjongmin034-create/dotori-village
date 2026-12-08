import { COSTUME_COLORS } from './Character'
import { rideOf } from './rides'
import { CurlyHair } from './CharFace'
import { dressForJob, jobDressed, jobFam } from './JobWear'
import { K, HEAD_Y, BODY_Y, LEG_X, FOOT, HIP_DROP, RJOB, RJOB2, C, tm, SimpleCape } from './ChibiRig'
import type { Avatar } from './avatar'

// 멀리 있는 친구를 그리는 단순한 모습 — 도형 몇 개만 써서 여러 명이 있어도 가볍다.
// (꼬마 모험가 몸 비율 그대로. 몸 색·머리 색·피부색만 살려서 누구인지 대충 알아볼 수 있게)
const SIT_POSES = new Set(['bike', 'horse', 'cloud'])

export function SimpleFigure({ avatar: raw }: { avatar: Avatar }) {
  const avatar = dressForJob(raw)
  const job = jobFam(avatar)
  const dressed = jobDressed(avatar)
  const cos = avatar.costume ? COSTUME_COLORS[avatar.costume] : null
  const body = cos ? cos.body : dressed && job ? (avatar.j2 ? RJOB2[job].color : RJOB[job].color) : avatar.shirt
  const legs = cos ? (cos.limb ?? cos.body) : dressed ? C.pants : avatar.pants
  const head = cos ? cos.body : avatar.skin
  const ride = rideOf(avatar.ride)
  const lift = ride ? ride.seat - (SIT_POSES.has(ride.pose) ? HIP_DROP : 0) : 0
  return (
    <group position={[0, lift, 0]}>
      {ride && (
        <mesh position={[0, 0.1 - lift, 0]}>
          <boxGeometry args={[0.5, 0.12, 1.0]} />
          <meshToonMaterial color="#7a86a0" />
        </mesh>
      )}
      <group position={[0, FOOT * K, 0]} scale={K}>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * LEG_X, 0.36, 0]} scale={[0.13, 0.3, 0.15]} material={tm(legs)}>
            <sphereGeometry args={[1, 8, 6]} />
          </mesh>
        ))}
        <mesh position={[0, BODY_Y, 0]} scale={[0.31, 0.44, 0.24]} material={tm(body)}>
          <sphereGeometry args={[1, 10, 8]} />
        </mesh>
        {job && (
          <group position={[0, BODY_Y, 0]}>
            <SimpleCape f={job} j2={!!avatar.j2} />
          </group>
        )}
        <mesh position={[0, HEAD_Y, 0.015]} scale={[0.49, 0.49, 0.435]} material={tm(head)}>
          <sphereGeometry args={[1, 12, 10]} />
        </mesh>
        {!cos && avatar.hair !== 'none' && (
          <group position={[0, HEAD_Y, 0.015]} scale={[0.98, 1.04, 0.906]}>
            <CurlyHair color={avatar.hairColor} kind={avatar.hair === 'curly' || avatar.hair === 'afro' ? avatar.hair : 'short'} />
          </group>
        )}
        {[-1, 1].map((s) => (
          <mesh key={`e${s}`} position={[s * 0.166, HEAD_Y - 0.025, 0.41]} scale={[0.067, 0.093, 0.035]}>
            <sphereGeometry args={[1, 6, 6]} />
            <meshBasicMaterial color={C.eye} />
          </mesh>
        ))}
      </group>
    </group>
  )
}
