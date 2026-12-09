import { FAMILY_EMOJI, isFamily, type WeaponFamily } from './weapons'
import { STAGE_NAMES } from './pets'
import { houseLevel } from './economy'

// 1차 전직 — 처음에는 모두 검으로 시작하고, 조건을 채우면 직업을 골라 그 직업의 무기를 얻는다.
//  · 직업마다 쓸 수 있는 무기는 하나. 전직하면 직업 무기를 1단계로 얻고, 그때부터 엽전으로 강화한다 (전직 전에는 강화할 수 없다).
//  · 직업은 한 번 고르면 바꿀 수 없다.
//  · 조건 숫자는 아래 JOB_NEED 만 고치면 된다.

export type Job = { f: WeaponFamily; label: string; emoji: string; desc: string; skill: string; boss: string; raid: string }

export const JOBS: Job[] = [
  { f: 'sword', label: '검사', emoji: '🗡️', desc: '검 한 자루로 무엇이든 해내는 균형 잡힌 용사', skill: '⏳ 집중', boss: '내 차례 문제의 제한 시간 +3초 (항상)', raid: '내 문제의 제한 시간 +3초 (항상)' },
  { f: 'axe', label: '광전사', emoji: '🪓', desc: '커다란 도끼를 휘두르는 힘센 전사', skill: '💢 분노의 일격', boss: '내가 맞히면 피해 ×1.5 (항상)', raid: '내가 맞히면 피해 ×1.5 (항상)' },
  { f: 'spear', label: '창기사', emoji: '🔱', desc: '긴 창으로 멀리서 찌르는 기사', skill: '⚡ 선제 돌격', boss: '전투 시작·페이즈가 바뀔 때 보스를 먼저 찔러요 (내 공격력 ×2)', raid: '페이즈가 시작될 때마다 보스를 먼저 찔러요 (피해 8)' },
  { f: 'bow', label: '궁수', emoji: '🏹', desc: '멀리서 정확하게 화살을 쏘는 명사수', skill: '🎯 매의 눈', boss: '내 차례 보기 고르기 문제에서 오답 하나를 지워요 (한 판에 2번)', raid: '보기 고르기 문제에서 오답 하나를 지워요 (페이즈마다 2번)' },
  { f: 'staff', label: '마법사', emoji: '🪄', desc: '지팡이로 마법을 부리는 지혜로운 마법사', skill: '🍀 행운의 주문', boss: '가위바위보·홀짝에서 지거나 비기면 이긴 걸로 바꿔요 (한 판에 1번)', raid: '가위바위보·홀짝에서 지거나 비기면 이긴 걸로 바꿔요 (페이즈마다 1번)' },
  { f: 'hammer', label: '수호자', emoji: '🔨', desc: '묵직한 망치로 친구들을 지키는 수호자', skill: '🛡️ 철벽 방어', boss: '팀 생명이 깎일 때 한 번 막아요 (한 판에 1번)', raid: '내 목숨이 깎일 때 한 번 막아요 (페이즈마다 1번)' },
]
export const JOB_MAP = Object.fromEntries(JOBS.map((j) => [j.f, j])) as Record<WeaponFamily, Job>

// 전직 조건: 보스 단계 클리어 · 집 단계 · 펫 단계 (2 = 아동)
export const JOB_NEED = { boss: 3, house: 3, pet: 2 }

export type JobState = { f: WeaponFamily; at: number; j2?: number } // at = 전직한 시각, j2 = 2차 전직한 시각 (없으면 아직)
export function normalizeJob(raw: unknown): JobState | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  if (!isFamily(o.f)) return null
  const j: JobState = { f: o.f, at: typeof o.at === 'number' && Number.isFinite(o.at) ? o.at : 0 }
  if (typeof o.j2 === 'number' && Number.isFinite(o.j2) && o.j2 > 0) j.j2 = o.j2
  return j
}

// ── 2차 전직 — 직업마다 수호 신수 하나와 계약한다 (수호전 직업 탑의 신수와 같다) ──
//  · 기술이 세지고(SKILL2), 수호전에서 직업 탑을 7단계 '신수 강림'까지 키울 수 있고,
//    신수 옷·빛, 따라다니는 아기 신수, 이름 옆 칭호가 생긴다.
//  · 조건 숫자는 아래 JOB2_NEED 만 고치면 된다.
export type Job2 = { label: string; emoji: string; beast: string; desc: string; boss: string; raid: string }
export const JOBS2: Record<WeaponFamily, Job2> = {
  sword: { label: '백호 검객', emoji: '🐯', beast: '백호', desc: '서쪽을 지키는 흰 호랑이의 날랜 기운을 받은 검객', boss: '내 차례 문제의 제한 시간 +5초 (항상)', raid: '내 문제의 제한 시간 +5초 (항상)' },
  axe: { label: '현무 대장군', emoji: '🐢', beast: '현무', desc: '북쪽을 지키는 거북과 뱀의 단단한 힘을 받은 대장군', boss: '내가 맞히면 피해 ×1.8 (항상)', raid: '내가 맞히면 피해 ×1.8 (항상)' },
  spear: { label: '해치 기사', emoji: '🦁', beast: '해치', desc: '옳고 그름을 가리는 해치와 함께 달리는 기사', boss: '전투 시작·페이즈가 바뀔 때 보스를 먼저 찔러요 (내 공격력 ×3)', raid: '페이즈가 시작될 때마다 보스를 먼저 찔러요 (피해 14)' },
  bow: { label: '주작 신궁', emoji: '🐦‍🔥', beast: '주작', desc: '남쪽을 지키는 불새의 눈을 가진 신궁', boss: '내 차례 보기 고르기 문제에서 오답 하나를 지워요 (한 판에 3번)', raid: '보기 고르기 문제에서 오답 하나를 지워요 (페이즈마다 3번)' },
  staff: { label: '청룡 도사', emoji: '🐉', beast: '청룡', desc: '동쪽을 지키는 푸른 용의 조화를 부리는 도사', boss: '가위바위보·홀짝에서 지거나 비기면 이긴 걸로 바꿔요 (한 판에 2번)', raid: '가위바위보·홀짝에서 지거나 비기면 이긴 걸로 바꿔요 (페이즈마다 2번)' },
  hammer: { label: '불가사리 장군', emoji: '🔥', beast: '불가사리', desc: '쇠를 먹고 자라는 불가사리처럼 꺾이지 않는 장군', boss: '팀 생명이 깎일 때 막아요 (한 판에 2번)', raid: '내 목숨이 깎일 때 막아요 (페이즈마다 2번)' },
}

// 2차 전직 조건: 수호전 단계 클리어 · 집 단계 · 오늘의 학습 연속 만점 횟수
// 받침에 따라 조사 고르기 (청룡과 / 주작과 / 해치와, 도사로 / 장군으로)
const batchim = (w: string) => {
  const c = w.charCodeAt(w.length - 1) - 0xac00
  return c >= 0 && c <= 11171 ? c % 28 : 0
}
export const wa = (w: string) => w + (batchim(w) ? '과' : '와')
export const euro = (w: string) => w + (batchim(w) && batchim(w) !== 8 ? '으로' : '로')

export const JOB2_NEED = { def: 7, house: 6, streak: 3, coins: 2000 } // coins = 전직할 때 내는 엽전

// 오늘의 학습 연속 만점 — 가장 최근 것부터 만점이 몇 번 이어지는지 센다.
// 안 푼 날은 기록이 없어서 건너뛴다 (주말·결석 괜찮음). 풀었는데 만점이 아니면 거기서 끊긴다.
// 오늘 것은 다 풀었을 때만 센다 (풀고 있는 중이면 끊지 않는다).
// 만점 = 모든 문제를 처음에 맞힘 (힌트 보고 다시 맞힌 건 ½점이라 만점이 아니다).
export function perfectStreak(log: { score: number; total: number; wrong?: unknown[] }[], today?: { perfect: boolean } | null): number {
  const list = [...(today ? [today.perfect] : []), ...log.map((r) => r.total > 0 && r.score >= r.total && !(Array.isArray(r.wrong) && r.wrong.length))]
  let n = 0
  for (const ok of list) {
    if (ok) n++
    else break
  }
  return n
}

export function job2Checks(defCleared: number, houseLv: number, streak: number, coins: number): JobCheck[] {
  return [
    { label: `신령나무 수호전 ${JOB2_NEED.def}단계 클리어`, ok: defCleared >= JOB2_NEED.def, now: defCleared ? `지금 ${defCleared}단계까지 깸` : '아직 못 깸' },
    { label: `집 ${JOB2_NEED.house}단계 (${houseLevel(JOB2_NEED.house).label})`, ok: houseLv >= JOB2_NEED.house, now: `지금 ${houseLv}단계` },
    { label: `오늘의 학습 ${JOB2_NEED.streak}번 연속 만점`, ok: streak >= JOB2_NEED.streak, now: `지금 ${streak}번 연속` },
    { label: `엽전 ${JOB2_NEED.coins.toLocaleString()}개 (전직할 때 내요)`, ok: coins >= JOB2_NEED.coins, now: `지금 ${coins.toLocaleString()}개` },
  ]
}

export type JobCheck = { label: string; ok: boolean; now: string }
export function jobChecks(bossCleared: number, houseLv: number, petSt: number): JobCheck[] {
  return [
    { label: `보스 ${JOB_NEED.boss}단계 클리어`, ok: bossCleared >= JOB_NEED.boss, now: bossCleared ? `지금 ${bossCleared}단계까지 깸` : '아직 못 깸' },
    { label: `집 ${JOB_NEED.house}단계 (${houseLevel(JOB_NEED.house).label})`, ok: houseLv >= JOB_NEED.house, now: `지금 ${houseLv}단계` },
    { label: `펫 ${STAGE_NAMES[JOB_NEED.pet]}까지 키우기`, ok: petSt >= JOB_NEED.pet, now: petSt > 0 ? `지금 ${STAGE_NAMES[Math.min(4, petSt)]}` : '아직 알이거나 없음' },
  ]
}

// ── 직업 기술 숫자 (보스전·레이드) ──
export const SKILL = {
  swordMs: 3000, // 검사: 제한 시간 +
  axeMult: 1.5, // 광전사: 정답 피해 ×
  spearMult: 2, // 창기사: (보스) 내 공격력 × 이만큼 먼저 찌른다
  spearRaid: 8, // 창기사: (레이드) 페이즈 시작 피해
  bowUses: 2, // 궁수: 오답 지우기 횟수
  staffUses: 1, // 마법사: 운 바꾸기 횟수
  hammerUses: 1, // 수호자: 막기 횟수
}
// 2차 전직하면 기술 숫자가 이렇게 바뀐다
export const SKILL2: typeof SKILL = {
  swordMs: 5000,
  axeMult: 1.8,
  spearMult: 3,
  spearRaid: 14,
  bowUses: 3,
  staffUses: 2,
  hammerUses: 2,
}
export const skillOf = (j2: unknown) => (j2 ? SKILL2 : SKILL)
// 기술 이름: 2차 전직하면 신수 이름이 붙는다 (예: '⏳ 집중' → '⏳ 백호의 집중')
export const skillName = (f: WeaponFamily, j2: unknown) => {
  const s = JOB_MAP[f].skill
  if (!j2) return s
  const i = s.indexOf(' ')
  return s.slice(0, i + 1) + JOBS2[f].beast + '의 ' + s.slice(i + 1)
}
export const jobOf = (jb: unknown): WeaponFamily | null => (isFamily(jb) ? jb : null)
export const jobIcon = (jb: unknown, j2?: unknown): string => (isFamily(jb) ? (j2 ? JOBS2[jb].emoji : JOB_MAP[jb].emoji) + ' ' : '')
export const job2Label = (jb: unknown): string | null => (isFamily(jb) ? JOBS2[jb].label : null)

// 기술 알림 글에서 어느 직업의 기술인지 찾는다 (글자색·효과용)
export const skillJob = (text: string): WeaponFamily | null =>
  JOBS.find((j) => text.startsWith(j.skill) || text.startsWith(skillName(j.f, true)))?.f ?? null

export const jobLabel = (j: JobState | null) => (j ? (j.j2 ? `${JOBS2[j.f].emoji} ${JOBS2[j.f].label}` : `${FAMILY_EMOJI[j.f]} ${JOB_MAP[j.f].label}`) : '견습 검사')
