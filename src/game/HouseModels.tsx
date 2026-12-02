import { KoreanHouse } from './koreanHouses'

// 우리 집 8단계 — 움막 → 초가집 → 기와집 → 한옥 → 솟을대문 한옥 → 누각 한옥 → 산성 → 신령 궁궐 (모양은 koreanHouses.tsx)
export function HouseView({ level }: { level: number }) {
  return <KoreanHouse level={level} />
}
