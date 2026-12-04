import { ANIMAL_MAP, CROP_MAP, MAX_HOUSE_LEVEL, cropDays, farmLimit, houseLevel } from './economy'
import { useVillage, type PlacedItem } from './store'
import { useNow } from './useNow'
import { dateKey } from './lunch'
import { animalReady, cropRipe, normAnimal, normCrop, wiltPending } from './farm'
import { CareBox, Days } from './FarmPanel'

// 🌾 농장 — 밭과 우리를 마을이 아니라 이 창에 칸으로 모아 둔다.
// 칸을 누르면 그 밭·우리 창(FarmPanel)이 열리고, 닫으면 다시 이 창으로 돌아온다.
// 칸 수는 예전처럼 집 단계에 따라 늘어난다 (빈 칸을 처음 누를 때 밭·우리가 만들어진다).

type Kind = 'plot' | 'coop'

function SlotCard({ it, today }: { it: PlacedItem; today: string }) {
  const open = useVillage((s) => s.openFarm)
  const lunch = useVillage((s) => s.classLunch)

  if (it.type === 'plot' && it.crop) {
    const c = normCrop(it.crop, today)
    const def = CROP_MAP[c.seed]
    if (def) {
      const total = cropDays(def, c.fert)
      const ripe = cropRipe(c)
      return (
        <button type="button" className={`ft-slot${ripe ? ' ready' : ''}`} onClick={() => open(it.key)}>
          <span className="ft-emoji">{def.emoji}</span>
          <span className="ft-name">{def.label}</span>
          {ripe ? <span className="ft-state go">🧺 수확!</span> : <Days done={c.grow} total={total} />}
          {!ripe && wiltPending(c, today, lunch) && <span className="ft-wilt">🥀 시들었어요</span>}
        </button>
      )
    }
  }
  if (it.type === 'coop' && it.animal) {
    const a = normAnimal(it.animal, today)
    const def = ANIMAL_MAP[a.species]
    if (def) {
      const ready = animalReady(a)
      return (
        <button type="button" className={`ft-slot${ready ? ' ready' : ''}`} onClick={() => open(it.key)}>
          <span className="ft-emoji">{def.emoji}</span>
          <span className="ft-name">{def.label}</span>
          {ready ? <span className="ft-state go">{def.produceEmoji} 거두기!</span> : <Days done={a.fed} total={def.need} />}
          {!ready && wiltPending(a, today, lunch) && <span className="ft-wilt">😢 배고파요</span>}
        </button>
      )
    }
  }
  return (
    <button type="button" className="ft-slot empty" onClick={() => open(it.key)}>
      <span className="ft-emoji">{it.type === 'plot' ? '🟫' : '🛖'}</span>
      <span className="ft-name">{it.type === 'plot' ? '빈 밭' : '빈 우리'}</span>
      <span className="ft-state">{it.type === 'plot' ? '🌱 심기' : '🐣 데려오기'}</span>
    </button>
  )
}

function Section({ kind, today }: { kind: Kind; today: string }) {
  const items = useVillage((s) => s.items)
  const lv = useVillage((s) => s.items.find((i) => i.type === 'house')?.level ?? 1)
  const add = useVillage((s) => s.addFarmSlot)
  const open = useVillage((s) => s.openFarm)
  const mine = items.filter((i) => i.type === kind)
  const limit = farmLimit(kind, lv) ?? 0
  const free = Math.max(0, limit - mine.length)
  const nextLv = lv < MAX_HOUSE_LEVEL ? lv + 1 : null
  const label = kind === 'plot' ? '밭' : '우리'

  return (
    <section className="ft-sec">
      <h4>
        {kind === 'plot' ? '🌱 밭' : '🐔 우리'} <small>{mine.length}/{limit}</small>
      </h4>
      <div className="ft-grid">
        {mine.map((it) => (
          <SlotCard key={it.key} it={it} today={today} />
        ))}
        {Array.from({ length: free }, (_, i) => (
          <button
            key={`free${i}`}
            type="button"
            className="ft-slot empty"
            onClick={() => {
              const key = add(kind)
              if (key) open(key)
            }}
          >
            <span className="ft-emoji">{kind === 'plot' ? '🟫' : '🛖'}</span>
            <span className="ft-name">빈 {label}</span>
            <span className="ft-state">{kind === 'plot' ? '🌱 심기' : '🐣 데려오기'}</span>
          </button>
        ))}
        {nextLv && (
          <div className="ft-slot locked">
            <span className="ft-emoji">🔒</span>
            <span className="ft-name">{label} 한 칸 더</span>
            <span className="ft-state">집 {houseLevel(nextLv).label}</span>
          </div>
        )}
      </div>
    </section>
  )
}

export function FarmTab() {
  const open = useVillage((s) => s.farmOpen && !s.activeFarm && !s.barnOpen)
  const close = useVillage((s) => s.closeFarmTab)
  const openBarn = useVillage((s) => s.openBarn)
  useNow(5000) // 날짜가 바뀌면 다시 그린다
  if (!open) return null
  const today = dateKey()

  return (
    <div className="farm-overlay" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="farm-card farm-tab-card">
        <button type="button" className="farm-x" onClick={close} aria-label="닫기">
          ✕
        </button>
        <h3>🌾 내 농장</h3>
        <div className="farm-actions">
          <CareBox />
        </div>
        <Section kind="plot" today={today} />
        <Section kind="coop" today={today} />
        <button type="button" className="farm-barn-link" onClick={openBarn}>
          🧺 창고 · 시장 · 도감 보기
        </button>
      </div>
    </div>
  )
}

// 농장 버튼에 붙는 표시: 거둘 것이 있으면 ✨, 오늘 아직 안 돌봤으면 점
export function useFarmBadge(): '' | 'ready' | 'care' {
  const items = useVillage((s) => s.items)
  useNow(5000)
  const today = dateKey()
  let growing = false
  for (const i of items) {
    if (i.type === 'plot' && i.crop) {
      if (cropRipe(normCrop(i.crop, today))) return 'ready'
      growing = true
    }
    if (i.type === 'coop' && i.animal) {
      if (animalReady(normAnimal(i.animal, today))) return 'ready'
      growing = true
    }
  }
  const house = items.find((i) => i.type === 'house')
  return growing && house?.farmDay !== today ? 'care' : ''
}
