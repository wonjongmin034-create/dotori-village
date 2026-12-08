import type { PetView } from './pets'

// 아바타(캐릭터 외형) 설정. 옷 갈아입히기 시스템의 기반.
export type Avatar = {
  skin: string
  hair: string // 헤어스타일 id
  hairColor: string
  top: string // 상의 모양 id
  shirt: string // 상의 색
  bottom: string // 하의 모양 id
  pants: string // 하의 색
  shoeStyle: string // 신발 모양 id
  shoes: string // 신발 색
  hat: string | null // 모자 id (null = 없음)
  acc: string | null // 액세서리 id (null = 없음)
  costume: string | null // 전신 코스튬 id (있으면 상의·하의 모양 무시)
  ride: string | null // 탈 것 id (null = 걸어 다님)
  weapon: string | null // 들고 있는 무기 종류 (null = 안 듦)
  wt: number // 들고 있는 무기의 단계 1~6
  tt?: number // 요괴 굴에서 깬 가장 높은 단계 (이름 옆 칭호) — 실시간 접속 정보로만 전해진다
  rt?: number // 학급 레이드를 쓰러뜨린 횟수 (이름 옆 칭호) — 실시간 접속 정보로만 전해진다
  dt?: number // 1 이면 신령나무 수호전 마지막 단계를 깼다 (이름 옆 '신령산 수호자' 칭호)
  rm?: number // 1 이면 최근 일주일 안의 레이드 MVP (이름 옆 왕관)
  jb?: string | null // 1차 전직한 직업 (무기 종류) — 이름 옆 아이콘·보스전 기술. 실시간 접속 정보로만 전해진다
  j2?: number // 1 이면 2차 전직 (신수 옷·빛·따라다니는 신수·칭호, 기술 강화) — 실시간 접속 정보로만 전해진다
  jobOff?: boolean // true 면 직업 옷을 벗고 학생이 고른 옷을 보여 준다 (직업 망토는 그래도 보인다)
  pet?: PetView | null // 따라다니는 펫 (실시간 접속 정보로만 전해진다 — 저장은 집의 pet 에)
}

export const DEFAULT_AVATAR: Avatar = {
  skin: '#ffdcb5',
  hair: 'short',
  hairColor: '#3f2a1c',
  top: 'tee',
  shirt: '#5cc06b',
  bottom: 'pants',
  pants: '#4a6fa5',
  shoeStyle: 'sneakers',
  shoes: '#5a4636',
  hat: null,
  acc: null,
  costume: null,
  ride: null,
  weapon: 'sword', // 처음엔 모두 나무 목검을 들고 시작
  wt: 1,
}

// 탈 것에서 내려 있으면 탈 것 없는 모습으로 (화면·실시간 공유에 쓰는 모습)
export const viewAvatar = (a: Avatar, rideOn: boolean): Avatar => (a.ride && !rideOn ? { ...a, ride: null } : a)

export function normalizeAvatar(a: Partial<Avatar> | undefined | null): Avatar {
  return { ...DEFAULT_AVATAR, ...(a && typeof a === 'object' ? a : {}) }
}
