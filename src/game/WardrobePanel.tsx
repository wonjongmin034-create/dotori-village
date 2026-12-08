import { useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useVillage } from './store'
import { Character, type CharacterRefs } from './Character'
import {
  WARDROBE,
  SLOTS,
  SLOT_LABEL,
  COLOR_SLOTS,
  itemsForSlot,
  findItem,
  houseNeeded,
  ownsItem,
  type Slot,
} from './wardrobe'
import type { Avatar } from './avatar'
import { RIDES, rideOf, applyRidePose } from './rides'

export function PreviewCharacter({ avatar }: { avatar: Avatar }) {
  const spin = useRef<THREE.Group>(null)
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
  const blink = useRef({ t: 2.5, on: 0 })

  useFrame((s, dt) => {
    const el = s.clock.elapsedTime
    if (spin.current) spin.current.rotation.y = el * 0.5
    if (refs.bob.current) refs.bob.current.position.y = Math.sin(el * 2) * 0.02
    if (refs.body.current) refs.body.current.scale.y = 1 + Math.sin(el * 2) * 0.03
    applyRidePose(refs, rideOf(avatar.ride), false, 0)
    blink.current.t -= dt
    if (blink.current.t <= 0 && blink.current.on === 0) {
      blink.current.on = 0.14
      blink.current.t = 2 + Math.random() * 3
    }
    if (blink.current.on > 0) blink.current.on = Math.max(0, blink.current.on - dt)
    const y = blink.current.on > 0 ? 0.08 : 1
    if (refs.eyeL.current) refs.eyeL.current.scale.y += (y - refs.eyeL.current.scale.y) * 0.5
    if (refs.eyeR.current) refs.eyeR.current.scale.y += (y - refs.eyeR.current.scale.y) * 0.5
  })

  return (
    <group ref={spin} position={[0, avatar.ride ? -0.85 : -0.75, 0]} scale={avatar.ride ? 0.8 : 1}>
      <Character avatar={avatar} refs={refs} />
    </group>
  )
}

export function WardrobePanel() {
  const open = useVillage((s) => s.wardrobeOpen)
  const avatar = useVillage((s) => s.avatar)
  const owned = useVillage((s) => s.wardrobe)
  const coins = useVillage((s) => s.coins)
  const close = useVillage((s) => s.closeWardrobe)
  const choose = useVillage((s) => s.chooseWardrobe)
  const houseLv = useVillage((s) => s.items.find((i) => i.type === 'house')?.level ?? 1)
  const job = useVillage((s) => s.job?.f ?? null)
  const j2 = useVillage((s) => (s.job?.j2 ? 1 : 0))
  const setAvatar = useVillage((s) => s.setAvatar)

  const [slot, setSlot] = useState<Slot>('hair')
  // 아직 안 산 옷은 먼저 입어 보고, 마음에 들면 산다
  const [trial, setTrial] = useState<{ slot: Slot; id: string } | null>(null)

  if (!open) return null

  const trialItem = trial ? findItem(trial.slot, trial.id) : undefined
  const nullable = (sl: Slot) => sl === 'hat' || sl === 'acc' || sl === 'costume' || sl === 'ride'
  const worn: Avatar =
    trial && trialItem
      ? { ...avatar, [trial.slot]: nullable(trial.slot) && trial.id === 'none' ? null : trial.id }
      : avatar
  // 직업 옷을 입고 있어도, 옷을 입어 볼 때는 그 옷이 보이게 잠깐 벗긴다 (머리는 직업 옷과 상관없다)
  const trying = !!trial && trial.slot !== 'hair' && trial.slot !== 'hairColor'
  const shown: Avatar = { ...worn, jb: job, j2, jobOff: !!avatar.jobOff || trying }
  const needLv = trialItem ? houseNeeded(trialItem) : 1
  const houseOk = houseLv >= needLv
  const canBuy = !!trialItem && coins >= trialItem.cost && houseOk

  const isColor = COLOR_SLOTS.includes(slot)
  const current = (avatar[slot] as string | null) ?? 'none'

  return (
    <div className="farm-overlay" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="farm-card wardrobe-card">
        <button type="button" className="farm-x" onClick={close} aria-label="닫기">
          ✕
        </button>
        <h3>👕 캐릭터 꾸미기</h3>

        <div className="wd-preview">
          <Canvas
            dpr={[1, 1.5]}
            camera={{ position: [0, 0.6, 4.2], fov: 40 }}
            gl={{ preserveDrawingBuffer: false }}
          >
            <ambientLight intensity={0.8} />
            <directionalLight position={[3, 5, 4]} intensity={1.1} color="#fff2da" />
            <directionalLight position={[-3, 2, -2]} intensity={0.3} color="#bcd9ff" />
            <PreviewCharacter avatar={shown} />
          </Canvas>
        </div>
        {job && (
          <div className="wd-job">
            <button type="button" className="wd-job-btn" onClick={() => setAvatar({ ...avatar, jobOff: !avatar.jobOff })}>
              {avatar.jobOff ? '🛡️ 직업 옷 입기' : '👕 직업 옷 벗기'}
            </button>
            <small>{avatar.jobOff ? '내가 고른 옷을 입고 있어요.' : '직업 옷을 입고 있어요.'} 직업 망토는 언제나 보여요</small>
          </div>
        )}

        {trial && trialItem && (
          <div className="wd-trial">
            <div className="wd-trial-msg">
              <small>지금 입어 보는 중이에요 👀</small>
              <b>
                &lsquo;{trialItem.label}&rsquo; 구매하시겠습니까? <em>💰 {trialItem.cost}</em>
              </b>
              {!houseOk ? (
                <small className="wd-trial-poor">🔒 집이 {needLv}단계가 되면 살 수 있어요 (지금 {houseLv}단계). 입어 보기만 할 수 있어요</small>
              ) : (
                !canBuy && <small className="wd-trial-poor">엽전이 {trialItem.cost - coins}개 모자라요</small>
              )}
            </div>
            <div className="wd-trial-btns">
              <button
                type="button"
                className="wd-buy"
                disabled={!canBuy}
                onClick={() => {
                  choose(trial.slot, trial.id)
                  setTrial(null)
                }}
              >
                구매
              </button>
              <button type="button" className="wd-cancel" onClick={() => setTrial(null)}>
                안 살래요
              </button>
            </div>
          </div>
        )}

        <div className="wd-tabs">
          {SLOTS.map((sl) => (
            <button
              key={sl}
              type="button"
              className={slot === sl ? 'on' : ''}
              onClick={() => setSlot(sl)}
            >
              {SLOT_LABEL[sl]}
            </button>
          ))}
        </div>

        <div className={isColor ? 'wd-swatches' : 'wd-grid'}>
          {itemsForSlot(slot)
            .filter((it) => !it.special)
            .map((it) => {
            const has = ownsItem(it, owned)
            const equipped = current === it.id
            const lockedByHouse = !has && houseNeeded(it) > houseLv
            const cannotAfford = !has && !lockedByHouse && coins < it.cost
            const trying = trial?.slot === slot && trial.id === it.id
            return (
              <button
                key={it.id}
                type="button"
                className={`wd-opt ${equipped ? 'equipped' : ''} ${cannotAfford ? 'poor' : ''} ${lockedByHouse ? 'locked' : ''} ${trying ? 'trying' : ''}`}
                onClick={() => {
                  if (has) {
                    choose(slot, it.id)
                    setTrial(null)
                  } else setTrial({ slot, id: it.id })
                }}
              >
                {isColor ? (
                  <span className="wd-color" style={{ background: it.swatch }} />
                ) : (
                  <span className="wd-name">
                    {it.label}
                    {slot === 'ride' && RIDES[it.id] && (
                      <small className="wd-sub">
                        ⚡×{RIDES[it.id].speed}
                        {RIDES[it.id].jump > 1.15 ? ' · 높이뛰기' : ''}
                      </small>
                    )}
                  </span>
                )}
                <span className="wd-tag">
                  {equipped ? '착용중' : trying ? '입어보는 중' : has ? (it.cost === 0 ? '' : '보유') : lockedByHouse ? `🔒 집${houseNeeded(it)}단계` : `💰${it.cost}`}
                </span>
              </button>
            )
          })}
        </div>

        <p className="wd-hint">
          기본 옷은 무료예요. 특별한 건 눌러서 먼저 입어 보고, 마음에 들면 엽전으로 사요. 비싼 옷일수록 높은 단계의 집이 있어야 살 수 있어요 (🔒). 한 번 사면 계속 쓸 수 있어요. (전체 {WARDROBE.length}종)
        </p>
      </div>
    </div>
  )
}
