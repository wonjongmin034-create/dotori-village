import { useEffect, useMemo, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { useVillage, defOf, defReachedOf, streakOf } from './store'
import { PreviewCharacter } from './WardrobePanel'
import { sfxBig, sfxSuccess } from './sfx'
import {
  EVOLVE_COST,
  FAMILY_EMOJI,
  FAMILY_LABEL,
  MAX_TIER,
  WEAPON_FAMILIES,
  evolveCost,
  gradeOf,
  tierName,
  totalCostToMax,
  type WeaponFamily,
} from './weapons'
import { JOBS, JOBS2, JOB2_NEED, JOB_MAP, euro, jobChecks, job2Checks, jobLabel, skillName, wa } from './jobs'
import { DESCEND_TIER } from './defData'
import { JOB_COLOR } from './JobAura'

// 무기고: 가진 무기를 고르고, 엽전을 써서 한 단계씩 진화시킨다.
// 처음에는 검으로 시작하고, 조건을 채우면 1차 전직으로 직업 무기를 얻는다 (jobs.ts).

// 2차 전직 조건 (수호전 단계 · 집 단계 · 오늘의 학습 연속 만점 · 엽전)
function useJob2Checks() {
  const items = useVillage((s) => s.items)
  const extra = useVillage((s) => s.classQuestions)
  const coins = useVillage((s) => s.coins)
  return useMemo(() => {
    const houseLv = items.find((i) => i.type === 'house')?.level ?? 1
    return job2Checks(defReachedOf(defOf(items)), houseLv, streakOf(items, extra), coins)
  }, [items, extra, coins])
}

export function ArmoryButton({ className = '' }: { className?: string }) {
  const open = useVillage((s) => s.openArmory)
  const avatar = useVillage((s) => s.avatar)
  const label =
    avatar.weapon && WEAPON_FAMILIES.includes(avatar.weapon as WeaponFamily) ? tierName(avatar.weapon as WeaponFamily, avatar.wt) : '무기'
  return (
    <button type="button" className={`armory-btn ${className}`} onClick={() => open()}>
      ⚔️ {label}
    </button>
  )
}

// 전직 버튼: 전직 전에는 조건·전직 화면을 열고, 전직한 뒤에는 내 직업 버튼이 되어 직업 무기·기술을 보여 준다.
export function JobButton() {
  const open = useVillage((s) => s.openArmory)
  const job = useVillage((s) => s.job)
  const bossCleared = useVillage((s) => s.bossCleared)
  const petSt = useVillage((s) => s.pet?.st ?? 0)
  const houseLv = useVillage((s) => s.items.find((i) => i.type === 'house')?.level ?? 1)
  const checks2 = useJob2Checks()
  if (job && !job.j2) {
    const done2 = checks2.filter((c) => c.ok).length
    const ready2 = done2 === checks2.length
    return (
      <button type="button" className={`job-btn${ready2 ? ' ready j2' : ''}`} onClick={() => open(true)}>
        {ready2 ? '🌟 2차 전직할 수 있어요!' : `${JOB_MAP[job.f].emoji} ${JOB_MAP[job.f].label} · 🌟 2차 전직 ${done2}/${checks2.length}`}
      </button>
    )
  }
  if (job) {
    const j = job.j2 ? { emoji: JOBS2[job.f].emoji, label: JOBS2[job.f].label } : JOB_MAP[job.f]
    const c = JOB_COLOR[job.f]
    return (
      <button
        type="button"
        className="job-btn mine"
        style={{ borderColor: c, background: `linear-gradient(180deg, #fff, ${c}40)`, boxShadow: `0 3px 10px ${c}66` }}
        onClick={() => open(true)}
      >
        {j.emoji} {j.label} <small>· 내 직업</small>
      </button>
    )
  }
  const checks = jobChecks(bossCleared, houseLv, petSt)
  const done = checks.filter((c) => c.ok).length
  const ready = done === checks.length
  return (
    <button type="button" className={`job-btn${ready ? ' ready' : ''}`} onClick={() => open(true)}>
      {ready ? '⭐ 전직할 수 있어요!' : `⭐ 1차 전직 ${done}/${checks.length}`}
    </button>
  )
}

export function ArmoryPanel() {
  const isOpen = useVillage((s) => s.armoryOpen)
  const openJob = useVillage((s) => s.armoryJob)
  const close = useVillage((s) => s.closeArmory)
  const weapons = useVillage((s) => s.weapons)
  const avatar = useVillage((s) => s.avatar)
  const coins = useVillage((s) => s.coins)
  const fx = useVillage((s) => s.evolveFx)
  const equip = useVillage((s) => s.equipWeapon)
  const evolve = useVillage((s) => s.evolveWeapon)
  const chooseJob = useVillage((s) => s.chooseJob)
  const chooseJob2 = useVillage((s) => s.chooseJob2)
  const checks2 = useJob2Checks()
  const [job2View, setJob2View] = useState(false) // 2차 전직 화면
  const [pick2, setPick2] = useState(false) // 2차 전직 확인 단계
  const job = useVillage((s) => s.job)
  const bossCleared = useVillage((s) => s.bossCleared)
  const petSt = useVillage((s) => s.pet?.st ?? 0)
  const houseLv = useVillage((s) => s.items.find((i) => i.type === 'house')?.level ?? 1)

  const [fam, setFam] = useState<WeaponFamily>('sword')
  const [jobView, setJobView] = useState(false) // 전직 화면
  const [pickJob, setPickJob] = useState<WeaponFamily | null>(null) // 고르려는 직업 (확인 단계)
  const [peek, setPeek] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [flash, setFlash] = useState<{ name: string; tier: number; job?: boolean; j2?: boolean } | null>(null)

  // 처음 열 때는 지금 들고 있는 무기 종류를 보여 준다
  useEffect(() => {
    if (isOpen && openJob && job && weapons[job.f]) setFam(job.f)
    else if (isOpen && avatar.weapon && WEAPON_FAMILIES.includes(avatar.weapon as WeaponFamily) && weapons[avatar.weapon]) setFam(avatar.weapon as WeaponFamily)
    else if (isOpen) setFam((WEAPON_FAMILIES.find((f) => weapons[f]) ?? 'sword') as WeaponFamily)
    setPeek(false)
    setConfirm(false)
    setJobView(isOpen && openJob && !job)
    setJob2View(isOpen && openJob && !!job && !job.j2)
    setPickJob(null)
    setPick2(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen])
  useEffect(() => {
    setPeek(false)
    setConfirm(false)
  }, [fam])

  // 진화하면 화려한 장면 + 소리
  useEffect(() => {
    if (!fx) return
    setFlash({ name: fx.j2 ? JOBS2[fx.family as WeaponFamily].emoji + ' ' + JOBS2[fx.family as WeaponFamily].label : tierName(fx.family as WeaponFamily, fx.tier), tier: fx.j2 ? 6 : fx.tier, job: fx.job, j2: fx.j2 })
    if (fx.tier >= 4) sfxBig()
    else sfxSuccess()
    setPeek(false)
    setConfirm(false)
    const t = setTimeout(() => setFlash(null), 2600)
    return () => clearTimeout(t)
  }, [fx])

  if (!isOpen) return null
  const owned_ = WEAPON_FAMILIES.filter((f) => weapons[f])
  const checks = jobChecks(bossCleared, houseLv, petSt)
  const ready = checks.every((c) => c.ok)

  const tier = weapons[fam] ?? 0
  const owned = tier > 0
  const next = owned ? evolveCost(tier) : null
  const maxed = owned && tier >= MAX_TIER
  const equipped = avatar.weapon === fam
  const shownTier = !owned ? 1 : peek && next != null ? tier + 1 : tier
  const ready2 = checks2.every((c) => c.ok)
  const preview =
    jobView && pickJob
      ? { ...avatar, ride: null, weapon: pickJob, wt: 1, jb: pickJob }
      : { ...avatar, ride: null, weapon: fam, wt: shownTier, jb: job?.f ?? null, j2: job?.j2 || (job2View && pick2) ? 1 : 0 }
  const grade = gradeOf(shownTier)

  return (
    <div className="farm-overlay" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="farm-card armory-card">
        <button type="button" className="farm-x" onClick={close} aria-label="닫기">
          ✕
        </button>
        <h3>
          ⚔️ 무기고 <small className="job-tag">{jobLabel(job)}</small>
        </h3>

        <div className="armory-stage">
          <div className="armory-preview" style={{ boxShadow: `inset 0 0 40px ${grade.color}55` }}>
            <Canvas dpr={[1, 1.5]} camera={{ position: [0, 0.9, 4.3], fov: 40 }} gl={{ preserveDrawingBuffer: false }}>
              <ambientLight intensity={0.85} />
              <directionalLight position={[3, 5, 4]} intensity={1.1} color="#fff2da" />
              <directionalLight position={[-3, 2, -2]} intensity={0.3} color="#bcd9ff" />
              <PreviewCharacter avatar={preview} />
            </Canvas>
            {flash && (
              <div className="armory-flash" key={fx?.at}>
                <div className="armory-burst" />
                <b>{flash.j2 ? '🌟 2차 전직! 🌟' : flash.job ? '⭐ 전직! ⭐' : '✨ 진화! ✨'}</b>
                <span>{flash.name}</span>
                {flash.j2 ? <small style={{ color: '#ffd23c' }}>수호 신수와 계약했어요</small> : <small style={{ color: gradeOf(flash.tier).color }}>{gradeOf(flash.tier).name} 등급</small>}
              </div>
            )}
          </div>
        </div>

        {jobView && !job && (
          <div className="job-box">
            <b>⭐ 1차 전직</b>
            <p className="farm-note">
              조건을 모두 채우면 직업을 골라 그 직업의 무기를 얻어요. 전직한 뒤부터 엽전으로 무기를 강화할 수 있어요. <b>직업은 한 번 고르면 바꿀 수 없어요!</b>
            </p>
            <ul className="job-checks">
              {checks.map((c) => (
                <li key={c.label} className={c.ok ? 'ok' : ''}>
                  {c.ok ? '✅' : '⬜'} {c.label} <small>({c.now})</small>
                </li>
              ))}
            </ul>
            <div className="job-grid">
              {JOBS.map((j) => (
                <button key={j.f} type="button" className={pickJob === j.f ? 'on' : ''} disabled={!ready} onClick={() => setPickJob(j.f)}>
                  <span>{j.emoji}</span>
                  <b>{j.label}</b>
                  <small>{FAMILY_LABEL[j.f]}</small>
                </button>
              ))}
            </div>
            {pickJob && (
              <div className="armory-confirm">
                <div>
                  <small>{JOB_MAP[pickJob].desc}</small>
                  <small className="job-skill">
                    {JOB_MAP[pickJob].skill} · 보스전: {JOB_MAP[pickJob].boss} · 레이드: {JOB_MAP[pickJob].raid}
                  </small>
                  <b>
                    {JOB_MAP[pickJob].label}(으)로 전직할까요? → ‘{tierName(pickJob, 1)}’
                  </b>
                  <small>한 번 고르면 바꿀 수 없어요. 잘 생각해서 골라요!</small>
                </div>
                <div className="armory-confirm-btns">
                  <button
                    type="button"
                    className="go"
                    onClick={() => {
                      chooseJob(pickJob)
                      setFam(pickJob)
                      setPickJob(null)
                      setJobView(false)
                    }}
                  >
                    전직!
                  </button>
                  <button type="button" onClick={() => setPickJob(null)}>
                    아직이요
                  </button>
                </div>
              </div>
            )}
            <button type="button" className="job-back" onClick={() => setJobView(false)}>
              ← 무기로 돌아가기
            </button>
          </div>
        )}

        {job2View && job && !job.j2 && (
          <div className="job-box job2-box">
            <b>🌟 2차 전직 — 수호 신수와 계약</b>
            <p className="farm-note">
              조건을 모두 채우면 {JOB_MAP[job.f].label}의 수호 신수 <b>{wa(JOBS2[job.f].beast)}</b> 계약해요. 직업은 그대로, 더 강해져요!
            </p>
            <ul className="job-checks">
              {checks2.map((c) => (
                <li key={c.label} className={c.ok ? 'ok' : ''}>
                  {c.ok ? '✅' : '⬜'} {c.label} <small>({c.now})</small>
                </li>
              ))}
            </ul>
            <p className="job2-note">오늘의 학습 연속 만점: 처음 고른 답이 모두 맞아야 만점이에요. 안 푼 날은 괜찮지만, 만점이 아니면 처음부터 다시 세요.</p>
            <div className="job2-card">
              <div className="job2-head">
                <span>{JOBS2[job.f].emoji}</span>
                <div>
                  <b>{JOBS2[job.f].label}</b>
                  <small>{JOBS2[job.f].desc}</small>
                </div>
              </div>
              <ul>
                <li>
                  ⚔️ 기술 강화 <b>{skillName(job.f, true)}</b> — 보스전: {JOBS2[job.f].boss} · 레이드: {JOBS2[job.f].raid}
                </li>
                <li>🌳 수호전: 내 직업 탑을 {DESCEND_TIER}단계 <b>신수 강림</b>까지 키울 수 있어요</li>
                <li>✨ 신수 옷·금빛 빛 · 🐾 아기 {JOBS2[job.f].beast}가 따라다녀요 · 🏷️ 이름 옆 '{JOBS2[job.f].label}' 칭호</li>
              </ul>
            </div>
            {pick2 ? (
              <div className="armory-confirm">
                <div>
                  <b>
                    {euro(JOBS2[job.f].label)} 2차 전직할까요? {JOBS2[job.f].emoji}
                  </b>
                  <small>
                    위 미리보기가 2차 전직한 모습이에요. 엽전 💰 {JOB2_NEED.coins.toLocaleString()}개를 내요 (돌려받을 수 없어요).
                    {ready2 ? '' : ' 조건을 모두 채우면 전직할 수 있어요.'}
                  </small>
                </div>
                <div className="armory-confirm-btns">
                  <button
                    type="button"
                    className="go"
                    disabled={!ready2}
                    onClick={() => {
                      chooseJob2()
                      setPick2(false)
                      setJob2View(false)
                    }}
                  >
                    2차 전직!
                  </button>
                  <button type="button" onClick={() => setPick2(false)}>
                    아직이요
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" className={`job-open${ready2 ? ' ready' : ''}`} onClick={() => setPick2(true)}>
                {ready2 ? `🌟 2차 전직하기 · 💰 ${JOB2_NEED.coins.toLocaleString()}` : '👀 2차 전직한 모습 미리보기'}
              </button>
            )}
            <button type="button" className="job-back" onClick={() => setJob2View(false)}>
              ← 무기로 돌아가기
            </button>
          </div>
        )}

        {!jobView && !job2View && (
          <>
          {job && !job.j2 && (
            <button type="button" className={`job-open${ready2 ? ' ready' : ''}`} onClick={() => setJob2View(true)}>
              {ready2 ? '🌟 2차 전직할 수 있어요!' : `🌟 2차 전직 조건 보기 (${checks2.filter((c) => c.ok).length}/${checks2.length})`}
            </button>
          )}
          {!job && (
            <button type="button" className={`job-open${ready ? ' ready' : ''}`} onClick={() => setJobView(true)}>
              {ready ? '⭐ 1차 전직할 수 있어요!' : `⭐ 1차 전직 조건 보기 (${checks.filter((c) => c.ok).length}/${checks.length})`}
            </button>
          )}

        {job && (
          <p className="job-skill-now">
            {job.j2 ? JOBS2[job.f].emoji : JOB_MAP[job.f].emoji} 직업 기술 <b>{skillName(job.f, job.j2)}</b>
            <br />
            보스전: {job.j2 ? JOBS2[job.f].boss : JOB_MAP[job.f].boss}
            <br />
            레이드: {job.j2 ? JOBS2[job.f].raid : JOB_MAP[job.f].raid}
          </p>
        )}

        <div className="armory-tabs">
          {owned_.map((f) => (
            <button key={f} type="button" className={`${fam === f ? 'on' : ''}${weapons[f] ? ' has' : ''}`} onClick={() => setFam(f)}>
              <span>{FAMILY_EMOJI[f]}</span>
              <small>{FAMILY_LABEL[f]}</small>
              <i>{weapons[f]}단계</i>
            </button>
          ))}
        </div>

        <div className="armory-now">
          <span className="armory-grade" style={{ background: grade.color }}>
            {grade.name}
          </span>
          <b>{tierName(fam, shownTier)}</b>
          {peek && <em>다음 단계 미리보기 👀</em>}
        </div>

        <ol className="armory-ladder">
          {Array.from({ length: MAX_TIER }, (_, i) => {
            const t = i + 1
            const state = !owned ? (t === 1 ? 'next' : 'locked') : t < tier ? 'done' : t === tier ? 'cur' : t === tier + 1 ? 'next' : 'locked'
            const cost = t === 1 ? 0 : EVOLVE_COST[t - 2]
            return (
              <li key={t} className={state}>
                <span className="n">{state === 'done' ? '✓' : t}</span>
                <span className="nm">{tierName(fam, t)}</span>
                <span className="gd" style={{ color: gradeOf(t).color }}>
                  {gradeOf(t).name}
                </span>
                <span className="co">{state === 'done' || state === 'cur' || t === 1 ? '' : `💰 ${cost.toLocaleString()}`}</span>
              </li>
            )
          })}
        </ol>
        <p className="armory-note">한 종류를 끝까지 키우려면 엽전이 모두 {totalCostToMax().toLocaleString()}개 필요해요. 천천히 모아서 키워 봐요!</p>

        {confirm && job && owned && next != null && (
          <div className="armory-confirm">
            <div>
              <small>정말 진화시킬까요? 👀 엽전은 돌려받을 수 없어요</small>
              <b>
                ‘{tierName(fam, tier + 1)}’으로 진화 <em>💰 {next.toLocaleString()}</em>
              </b>
              {coins < next && <small className="poor">엽전이 {(next - coins).toLocaleString()}개 모자라요</small>}
            </div>
            <div className="armory-confirm-btns">
              <button
                type="button"
                className="go"
                disabled={coins < next}
                onClick={() => {
                  evolve(fam)
                }}
              >
                진화!
              </button>
              <button type="button" onClick={() => setConfirm(false)}>
                아직이요
              </button>
            </div>
          </div>
        )}

        <div className="armory-btns">
          {!owned ? (
            <span className="armory-max">⭐ 1차 전직을 하면 직업 무기를 얻어요</span>
          ) : (
            <>
              {!job && <span className="armory-max">⭐ 1차 전직을 하면 무기를 강화할 수 있어요</span>}
              {job && next != null && (
                <>
                  <button type="button" onClick={() => setPeek((p) => !p)}>
                    {peek ? '지금 모습' : '다음 단계 보기 👀'}
                  </button>
                  <button type="button" className="primary" onClick={() => setConfirm(true)}>
                    진화시키기 · 💰 {next.toLocaleString()}
                  </button>
                </>
              )}
              {maxed && <span className="armory-max">🏆 최고 단계예요!</span>}
              <button type="button" onClick={() => equip(equipped ? null : fam)}>
                {equipped ? '내려놓기' : '들기'}
              </button>
            </>
          )}
        </div>
          </>
        )}
        <p className="armory-coins">내 엽전 💰 {coins.toLocaleString()}</p>
      </div>
    </div>
  )
}
