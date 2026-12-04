import { CROPS, ANIMALS, CROP_MAP, ANIMAL_MAP, FARM_QUIZ_N, cropDays, marketMult, sellPrice, WILT_SCHOOL_DAYS } from './economy'
import { useVillage } from './store'
import { useNow } from './useNow'
import { dateKey } from './lunch'
import { animalReady, cropRipe, normAnimal, normCrop, wiltPending } from './farm'

export const starText = (n: number) => '★'.repeat(n) + '☆'.repeat(Math.max(0, 3 - n))

export function Days({ done, total }: { done: number; total: number }) {
  return (
    <div className="farm-days" aria-label={`${done}/${total}일`}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={i < done ? 'on' : ''} />
      ))}
    </div>
  )
}

// 하루 한 번 농장 돌보기 — 밭·우리 어느 창에서나 같은 버튼 (모든 밭과 우리가 함께 자란다)
export function CareBox() {
  const careFarm = useVillage((s) => s.careFarm)
  const house = useVillage((s) => s.items.find((i) => i.type === 'house'))
  const items = useVillage((s) => s.items)
  const today = dateKey()
  let plots = 0
  let pens = 0
  for (const i of items) {
    if (i.crop && !cropRipe(normCrop(i.crop, today))) plots++
    if (i.animal && !animalReady(normAnimal(i.animal, today))) pens++
  }
  if (house?.farmDay === today) {
    return house.farmOk ? (
      <div className="farm-care done">✅ 오늘 농장 돌보기 끝! 내일 또 와요</div>
    ) : (
      <div className="farm-care fail">😢 오늘은 틀린 문제가 있어서 자라지 않았어요. 내일 다시 도전해요</div>
    )
  }
  if (!plots && !pens) return null
  const what = [plots ? `밭 ${plots}곳` : '', pens ? `우리 ${pens}곳` : ''].filter(Boolean).join(' · ')
  return (
    <button type="button" className="farm-care-btn" onClick={careFarm}>
      🌾 오늘의 농장 돌보기 <small>문제 {FARM_QUIZ_N}개 모두 맞히면 {what}이 함께 자라요</small>
    </button>
  )
}

export function FarmPanel() {
  const key = useVillage((s) => s.activeFarm)
  const item = useVillage((s) => s.items.find((i) => i.key === s.activeFarm))
  const house = useVillage((s) => s.items.find((i) => i.type === 'house'))
  const coins = useVillage((s) => s.coins)
  const lunch = useVillage((s) => s.classLunch)
  const close = useVillage((s) => s.closeFarm)
  const plantCrop = useVillage((s) => s.plantCrop)
  const harvestCrop = useVillage((s) => s.harvestCrop)
  const buyAnimal = useVillage((s) => s.buyAnimal)
  const collectProduce = useVillage((s) => s.collectProduce)
  const openBarn = useVillage((s) => s.openBarn)
  useNow(5000) // 날짜가 바뀌면 다시 그린다
  const today = dateKey()

  if (!key || !item) return null
  if (item.type !== 'plot' && item.type !== 'coop') return null

  const caredToday = house?.farmDay === today
  const failedToday = caredToday && !house?.farmOk

  const rules = (
    <p className="farm-note">
      📅 하루 한 번 <b>농장 돌보기</b> — 문제 {FARM_QUIZ_N}개를 <b>모두</b> 맞히면 모든 밭과 우리가 함께 하루 자라요.
      <br />
      ❌ 하나라도 틀리면 그날은 자라지 않아요.
      <br />
      🥀 학교 날 {WILT_SCHOOL_DAYS}일 동안 돌보지 않으면 시들어서 하루치가 줄어요.
    </p>
  )
  const barnLink = (
    <button type="button" className="farm-barn-link" onClick={openBarn}>
      🧺 창고 · 시장 · 도감 보기
    </button>
  )
  // 오늘 이 밭(우리)이 어떤지 한 줄로
  const todayLine = (grewToday: boolean, ready: boolean, readyText: string) =>
    ready
      ? readyText
      : grewToday
        ? '🌙 오늘 하루 자랐어요. 내일 또 돌봐요'
        : failedToday
          ? '😢 오늘은 문제를 틀려서 자라지 않았어요'
          : caredToday
            ? '🌱 돌보기가 끝난 뒤에 왔어요. 내일부터 함께 자라요'
            : '🌾 오늘 농장 돌보기를 하면 하루 자라요'

  return (
    <div className="farm-overlay" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="farm-card">
        <button type="button" className="farm-x" onClick={close} aria-label="닫기">
          ✕
        </button>

        {item.type === 'plot' && !item.crop && (
          <>
            <h3>🌱 무엇을 심을까요?</h3>
            <p className="farm-note">오래 걸리는 작물일수록 비싸게 팔려요. 다 거두면 밭이 비어요.</p>
            <div className="farm-grid">
              {CROPS.map((c) => (
                <button key={c.id} type="button" className="farm-opt" disabled={c.cost > coins} onClick={() => plantCrop(key, c.id)}>
                  <span className="opt-emoji">{c.emoji}</span>
                  <span className="opt-name">{c.label}</span>
                  <span className="opt-cost">{c.cost === 0 ? '무료' : `💰 ${c.cost}`}</span>
                  <span className="opt-reward">팔면 약 💰{sellPrice(c.base, 3, 1)}</span>
                  <span className="opt-time">{c.days}일 돌보기</span>
                </button>
              ))}
            </div>
            <div className="farm-actions">
              <CareBox />
            </div>
            {rules}
            {barnLink}
          </>
        )}

        {item.type === 'plot' &&
          item.crop &&
          (() => {
            const c = normCrop(item.crop, today)
            const def = CROP_MAP[c.seed]
            if (!def) return null
            const total = cropDays(def, c.fert)
            const ripe = cropRipe(c)
            const wilt = wiltPending(c, today, lunch)
            const price = sellPrice(def.base, c.stars, marketMult(today, 'c:' + def.id))
            return (
              <>
                <h3>
                  {def.emoji} {def.label}
                </h3>
                <div className="farm-status">
                  <div>
                    자란 날 <b>{c.grow}/{total}</b>
                  </div>
                  <Days done={c.grow} total={total} />
                  <div>{todayLine(c.lastDay === today, ripe, '✅ 다 자랐어요! 수확해서 창고에 넣어요')}</div>
                  {wilt && <div className="farm-wilt">🥀 며칠 동안 못 돌봐서 시들었어요 — 다음에 돌볼 때 하루치가 줄어요</div>}
                  <div className="farm-price">오늘 시장에서 약 💰 {price}</div>
                </div>
                <div className="farm-actions">
                  {ripe && (
                    <button type="button" className="primary" onClick={() => harvestCrop(key)}>
                      🧺 수확하기
                    </button>
                  )}
                  <CareBox />
                </div>
                {rules}
                {barnLink}
              </>
            )
          })()}

        {item.type === 'coop' && !item.animal && (
          <>
            <h3>🐣 어떤 동물을 키울까요?</h3>
            <p className="farm-note">한 번 데려오면 계속 키우면서 며칠마다 생산물을 거둘 수 있어요.</p>
            <div className="farm-grid">
              {ANIMALS.map((a) => (
                <button key={a.id} type="button" className="farm-opt" disabled={a.cost > coins} onClick={() => buyAnimal(key, a.id)}>
                  <span className="opt-emoji">{a.emoji}</span>
                  <span className="opt-name">{a.label}</span>
                  <span className="opt-cost">{a.cost === 0 ? '무료' : `💰 ${a.cost}`}</span>
                  <span className="opt-reward">
                    {a.produceEmoji} 팔면 약 💰{sellPrice(a.base, 3, 1)}
                  </span>
                  <span className="opt-time">{a.need}일마다</span>
                </button>
              ))}
            </div>
            <div className="farm-actions">
              <CareBox />
            </div>
            {rules}
            {barnLink}
          </>
        )}

        {item.type === 'coop' &&
          item.animal &&
          (() => {
            const a = normAnimal(item.animal, today)
            const def = ANIMAL_MAP[a.species]
            if (!def) return null
            const ready = animalReady(a)
            const wilt = wiltPending(a, today, lunch)
            const price = sellPrice(def.base, a.stars, marketMult(today, 'a:' + def.id))
            return (
              <>
                <h3>
                  {def.emoji} {def.label}
                </h3>
                <div className="farm-status">
                  <div>
                    {def.produceLabel}까지 <b>{a.fed}/{def.need}</b>일
                  </div>
                  <Days done={a.fed} total={def.need} />
                  <div>{todayLine(a.lastDay === today, ready, `✅ ${def.produceLabel}이(가) 생겼어요! 거둬서 창고에 넣어요`)}</div>
                  {wilt && <div className="farm-wilt">😢 며칠 동안 굶어서 기운이 없어요 — 다음에 돌볼 때 하루치가 줄어요</div>}
                  <div className="farm-price">
                    {def.produceEmoji} 오늘 시장에서 약 💰 {price}
                  </div>
                </div>
                <div className="farm-actions">
                  {ready && (
                    <button type="button" className="primary" onClick={() => collectProduce(key)}>
                      {def.produceEmoji} 거두기
                    </button>
                  )}
                  <CareBox />
                </div>
                {rules}
                {barnLink}
              </>
            )
          })()}
      </div>
    </div>
  )
}
