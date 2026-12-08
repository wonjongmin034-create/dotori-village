import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { getMove, jumpInput } from './input'
import { playerPos, playerMotion, towerAim } from './player-state'
import { clampArena, sim } from './towerSim'
import { RANGED_SLOW_MULT } from './towerData'
import { useVillage, landHalf, viewItems } from './store'
import { Character, type CharacterRefs } from './Character'
import { useLive } from './live'
import { constrainToPlaza } from './plaza'
import { useOmok, seatPos, seatFacing } from './omokState'
import { viewAvatar } from './avatar'
import { rideOf, applyRidePose } from './rides'
import { useBoss, isActive } from './bossState'
import { slotPos, slotFacing, constrainToArena } from './bossLayout'
import { swingPose } from './swing'
import { myRaidSlot } from './raid'
import { pushPosNow } from './live'
import { HEAD_Y, HIP_DROP } from './ChibiRig'

const SPEED = 5 // m/s
const UP = new THREE.Vector3(0, 1, 0)
const GRAVITY = 24
const JUMP_SPEED = 7.4 // 높이 약 1.1m, 공중에 약 0.6초

function dampAngle(current: number, target: number, lambda: number, dt: number) {
  let diff = target - current
  while (diff > Math.PI) diff -= Math.PI * 2
  while (diff < -Math.PI) diff += Math.PI * 2
  return current + diff * (1 - Math.exp(-lambda * dt))
}

export function Player() {
  const root = useRef<THREE.Group>(null)
  const shadow = useRef<THREE.Mesh>(null)
  const yawGroup = useRef<THREE.Group>(null)
  const refs: CharacterRefs = {
    bob: useRef<THREE.Group>(null),
    head: useRef<THREE.Group>(null),
    body: useRef<THREE.Group>(null),
    armL: useRef<THREE.Group>(null),
    armR: useRef<THREE.Group>(null),
    legL: useRef<THREE.Group>(null),
    legR: useRef<THREE.Group>(null),
    eyeL: useRef<THREE.Group>(null),
    eyeR: useRef<THREE.Group>(null),
  }

  const baseAvatar = useVillage((s) => s.avatar)
  const rideOn = useVillage((s) => s.rideOn)
  const jb = useVillage((s) => s.job?.f ?? null)
  const j2 = useVillage((s) => (s.job?.j2 ? 1 : 0))
  const avatar = useMemo(() => ({ ...viewAvatar(baseAvatar, rideOn), jb, j2 }), [baseAvatar, rideOn, jb, j2])
  const myEmote = useLive((s) => s.emotes.__me)

  const s = useRef({ facing: Math.PI, phase: 0, blink: 0, nextBlink: 2.5, vy: 0, land: 0, bossLock: false })
  const tmp = useMemo(
    () => ({ forward: new THREE.Vector3(), right: new THREE.Vector3(), dir: new THREE.Vector3() }),
    [],
  )

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const st = s.current
    const t = state.clock.elapsedTime
    const editing = useVillage.getState().mode === 'edit'
    const vs = useVillage.getState()
    const ride = rideOf(vs.rideOn ? vs.avatar.ride : null)
    // 탑에서 활·지팡이를 쏜 직후에는 느려진다
    const speed = SPEED * (ride?.speed ?? 1) * (vs.towerOn && sim.running && sim.time < sim.slowUntil ? RANGED_SLOW_MULT : 1)

    state.camera.getWorldDirection(tmp.forward)
    tmp.forward.setY(0).normalize()
    tmp.right.crossVectors(tmp.forward, UP).normalize()

    // 오목 자리에 앉아 있으면 그 자리에 고정
    const sit = useOmok.getState().me
    if (sit) {
      const [sx, sz] = seatPos(sit.tb, sit.s)
      playerPos.set(sx, 0, sz)
      st.facing = seatFacing(sit.s)
      st.vy = 0
      jumpInput.requested = false
    }
    // 보스전 중에는 내 팀 자리에 서서 보스를 바라본다
    const myName = vs.session?.name
    const bg = vs.bossRoom != null ? useBoss.getState().game : null
    const bossIdx = bg && isActive(bg) && myName ? bg.members.findIndex((mm) => mm.n === myName) : -1
    const bossLocked = bg != null && bossIdx >= 0
    if (bossLocked && bg) {
      const [bx, bz] = slotPos(bossIdx, bg.members.length)
      playerPos.set(bx, 0, bz)
      st.facing = slotFacing(bx, bz)
      st.vy = 0
      jumpInput.requested = false
      if (!st.bossLock) pushPosNow() // 자리로 옮겨졌으니 친구들 화면에도 바로 알린다
    }
    st.bossLock = bossLocked
    // 레이드 대기실에서는 내 자리에 서서 보스를 바라본다 (친구들과 위치를 주고받지 않으려고 걸어 다니지 않는다)
    const raidLocked = vs.raidRoom
    if (raidLocked) {
      const rs = myRaidSlot()
      playerPos.set(rs.x, 0, rs.z)
      st.facing = rs.f
      st.vy = 0
      jumpInput.requested = false
    }
    const m = editing || sit || bossLocked || raidLocked ? { x: 0, y: 0 } : getMove()
    let mag = Math.hypot(m.x, m.y)
    const moving = mag > 0.02

    if (moving) {
      if (mag > 1) mag = 1
      tmp.dir.set(0, 0, 0).addScaledVector(tmp.right, m.x).addScaledVector(tmp.forward, m.y)
      if (tmp.dir.lengthSq() > 1e-6) tmp.dir.normalize()

      playerPos.addScaledVector(tmp.dir, speed * mag * dt)
      playerMotion.vx = tmp.dir.x * speed * mag
      playerMotion.vz = tmp.dir.z * speed * mag
      if (vs.plaza != null) constrainToPlaza(playerPos)
      else if (vs.bossRoom != null) constrainToArena(playerPos)
      else if (vs.towerOn) clampArena(playerPos)
      else {
        const b = landHalf(viewItems(vs)) - 0.4
        playerPos.x = Math.max(-b, Math.min(b, playerPos.x))
        playerPos.z = Math.max(-b, Math.min(b, playerPos.z))
      }

      st.facing = dampAngle(st.facing, Math.atan2(tmp.dir.x, tmp.dir.z), 12, dt)
      st.phase += dt * (7 + mag * 5)
    } else {
      st.phase += dt * 2
      playerMotion.vx = 0
      playerMotion.vz = 0
    }
    // 탑에서 공격할 때는 가장 가까운 몬스터 쪽으로 몸을 돌린다
    if (vs.towerOn && towerAim.until > performance.now()) st.facing = dampAngle(st.facing, towerAim.angle, 20, dt)
    playerMotion.facing = st.facing

    // ── 점프 ──
    if (jumpInput.requested) {
      jumpInput.requested = false
      if (!editing && playerPos.y <= 0.001 && st.vy === 0) st.vy = JUMP_SPEED * (ride?.jump ?? 1)
    }
    if (playerPos.y > 0 || st.vy !== 0) {
      st.vy -= GRAVITY * dt
      playerPos.y += st.vy * dt
      if (playerPos.y <= 0) {
        if (st.vy < -3) st.land = 1 // 착지하면 살짝 찌그러짐
        playerPos.y = 0
        st.vy = 0
      }
    }
    playerMotion.vy = st.vy
    st.land = Math.max(0, st.land - dt * 6)
    const air = playerPos.y > 0.02
    if (shadow.current) {
      shadow.current.position.y = 0.02 - playerPos.y
      const k = 1 - Math.min(0.5, playerPos.y * 0.4)
      shadow.current.scale.set(k, k, k)
    }

    root.current?.position.copy(playerPos)
    // 맞은 직후 무적 시간에는 깜빡인다
    if (root.current) root.current.visible = !(vs.towerOn && sim.running && sim.time < sim.invulnUntil && Math.floor(t * 14) % 2 === 1)
    if (yawGroup.current) yawGroup.current.rotation.y = st.facing

    // ── 애니메이션 ──
    const swing = moving ? Math.sin(st.phase) * 0.85 : Math.sin(t * 1.6) * 0.06
    const bobY = moving ? Math.abs(Math.sin(st.phase)) * 0.09 : Math.sin(t * 2) * 0.012

    if (refs.bob.current) {
      refs.bob.current.position.y = bobY
      refs.bob.current.rotation.x = THREE.MathUtils.damp(
        refs.bob.current.rotation.x,
        moving ? 0.09 : 0,
        6,
        dt,
      )
      refs.bob.current.rotation.z = moving ? 0 : Math.sin(t * 1.3) * 0.02
    }
    if (refs.body.current) {
      const breathe = 1 + Math.sin(t * 2) * (moving ? 0 : 0.025)
      refs.body.current.scale.set(
        1 + st.land * 0.08,
        air ? 1.06 : breathe * (1 - st.land * 0.16),
        1 + st.land * 0.08,
      )
    }
    if (refs.head.current) {
      refs.head.current.rotation.z = moving ? Math.sin(st.phase) * 0.04 : 0
      refs.head.current.position.y = HEAD_Y + (moving ? Math.abs(Math.sin(st.phase)) * -0.02 : 0)
    }
    if (refs.armL.current) refs.armL.current.rotation.x = swing
    if (refs.armR.current) refs.armR.current.rotation.x = -swing
    if (refs.legL.current) refs.legL.current.rotation.x = moving ? -Math.sin(st.phase) * 0.7 : 0
    if (refs.legR.current) refs.legR.current.rotation.x = moving ? Math.sin(st.phase) * 0.7 : 0
    if (air) {
      // 공중: 두 팔을 번쩍, 다리는 살짝 접기
      if (refs.armL.current) refs.armL.current.rotation.x = -2.5
      if (refs.armR.current) refs.armR.current.rotation.x = -2.5
      if (refs.legL.current) refs.legL.current.rotation.x = -0.55
      if (refs.legR.current) refs.legR.current.rotation.x = 0.25
    }

    if (sit) {
      // 의자에 앉은 자세: 다리를 앞으로, 팔은 테이블 위로
      if (refs.legL.current) refs.legL.current.rotation.x = -1.25
      if (refs.legR.current) refs.legR.current.rotation.x = -1.25
      if (refs.armL.current) refs.armL.current.rotation.x = -0.8
      if (refs.armR.current) refs.armR.current.rotation.x = -0.8
      if (refs.bob.current) refs.bob.current.position.y -= HIP_DROP // 다리가 길어진 만큼 낮춰 앉는다
    }
    // 탈 것을 탔으면 자세를 바꾼다 (타고 있지 않으면 벌어진 팔다리만 원래대로)
    applyRidePose(refs, ride, moving, st.phase)

    // 문제를 맞혔을 때 무기를 크게 휘두른다
    const sp = myName ? swingPose(myName) : null
    if (sp) {
      if (refs.armR.current) refs.armR.current.rotation.x = sp.arm
      if (refs.armL.current) refs.armL.current.rotation.x = sp.armL
      if (refs.bob.current) refs.bob.current.rotation.x = sp.lean
      if (yawGroup.current) yawGroup.current.position.set(Math.sin(st.facing) * sp.lunge, 0, Math.cos(st.facing) * sp.lunge)
    } else if (yawGroup.current && (yawGroup.current.position.x !== 0 || yawGroup.current.position.z !== 0)) yawGroup.current.position.set(0, 0, 0)

    // 눈 깜빡임
    st.nextBlink -= dt
    if (st.nextBlink <= 0 && st.blink === 0) {
      st.blink = 0.14
      st.nextBlink = 2 + Math.random() * 3.5
    }
    if (st.blink > 0) st.blink = Math.max(0, st.blink - dt)
    const eyeY = st.blink > 0 ? 0.08 : 1
    if (refs.eyeL.current) refs.eyeL.current.scale.y = THREE.MathUtils.damp(refs.eyeL.current.scale.y, eyeY, 30, dt)
    if (refs.eyeR.current) refs.eyeR.current.scale.y = THREE.MathUtils.damp(refs.eyeR.current.scale.y, eyeY, 30, dt)
  })

  return (
    <group ref={root}>
      <mesh ref={shadow} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <circleGeometry args={[0.5, 20]} />
        <meshBasicMaterial color="#000000" transparent opacity={0.14} depthWrite={false} />
      </mesh>
      <group ref={yawGroup}>
        <Character avatar={avatar} refs={refs} />
      </group>
      {myEmote && (
        <Html position={[0, 2.8, 0]} center zIndexRange={[6, 0]} style={{ pointerEvents: 'none' }}>
          <div className="emote-bubble">{myEmote}</div>
        </Html>
      )}
    </group>
  )
}
